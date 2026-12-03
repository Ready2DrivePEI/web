import { describe, it, expect } from "vitest";
import { isDeleteEmailConfirmed, resolveAdminUserIdentity } from "@/lib/admin-users";

describe("resolveAdminUserIdentity", () => {
  it("returns full name for displayName and auth email for email on standard accounts", () => {
    expect(
      resolveAdminUserIdentity({
        profileFullName: "Jane Doe",
        authUser: { email: "jane@example.com", fullName: "Jane Doe" },
      }),
    ).toEqual({
      displayName: "Jane Doe",
      email: "jane@example.com",
    });
  });

  it("handles legacy rows where profiles.full_name stores an email address", () => {
    expect(
      resolveAdminUserIdentity({
        profileFullName: "legacy@example.com",
        authUser: { email: "legacy@example.com", fullName: "Legacy Student" },
      }),
    ).toEqual({
      displayName: "Legacy Student",
      email: "legacy@example.com",
    });

    expect(
      resolveAdminUserIdentity({
        profileFullName: "legacy@example.com",
        authUser: { email: "legacy@example.com", fullName: "" },
      }),
    ).toEqual({
      displayName: "legacy",
      email: "legacy@example.com",
    });
  });

  it("never leaks First Last into email when auth user lookup is missing", () => {
    expect(
      resolveAdminUserIdentity({
        profileFullName: "Jane Doe",
        authUser: null,
      }),
    ).toEqual({
      displayName: "Jane Doe",
      email: "",
    });
  });

  it("falls back to email from legacy profile if auth user lookup failed", () => {
    expect(
      resolveAdminUserIdentity({
        profileFullName: "legacy@example.com",
        authUser: undefined,
      }),
    ).toEqual({
      displayName: "legacy",
      email: "legacy@example.com",
    });
  });
});

describe("isDeleteEmailConfirmed", () => {
  it("matches valid emails case-insensitively with surrounding whitespace trimmed", () => {
    expect(isDeleteEmailConfirmed("  JANE@Example.com ", "jane@example.com")).toBe(true);
  });

  it("rejects mismatched emails", () => {
    expect(isDeleteEmailConfirmed("Jane Doe", "jane@example.com")).toBe(false);
    expect(isDeleteEmailConfirmed("other@example.com", "jane@example.com")).toBe(false);
  });

  it("rejects empty or non-email target strings so confirmation cannot be bypassed", () => {
    expect(isDeleteEmailConfirmed("", "")).toBe(false);
    expect(isDeleteEmailConfirmed("Jane Doe", "Jane Doe")).toBe(false);
  });
});
