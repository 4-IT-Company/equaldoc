"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  EyeOff,
  GraduationCap,
  HeartHandshake,
  Lock,
  Mail,
  User,
} from "lucide-react";
import { LogoPlaceholder } from "@/components/brand/LogoPlaceholder";
import {
  useWorkspaceEntrance,
  useWorkspaceReducedMotion,
} from "@/components/ui/workspace-motion";
import {
  DEMO_ACCOUNTS,
  buildSessionFromAccount,
  getDemoAccountByRole,
  registerDemoAccount,
  saveDemoSession,
  signInWithDemoCredentials,
  signInWithSupabaseDemoPersona,
  type DemoAccount,
  type DemoSession,
} from "@/lib/demo-auth";
import { clearClientWorkspaceCache } from "@/lib/demo-store";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import type { CourseRole } from "@/types/database";

type AuthMode = "signin" | "register";

interface FormErrors {
  fullName?: string;
  email?: string;
  password?: string;
}

const ROLE_ICON: Record<CourseRole, typeof ClipboardCheck> = {
  assistant: ClipboardCheck,
  volunteer: HeartHandshake,
  student: BookOpen,
  lecturer: GraduationCap,
};

export function AuthFormCard() {
  const router = useRouter();

  const [mode, setMode] = useState<AuthMode>("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedRole, setSelectedRole] = useState<CourseRole>("assistant");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [authError, setAuthError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const formScopeRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const fullNameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const shouldReduceMotion = useWorkspaceReducedMotion();

  useWorkspaceEntrance(formScopeRef);

  const getSafeRedirectTarget = (): string => {
    if (typeof window === "undefined") return ROUTES.courses;
    const nextParam = new URLSearchParams(window.location.search).get("next");
    if (
      nextParam &&
      nextParam.startsWith("/") &&
      !nextParam.startsWith("//") &&
      !nextParam.startsWith("/login")
    ) {
      return nextParam;
    }
    return ROUTES.courses;
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrors({});
    setAuthError(null);
    setStatusMessage(null);
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatusMessage(null);
    setAuthError(null);

    const nextErrors: FormErrors = {};

    if (mode === "register" && fullName.trim().length < 2) {
      nextErrors.fullName = "Enter full name (2+ chars).";
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = "Enter a valid campus email.";
    }

    if (password.length < 8) {
      nextErrors.password = "Password requires 8+ characters.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      if (nextErrors.fullName) {
        fullNameInputRef.current?.focus();
      } else if (nextErrors.email) {
        emailInputRef.current?.focus();
      } else if (nextErrors.password) {
        passwordInputRef.current?.focus();
      }
      return;
    }

    setErrors({});
    setIsSubmitting(true);
    const redirectTo = getSafeRedirectTarget();

    if (isSupabaseConfigured()) {
      try {
        const supabase = createSupabaseBrowserClient();

        if (mode === "register") {
          const { data, error } = await supabase.auth.signUp({
            email: trimmedEmail.toLowerCase(),
            password,
            options: {
              data: {
                full_name: fullName.trim(),
                role: selectedRole,
              },
            },
          });

          if (error || !data.user) {
            setAuthError(
              error?.message || "Could not create account in Supabase Auth."
            );
            setIsSubmitting(false);
            return;
          }

          if (!data.session) {
            setAuthError(
              "Account created, please confirm your email before signing in."
            );
            setIsSubmitting(false);
            return;
          }

          const template = getDemoAccountByRole(selectedRole);
          const sessionRes = await fetch("/api/auth/session", {
            cache: "no-store",
          });
          const sessionData = (await sessionRes.json().catch(() => ({}))) as {
            session?: DemoSession;
          };
          const nextSession: DemoSession = sessionData.session ?? {
            user: {
              id: data.user.id,
              email: data.user.email ?? trimmedEmail.toLowerCase(),
              full_name: fullName.trim(),
              created_at: data.user.created_at || new Date().toISOString(),
            },
            role: selectedRole,
            roleLabel: template.roleLabel,
            workspaceMode:
              selectedRole === "volunteer"
                ? "private_accommodation"
                : "classroom_official",
            isSimulated: false,
            isDemoAccount: false,
            signedInAt: new Date().toISOString(),
          };
          clearClientWorkspaceCache();
          saveDemoSession(nextSession);
          setStatusMessage(
            `Account created in Supabase as ${template.roleLabel}. Opening workspace...`
          );
          router.push(redirectTo);
          router.refresh();
          return;
        }

        const { data, error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail.toLowerCase(),
          password,
        });

        if (error || !data.user) {
          setAuthError(
            error?.message || "Invalid campus email or password."
          );
          setIsSubmitting(false);
          return;
        }

        const sessionRes = await fetch("/api/auth/session", {
          cache: "no-store",
        });
        const sessionData = (await sessionRes.json().catch(() => ({}))) as {
          session?: DemoSession;
        };

        clearClientWorkspaceCache();
        if (sessionData.session) {
          saveDemoSession(sessionData.session);
          setStatusMessage(
            `Signed in as ${sessionData.session.user.full_name} (${sessionData.session.roleLabel}). Opening workspace...`
          );
        }

        router.push(redirectTo);
        router.refresh();
        return;
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : "Authentication failed."
        );
        setIsSubmitting(false);
        return;
      }
    }

    if (mode === "register") {
      const session = registerDemoAccount({
        fullName,
        email: trimmedEmail,
        role: selectedRole,
      });
      setStatusMessage(
        `Account created as ${session.roleLabel}. Opening workspace...`
      );
    } else {
      const session = signInWithDemoCredentials(trimmedEmail);
      setStatusMessage(
        `Signed in as ${session.user.full_name} (${session.roleLabel}). Opening workspace...`
      );
    }

    router.push(redirectTo);
  };

  const handleDemoAutoLogin = async (account: DemoAccount) => {
    setMode("signin");
    setErrors({});
    setAuthError(null);
    setEmail(account.email);
    setPassword(account.password);
    setIsSubmitting(true);

    const redirectTo = getSafeRedirectTarget();

    if (isSupabaseConfigured()) {
      try {
        clearClientWorkspaceCache();
        await signInWithSupabaseDemoPersona(account.role);
        setStatusMessage(
          `Signed in via Supabase as ${account.fullName} (${account.roleLabel}). Redirecting...`
        );
        router.push(redirectTo);
        router.refresh();
        return;
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : "Demo login failed."
        );
        setIsSubmitting(false);
        return;
      }
    }

    const session = buildSessionFromAccount(account);
    saveDemoSession(session);
    setStatusMessage(
      `Auto-signed in as ${account.fullName} (${account.roleLabel}). Redirecting...`
    );

    window.setTimeout(() => {
      router.push(redirectTo);
    }, 240);
  };

  const handleForgotPassword = () => {
    setAuthError(null);
    setStatusMessage(
      "Use any registered Supabase account or click one of the 1-click campus personas below."
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={formScopeRef}
        data-eq-stage
        className="flex h-full w-full items-center justify-center rounded-[22px] bg-white px-5 py-4 shadow-[0_8px_30px_-12px_rgba(22,24,26,0.06)] lg:bg-transparent lg:px-6 lg:py-2 lg:shadow-none"
      >
        <div className="w-full max-w-[26.5rem]">
          {/* Brand Lockup (Top Center — Mirrors Reference) */}
          <div data-eq-enter className="flex justify-center">
          <Link
            href={ROUTES.home}
            className="inline-flex items-center gap-2 rounded-full px-2 py-0.5 transition-opacity hover:opacity-85"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#0B5D6B]/15 bg-white shadow-[0_6px_16px_-4px_rgba(11,93,107,0.18)]">
              <LogoPlaceholder size={22} />
            </span>
            <span className="text-[1.25rem] font-bold tracking-[-0.03em] text-[#16181A]">
              EqualDoc
            </span>
          </Link>
        </div>

        {/* Heading & Subtitle */}
        <div
          data-eq-enter
          className={cn("text-center", mode === "signin" ? "mt-4" : "mt-2.5")}
        >
          <h1
            ref={headingRef}
            id="main-content"
            tabIndex={-1}
            className="text-balance text-[1.5rem] font-bold leading-[1.18] tracking-[-0.03em] text-[#16181A] focus:outline-none focus-visible:outline-[3px]"
          >
            {mode === "signin" ? "Welcome" : "Create Account"}
          </h1>
          <p className="mt-1 text-[0.8125rem] font-medium text-[#5C646D]">
            {mode === "signin"
              ? "Sign in to continue to your classroom workspace"
              : "Join your campus courseware remediation team"}
          </p>
        </div>

        {/* Polite Live Status Region */}
        {statusMessage && (
          <div
            role="status"
            aria-live="polite"
            className="mt-2.5 flex items-center gap-2 rounded-[9px] border border-[#0F9D76]/40 bg-[#ECFDF5] px-3 py-1.5 text-[0.75rem] font-medium text-[#16181A]"
          >
            <CheckCircle2
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-[#0F9D76]"
            />
            <span className="truncate">{statusMessage}</span>
          </div>
        )}

        {/* Auth Error Region */}
        {authError && (
          <div
            role="alert"
            className="mt-2.5 flex items-center gap-2 rounded-[9px] border border-[#DC2626]/40 bg-[#FEF2F2] px-3 py-2 text-[0.75rem] font-medium text-[#991B1B]"
          >
            <AlertCircle
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-[#DC2626]"
            />
            <span>{authError}</span>
          </div>
        )}

        {/* Primary Auth Form */}
        <form
          data-eq-enter
          method="POST"
          action={ROUTES.courses}
          noValidate
          onSubmit={handleSubmit}
          aria-labelledby="main-content"
          className={cn(mode === "signin" ? "mt-4 space-y-3.5" : "mt-3 space-y-2.5")}
        >
          {/* Full Name & Email (2 columns in Register mode so height stays 100% within viewport) */}
          <div
            className={cn(
              "grid gap-2.5",
              mode === "register" ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
            )}
          >
            <AnimatePresence initial={false}>
              {mode === "register" && (
                <motion.div
                  key="auth-fullname-field"
                  initial={
                    shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -6 }
                  }
                  animate={{ opacity: 1, y: 0 }}
                  exit={
                    shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }
                  }
                  transition={{ duration: shouldReduceMotion ? 0.05 : 0.2 }}
                >
                <label
                  htmlFor="auth-fullname"
                  className="mb-1 block text-[0.75rem] font-semibold text-[#16181A]"
                >
                  Full Name{" "}
                  <span aria-hidden="true" className="text-[#DC2626]">
                    *
                  </span>
                </label>
                <div className="relative">
                  <User
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5C646D]"
                  />
                  <input
                    ref={fullNameInputRef}
                    id="auth-fullname"
                    name="full_name"
                    type="text"
                    autoComplete="name"
                    enterKeyHint="next"
                    required
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (errors.fullName) {
                        setErrors((prev) => ({ ...prev, fullName: undefined }));
                      }
                    }}
                    aria-invalid={errors.fullName ? "true" : undefined}
                    aria-describedby={
                      errors.fullName ? "auth-fullname-error" : undefined
                    }
                    placeholder="Full name"
                    className={cn(
                      "min-h-[2.75rem] w-full rounded-[9px] border bg-white py-2 pr-3 pl-9 text-[1rem] text-[#16181A] placeholder:text-[#767D86] transition-colors focus:border-[#0B5D6B]",
                      errors.fullName ? "border-[#DC2626]" : "border-[#8A8882]"
                    )}
                  />
                </div>
                {errors.fullName && (
                  <p
                    id="auth-fullname-error"
                    role="alert"
                    className="mt-1 flex items-center gap-1 text-[0.75rem] font-medium text-[#DC2626]"
                  >
                    <AlertCircle
                      aria-hidden="true"
                      className="h-3 w-3 shrink-0"
                    />
                    <span>{errors.fullName}</span>
                  </p>
                )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Email */}
            <div>
              <label
                htmlFor="auth-email"
                className="mb-1 block text-[0.75rem] font-semibold text-[#16181A]"
              >
                Email{" "}
                <span aria-hidden="true" className="text-[#DC2626]">
                  *
                </span>
              </label>
              <div className="relative">
                <Mail
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5C646D]"
                />
                <input
                  ref={emailInputRef}
                  id="auth-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) {
                      setErrors((prev) => ({ ...prev, email: undefined }));
                    }
                  }}
                  aria-invalid={errors.email ? "true" : undefined}
                  aria-describedby={
                    errors.email ? "auth-email-error" : undefined
                  }
                  placeholder="Enter campus email"
                  className={cn(
                    "min-h-[2.75rem] w-full rounded-[9px] border bg-white py-2 pr-3 pl-9 text-[1rem] text-[#16181A] placeholder:text-[#767D86] transition-colors focus:border-[#0B5D6B]",
                    errors.email ? "border-[#DC2626]" : "border-[#8A8882]"
                  )}
                />
              </div>
              {errors.email && (
                <p
                  id="auth-email-error"
                  role="alert"
                  className="mt-1 flex items-center gap-1 text-[0.75rem] font-medium text-[#DC2626]"
                >
                  <AlertCircle
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0"
                  />
                  <span>{errors.email}</span>
                </p>
              )}
            </div>
          </div>

          {/* Classroom Role Selector (Register mode only — Native Radio Group inside Fieldset/Legend) */}
          <AnimatePresence initial={false}>
            {mode === "register" && (
              <motion.fieldset
                key="auth-role-fieldset"
                initial={
                  shouldReduceMotion
                    ? { opacity: 1 }
                    : { opacity: 0, height: 0 }
                }
                animate={{ opacity: 1, height: "auto" }}
                exit={
                  shouldReduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, height: 0 }
                }
                transition={{
                  duration: shouldReduceMotion ? 0.05 : 0.22,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="overflow-hidden"
              >
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <legend className="text-[0.75rem] font-semibold text-[#16181A]">
                  Classroom Role{" "}
                  <span aria-hidden="true" className="text-[#DC2626]">
                    *
                  </span>
                </legend>
                <span className="font-mono text-[0.6875rem] text-[#5C646D]">
                  Privacy-first: zero medical data
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((account) => {
                  const Icon = ROLE_ICON[account.role];
                  const isChecked = selectedRole === account.role;
                  const radioId = `role-${account.role}`;
                  return (
                    <div key={account.role} className="relative">
                      <input
                        id={radioId}
                        type="radio"
                        name="role"
                        value={account.role}
                        checked={isChecked}
                        onChange={() => setSelectedRole(account.role)}
                        className="peer sr-only"
                      />
                      <label
                        htmlFor={radioId}
                        className={cn(
                          "flex min-h-[2.875rem] cursor-pointer flex-col justify-center rounded-[9px] border px-2.5 py-1.5 text-left transition-colors peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0B5D6B]",
                          isChecked
                            ? "border-[#0B5D6B] bg-[#E6F2F4]/60 text-[#16181A]"
                            : "border-[#C6C3BA] bg-white text-[#16181A] hover:border-[#0B5D6B]/60"
                        )}
                      >
                        <span className="flex items-center gap-1.5 text-[0.75rem] font-semibold">
                          <Icon
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0 text-[#0B5D6B]"
                          />
                          <span className="truncate">{account.roleLabel}</span>
                        </span>
                        <span className="truncate text-[0.6875rem] leading-[1.25] text-[#5C646D]">
                          {account.roleDescription}
                        </span>
                      </label>
                    </div>
                  );
                })}
              </div>
              </motion.fieldset>
            )}
          </AnimatePresence>

          {/* Password */}
          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <label
                htmlFor="auth-password"
                className="text-[0.75rem] font-semibold text-[#16181A]"
              >
                Password{" "}
                <span aria-hidden="true" className="text-[#DC2626]">
                  *
                </span>
              </label>
              {mode === "register" ? (
                <span
                  id="auth-password-hint"
                  className="text-[0.6875rem] text-[#5C646D]"
                >
                  Min. 8 characters
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="inline-flex min-h-6 cursor-pointer items-center rounded px-1 text-[0.75rem] font-medium text-[#5C646D] underline-offset-4 hover:text-[#0B5D6B] hover:underline"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="relative">
              <Lock
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5C646D]"
              />
              <input
                ref={passwordInputRef}
                id="auth-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete={
                  mode === "signin" ? "current-password" : "new-password"
                }
                enterKeyHint="done"
                minLength={8}
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) {
                    setErrors((prev) => ({ ...prev, password: undefined }));
                  }
                }}
                aria-invalid={errors.password ? "true" : undefined}
                aria-describedby={
                  errors.password
                    ? "auth-password-error"
                    : mode === "register"
                      ? "auth-password-hint"
                      : undefined
                }
                placeholder="••••••••••••"
                className={cn(
                  "min-h-[2.75rem] w-full rounded-[9px] border bg-white py-2 pr-11 pl-9 text-[1rem] text-[#16181A] placeholder:text-[#767D86] transition-colors focus:border-[#0B5D6B]",
                  errors.password ? "border-[#DC2626]" : "border-[#8A8882]"
                )}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-pressed={showPassword}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute top-1/2 right-1 flex min-h-[2.25rem] min-w-[2.25rem] -translate-y-1/2 cursor-pointer items-center justify-center rounded-[7px] text-[#5C646D] transition-colors hover:bg-[#F7F5F0] hover:text-[#16181A]"
              >
                {showPassword ? (
                  <EyeOff aria-hidden="true" className="h-4 w-4" />
                ) : (
                  <Eye aria-hidden="true" className="h-4 w-4" />
                )}
              </button>
            </div>

            {errors.password && (
              <p
                id="auth-password-error"
                role="alert"
                className="mt-1 flex items-center gap-1 text-[0.75rem] font-medium text-[#DC2626]"
              >
                <AlertCircle aria-hidden="true" className="h-3 w-3 shrink-0" />
                <span>{errors.password}</span>
              </p>
            )}
          </div>

          {/* Primary Submit Button */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex min-h-[2.75rem] w-full cursor-pointer items-center justify-center rounded-[10px] bg-[#0B5D6B] px-5 py-2.5 text-[0.875rem] font-semibold text-white shadow-[0_10px_22px_-4px_rgba(11,93,107,0.34)] transition-colors hover:bg-[#084853] disabled:cursor-wait disabled:opacity-75"
          >
            {isSubmitting
              ? "Opening workspace..."
              : mode === "signin"
                ? "Sign in"
                : "Create account"}
          </button>
        </form>

        {/* Mode Switcher Row (Mirrors Reference "Don't have an account? Create Account") */}
        <p
          className={cn(
            "text-center text-[0.8125rem] text-[#5C646D]",
            mode === "signin" ? "mt-3.5" : "mt-2.5"
          )}
        >
          {mode === "signin" ? (
            <>
              Don&apos;t have an account?{" "}
              <button
                type="button"
                onClick={() => switchMode("register")}
                className="cursor-pointer font-semibold text-[#16181A] underline underline-offset-4 hover:text-[#0B5D6B]"
              >
                Create Account
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button
                type="button"
                onClick={() => switchMode("signin")}
                className="cursor-pointer font-semibold text-[#16181A] underline underline-offset-4 hover:text-[#0B5D6B]"
              >
                Sign in
              </button>
            </>
          )}
        </p>

        {/* Divider + 1-Click Auto-Login Demo Personas */}
        <div
          data-eq-enter
          className={cn(mode === "signin" ? "mt-4" : "mt-2.5")}
        >
          <div className="relative flex items-center justify-center">
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-1/2 border-t border-[#E4E2DC]"
            />
            <span className="relative bg-white px-2.5 text-[0.6875rem] font-medium text-[#5C646D] lg:bg-[#F7F5F0]">
              or instant demo sign in as
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((account) => {
              const Icon = ROLE_ICON[account.role];
              return (
                <button
                  key={account.id}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleDemoAutoLogin(account)}
                  className="flex min-h-[2.75rem] cursor-pointer items-center gap-2 rounded-[9px] border border-[#D4D1C9] bg-white px-2.5 py-1.5 text-left transition-colors hover:border-[#0B5D6B] hover:bg-[#E6F2F4]/40 disabled:cursor-wait disabled:opacity-65"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-[#E6F2F4] text-[#0B5D6B]">
                    <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate text-[0.75rem] font-semibold text-[#16181A]">
                      {account.roleLabel}
                    </span>
                    <span className="block truncate font-mono text-[0.6875rem] text-[#5C646D]">
                      {account.shortName} &bull; {account.roleBadge}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <p className="mt-2 text-center font-mono text-[0.6875rem] text-[#5C646D]">
            Instant 1-click role login for demo walkthroughs
          </p>
        </div>
        </div>
      </div>
    </MotionConfig>
  );
}
