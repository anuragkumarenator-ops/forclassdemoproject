import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { getStaffProfile, setStaffProfile, type StaffProfile } from "./supabase";

const LOCAL_SESSION_KEY = "glcharge-classifier.local-session";

function roleFromSession(session: Session | null) {
  return session?.user.user_metadata?.staff_role;
}

function canUseLocalStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function readLocalSession(): Session | null {
  if (!canUseLocalStorage()) return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function createLocalSession(email: string, role: StaffProfile["role"]): Session {
  const normalizedEmail = email.trim().toLowerCase();
  const session = {
    access_token: `local-${Date.now()}`,
    refresh_token: "local",
    expires_in: 60 * 60 * 24 * 365,
    token_type: "bearer",
    user: {
      id: `local-${normalizedEmail}`,
      aud: "authenticated",
      role: "authenticated",
      email: normalizedEmail,
      email_confirmed_at: new Date().toISOString(),
      phone: "",
      app_metadata: {},
      user_metadata: { staff_role: role },
      identities: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  } as unknown as Session;

  if (canUseLocalStorage()) {
    window.localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(session));
    setStaffProfile(session.user.id, { role, branch: "Mumbai Main" });
  }

  window.dispatchEvent(new Event("glcharge-local-auth"));
  return session;
}

export function clearLocalSession() {
  if (canUseLocalStorage()) {
    window.localStorage.removeItem(LOCAL_SESSION_KEY);
  }
  window.dispatchEvent(new Event("glcharge-local-auth"));
}

type AuthCtx = {
  session: Session | null;
  user: User | null;
  staffProfile: StaffProfile;
  updateStaffProfile: (profile: StaffProfile) => void;
  loading: boolean;
};

const Ctx = createContext<AuthCtx>({
  session: null,
  user: null,
  staffProfile: { role: "maker", branch: "Mumbai Main" },
  updateStaffProfile: () => {},
  loading: true,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [staffProfile, setProfile] = useState<StaffProfile>({ role: "maker", branch: "Mumbai Main" });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    function applySession(s: Session | null) {
      const nextSession = s ?? readLocalSession();
      setSession(nextSession);
      setProfile(getStaffProfile(nextSession?.user.id, roleFromSession(nextSession)));
      setLoading(false);
    }

    const handleLocalAuth = () => applySession(null);
    applySession(null);
    window.addEventListener("glcharge-local-auth", handleLocalAuth);
    return () => {
      window.removeEventListener("glcharge-local-auth", handleLocalAuth);
    };
  }, []);

  function updateStaffProfile(profile: StaffProfile) {
    const nextProfile = { ...profile, role: staffProfile.role };
    setProfile(nextProfile);
    if (session?.user.id) {
      setStaffProfile(session.user.id, nextProfile);
    }
  }

  return (
    <Ctx.Provider value={{ session, user: session?.user ?? null, staffProfile, updateStaffProfile, loading }}>
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);
