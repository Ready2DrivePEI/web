export type AuthUserSummary = {
  email: string;
  fullName: string;
};

export type ResolvedAdminUserIdentity = {
  displayName: string;
  email: string;
};

/**
 * Resolve displayName and email for an admin dashboard user row.
 *
 * `profiles.full_name` stores `"First Last"` for accounts created via `/api/admin/students`,
 * while legacy rows may store an email address in `profiles.full_name`.
 * The authoritative email always comes from Supabase Auth (`auth.users.email`).
 */
export function resolveAdminUserIdentity(args: {
  profileFullName?: string | null;
  authUser?: AuthUserSummary | null;
}): ResolvedAdminUserIdentity {
  const cleanAuthEmail = args.authUser?.email?.trim() ?? "";
  const cleanAuthFullName = args.authUser?.fullName?.trim() ?? "";
  const cleanProfileFullName = args.profileFullName?.trim() ?? "";

  const profileLooksLikeEmail = cleanProfileFullName.includes("@");
  const authFullNameLooksLikeEmail = cleanAuthFullName.includes("@");

  // Never fall back to a non-email profile name in the email field.
  const email = cleanAuthEmail || (profileLooksLikeEmail ? cleanProfileFullName : "");

  let displayName = "";
  if (cleanProfileFullName && !profileLooksLikeEmail) {
    displayName = cleanProfileFullName;
  } else if (cleanAuthFullName && !authFullNameLooksLikeEmail) {
    displayName = cleanAuthFullName;
  } else if (email) {
    displayName = email.split("@")[0] || email;
  } else {
    displayName = "Unknown user";
  }

  return { displayName, email };
}

/**
 * Check whether the admin's typed confirmation matches the user's real email.
 * Rejects empty or non-email target strings so missing auth emails cannot be bypassed.
 */
export function isDeleteEmailConfirmed(inputEmail: string, targetEmail: string): boolean {
  const normalizedTarget = targetEmail.trim().toLowerCase();
  if (!normalizedTarget || !normalizedTarget.includes("@")) {
    return false;
  }

  return inputEmail.trim().toLowerCase() === normalizedTarget;
}

export type AccountAccessCheckInput = {
  status?: string | null;
  expiresAt?: string | null;
};

/**
 * Return a user-facing denial reason if the account is paused/inactive or expired, else null.
 */
export function getAccountAccessBlockReason(
  account: AccountAccessCheckInput | null | undefined,
  now: Date = new Date(),
): string | null {
  if (!account) {
    return "Account profile not found. Contact admin.";
  }

  const normalizedStatus = (account.status ?? "").trim().toLowerCase();
  if (normalizedStatus !== "active") {
    return "Your account is paused or inactive. Contact admin.";
  }

  if (account.expiresAt) {
    const expiresDate = new Date(account.expiresAt);
    if (!Number.isNaN(expiresDate.getTime()) && expiresDate < now) {
      return "Your access has expired. Contact admin.";
    }
  }

  return null;
}
