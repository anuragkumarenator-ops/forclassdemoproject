import { StrictMode, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { supabase } from "./lib/supabase";
import "./styles.css";

type Role = "maker" | "checker";
type View = "dashboard" | "new" | "register" | "report";
type Status = "pending" | "authorised";

type User = {
  email: string;
  role: Role;
  branch: string;
};

type Mapping = {
  gl_head_code: string;
  gl_head_name: string;
  cost_centre: string;
  gst_applicable: string;
  gst_rate: string;
  gst_amount: number;
  confidence: string;
  reasoning: string;
};

type Entry = Mapping & {
  id: string;
  created_at: string;
  maker_email: string;
  checker_email?: string;
  authorised_at?: string;
  charge_type: string;
  amount: number;
  description: string;
  branch: string;
  lc_reference: string;
  applicant_name: string;
  status: Status;
  month_year: string;
};

type SyncState = "offline" | "syncing" | "synced";

const SESSION_KEY = "glcharge.v2.session";
const ENTRIES_KEY = "glcharge.v2.entries";

const BRANCHES = [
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

const CHARGE_TYPES = [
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

const EMPTY_FORM = {
  charge_type: "LC Amendment Fee",
  amount: "",
  description: "",
  lc_reference: "",
  applicant_name: "",
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T) {
  localStorage.setItem(key, JSON.stringify(value));
}

function sortEntries(rows: Entry[]) {
  return [...rows].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

function cleanEntry(row: Entry): Entry {
  return {
    ...row,
    lc_reference: row.lc_reference ?? "",
    applicant_name: row.applicant_name ?? "",
    checker_email: row.checker_email ?? undefined,
    authorised_at: row.authorised_at ?? undefined,
  };
}

function formatINR(value: number) {
  return "₹" + Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function gstForAmount(amountValue: string | number) {
  const amount = Number(amountValue || 0);
  const gstRate = amount > 0 ? 18 : 0;
  return {
    gst_applicable: amount > 0 ? "Yes" : "No",
    gst_rate: gstRate ? "18%" : "Nil",
    gst_amount: Number(((amount * gstRate) / 100).toFixed(2)),
  };
}

function normalizeMappingGst(mapping: Mapping, amount: string | number): Mapping {
  return {
    ...mapping,
    ...gstForAmount(amount),
  };
}

function monthYear(date = new Date()) {
  return date.toLocaleString("en-US", { month: "long", year: "numeric" });
}

function makeId() {
  if ("randomUUID" in crypto) return crypto.randomUUID();
  return `entry-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function classify(input: {
  charge_type: string;
  description: string;
  amount: string | number;
  branch: string;
}): Mapping {
  const chargeType = input.charge_type.toLowerCase();
  const description = input.description.toLowerCase();
  const amount = Number(input.amount || 0);
  let mapping = {
    gl_head_code: "GL-6099",
    gl_head_name: "Other Trade Finance Charges",
    confidence: "Medium",
  };

  if (chargeType.includes("swift") || description.includes("swift") || description.includes("mt707")) {
    mapping = { gl_head_code: "GL-6040", gl_head_name: "SWIFT and Message Charges", confidence: "High" };
  } else if (chargeType.includes("amendment") || description.includes("amendment") || description.includes("31d") || description.includes("32b")) {
    mapping = { gl_head_code: "GL-6020", gl_head_name: "LC Amendment Fee", confidence: "High" };
  } else if (chargeType.includes("issuance") || description.includes("issuance")) {
    mapping = { gl_head_code: "GL-6010", gl_head_name: "LC Issuance Commission", confidence: "High" };
  } else if (chargeType.includes("negotiation") || description.includes("negotiation")) {
    mapping = { gl_head_code: "GL-6030", gl_head_name: "LC Negotiation Charges", confidence: "High" };
  } else if (chargeType.includes("usance") || description.includes("interest")) {
    mapping = { gl_head_code: "GL-6050", gl_head_name: "Usance Interest", confidence: "High" };
  } else if (chargeType.includes("confirmation") || description.includes("confirmation")) {
    mapping = { gl_head_code: "GL-6060", gl_head_name: "Confirmation Charges", confidence: "High" };
  } else if (chargeType.includes("discrepancy") || description.includes("discrepancy")) {
    mapping = { gl_head_code: "GL-6070", gl_head_name: "Discrepancy Fee", confidence: "High" };
  } else if (chargeType.includes("document") || description.includes("document")) {
    mapping = { gl_head_code: "GL-6080", gl_head_name: "Document Handling Charges", confidence: "High" };
  } else if (chargeType.includes("reimbursement") || description.includes("reimbursement")) {
    mapping = { gl_head_code: "GL-6085", gl_head_name: "Reimbursement Charges", confidence: "High" };
  }

  return {
    ...mapping,
    cost_centre: input.branch,
    ...gstForAmount(amount),
    reasoning: "Rule-based GL classification was used. Review the suggested GL head before submitting for approval.",
  };
}

function App() {
  const [user, setUser] = useState<User | null>(() => readJson<User | null>(SESSION_KEY, null));
  const [entries, setEntries] = useState<Entry[]>(() => readJson<Entry[]>(ENTRIES_KEY, []));
  const [view, setView] = useState<View>("dashboard");
  const [syncState, setSyncState] = useState<SyncState>("offline");

  function saveEntries(next: Entry[]) {
    const sorted = sortEntries(next);
    setEntries(sorted);
    writeJson(ENTRIES_KEY, sorted);
  }

  function login(nextUser: User) {
    setUser(nextUser);
    writeJson(SESSION_KEY, nextUser);
    setView("dashboard");
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
    setUser(null);
  }

  async function loadCloudEntries() {
    if (!user) return;
    setSyncState("syncing");
    try {
      const { data, error } = await supabase
        .from("gl_charges")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      if (data) {
        saveEntries((data as Entry[]).map(cleanEntry));
        setSyncState("synced");
      }
    } catch (error) {
      console.warn("Supabase sync unavailable, using local data:", error);
      setSyncState("offline");
    }
  }

  useEffect(() => {
    loadCloudEntries();
  }, [user?.email]);

  async function upsertCloudEntry(entry: Entry) {
    try {
      const { error } = await supabase.from("gl_charges").upsert(entry);
      if (error) throw error;
      setSyncState("synced");
      return true;
    } catch (error) {
      console.warn("Supabase upsert failed; local copy retained:", error);
      setSyncState("offline");
      return false;
    }
  }

  async function updateEntry(entry: Entry, patch: Partial<Entry>) {
    const updated = { ...entry, ...patch };
    saveEntries(entries.map((item) => item.id === entry.id ? updated : item));
    try {
      const { error } = await supabase.from("gl_charges").update(patch).eq("id", entry.id);
      if (error) throw error;
      setSyncState("synced");
    } catch (error) {
      console.warn("Supabase update failed; local copy retained:", error);
      setSyncState("offline");
    }
  }

  async function deleteEntry(entry: Entry) {
    if (entry.status === "authorised") return;
    saveEntries(entries.filter((item) => item.id !== entry.id));
    try {
      const { error } = await supabase.from("gl_charges").delete().eq("id", entry.id);
      if (error) throw error;
      setSyncState("synced");
    } catch (error) {
      console.warn("Supabase delete failed; local deletion retained:", error);
      setSyncState("offline");
    }
  }

  if (!user) return <Login onLogin={login} />;

  const branchEntries = entries.filter((entry) => entry.branch === user.branch);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark">▥</span><span>GL Charge Classifier</span></div>
        <div className="top-actions">
          <span>{user.email}</span>
          <select className="branch-select" value={user.branch} onChange={(e) => login({ ...user, branch: e.currentTarget.value })}>
            {BRANCHES.map((branch) => <option key={branch}>{branch}</option>)}
          </select>
          <span className={`sync-pill ${syncState}`}>{syncState}</span>
          <strong className="role-pill">{user.role}</strong>
          <button onClick={logout}>Sign Out</button>
        </div>
      </header>

      <div className="layout">
        <aside className="sidebar">
          <NavButton active={view === "dashboard"} onClick={() => setView("dashboard")}>Dashboard</NavButton>
          {user.role === "maker" && <NavButton active={view === "new"} onClick={() => setView("new")}>New Entry</NavButton>}
          <NavButton active={view === "register"} onClick={() => setView("register")}>Register</NavButton>
          <NavButton active={view === "report"} onClick={() => setView("report")}>Monthly Report</NavButton>
        </aside>

        <main className="content">
          {view === "dashboard" && (
            <Dashboard
              user={user}
              entries={branchEntries}
              onApprove={(entry) => updateEntry(entry, {
                status: "authorised",
                checker_email: user.email,
                authorised_at: new Date().toISOString(),
              })}
              onReject={(entry) => deleteEntry(entry)}
              onNew={() => setView("new")}
              onRefresh={loadCloudEntries}
            />
          )}
          {view === "new" && user.role === "maker" && (
            <NewEntry
              user={user}
              onSave={async (entry) => {
                saveEntries([entry, ...entries]);
                const cloudSaved = await upsertCloudEntry(entry);
                if (!cloudSaved) {
                  throw new Error("Entry was saved in this browser only. Supabase rejected the cloud save, so checker IDs on other browsers will not see it yet.");
                }
                setView("register");
              }}
            />
          )}
          {view === "register" && (
            <Register
              user={user}
              entries={branchEntries}
              onApprove={(entry) => updateEntry(entry, {
                status: "authorised",
                checker_email: user.email,
                authorised_at: new Date().toISOString(),
              })}
              onReject={(entry) => deleteEntry(entry)}
              onRefresh={loadCloudEntries}
            />
          )}
          {view === "report" && <Report entries={branchEntries} />}
        </main>
      </div>
    </div>
  );
}

function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("maker");
  const [branch, setBranch] = useState(BRANCHES[0]);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    onLogin({ email: email.trim() || `${role}@glcharge.local`, role, branch });
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit}>
        <div className="login-icon">▥</div>
        <h1>GL Charge Classifier</h1>
        <p>Trade finance GL mapping assistant</p>

        <label>Email</label>
        <input value={email} onChange={(e) => setEmail(e.currentTarget.value)} placeholder="name@bank.com" />

        <label>Password</label>
        <input type="password" placeholder="Any password for local login" />

        <label>Account Role</label>
        <select value={role} onChange={(e) => setRole(e.currentTarget.value as Role)}>
          <option value="maker">Maker</option>
          <option value="checker">Checker</option>
        </select>

        <label>Branch</label>
        <select value={branch} onChange={(e) => setBranch(e.currentTarget.value)}>
          {BRANCHES.map((item) => <option key={item}>{item}</option>)}
        </select>

        <button className="primary-button" type="submit">Sign In</button>
        <div className="quick-row">
          <button type="button" onClick={() => onLogin({ email: "maker@glcharge.local", role: "maker", branch })}>Enter as Maker</button>
          <button type="button" onClick={() => onLogin({ email: "checker@glcharge.local", role: "checker", branch })}>Enter as Checker</button>
        </div>
      </form>
    </div>
  );
}

function NavButton(props: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button className={props.active ? "nav active" : "nav"} onClick={props.onClick}>{props.children}</button>;
}

function Dashboard({
  user,
  entries,
  onApprove,
  onReject,
  onNew,
  onRefresh,
}: {
  user: User;
  entries: Entry[];
  onApprove: (entry: Entry) => void;
  onReject: (entry: Entry) => void;
  onNew: () => void;
  onRefresh: () => void;
}) {
  const visible = user.role === "checker"
    ? entries.filter((entry) => entry.status === "pending")
    : entries.filter((entry) => entry.maker_email === user.email && entry.status === "pending");
  const currentMonth = monthYear();
  const monthEntries = visible.filter((entry) => entry.month_year === currentMonth);

  return (
    <section className="stack">
      <div className="section-title">
        <div>
          <h1>{user.role === "checker" ? "Checker Dashboard" : "Maker Dashboard"}</h1>
          <p>
            {user.role === "checker"
              ? `All pending maker entries for ${user.branch} are shown here for authorisation or discrepancy deletion.`
              : "Your pending entries awaiting checker action. Authorised entries remain in Register and Monthly Report."}
          </p>
        </div>
        <div className="section-actions">
          <button className="secondary-button small" onClick={onRefresh}>Refresh</button>
          {user.role === "maker" && <button className="primary-button small" onClick={onNew}>New Entry</button>}
        </div>
      </div>
      <div className="metrics">
        <Metric label="Entries This Month" value={monthEntries.length.toString()} />
        <Metric label="Amount" value={formatINR(monthEntries.reduce((sum, entry) => sum + entry.amount, 0))} />
        <Metric label="Pending" value={visible.filter((entry) => entry.status === "pending").length.toString()} />
        <Metric label="Authorised" value={visible.filter((entry) => entry.status === "authorised").length.toString()} />
      </div>
      <div className="dashboard-grid">
        <WorkflowRail role={user.role} />
        <ApprovalChart entries={entries} />
      </div>
      <EntryTable entries={visible.slice(0, 8)} user={user} onApprove={onApprove} onReject={onReject} compact />
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="metric"><span>{label}</span><strong>{value}</strong></div>;
}

function NewEntry({ user, onSave }: { user: User; onSave: (entry: Entry) => Promise<void> }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [mappingSource, setMappingSource] = useState<"n8n" | "fallback" | null>(null);
  const [mappingBusy, setMappingBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const update = (key: keyof typeof EMPTY_FORM, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setMapping(null);
  };

  async function mapCharge(event: React.FormEvent) {
    event.preventDefault();
    setMappingBusy(true);
    const payload = { ...form, amount: Number(form.amount || 0), branch: user.branch };
    try {
      const response = await fetch("/api/gl-classifier", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json() as Partial<Mapping>;
      if (!response.ok || !data.gl_head_code) throw new Error("Invalid n8n response");
      setMapping(normalizeMappingGst(data as Mapping, payload.amount));
      setMappingSource(data.reasoning?.toLowerCase().includes("fallback") ? "fallback" : "n8n");
    } catch (error) {
      console.warn("n8n mapping failed; using local fallback:", error);
      setMapping(classify(payload));
      setMappingSource("fallback");
    } finally {
      setMappingBusy(false);
    }
  }

  async function save() {
    if (!mapping) return;
    setSaving(true);
    setSaveError("");
    const now = new Date();
    try {
      const finalMapping = normalizeMappingGst(mapping, form.amount);
      await onSave({
        ...finalMapping,
        id: makeId(),
        created_at: now.toISOString(),
        maker_email: user.email,
        charge_type: form.charge_type,
        amount: Number(form.amount || 0),
        description: form.description,
        branch: user.branch,
        lc_reference: form.lc_reference,
        applicant_name: form.applicant_name,
        status: "pending",
        month_year: monthYear(now),
      });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Entry could not be saved to Supabase.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="stack">
      <div className="section-title">
        <div>
          <h1>New GL Charge Entry</h1>
          <p>Submit charge details and review the suggested GL mapping.</p>
        </div>
      </div>
      <form className="panel form-grid" onSubmit={mapCharge}>
        <Field label="Charge Type">
          <select value={form.charge_type} onChange={(e) => update("charge_type", e.currentTarget.value)}>
            {CHARGE_TYPES.map((item) => <option key={item}>{item}</option>)}
          </select>
        </Field>
        <Field label="Amount in INR">
          <input type="number" min="0" required value={form.amount} onChange={(e) => update("amount", e.currentTarget.value)} />
        </Field>
        <Field label="Description" wide>
          <textarea required rows={4} value={form.description} onChange={(e) => update("description", e.currentTarget.value)} />
        </Field>
        <Field label="Branch">
          <input value={user.branch} disabled />
        </Field>
        <Field label="LC Reference">
          <input required value={form.lc_reference} onChange={(e) => update("lc_reference", e.currentTarget.value)} />
        </Field>
        <Field label="Applicant Name" wide>
          <input required value={form.applicant_name} onChange={(e) => update("applicant_name", e.currentTarget.value)} />
        </Field>
        <button className="primary-button wide" type="submit" disabled={mappingBusy}>
          {mappingBusy ? <span className="ai-button-state"><span className="ai-spinner" />AI mapping in progress</span> : "Get GL Mapping"}
        </button>
      </form>
      {mappingBusy && <ProcessingPanel />}
      {mapping && (
        <div className={`mapping-card ${mappingSource ?? "fallback"}`}>
          <h2>GL Mapping Suggested <span className={`source-pill ${mappingSource ?? "fallback"}`}>{mappingSource === "n8n" ? "n8n AI" : "fallback"}</span></h2>
          <div className="detail-grid">
            <Detail label="GL Head Code" value={mapping.gl_head_code} />
            <Detail label="GL Head Name" value={mapping.gl_head_name} />
            <Detail label="Cost Centre" value={mapping.cost_centre} />
            <Detail label="Confidence" value={mapping.confidence} />
            <Detail label="GST Applicable" value={mapping.gst_applicable} />
            <Detail label="GST Rate" value={mapping.gst_rate} />
            <Detail label="GST Amount" value={formatINR(mapping.gst_amount)} />
          </div>
          <p className="reasoning">{mapping.reasoning}</p>
          {saveError && <p className="save-error">{saveError}</p>}
          <button className="primary-button" type="button" onClick={save} disabled={saving}>
            {saving ? "Saving..." : "Submit for Approval"}
          </button>
        </div>
      )}
    </section>
  );
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return <label className={wide ? "field wide" : "field"}><span>{label}</span>{children}</label>;
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="detail"><span>{label}</span><strong>{value}</strong></div>;
}

function csvCell(value: string | number | undefined) {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadCsv(filename: string, rows: Array<Record<string, string | number | undefined>>) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const csv = [
    headers.map(csvCell).join(","),
    ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(",")),
  ].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function Register({
  user,
  entries,
  onApprove,
  onReject,
  onRefresh,
}: {
  user: User;
  entries: Entry[];
  onApprove: (entry: Entry) => void;
  onReject: (entry: Entry) => void;
  onRefresh: () => void;
}) {
  const [query, setQuery] = useState("");
  const filtered = entries.filter((entry) => {
    const haystack = `${entry.charge_type} ${entry.gl_head_code} ${entry.gl_head_name} ${entry.description} ${entry.maker_email}`.toLowerCase();
    return haystack.includes(query.toLowerCase());
  });

  return (
    <section className="stack">
      <div className="section-title">
        <div>
          <h1>GL Charge Register</h1>
          <p>
            Branch register for {user.branch}. Checkers can approve or delete pending discrepant entries.
            Authorised entries are locked.
          </p>
        </div>
        <div className="section-actions">
          <button className="secondary-button small" onClick={onRefresh}>Refresh</button>
          <input className="search" placeholder="Search register" value={query} onChange={(e) => setQuery(e.currentTarget.value)} />
        </div>
      </div>
      <EntryTable entries={filtered} user={user} onApprove={onApprove} onReject={onReject} />
    </section>
  );
}

function EntryTable({
  entries,
  user,
  onApprove,
  onReject,
  compact,
}: {
  entries: Entry[];
  user: User;
  onApprove: (entry: Entry) => void;
  onReject: (entry: Entry) => void;
  compact?: boolean;
}) {
  if (entries.length === 0) return <div className="empty">No entries to show.</div>;
  const showAuthorisationFields = user.role === "checker" || !compact;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Charge</th>
            {showAuthorisationFields && <th>LC Reference</th>}
            {showAuthorisationFields && <th>Applicant</th>}
            <th>Amount</th>
            <th>GL Head</th>
            {!compact && <th>Maker</th>}
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              user={user}
              compact={compact}
              showAuthorisationFields={showAuthorisationFields}
              onApprove={onApprove}
              onReject={onReject}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EntryRow({
  entry,
  user,
  compact,
  showAuthorisationFields,
  onApprove,
  onReject,
}: {
  entry: Entry;
  user: User;
  compact?: boolean;
  showAuthorisationFields: boolean;
  onApprove: (entry: Entry) => void;
  onReject: (entry: Entry) => void;
}) {
  const hasMandatoryFields = Boolean(entry.lc_reference.trim() && entry.applicant_name.trim());
  return (
    <tr>
      <td data-label="Date">{new Date(entry.created_at).toLocaleDateString("en-IN")}</td>
      <td data-label="Charge">{entry.charge_type}</td>
      {showAuthorisationFields && <td data-label="LC Reference">{entry.lc_reference || <span className="missing-field">Missing</span>}</td>}
      {showAuthorisationFields && <td data-label="Applicant">{entry.applicant_name || <span className="missing-field">Missing</span>}</td>}
      <td data-label="Amount">{formatINR(entry.amount)}</td>
      <td data-label="GL Head"><strong>{entry.gl_head_code}</strong><br /><span>{entry.gl_head_name}</span></td>
      {!compact && <td data-label="Maker">{entry.maker_email}</td>}
      <td data-label="Status"><span className={`status ${entry.status}`}>{entry.status}</span></td>
      <td data-label="Action">
        {user.role === "checker" && entry.status === "pending" ? (
          <div className="row-actions">
            <button
              disabled={!hasMandatoryFields}
              title={hasMandatoryFields ? "Approve entry" : "LC Reference and Applicant Name are required before approval"}
              onClick={() => onApprove(entry)}
            >
              Approve
            </button>
            <button className="danger" onClick={() => onReject(entry)}>Delete</button>
          </div>
        ) : (
          <span className="locked">{entry.status === "authorised" ? "Locked" : "Awaiting checker"}</span>
        )}
      </td>
    </tr>
  );
}

function Report({ entries }: { entries: Entry[] }) {
  const authorised = entries.filter((entry) => entry.status === "authorised");
  const rows = useMemo(() => {
    const map = new Map<string, { code: string; name: string; count: number; amount: number; gst: number }>();
    for (const entry of authorised) {
      const key = `${entry.gl_head_code}-${entry.gl_head_name}`;
      const current = map.get(key) ?? { code: entry.gl_head_code, name: entry.gl_head_name, count: 0, amount: 0, gst: 0 };
      current.count += 1;
      current.amount += entry.amount;
      current.gst += entry.gst_amount;
      map.set(key, current);
    }
    return Array.from(map.values());
  }, [authorised]);
  const downloadReport = () => {
    const safeDate = new Date().toISOString().slice(0, 10);
    downloadCsv(`gl-charge-monthly-report-${safeDate}.csv`, authorised.map((entry) => ({
      id: entry.id,
      created_at: entry.created_at,
      month_year: entry.month_year,
      branch: entry.branch,
      maker_email: entry.maker_email,
      checker_email: entry.checker_email,
      authorised_at: entry.authorised_at,
      status: entry.status,
      charge_type: entry.charge_type,
      amount: entry.amount,
      description: entry.description,
      lc_reference: entry.lc_reference,
      applicant_name: entry.applicant_name,
      gl_head_code: entry.gl_head_code,
      gl_head_name: entry.gl_head_name,
      cost_centre: entry.cost_centre,
      gst_applicable: entry.gst_applicable,
      gst_rate: entry.gst_rate,
      gst_amount: entry.gst_amount,
      confidence: entry.confidence,
      reasoning: entry.reasoning,
    })));
  };

  return (
    <section className="stack">
      <div className="section-title">
        <div>
          <h1>Monthly Report</h1>
          <p>Authorised entries grouped by GL head.</p>
        </div>
        <button className="secondary-button small" type="button" onClick={downloadReport} disabled={authorised.length === 0}>
          Download CSV
        </button>
      </div>
      <div className="metrics">
        <Metric label="Authorised Entries" value={authorised.length.toString()} />
        <Metric label="Total Amount" value={formatINR(authorised.reduce((sum, entry) => sum + entry.amount, 0))} />
        <Metric label="GST Amount" value={formatINR(authorised.reduce((sum, entry) => sum + entry.gst_amount, 0))} />
      </div>
      <div className="report-center">
        <div>
          <span className="eyebrow">Export and reporting center</span>
          <h2>Branch-wise authorised GL summary</h2>
          <p>Download-ready monthly data for review, reconciliation, and further analysis.</p>
        </div>
        <button className="primary-button" type="button" onClick={downloadReport} disabled={authorised.length === 0}>
          Export CSV
        </button>
      </div>
      {rows.length > 0 && <ReportBars rows={rows} />}
      {rows.length === 0 ? <div className="empty">No authorised entries yet.</div> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>GL Code</th><th>GL Name</th><th>Count</th><th>Amount</th><th>GST</th></tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.code}><td>{row.code}</td><td>{row.name}</td><td>{row.count}</td><td>{formatINR(row.amount)}</td><td>{formatINR(row.gst)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ProcessingPanel() {
  return (
    <div className="processing-panel">
      <div className="ai-orbit"><span /></div>
      <div>
        <h2>AI classification running</h2>
        <p>Reading charge type, amount, branch, LC reference, and description before returning the GL suggestion.</p>
      </div>
    </div>
  );
}

function WorkflowRail({ role }: { role: Role }) {
  const steps = role === "checker"
    ? ["Pending queue", "Review details", "Approve or delete", "Locked register"]
    : ["Create entry", "AI mapping", "Submit approval", "Checker action"];
  return (
    <div className="workflow-card">
      <span className="eyebrow">Live approval workflow</span>
      <div className="workflow-steps">
        {steps.map((step, index) => (
          <div className="workflow-step" key={step}>
            <span>{index + 1}</span>
            <strong>{step}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function ApprovalChart({ entries }: { entries: Entry[] }) {
  const pending = entries.filter((entry) => entry.status === "pending").length;
  const authorised = entries.filter((entry) => entry.status === "authorised").length;
  const total = Math.max(pending + authorised, 1);
  return (
    <div className="chart-card">
      <span className="eyebrow">Modern chart</span>
      <h2>Approval mix</h2>
      <div className="donut" style={{ "--pending": `${(pending / total) * 100}%` } as React.CSSProperties}>
        <span>{pending + authorised}</span>
      </div>
      <div className="chart-legend">
        <span><i className="legend-pending" />Pending {pending}</span>
        <span><i className="legend-authorised" />Authorised {authorised}</span>
      </div>
    </div>
  );
}

function ReportBars({ rows }: { rows: Array<{ code: string; name: string; count: number; amount: number; gst: number }> }) {
  const max = Math.max(...rows.map((row) => row.amount), 1);
  return (
    <div className="bar-card">
      <span className="eyebrow">GL distribution</span>
      {rows.map((row) => (
        <div className="bar-row" key={row.code}>
          <div>
            <strong>{row.code}</strong>
            <span>{row.name}</span>
          </div>
          <div className="bar-track"><span style={{ width: `${Math.max((row.amount / max) * 100, 8)}%` }} /></div>
          <b>{formatINR(row.amount)}</b>
        </div>
      ))}
    </div>
  );
}

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Root element not found");
createRoot(rootElement).render(<StrictMode><App /></StrictMode>);
