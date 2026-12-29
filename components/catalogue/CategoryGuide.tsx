import { JsonLd } from "@/components/JsonLd";
import { RichText } from "@/components/RichText";
import type { BlockContent } from "@/sanity.types";

export type Faq = { _key: string; question: string | null; answer: string | null };

/** Only questions with both halves filled in are shown or marked up. */
export const completeFaqs = (faqs: Faq[] | null | undefined) =>
  (faqs ?? []).filter((f): f is Faq & { question: string; answer: string } => Boolean(f.question?.trim() && f.answer?.trim()));

export function faqPageJsonLd(faqs: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: { "@type": "Answer", text: f.answer },
    })),
  };
}

/**
 * Buying guide and common questions below a category's products. The FAQ markup goes only on the
 * indexable page (not filtered views, which are noindex with the canonical on the unfiltered page).
 */
export function CategoryGuide({
  title,
  guide,
  faqs,
  markup,
}: {
  title: string;
  guide: BlockContent | null | undefined;
  faqs: Faq[] | null | undefined;
  markup: boolean;
}) {
  const questions = completeFaqs(faqs);
  if (!guide?.length && !questions.length) return null;
  return (
    <div id="buying-guide" className="mt-14 scroll-mt-24 border-t border-gray-200 pt-10">
      {guide?.length ? (
        <section aria-label={`Choosing ${title.toLowerCase()}`}>
          <RichText value={guide} />
        </section>
      ) : null}
      {questions.length > 0 && (
        <section aria-labelledby="faq-heading" className="mt-10 max-w-3xl">
          <h2 id="faq-heading" className="heading-section">
            Common questions
          </h2>
          <div className="mt-4 divide-y divide-gray-200 border-y border-gray-200">
            {questions.map((f) => (
              <details key={f._key} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-ink [&::-webkit-details-marker]:hidden">
                  {f.question}
                  <span aria-hidden="true" className="text-accent transition-transform group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="mt-3 leading-relaxed whitespace-pre-line text-body">{f.answer}</p>
              </details>
            ))}
          </div>
          {markup && <JsonLd data={faqPageJsonLd(questions)} />}
        </section>
      )}
    </div>
  );
}
