import { describe, expect, it } from "vitest";
import { completeFaqs, faqPageJsonLd } from "@/components/catalogue/CategoryGuide";

describe("completeFaqs", () => {
  it("drops questions missing a question or an answer", () => {
    const faqs = [
      { _key: "a", question: "What pressure?", answer: "Match the old cap." },
      { _key: "b", question: "Blank answer", answer: "  " },
      { _key: "c", question: null, answer: "No question" },
    ];
    expect(completeFaqs(faqs).map((f) => f._key)).toEqual(["a"]);
    expect(completeFaqs(null)).toEqual([]);
  });
});

describe("faqPageJsonLd", () => {
  it("builds schema.org FAQPage markup", () => {
    expect(faqPageJsonLd([{ question: "Q?", answer: "A." }])).toEqual({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: [{ "@type": "Question", name: "Q?", acceptedAnswer: { "@type": "Answer", text: "A." } }],
    });
  });
});
