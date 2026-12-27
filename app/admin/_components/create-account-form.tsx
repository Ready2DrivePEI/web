"use client";

import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { Eye, EyeOff, UserPlus } from "lucide-react";
import { supabase } from "@/lib/supabase/client";

type FormState = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  role: "student" | "admin";
  status: "active" | "paused" | "expired";
  accessStart: string;
  accessEnd: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function formatDateInput(value: Date): string {
  const timezoneOffset = value.getTimezoneOffset() * 60 * 1000;
  return new Date(value.getTime() - timezoneOffset).toISOString().slice(0, 10);
}

function addDays(dateString: string, days: number): string {
  const date = new Date(`${dateString}T00:00:00`);
  return formatDateInput(new Date(date.getTime() + days * DAY_MS));
}

function buildInitialState(): FormState {
  const today = formatDateInput(new Date());
  return {
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    role: "student",
    status: "active",
    accessStart: today,
    accessEnd: addDays(today, 90),
  };
}

type CreateAccountFormProps = {
  onAccountCreated?: () => void;
};

export function CreateAccountForm({ onAccountCreated }: CreateAccountFormProps = {}) {
  const [form, setForm] = useState<FormState>(() => buildInitialState());
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const handleChange =
    (key: keyof FormState) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const value = event.target.value;
      setForm((prev) => {
        if (key === "accessStart") {
          return {
            ...prev,
            accessStart: value,
            accessEnd: addDays(value, 90),
          };
        }

        return {
          ...prev,
          [key]: value,
        };
      });
    };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    setSubmitError("");
    setSuccessMessage("");
    setIsSubmitting(true);

    try {
      if (!supabase) {
        setSubmitError("Supabase client is not configured.");
        return;
      }

      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;

      if (sessionError || !accessToken) {
        setSubmitError("Your admin session expired. Please sign in again.");
        return;
      }

      const firstName = form.firstName.trim();
      const lastName = form.lastName.trim();
      const email = form.email.trim();
      const password = form.password.trim();

      if (!firstName || !lastName || !email || !password) {
        setSubmitError("Please fill in all required fields (no blank spaces).");
        setIsSubmitting(false);
        return;
      }

      if (password.length < 6) {
        setSubmitError("Password must be at least 6 characters.");
        setIsSubmitting(false);
        return;
      }

      const fullName = `${firstName} ${lastName}`.trim();

      const response = await fetch("/api/admin/students", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ ...form, fullName }),
      });

      const payload = (await response.json().catch(() => null)) as { error?: string } | null;

      if (!response.ok) {
        setSubmitError(payload?.error ?? "Failed to create account.");
        return;
      }

      setSuccessMessage(`Account created for ${form.email}. The student can now log in.`);
      onAccountCreated?.();
      setForm((prev) => {
        const next = buildInitialState();
        return { ...next, role: prev.role, status: prev.status };
      });
    } catch {
      setSubmitError("Fetch failed while creating account. Check connection and server config.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
        {/* First Name */}
        <div className="space-y-2">
          <label className="text-sm font-semibold text-slate-700" htmlFor="firstName">
            First name
          </label>
          <input
            id="firstName"
            type="text"
            placeholder="Student first name"
            required
            value={form.firstName}
            onChange={handleChange("firstName")}
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-700 placeholder-slate-500/80 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          />
        </div>

        {/* Last Name */}
        <div className="space-y-2">
          <label className="text-sm font-semibold text-slate-700" htmlFor="lastName">
            Last name
          </label>
          <input
            id="lastName"
            type="text"
            placeholder="Student last name"
            required
            value={form.lastName}
            onChange={handleChange("lastName")}
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-700 placeholder-slate-500/80 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          />
        </div>

        {/* Email */}
        <div className="space-y-2">
          <label className="text-sm font-semibold text-slate-700" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            type="email"
            placeholder="student@email.com"
            required
            autoComplete="email"
            value={form.email}
            onChange={handleChange("email")}
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-700 placeholder-slate-500/80 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          />
        </div>

        {/* Password */}
        <div className="space-y-2">
          <label className="text-sm font-semibold text-slate-700" htmlFor="password">
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="At least 6 characters"
              required
              minLength={6}
              autoComplete="new-password"
              value={form.password}
              onChange={handleChange("password")}
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 pr-12 text-sm text-slate-700 placeholder-slate-500/80 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute inset-y-0 right-3 inline-flex items-center text-slate-500 transition-colors hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md"
              aria-label={showPassword ? "Hide password" : "Show password"}
              title={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>

        {/* Role */}
        <div className="space-y-2">
          <label className="text-sm font-semibold text-slate-700" htmlFor="role">
            Role
          </label>
          <select
            id="role"
            value={form.role}
            onChange={handleChange("role")}
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <option value="student">student</option>
            <option value="admin">admin</option>
          </select>
        </div>

        {/* Access Start */}
        <div className="space-y-2">
          <label className="text-sm font-semibold text-slate-700" htmlFor="startAt">
            Access start
          </label>
          <input
            id="startAt"
            type="date"
            required
            value={form.accessStart}
            onChange={handleChange("accessStart")}
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          />
        </div>

        {/* Access End */}
        <div className="space-y-2">
          <label className="text-sm font-semibold text-slate-700" htmlFor="expiresAt">
            Access end
          </label>
          <input
            id="expiresAt"
            type="date"
            required
            value={form.accessEnd}
            onChange={handleChange("accessEnd")}
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          />
        </div>

        {/* Status */}
        <div className="space-y-2">
          <label className="text-sm font-semibold text-slate-700" htmlFor="status">
            Status
          </label>
          <select
            id="status"
            value={form.status}
            onChange={handleChange("status")}
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <option value="active">active</option>
            <option value="paused">paused</option>
            <option value="expired">expired</option>
          </select>
        </div>

        {/* Submit Button */}
        <div className="flex items-end">
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-100 transition-all hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-70 h-[42px] focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            <UserPlus size={16} />
            {isSubmitting ? "Creating account..." : "Create account"}
          </button>
        </div>
      </div>

      {submitError ? <p className="text-sm font-medium text-red-600">{submitError}</p> : null}
      {successMessage ? <p className="text-sm font-medium text-emerald-700">{successMessage}</p> : null}
    </form>
  );
}
