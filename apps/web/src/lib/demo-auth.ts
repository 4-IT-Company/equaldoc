import type { CourseRole, UserProfile, WorkspaceMode } from "@/types/database";

export interface DemoAccount {
  id: string;
  fullName: string;
  shortName: string;
  email: string;
  password: string;
  role: CourseRole;
  roleLabel: string;
  roleBadge: string;
  roleDescription: string;
  workspaceMode: WorkspaceMode;
}

export interface DemoSession {
  user: UserProfile;
  role: CourseRole;
  roleLabel: string;
  workspaceMode: WorkspaceMode;
  isSimulated: boolean;
  isDemoAccount?: boolean;
  signedInAt: string;
}

export const DEMO_SESSION_STORAGE_KEY = "equadoc_demo_session";
export const DEMO_ROLE_COOKIE_NAME = "equadoc_demo_role";
const DEMO_SESSION_EVENT = "equadoc-demo-session-change";

export function subscribeDemoSession(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(DEMO_SESSION_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(DEMO_SESSION_EVENT, handler);
  };
}

export function getDemoSessionSnapshot(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(DEMO_SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Four structured dummy accounts synced with SSOT Section 1.2 & Section 5.
 * Privacy rule (UU PDP No. 27/2022 / ADR-005): zero disability/medical fields stored.
 */
export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  {
    id: "demo-user-assistant",
    fullName: "Evan Christian Nainggolan",
    shortName: "Evan C.",
    email: "evan.ta@equaldoc.example",
    password: "Equadoc2026!",
    role: "assistant",
    roleLabel: "Teaching Assistant",
    roleBadge: "TA",
    roleDescription: "Upload slides & verify MathML equations",
    workspaceMode: "classroom_official",
  },
  {
    id: "demo-user-volunteer",
    fullName: "Rayhan Agnan Kusuma",
    shortName: "Rayhan A.",
    email: "rayhan.uld@equaldoc.example",
    password: "Equadoc2026!",
    role: "volunteer",
    roleLabel: "Peer Volunteer",
    roleBadge: "Volunteer",
    roleDescription: "Refine technical alt-text & flagged items",
    workspaceMode: "private_accommodation",
  },
  {
    id: "demo-user-student",
    fullName: "Rayka Dharma Pranandita",
    shortName: "Rayka D.",
    email: "rayka.student@equaldoc.example",
    password: "Equadoc2026!",
    role: "student",
    roleLabel: "Student Reader",
    roleBadge: "Reader",
    roleDescription: "Read HTML5 + MathML & flag unclear blocks",
    workspaceMode: "classroom_official",
  },
  {
    id: "demo-user-lecturer",
    fullName: "Naufal Ardhana",
    shortName: "Naufal A.",
    email: "naufal.lecturer@equaldoc.example",
    password: "Equadoc2026!",
    role: "lecturer",
    roleLabel: "Course Lecturer",
    roleBadge: "Lecturer",
    roleDescription: "Manage course access & approve publication",
    workspaceMode: "classroom_official",
  },
] as const;

export function getDemoAccountByRole(role: CourseRole): DemoAccount {
  return (
    DEMO_ACCOUNTS.find((account) => account.role === role) ?? DEMO_ACCOUNTS[0]
  );
}

export function buildSessionFromAccount(account: DemoAccount): DemoSession {
  const now = new Date().toISOString();
  return {
    user: {
      id: account.id,
      email: account.email,
      full_name: account.fullName,
      created_at: now,
    },
    role: account.role,
    roleLabel: account.roleLabel,
    workspaceMode: account.workspaceMode,
    isSimulated: true,
    isDemoAccount: true,
    signedInAt: now,
  };
}

export function saveDemoSession(session: DemoSession): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      DEMO_SESSION_STORAGE_KEY,
      JSON.stringify(session)
    );
    document.cookie = `${DEMO_ROLE_COOKIE_NAME}=${encodeURIComponent(session.role)}; path=/; max-age=86400; SameSite=Lax`;
    window.dispatchEvent(new Event(DEMO_SESSION_EVENT));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

export function getDemoSession(): DemoSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DEMO_SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as DemoSession;
  } catch {
    return null;
  }
}

export function clearDemoSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DEMO_SESSION_STORAGE_KEY);
    document.cookie = `${DEMO_ROLE_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
  } catch {
    // Ignore storage errors
  }
}

/**
 * Authenticates against the 4 seeded demo accounts, or falls back to a
 * Teaching Assistant demo session for any valid institutional email in demo mode.
 */
export function signInWithDemoCredentials(email: string): DemoSession {
  const normalized = email.trim().toLowerCase();
  const matched = DEMO_ACCOUNTS.find(
    (account) => account.email.toLowerCase() === normalized
  );

  if (matched) {
    const session = buildSessionFromAccount(matched);
    saveDemoSession(session);
    return session;
  }

  const now = new Date().toISOString();
  const fallbackName =
    normalized
      .split("@")[0]
      ?.replace(/[._-]+/g, " ")
      .replace(/\b\w/g, (ch) => ch.toUpperCase()) || "Campus Reviewer";

  const customSession: DemoSession = {
    user: {
      id: `demo-custom-${Date.now()}`,
      email: normalized,
      full_name: fallbackName,
      created_at: now,
    },
    role: "assistant",
    roleLabel: "Teaching Assistant",
    workspaceMode: "classroom_official",
    isSimulated: true,
    signedInAt: now,
  };

  saveDemoSession(customSession);
  return customSession;
}

export function registerDemoAccount(input: {
  fullName: string;
  email: string;
  role: CourseRole;
}): DemoSession {
  const template = getDemoAccountByRole(input.role);
  const now = new Date().toISOString();

  const session: DemoSession = {
    user: {
      id: `demo-reg-${Date.now()}`,
      email: input.email.trim().toLowerCase(),
      full_name: input.fullName.trim(),
      created_at: now,
    },
    role: input.role,
    roleLabel: template.roleLabel,
    workspaceMode:
      input.role === "volunteer"
        ? "private_accommodation"
        : "classroom_official",
    isSimulated: true,
    isDemoAccount: false,
    signedInAt: now,
  };

  saveDemoSession(session);
  return session;
}

/**
 * Synchronizes client session state from the authoritative Supabase SSR
 * session (`GET /api/auth/session`). Returns null if signed out on server.
 */
export async function syncAuthSessionFromServer(): Promise<DemoSession | null> {
  if (typeof window === "undefined") return null;
  try {
    const res = await fetch("/api/auth/session", { cache: "no-store" });
    if (!res.ok) return getDemoSession();
    const data = (await res.json()) as {
      authenticated?: boolean;
      supabaseConfigured?: boolean;
      session?: DemoSession | null;
    };
    if (!data.supabaseConfigured) {
      return getDemoSession();
    }
    if (data.authenticated && data.session) {
      saveDemoSession(data.session);
      return data.session;
    }
    clearDemoSession();
    return null;
  } catch {
    return getDemoSession();
  }
}

/**
 * Signs into a real Supabase Auth demo persona via `POST /api/auth/demo-login`
 * so even 1-click role switches hold real Supabase JWT cookies & `auth.uid()`.
 */
export async function signInWithSupabaseDemoPersona(
  role: CourseRole
): Promise<{ session: DemoSession; mode: string }> {
  const res = await fetch("/api/auth/demo-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
  });
  const payload = (await res.json()) as {
    ok?: boolean;
    mode?: string;
    session?: DemoSession;
    error?: string;
  };
  if (!res.ok || !payload.session) {
    throw new Error(payload.error || "Failed to switch Supabase demo role.");
  }
  saveDemoSession(payload.session);
  return { session: payload.session, mode: payload.mode ?? "supabase_auth" };
}

/**
 * Destroys Supabase SSR session cookies and clears local session storage.
 */
export async function signOutCompletely(): Promise<void> {
  clearDemoSession();
  if (typeof window === "undefined") return;
  try {
    await fetch("/api/auth/signout", { method: "POST" });
  } catch {
    // Best-effort cookie cleanup
  }
}
