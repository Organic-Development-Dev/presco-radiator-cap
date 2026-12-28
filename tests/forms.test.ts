import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.fn();
const send = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "cf-ipcountry": "de" }) }));
vi.mock("@/lib/server/turnstile", () => ({ verifyTurnstile: async () => true }));
vi.mock("@/lib/server/writeClient", () => ({ writeClient: { create } }));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));

const { submitEnquiry } = await import("@/app/actions/forms");

function form() {
  const fd = new FormData();
  fd.set("kind", "contact");
  fd.set("name", "Test Person");
  fd.set("email", "test@example.com");
  fd.set("message", "Hello");
  fd.set("src_page", "/product/pag888/");
  fd.set("src_referrer", "https://www.google.de/search?q=private");
  return fd;
}

const ENV = {
  NODE_ENV: "production",
  SANITY_API_WRITE_TOKEN: "token",
  RESEND_API_KEY: "key",
  ENQUIRY_TO_EMAIL: "sales@example.com",
  ENQUIRY_FROM_EMAIL: "web@example.com",
};

describe("submitEnquiry delivery", () => {
  beforeEach(() => {
    for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v);
    create.mockReset().mockResolvedValue({});
    send.mockReset().mockResolvedValue({ error: null });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("saves under a private ID and emails", async () => {
    const res = await submitEnquiry({ status: "idle" }, form());
    expect(res.status).toBe("success");
    expect(create.mock.calls[0][0]._id).toMatch(/^private\.enquiry\./);
    expect(send).toHaveBeenCalledOnce();
  });

  it("saves and emails where the visitor came from", async () => {
    await submitEnquiry({ status: "idle" }, form());
    expect(create.mock.calls[0][0].source).toMatchObject({ channel: "Google search", page: "/product/pag888/", referrerHost: "google.de", country: "DE" });
    expect(send.mock.calls[0][0].html).toContain("Google search → /product/pag888/ (DE)");
    expect(send.mock.calls[0][0].html).not.toContain("private");
  });

  it("succeeds when only one channel works", async () => {
    send.mockResolvedValue({ error: { message: "quota" } });
    expect((await submitEnquiry({ status: "idle" }, form())).status).toBe("success");
  });

  it("reports an error when the token is missing and email fails (nothing delivered)", async () => {
    vi.stubEnv("SANITY_API_WRITE_TOKEN", "");
    send.mockResolvedValue({ error: { message: "quota" } });
    const res = await submitEnquiry({ status: "idle" }, form());
    expect(res.status).toBe("error");
    expect(create).not.toHaveBeenCalled();
    expect(res.values?.message).toBe("Hello");
  });

  it("reports an error when both channels fail", async () => {
    create.mockRejectedValue(new Error("down"));
    send.mockRejectedValue(new Error("down"));
    expect((await submitEnquiry({ status: "idle" }, form())).status).toBe("error");
  });
});
