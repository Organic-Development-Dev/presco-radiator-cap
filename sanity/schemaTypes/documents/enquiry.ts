import { defineField, defineType } from "sanity";
import { EnvelopeIcon } from "@sanity/icons/Envelope";

/**
 * Written by the contact / enquiry forms. Read-only in the Studio.
 * Stored under private `private.enquiry.<uuid>` IDs so the public API never serves them (lib/enquiry.ts).
 */
export const enquiry = defineType({
  name: "enquiry",
  title: "Enquiry",
  type: "document",
  icon: EnvelopeIcon,
  readOnly: true,
  fields: [
    defineField({
      name: "kind",
      type: "string",
      options: { list: ["contact", "enquiry", "order"] },
    }),
    defineField({ name: "name", type: "string" }),
    defineField({ name: "email", type: "string" }),
    defineField({ name: "phone", type: "string" }),
    defineField({ name: "company", type: "string" }),
    defineField({ name: "enquiryType", title: "Enquiry type", type: "string" }),
    defineField({ name: "message", type: "text" }),
    defineField({ name: "product", type: "reference", to: [{ type: "product" }] }),
    defineField({ name: "submittedAt", type: "datetime" }),
    defineField({
      name: "source",
      title: "Came from",
      type: "object",
      description: "Where the visitor came from (no cookies): see lib/attribution.ts.",
      fields: [
        defineField({ name: "channel", type: "string", description: "e.g. Google search, LinkedIn, Email campaign, Direct" }),
        defineField({ name: "page", title: "Page sent from", type: "string" }),
        defineField({ name: "previousPage", title: "Previous page on this site", type: "string" }),
        defineField({ name: "referrerHost", title: "Referring website", type: "string" }),
        defineField({ name: "campaign", type: "string" }),
        defineField({ name: "medium", type: "string" }),
        defineField({ name: "country", type: "string" }),
      ],
    }),
  ],
  orderings: [{ title: "Newest first", name: "newest", by: [{ field: "submittedAt", direction: "desc" }] }],
  preview: {
    select: { name: "name", kind: "kind", product: "product.title", date: "submittedAt", channel: "source.channel" },
    prepare: ({ name, kind, product, date, channel }) => ({
      title: `${name ?? "Unknown"}${product ? ` — ${product}` : ""}`,
      subtitle: [kind, date ? new Date(date).toLocaleString("en-GB") : "", channel].filter(Boolean).join(" · "),
    }),
  },
});
