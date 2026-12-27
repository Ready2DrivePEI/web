import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { mockSignInWithPassword, mockProfileMaybeSingle } = vi.hoisted(() => ({
  mockSignInWithPassword: vi.fn(),
  mockProfileMaybeSingle: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({
    auth: {
      signInWithPassword: mockSignInWithPassword,
      admin: {
        getUserById: vi.fn(),
      },
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: mockProfileMaybeSingle,
        })),
      })),
    })),
  })),
}));

import { POST } from "@/app/api/auth/login/route";

function makeLoginRequest(body: unknown): Request {
  return new Request("http://localhost:3000/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/login", () => {
  const origUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const origAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const origService = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon_test_key";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service_role_test_key";
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = origUrl;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = origAnon;
    process.env.SUPABASE_SERVICE_ROLE_KEY = origService;
  });

  it("rejects paused student logins with 403 and returns no session tokens", async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: {
        session: {
          access_token: "secret-access",
          refresh_token: "secret-refresh",
          user: { id: "stu-1" },
        },
      },
      error: null,
    });
    mockProfileMaybeSingle.mockResolvedValue({
      data: {
        id: 1,
        user_id: "stu-1",
        full_name: "Paused Student",
        role: "student",
        status: "paused",
        expires_at: "2027-01-01",
      },
      error: null,
    });

    const res = await POST(
      makeLoginRequest({ fullName: "paused@example.com", password: "password123" }),
    );
    const json = (await res.json()) as Record<string, unknown>;

    expect(res.status).toBe(403);
    expect(json.error).toBe("Your account is paused or inactive. Contact admin.");
    expect(json.access_token).toBeUndefined();
    expect(json.refresh_token).toBeUndefined();
  });

  it("returns tokens for active non-expired profiles", async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: {
        session: {
          access_token: "active-access",
          refresh_token: "active-refresh",
          user: { id: "stu-2" },
        },
      },
      error: null,
    });
    mockProfileMaybeSingle.mockResolvedValue({
      data: {
        id: 2,
        user_id: "stu-2",
        full_name: "Active Student",
        role: "student",
        status: "active",
        expires_at: "2099-01-01",
      },
      error: null,
    });

    const res = await POST(
      makeLoginRequest({ fullName: "active@example.com", password: "password123" }),
    );
    const json = (await res.json()) as Record<string, unknown>;

    expect(res.status).toBe(200);
    expect(json.access_token).toBe("active-access");
    expect(json.refresh_token).toBe("active-refresh");
  });
});
