import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const {
  mockGetUser,
  mockDeleteAuthUser,
  mockSelectQueue,
  mockUpdateEqUserId,
  mockUpdateEqRole,
  mockUpdateSelectSingle,
  mockDeleteRow,
} = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockDeleteAuthUser: vi.fn(),
  mockSelectQueue: [] as Array<{ data: unknown; error: { message: string } | null }>,
  mockUpdateEqUserId: vi.fn(),
  mockUpdateEqRole: vi.fn(),
  mockUpdateSelectSingle: vi.fn(),
  mockDeleteRow: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({
    auth: {
      getUser: mockGetUser,
      admin: {
        deleteUser: mockDeleteAuthUser,
      },
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(async () => {
            const next = mockSelectQueue.shift();
            return next ?? { data: null, error: null };
          }),
        })),
      })),
      update: vi.fn(() => ({
        eq: mockUpdateEqUserId.mockImplementation(() => ({
          eq: mockUpdateEqRole.mockImplementation(() => ({
            select: vi.fn(() => ({
              maybeSingle: mockUpdateSelectSingle,
            })),
          })),
        })),
      })),
      delete: mockDeleteRow,
    })),
  })),
}));

import { PATCH } from "@/app/api/admin/students/route";

function makePatchRequest(body: unknown, token?: string): Request {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return new Request("http://localhost:3000/api/admin/students", {
    method: "PATCH",
    headers,
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/admin/students", () => {
  const origUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const origKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSelectQueue.length = 0;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service_role_test_key";
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = origUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = origKey;
  });

  it("rejects missing bearer token with 401", async () => {
    const res = await PATCH(makePatchRequest({ userId: "stu-1", status: "paused" }));
    expect(res.status).toBe(401);
  });

  it("rejects non-admin callers with 403", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "stu-caller" } }, error: null });
    mockSelectQueue.push({ data: { role: "student", status: "active" }, error: null });

    const res = await PATCH(makePatchRequest({ userId: "stu-1", status: "paused" }, "tok"));
    expect(res.status).toBe(403);
  });

  it("rejects pausing your own admin account with 400", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "admin-1" } }, error: null });
    mockSelectQueue.push({ data: { role: "admin", status: "active" }, error: null });

    const res = await PATCH(makePatchRequest({ userId: "admin-1", status: "paused" }, "tok"));
    expect(res.status).toBe(400);
  });

  it("rejects pausing another admin account with 403", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "admin-1" } }, error: null });
    mockSelectQueue.push({ data: { role: "admin", status: "active" }, error: null });
    mockSelectQueue.push({
      data: { user_id: "admin-2", role: "admin", status: "active" },
      error: null,
    });

    const res = await PATCH(makePatchRequest({ userId: "admin-2", status: "paused" }, "tok"));
    expect(res.status).toBe(403);
    expect(mockUpdateSelectSingle).not.toHaveBeenCalled();
  });

  it("pauses a student account in profiles without deleting auth user or db rows", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "admin-1" } }, error: null });
    mockSelectQueue.push({ data: { role: "admin", status: "active" }, error: null });
    mockSelectQueue.push({
      data: { user_id: "stu-1", role: "student", status: "active" },
      error: null,
    });
    mockUpdateSelectSingle.mockResolvedValue({
      data: { user_id: "stu-1", status: "paused" },
      error: null,
    });

    const res = await PATCH(makePatchRequest({ userId: "stu-1", status: "paused" }, "tok"));
    const json = (await res.json()) as { ok: boolean; userId: string; status: string };

    expect(res.status).toBe(200);
    expect(json).toEqual({ ok: true, userId: "stu-1", status: "paused" });
    expect(mockUpdateEqUserId).toHaveBeenCalledWith("user_id", "stu-1");
    expect(mockUpdateEqRole).toHaveBeenCalledWith("role", "student");
    expect(mockDeleteAuthUser).not.toHaveBeenCalled();
    expect(mockDeleteRow).not.toHaveBeenCalled();
  });

  it("reactivates a paused student account back to active", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "admin-1" } }, error: null });
    mockSelectQueue.push({ data: { role: "admin", status: "active" }, error: null });
    mockSelectQueue.push({
      data: { user_id: "stu-1", role: "student", status: "paused" },
      error: null,
    });
    mockUpdateSelectSingle.mockResolvedValue({
      data: { user_id: "stu-1", status: "active" },
      error: null,
    });

    const res = await PATCH(makePatchRequest({ userId: "stu-1", status: "active" }, "tok"));
    const json = (await res.json()) as { ok: boolean; userId: string; status: string };

    expect(res.status).toBe(200);
    expect(json).toEqual({ ok: true, userId: "stu-1", status: "active" });
    expect(mockUpdateEqUserId).toHaveBeenCalledWith("user_id", "stu-1");
    expect(mockUpdateEqRole).toHaveBeenCalledWith("role", "student");
  });

  it("rejects unsupported status values with 400", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "admin-1" } }, error: null });
    mockSelectQueue.push({ data: { role: "admin", status: "active" }, error: null });

    const res = await PATCH(makePatchRequest({ userId: "stu-1", status: "deleted" }, "tok"));
    expect(res.status).toBe(400);
    expect(mockUpdateSelectSingle).not.toHaveBeenCalled();
  });
});
