"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { Resend } from "resend";
import { z } from "zod";
import { verifyTurnstile } from "@/lib/server/turnstile";
import { client } from "@/sanity/lib/client";
import { writeClient } from "@/lib/server/writeClient";
import { describeSource, enquirySource, type EnquirySource } from "@/lib/attribution";
import { ENQUIRY_TYPES, newEnquiryId } from "@/lib/enquiry";
import { SITE_URL } from "@/lib/site";

export type FormState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** Submitted text values, echoed back on error so the form can be refilled (React resets it). */
  values?: Record<string, string>;
};

/** Text fields to echo back to the form after an error. */
const ECHO_FIELDS = ["name", "email", "phone", "company", "enquiryType", "message"] as const;
function echo(formData: FormData): Record<string, string> {
  return Object.fromEntries(ECHO_FIELDS.map((f) => [f, String(formData.get(f) ?? "").slice(0, 5000)]));
}

/** No line breaks: these values end up in the email subject. */
const singleLine = (s: z.ZodString) => s.regex(/^[^\r\n]*$/, "Please use a single line");

const enquirySchema = z.object({
  kind: z.enum(["contact", "enquiry", "order"]),
  name: singleLine(z.string().trim().min(1, "Please enter your name").max(120)),
  email: z.email("Please enter a valid email address").max(200),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  company: z.string().trim().max(160).optional().or(z.literal("")),
  enquiryType: z.enum(ENQUIRY_TYPES).optional().or(z.literal("")),
  message: z.string().trim().min(1, "Please enter a message").max(5000),
  productId: z.string().max(100).optional().or(z.literal("")),
  productTitle: singleLine(z.string().max(200)).optional().or(z.literal("")),
});

/** The visitor's IP: behind Cloudflare the first x-forwarded-for entry is a Cloudflare edge, not the visitor. */
function visitorIp(h: Headers): string | undefined {
  return h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? undefined;
}

/** The product an enquiry is about, looked up by ID rather than trusting a title sent by the browser. */
async function productTitle(id: string | undefined): Promise<string | null> {
  if (!id) return null;
  return client.fetch<string | null>(`*[_type == "product" && _id == $id][0].title`, { id }).catch(() => null);
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Contact form, product "Enquire Now" and "Order Now".
 * Validates, checks Turnstile, saves a private `enquiry` document in Sanity and emails the sales inbox.
 */
export async function submitEnquiry(_prev: FormState, formData: FormData): Promise<FormState> {
  // Honeypot: real users never fill this hidden field.
  if (formData.get("website")) return { status: "success", message: "Thanks — we'll be in touch." };

  const parsed = enquirySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      status: "error",
      message: "Please check the highlighted fields.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      values: echo(formData),
    };
  }
  // Only a real product's ID and title are kept; anything else is dropped.
  const title = await productTitle(parsed.data.productId || undefined);
  const data = { ...parsed.data, productId: title ? parsed.data.productId : "", productTitle: title ?? "" };

  const h = await headers();
  const ip = visitorIp(h);
  const source = enquirySource(
    {
      page: formData.get("src_page"),
      referrer: formData.get("src_referrer"),
      utmSource: formData.get("utm_source"),
      utmMedium: formData.get("utm_medium"),
      utmCampaign: formData.get("utm_campaign"),
    },
    // Behind Cloudflare the visitor's country is cf-ipcountry; Vercel's header is the fallback.
    { siteHost: new URL(SITE_URL).hostname, country: h.get("cf-ipcountry") ?? h.get("x-vercel-ip-country") },
  );
  const human = await verifyTurnstile(formData.get("cf-turnstile-response")?.toString(), ip);
  if (!human) {
    return { status: "error", message: "Spam check failed. Please try again.", values: echo(formData) };
  }

  const results = await Promise.allSettled([saveEnquiry(data, source), sendEmail(data, source)]);

  const failures = results.filter((r) => r.status === "rejected");
  failures.forEach((f) => console.error("Enquiry delivery failed:", (f as PromiseRejectedResult).reason));
  // Only fail if nothing got through. A channel that isn't configured counts as a failure in
  // production (both helpers throw), so a missing token can never pass for a delivery.
  if (failures.length === results.length) {
    return { status: "error", message: "Sorry, something went wrong. Please email or call us instead.", values: echo(formData) };
  }
  return { status: "success", message: "Thanks — your message has been sent. We'll be in touch shortly." };
}

/** Saves the enquiry in Sanity under a private ID (see lib/enquiry.ts). */
async function saveEnquiry(data: z.infer<typeof enquirySchema>, source: EnquirySource) {
  if (!process.env.SANITY_API_WRITE_TOKEN) {
    if (process.env.NODE_ENV === "production") throw new Error("Sanity write token is not configured");
    console.info("[dev] Enquiry not saved (SANITY_API_WRITE_TOKEN not set)");
    return;
  }
  await writeClient.create({
    _id: newEnquiryId(),
    _type: "enquiry",
    kind: data.kind,
    name: data.name,
    email: data.email,
    phone: data.phone || undefined,
    company: data.company || undefined,
    enquiryType: data.enquiryType || undefined,
    message: data.message,
    submittedAt: new Date().toISOString(),
    source,
    ...(data.productId ? { product: { _type: "reference", _ref: data.productId, _weak: true } } : {}),
  });
}

async function sendEmail(data: z.infer<typeof enquirySchema>, source?: EnquirySource) {
  const { RESEND_API_KEY, ENQUIRY_TO_EMAIL, ENQUIRY_FROM_EMAIL } = process.env;
  if (!RESEND_API_KEY || !ENQUIRY_TO_EMAIL || !ENQUIRY_FROM_EMAIL) {
    if (process.env.NODE_ENV === "production") throw new Error("Email is not configured");
    console.info("[dev] Enquiry email skipped (Resend not configured):", data);
    return;
  }
  const label = { contact: "Website contact", enquiry: "Product enquiry", order: "Order request" }[data.kind];
  const subject = `${label}${data.productTitle ? ` — ${data.productTitle}` : ""} from ${data.name}`;
  const rows: [string, string | undefined][] = [
    ["Name", data.name],
    ["Email", data.email],
    ["Phone", data.phone],
    ["Company", data.company],
    ["Enquiry type", data.enquiryType],
    ["Product", data.productTitle],
    ["Came from", describeSource(source)],
  ];
  const html = `<h2>${escapeHtml(label)}</h2><table>${rows
    .filter(([, v]) => v)
    .map(([k, v]) => `<tr><td><strong>${k}</strong></td><td>${escapeHtml(v!)}</td></tr>`)
    .join("")}</table><p>${escapeHtml(data.message).replace(/\n/g, "<br>")}</p>`;

  const { error } = await new Resend(RESEND_API_KEY).emails.send({
    from: ENQUIRY_FROM_EMAIL,
    to: ENQUIRY_TO_EMAIL.split(",").map((s) => s.trim()),
    replyTo: data.email,
    subject,
    html,
  });
  if (error) throw new Error(error.message);
}

const newsletterSchema = z.object({ email: z.email("Please enter a valid email address") });

/** Newsletter sign-up -> Mailchimp audience. */
export async function subscribeNewsletter(_prev: FormState, formData: FormData): Promise<FormState> {
  if (formData.get("website")) return { status: "success", message: "Thanks for subscribing!" };
  const parsed = newsletterSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  if (!(await verifyTurnstile(formData.get("cf-turnstile-response")?.toString(), visitorIp(await headers())))) {
    return { status: "error", message: "Spam check failed. Please try again." };
  }

  const { MAILCHIMP_API_KEY, MAILCHIMP_SERVER_PREFIX, MAILCHIMP_LIST_ID } = process.env;
  if (!MAILCHIMP_API_KEY || !MAILCHIMP_SERVER_PREFIX || !MAILCHIMP_LIST_ID) {
    console.error("Mailchimp is not configured");
    return { status: "error", message: "Sign-up is temporarily unavailable." };
  }

  const email = parsed.data.email.toLowerCase();
  const hash = createHash("md5").update(email).digest("hex");
  const res = await fetch(
    `https://${MAILCHIMP_SERVER_PREFIX}.api.mailchimp.com/3.0/lists/${MAILCHIMP_LIST_ID}/members/${hash}`,
    {
      method: "PUT",
      headers: {
        Authorization: `Basic ${Buffer.from(`any:${MAILCHIMP_API_KEY}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      // Double opt-in: Mailchimp emails a confirmation link, so nobody is added without their consent.
      body: JSON.stringify({ email_address: email, status_if_new: "pending" }),
    },
  );
  if (!res.ok) {
    console.error("Mailchimp error", res.status, await res.text());
    return { status: "error", message: "Sorry, we couldn't subscribe you. Please try again later." };
  }
  const member = (await res.json().catch(() => null)) as { status?: string } | null;
  if (member?.status === "subscribed") return { status: "success", message: "You're already subscribed. Thank you!" };
  if (member?.status === "unsubscribed") {
    return { status: "error", message: "This address unsubscribed earlier. Please email us if you'd like to rejoin." };
  }
  return { status: "success", message: "Thanks! Please check your inbox and click the link to confirm your subscription." };
}
