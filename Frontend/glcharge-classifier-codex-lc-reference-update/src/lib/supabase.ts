import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || "https://your-project.supabase.co";
const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  "your-supabase-anon-key";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: typeof window !== "undefined",
    autoRefreshToken: true,
    storage: typeof window !== "undefined" ? window.localStorage : undefined,
  },
});

export const WEBHOOK_URL = "/api/gl-classifier";

export type GLCharge = {
  id: string;
  created_at: string;
  user_id: string;
  charge_type: string;
  amount: number;
  description: string;
  branch: string;
  gl_head_code: string;
  gl_head_name: string;
  cost_centre: string;
  gst_applicable: string;
  gst_rate: string;
  gst_amount: number;
  confidence: string;
  reasoning: string;
  status: string;
  month_year: string;
  lc_reference?: string | null;
  applicant_name?: string | null;
  maker_email?: string | null;
  checker_email?: string | null;
  authorised_at?: string | null;
};

const LOCAL_CHARGES_KEY = "glcharge-classifier.local-charges";
const STAFF_PROFILE_KEY = "glcharge-classifier.staff-profiles";

export type StaffRole = "maker" | "checker" | "viewer";

export type StaffProfile = {
  role: StaffRole;
  branch: string;
};

export function normalizeStaffRole(value?: unknown): StaffRole {
  if (value === "maker" || value === "checker") return value;
  return "viewer";
}

function canUseLocalStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function makeLocalId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function getLocalCharges(userId?: string): GLCharge[] {
  if (!canUseLocalStorage()) return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_CHARGES_KEY);
    const rows = raw ? (JSON.parse(raw) as GLCharge[]) : [];
    return userId ? rows.filter((row) => row.user_id === userId) : rows;
  } catch {
    return [];
  }
}

export function getBranchLocalCharges(branch?: string): GLCharge[] {
  const rows = getLocalCharges();
  return branch ? rows.filter((row) => row.branch === branch) : rows;
}

export function saveLocalCharge(charge: Omit<GLCharge, "id" | "created_at">): GLCharge {
  const row: GLCharge = {
    ...charge,
    id: makeLocalId(),
    created_at: new Date().toISOString(),
  };
  const rows = getLocalCharges();
  window.localStorage.setItem(LOCAL_CHARGES_KEY, JSON.stringify([row, ...rows]));
  return row;
}

export function updateLocalCharge(id: string, patch: Partial<GLCharge>): GLCharge | null {
  if (!canUseLocalStorage()) return null;
  const rows = getLocalCharges();
  let updated: GLCharge | null = null;
  const nextRows = rows.map((row) => {
    if (row.id !== id) return row;
    updated = { ...row, ...patch };
    return updated;
  });
  window.localStorage.setItem(LOCAL_CHARGES_KEY, JSON.stringify(nextRows));
  return updated;
}

export function deleteLocalCharge(id: string): boolean {
  if (!canUseLocalStorage()) return false;
  const rows = getLocalCharges();
  const nextRows = rows.filter((row) => row.id !== id);
  window.localStorage.setItem(LOCAL_CHARGES_KEY, JSON.stringify(nextRows));
  return nextRows.length !== rows.length;
}

export function getStaffProfile(userId?: string | null, roleHint?: unknown): StaffProfile {
  if (!canUseLocalStorage() || !userId) {
    return { role: normalizeStaffRole(roleHint), branch: BRANCHES[0] };
  }
  try {
    const raw = window.localStorage.getItem(STAFF_PROFILE_KEY);
    const profiles = raw ? (JSON.parse(raw) as Record<string, StaffProfile>) : {};
    const stored = profiles[userId];
    return {
      role: normalizeStaffRole(roleHint ?? stored?.role),
      branch: stored?.branch ?? BRANCHES[0],
    };
  } catch {
    return { role: normalizeStaffRole(roleHint), branch: BRANCHES[0] };
  }
}

export function setStaffProfile(userId: string, profile: StaffProfile): StaffProfile {
  if (!canUseLocalStorage()) return profile;
  const raw = window.localStorage.getItem(STAFF_PROFILE_KEY);
  const profiles = raw ? (JSON.parse(raw) as Record<string, StaffProfile>) : {};
  const nextProfiles = { ...profiles, [userId]: profile };
  window.localStorage.setItem(STAFF_PROFILE_KEY, JSON.stringify(nextProfiles));
  return profile;
}

export const CHARGE_TYPES = [
  "LC Issuance Commission",
  "LC Amendment Fee",
  "LC Negotiation Charges",
  "SWIFT Charges",
  "Usance Interest",
  "Confirmation Charges",
  "Discrepancy Fee",
  "Document Handling Charges",
  "Reimbursement Charges",
  "Other",
];

export const BRANCHES = [
  "Mumbai Main",
  "Delhi Connaught Place",
  "Chennai Anna Salai",
  "Kolkata BBD Bagh",
  "Bangalore MG Road",
  "Hyderabad Banjara Hills",
  "Ahmedabad CG Road",
  "Pune FC Road",
  "Other",
];

export function formatINR(n: number): string {
  if (n === null || n === undefined || isNaN(n)) return "₹0";
  return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

export function currentMonthYear(d = new Date()): string {
  return d.toLocaleString("en-US", { month: "long", year: "numeric" });
}

export function isAuthorisedStatus(status?: string | null): boolean {
  const value = (status || "").toLowerCase();
  return value === "authorised" || value === "authorized" || value === "confirmed";
}
