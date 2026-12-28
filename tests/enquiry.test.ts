import { describe, expect, it } from "vitest";
import { ENQUIRY_ID_PREFIX, isPrivateId, newEnquiryId } from "@/lib/enquiry";

describe("newEnquiryId", () => {
  it("is a private (dotted) Sanity ID, so the public API never serves it", () => {
    const id = newEnquiryId();
    expect(id.startsWith(ENQUIRY_ID_PREFIX)).toBe(true);
    expect(isPrivateId(id)).toBe(true);
    expect(id).toMatch(/^private\.enquiry\.[0-9a-f-]{36}$/);
  });
  it("is unique per call", () => {
    expect(newEnquiryId()).not.toBe(newEnquiryId());
  });
});

describe("isPrivateId", () => {
  it("treats root IDs as public", () => {
    expect(isPrivateId("3f2a1b7c-0000-4000-8000-000000000000")).toBe(false);
    expect(isPrivateId("private.enquiry.x")).toBe(true);
  });
});
