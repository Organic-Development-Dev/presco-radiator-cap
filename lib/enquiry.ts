/** Options for the contact form's "Enquiry type" select (from the old site, minus shop-only ones). */
export const ENQUIRY_TYPES = ["Product Questions", "Price / Quotation", "Delivery", "Payment", "Other"] as const;

/**
 * Enquiries hold customers' personal details. The production dataset is read without a token,
 * so it must stay public; Sanity never serves documents whose ID contains a "." to
 * unauthenticated requests, so enquiries live under `private.enquiry.<uuid>`. The Studio (signed
 * in) still lists them under Enquiries.
 */
export const ENQUIRY_ID_PREFIX = "private.enquiry.";

export const newEnquiryId = () => `${ENQUIRY_ID_PREFIX}${crypto.randomUUID()}`;

/** True if anonymous API readers can't see this document ID (it has a path, i.e. a "."). */
export const isPrivateId = (id: string) => id.includes(".");
