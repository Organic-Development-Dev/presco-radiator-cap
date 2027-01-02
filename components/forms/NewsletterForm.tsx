"use client";

import { useActionState, useState } from "react";
import { subscribeNewsletter, type FormState } from "@/app/actions/forms";
import { Honeypot } from "./Honeypot";
import dynamic from "next/dynamic";

// Spam check code is fetched once the visitor focuses the form (it can't be needed before).
const Turnstile = dynamic(() => import("./Turnstile").then((m) => m.Turnstile), { ssr: false });

const initialState: FormState = { status: "idle" };

export function NewsletterForm({ className }: { className?: string }) {
  const [state, formAction, pending] = useActionState(subscribeNewsletter, initialState);
  const [engaged, setEngaged] = useState(false);

  if (state.status === "success") {
    return (
      <p role="status" className={className}>
        {state.message}
      </p>
    );
  }

  return (
    <form action={formAction} onFocus={() => setEngaged(true)} onPointerDown={() => setEngaged(true)} className={`relative ${className ?? ""}`} noValidate>
      <Honeypot />
      <div className="flex gap-2">
        <label htmlFor="newsletter-email" className="sr-only">
          Email address
        </label>
        <input
          id="newsletter-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="Email*"
          className="w-full min-w-0 rounded-md border border-white bg-transparent px-3 py-1.5 text-sm text-white placeholder:text-white/80 focus:outline-none focus:ring-2 focus:ring-white"
        />
        <button type="submit" className="shrink-0 rounded-md bg-white px-4 py-1.5 text-sm text-primary transition-colors hover:bg-white/90 disabled:opacity-60" disabled={pending}>
          {pending ? "Subscribing…" : "Subscribe"}
        </button>
      </div>
      {engaged && <Turnstile quiet startNow resetKey={state} />}
      {state.status === "error" && (
        <p role="alert" className="mt-2 text-sm text-red-200">
          {state.message}
        </p>
      )}
    </form>
  );
}
