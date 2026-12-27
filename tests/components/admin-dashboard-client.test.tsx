import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/lib/supabase/client", () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({
        data: { session: { access_token: "admin-jwt" } },
        error: null,
      })),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
      signOut: vi.fn(),
    },
  },
}));

import { AdminDashboardClient } from "@/app/admin/_components/admin-dashboard-client";

const mockUsers = [
  {
    userId: "stu-active",
    displayName: "Active Student",
    email: "active@example.com",
    role: "student",
    status: "active",
    accessStart: "2026-01-01T00:00:00.000Z",
    accessEnd: "2027-01-01",
  },
  {
    userId: "stu-paused",
    displayName: "Paused Student",
    email: "paused@example.com",
    role: "student",
    status: "paused",
    accessStart: "2026-01-01T00:00:00.000Z",
    accessEnd: "2027-01-01",
  },
  {
    userId: "adm-1",
    displayName: "Owner Admin",
    email: "owner@example.com",
    role: "admin",
    status: "active",
    accessStart: "2026-01-01T00:00:00.000Z",
    accessEnd: null,
  },
];

describe("AdminDashboardClient Active/Paused tabs and Reactivate", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("shows only active/non-paused users by default and lets admins reactivate paused students", async () => {
    let usersState = mockUsers.map((u) => ({ ...u }));

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url === "/api/admin/dashboard/overview") {
        return new Response(
          JSON.stringify({
            stats: {
              activeStudents: usersState.filter(
                (u) => u.role === "student" && u.status === "active",
              ).length,
              activeAdmins: usersState.filter(
                (u) => u.role === "admin" && u.status === "active",
              ).length,
              expiringNext30Days: 0,
            },
            users: usersState,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url === "/api/admin/students" && init?.method === "PATCH") {
        const body = JSON.parse(String(init.body)) as { userId: string; status: string };
        usersState = usersState.map((u) =>
          u.userId === body.userId ? { ...u, status: body.status } : u,
        );
        return new Response(
          JSON.stringify({ ok: true, userId: body.userId, status: body.status }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response("Not found", { status: 404 });
    });

    global.fetch = fetchMock as typeof fetch;

    const user = userEvent.setup();
    render(<AdminDashboardClient />);

    // Default Active tab shows active student & admin, hides paused student
    await waitFor(() => {
      expect(screen.getByText("active@example.com")).toBeInTheDocument();
    });
    expect(screen.getByText("owner@example.com")).toBeInTheDocument();
    expect(screen.queryByText("paused@example.com")).not.toBeInTheDocument();

    // Switch to Paused tab
    await user.click(screen.getByRole("tab", { name: /Paused/i }));
    expect(screen.getByText("paused@example.com")).toBeInTheDocument();
    expect(screen.queryByText("active@example.com")).not.toBeInTheDocument();

    // Reactivate paused student
    await user.click(screen.getByRole("button", { name: /Reactivate Paused Student/i }));

    await waitFor(() => {
      expect(
        screen.getByText("Reactivated paused@example.com and restored login access."),
      ).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/students",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ userId: "stu-paused", status: "active" }),
      }),
    );

    // Paused tab is now empty; switching back to Active shows the reactivated student
    expect(screen.getByText("No paused students.")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Active/i }));
    expect(screen.getByText("paused@example.com")).toBeInTheDocument();
  });
});
