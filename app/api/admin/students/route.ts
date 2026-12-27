import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/database.types";

type CreateStudentPayload = {
  fullName?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  password?: string;
  role?: string;
  status?: string;
  accessStart?: string;
  accessEnd?: string;
};

type UpdateStudentStatusPayload = {
  userId?: string;
  status?: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function getBearerToken(authorizationHeader: string | null): string | null {
  if (!authorizationHeader) return null;
  const [scheme, token] = authorizationHeader.split(" ");
  if (!scheme || !token || scheme.toLowerCase() !== "bearer") return null;
  return token.trim();
}

type SupabaseAdminClient = ReturnType<typeof createClient<Database>>;

type AdminClientResult =
  | { ok: true; adminSupabase: SupabaseAdminClient }
  | { ok: false; errorResponse: NextResponse };

type ActiveAdminResult =
  | { ok: true; callerUserId: string }
  | { ok: false; errorResponse: NextResponse };

function getSupabaseAdminClient(): AdminClientResult {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    process.env.SUPABASE_SERVICE_ROLE ??
    process.env.SUPABASE_SECRET_KEY ??
    process.env.SUPABASE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    const missing: string[] = [];
    if (!supabaseUrl) missing.push("NEXT_PUBLIC_SUPABASE_URL (or SUPABASE_URL)");
    if (!serviceRoleKey) {
      missing.push(
        "SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY / SUPABASE_KEY / SUPABASE_SERVICE_ROLE)",
      );
    }

    return {
      ok: false,
      errorResponse: NextResponse.json(
        {
          error: `Server auth configuration missing: ${missing.join(", ")}.`,
        },
        { status: 500 },
      ),
    };
  }

  return {
    ok: true,
    adminSupabase: createClient<Database>(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    }),
  };
}

async function requireActiveAdmin(
  request: Request,
  adminSupabase: SupabaseAdminClient,
): Promise<ActiveAdminResult> {
  const accessToken = getBearerToken(request.headers.get("authorization"));
  if (!accessToken) {
    return {
      ok: false,
      errorResponse: NextResponse.json({ error: "Missing admin session." }, { status: 401 }),
    };
  }

  const { data: callerData, error: callerError } = await adminSupabase.auth.getUser(accessToken);
  if (callerError || !callerData.user) {
    return {
      ok: false,
      errorResponse: NextResponse.json({ error: "Invalid or expired admin session." }, { status: 401 }),
    };
  }

  const { data: callerProfile, error: callerProfileError } = await adminSupabase
    .from("profiles")
    .select("role, status")
    .eq("user_id", callerData.user.id)
    .maybeSingle();

  if (callerProfileError || !callerProfile) {
    return {
      ok: false,
      errorResponse: NextResponse.json({ error: "Admin profile not found." }, { status: 403 }),
    };
  }

  if (callerProfile.role !== "admin" || callerProfile.status !== "active") {
    return {
      ok: false,
      errorResponse: NextResponse.json({ error: "Admin access required." }, { status: 403 }),
    };
  }

  return {
    ok: true,
    callerUserId: callerData.user.id,
  };
}

function normalizeDateInput(value: string): string | null {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed.toISOString().slice(0, 10);
}

function addDays(dateString: string, days: number): string {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  return new Date(date.getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

export async function POST(request: Request) {
  const clientResult = getSupabaseAdminClient();
  if (!clientResult.ok) {
    return clientResult.errorResponse;
  }
  const { adminSupabase } = clientResult;

  let payload: CreateStudentPayload;
  try {
    payload = (await request.json()) as CreateStudentPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const email = String(payload.email ?? "").trim().toLowerCase();
  const password = String(payload.password ?? "");
  const firstName = String(payload.firstName ?? "").trim();
  const lastName = String(payload.lastName ?? "").trim();
  const fullName = payload.fullName
    ? String(payload.fullName).trim()
    : `${firstName} ${lastName}`.trim();
  const role = payload.role === "admin" ? "admin" : "student";
  const status =
    payload.status === "paused" || payload.status === "expired" ? payload.status : "active";

  if (!email || !firstName || !lastName) {
    return NextResponse.json({ error: "Email, first name, and last name are required." }, { status: 400 });
  }

  if (!password.trim() || password.trim().length < 6) {
    return NextResponse.json({ error: "Password must be at least 6 non-blank characters." }, { status: 400 });
  }

  const today = new Date().toISOString().slice(0, 10);
  const accessStart = payload.accessStart ? normalizeDateInput(payload.accessStart) : today;
  if (!accessStart) {
    return NextResponse.json({ error: "Access start date is invalid." }, { status: 400 });
  }

  const accessEndInput = payload.accessEnd ? normalizeDateInput(payload.accessEnd) : null;
  const accessEnd = accessEndInput ?? addDays(accessStart, 90);
  if (new Date(`${accessEnd}T00:00:00.000Z`) < new Date(`${accessStart}T00:00:00.000Z`)) {
    return NextResponse.json(
      { error: "Access end date cannot be earlier than access start date." },
      { status: 400 },
    );
  }

  const authCheck = await requireActiveAdmin(request, adminSupabase);
  if (!authCheck.ok) {
    return authCheck.errorResponse;
  }

  const { data: authData, error: authError } = await adminSupabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: fullName ? { full_name: fullName } : undefined,
  });

  if (authError || !authData.user) {
    const message = authError?.message?.toLowerCase() ?? "";
    const friendlyError = message.includes("already been registered")
      ? "A user with this email already exists in Supabase Auth."
      : message.includes("not allowed") || message.includes("insufficient")
        ? "Supabase key is not privileged. Use service role/secret key, not publishable/anon key."
      : authError?.message || "Could not create auth user.";
    return NextResponse.json({ error: friendlyError }, { status: 400 });
  }

  const userId = authData.user.id;

  const profilePayload: Database["public"]["Tables"]["profiles"]["Insert"] = {
    created_at: `${accessStart}T00:00:00.000Z`,
    user_id: userId,
    full_name: fullName || email,
    password: "__managed_by_supabase_auth__",
    role,
    status,
    expires_at: accessEnd,
  };

  const { error: insertError } = await adminSupabase.from("profiles").insert(profilePayload);

  if (insertError) {
    const { error: updateError } = await adminSupabase
      .from("profiles")
      .update(profilePayload)
      .eq("user_id", userId);

    if (updateError) {
      await adminSupabase.auth.admin.deleteUser(userId);
      return NextResponse.json(
        { error: updateError.message || "Could not create profile row." },
        { status: 500 },
      );
    }
  }

  return NextResponse.json(
    {
      ok: true,
      userId,
      email,
      role,
      status,
      accessStart,
      accessEnd,
    },
    { status: 201 },
  );
}

export async function PATCH(request: Request) {
  const clientResult = getSupabaseAdminClient();
  if (!clientResult.ok) {
    return clientResult.errorResponse;
  }
  const { adminSupabase } = clientResult;

  const authCheck = await requireActiveAdmin(request, adminSupabase);
  if (!authCheck.ok) {
    return authCheck.errorResponse;
  }
  const { callerUserId } = authCheck;

  let payload: UpdateStudentStatusPayload;
  try {
    payload = (await request.json()) as UpdateStudentStatusPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const targetUserId = String(payload.userId ?? "").trim();
  const nextStatus = String(payload.status ?? "").trim().toLowerCase();

  if (!targetUserId) {
    return NextResponse.json({ error: "Missing student userId." }, { status: 400 });
  }

  if (nextStatus !== "paused" && nextStatus !== "active") {
    return NextResponse.json(
      { error: "Only pausing or reactivating student accounts is supported." },
      { status: 400 },
    );
  }

  if (targetUserId === callerUserId) {
    return NextResponse.json(
      { error: "You cannot modify your own admin account status." },
      { status: 400 },
    );
  }

  const { data: targetProfile, error: targetLookupError } = await adminSupabase
    .from("profiles")
    .select("user_id, role, status")
    .eq("user_id", targetUserId)
    .maybeSingle();

  if (targetLookupError) {
    return NextResponse.json(
      { error: targetLookupError.message || "Could not look up student profile." },
      { status: 500 },
    );
  }

  if (!targetProfile) {
    return NextResponse.json({ error: "Student profile not found." }, { status: 404 });
  }

  if (targetProfile.role !== "student") {
    return NextResponse.json(
      { error: "Only student accounts can be paused or reactivated." },
      { status: 403 },
    );
  }

  if (targetProfile.status.toLowerCase() === nextStatus) {
    return NextResponse.json(
      {
        ok: true,
        userId: targetUserId,
        status: nextStatus,
        alreadyUpdated: true,
      },
      { status: 200 },
    );
  }

  // Update status while keeping auth.users, profiles, and student_progress intact.
  const { data: updatedProfile, error: updateError } = await adminSupabase
    .from("profiles")
    .update({ status: nextStatus })
    .eq("user_id", targetUserId)
    .eq("role", "student")
    .select("user_id, status")
    .maybeSingle();

  if (updateError || !updatedProfile) {
    return NextResponse.json(
      { error: updateError?.message || "Could not update student account status." },
      { status: 500 },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      userId: updatedProfile.user_id ?? targetUserId,
      status: updatedProfile.status,
    },
    { status: 200 },
  );
}
