import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2, Search, Eye, Trash2 } from "lucide-react";
import {
  supabase,
  formatINR,
  CHARGE_TYPES,
  BRANCHES,
  deleteLocalCharge,
  getBranchLocalCharges,
  isAuthorisedStatus,
  updateLocalCharge,
  type GLCharge,
} from "@/lib/supabase";
import { useAuth } from "@/lib/auth-context";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/register")({ component: RegisterPage });

const PAGE_SIZE = 10;

function confidenceClass(c?: string) {
  const v = (c || "").toLowerCase();
  if (v === "high") return "bg-success/15 text-success border-success/30";
  if (v === "medium") return "bg-warning/15 text-warning border-warning/30";
  if (v === "low") return "bg-destructive/15 text-destructive border-destructive/30";
  return "bg-muted text-muted-foreground border-border";
}

function monthYearString(d: Date) {
  return d.toLocaleString("en-US", { month: "long", year: "numeric" });
}

function RegisterPage() {
  const { user, staffProfile } = useAuth();
  const [rows, setRows] = useState<GLCharge[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState<string>("all");
  const [chargeType, setChargeType] = useState<string>("all");
  const [branch, setBranch] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<GLCharge | null>(null);

  const loadRows = async () => {
    if (!user) return;
    try {
      const localRows = getBranchLocalCharges(staffProfile.branch);
      const { data, error } = await supabase
        .from("gl_charges").select("*")
        .eq("branch", staffProfile.branch).order("created_at", { ascending: false });
      if (error) throw error;
      setRows([...(data ?? []), ...localRows].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      ));
      setError(null);
    } catch (err) {
      setError("Showing locally saved entries because the online register could not be loaded.");
      setRows(getBranchLocalCharges(staffProfile.branch));
    }
  };

  function canCheckerAct(row: GLCharge) {
    return (
      staffProfile.role === "checker" &&
      !isAuthorisedStatus(row.status)
    );
  }

  useEffect(() => {
    if (!user) return;
    loadRows();
  }, [user, staffProfile.branch]);

  async function handleApprove(row: GLCharge) {
    if (!user || !canCheckerAct(row)) return;
    const patch = {
      status: "authorised",
      checker_email: user.email ?? null,
      authorised_at: new Date().toISOString(),
    };
    try {
      const { error } = await supabase.from("gl_charges").update(patch).eq("id", row.id);
      if (error) throw error;
    } catch (err) {
      console.warn("Online approval failed, updating local entry:", err);
    }
    updateLocalCharge(row.id, patch);
    setRows((current) => (current ?? []).map((item) => (
      item.id === row.id ? { ...item, ...patch } : item
    )));
  }

  async function handleDelete(row: GLCharge) {
    if (!canCheckerAct(row)) return;
    try {
      const { error } = await supabase.from("gl_charges").delete().eq("id", row.id);
      if (error) throw error;
    } catch (err) {
      console.warn("Online delete failed, deleting local entry:", err);
    }
    deleteLocalCharge(row.id);
    setRows((current) => (current ?? []).filter((item) => item.id !== row.id));
  }

  const isChecker = staffProfile.role === "checker";
  const pendingRows = useMemo(() => (
    (rows ?? []).filter((row) => canCheckerAct(row))
  ), [rows]);

  const months = useMemo(() => {
    const set = new Set<string>();
    (rows ?? []).forEach((r) => r.month_year && set.add(r.month_year));
    return Array.from(set);
  }, [rows]);

  const filtered = useMemo(() => {
    return (rows ?? []).filter((r) => {
      if (month !== "all" && r.month_year !== month) return false;
      if (chargeType !== "all" && r.charge_type !== chargeType) return false;
      if (branch !== "all" && r.branch !== branch) return false;
      if (search) {
        const q = search.toLowerCase();
        const hay = `${r.charge_type} ${r.gl_head_code} ${r.gl_head_name} ${r.description} ${r.lc_reference ?? ""} ${r.applicant_name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, month, chargeType, branch, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  useEffect(() => { setPage(1); }, [month, chargeType, branch, search]);

  const totalAmount = filtered.reduce((s, r) => s + Number(r.amount || 0), 0);
  const totalGST = filtered.reduce((s, r) => s + Number(r.gst_amount || 0), 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">GL Charge Register</h1>
        <p className="text-sm text-muted-foreground">
          Branch register for {staffProfile.branch}. Pending entries can be authorised by checkers.
        </p>
      </div>

      <div className="bg-card border border-border rounded-lg p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        <Select value={month} onValueChange={setMonth}>
          <SelectTrigger><SelectValue placeholder="All months" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All months</SelectItem>
            <SelectItem value={monthYearString(new Date())}>{monthYearString(new Date())}</SelectItem>
            {months.filter((m) => m !== monthYearString(new Date())).map((m) => (
              <SelectItem key={m} value={m}>{m}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={chargeType} onValueChange={setChargeType}>
          <SelectTrigger><SelectValue placeholder="All charge types" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All charge types</SelectItem>
            {CHARGE_TYPES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={branch} onValueChange={setBranch}>
          <SelectTrigger><SelectValue placeholder="All branches" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All branches</SelectItem>
            {BRANCHES.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search description, GL head..."
            value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {isChecker && (
        <div className="bg-card border border-warning/40 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-warning/30 bg-warning/10">
            <h2 className="font-semibold">Authorisation Queue</h2>
            <p className="text-sm text-muted-foreground">
              Pending maker entries for {staffProfile.branch}. Authorised entries are locked from deletion.
            </p>
          </div>
          {pendingRows.length === 0 ? (
            <div className="px-4 py-8 text-sm text-muted-foreground text-center">
              No pending entries for authorisation.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="px-3 py-2.5 font-medium">Date</th>
                    <th className="px-3 py-2.5 font-medium">Maker</th>
                    <th className="px-3 py-2.5 font-medium">Charge Type</th>
                    <th className="px-3 py-2.5 font-medium text-right">Amount</th>
                    <th className="px-3 py-2.5 font-medium">GL Head</th>
                    <th className="px-3 py-2.5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {pendingRows.map((row) => (
                    <tr key={row.id} className="hover:bg-muted/30">
                      <td className="px-3 py-2.5 whitespace-nowrap text-muted-foreground">
                        {new Date(row.created_at).toLocaleDateString("en-IN")}
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground">{row.maker_email || "—"}</td>
                      <td className="px-3 py-2.5">{row.charge_type}</td>
                      <td className="px-3 py-2.5 text-right font-medium">{formatINR(Number(row.amount))}</td>
                      <td className="px-3 py-2.5">
                        <div className="font-mono text-xs">{row.gl_head_code}</div>
                        <div>{row.gl_head_name}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => setViewing(row)}>
                            <Eye className="w-4 h-4 mr-1" />View
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => handleApprove(row)}>
                            <CheckCircle2 className="w-4 h-4 mr-1" />Approve
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => handleDelete(row)}
                            className="text-destructive hover:text-destructive">
                            <Trash2 className="w-4 h-4 mr-1" />Reject
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        {error && <div className="px-4 py-3 text-sm text-warning">{error}</div>}
        {rows === null ? (
          <div className="flex items-center justify-center py-16"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
        ) : filtered.length === 0 ? (
          <div className="px-4 py-16 text-center text-sm text-muted-foreground">
            No entries match your filters.{" "}
            <Link to="/entry/new" className="text-primary hover:underline">Create one →</Link>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="px-3 py-2.5 font-medium">Date</th>
                    <th className="px-3 py-2.5 font-medium">Charge Type</th>
                    <th className="px-3 py-2.5 font-medium text-right">Amount</th>
                    <th className="px-3 py-2.5 font-medium">GL Code</th>
                    <th className="px-3 py-2.5 font-medium">GL Name</th>
                    <th className="px-3 py-2.5 font-medium">GST</th>
                    <th className="px-3 py-2.5 font-medium text-right">GST Amt</th>
                    <th className="px-3 py-2.5 font-medium">Confidence</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-3 py-2.5 font-medium">Maker</th>
                    <th className="px-3 py-2.5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {pageRows.map((r) => (
                    <tr key={r.id} className="hover:bg-muted/30">
                      <td className="px-3 py-2.5 whitespace-nowrap text-muted-foreground">
                        {new Date(r.created_at).toLocaleDateString("en-IN")}
                      </td>
                      <td className="px-3 py-2.5">{r.charge_type}</td>
                      <td className="px-3 py-2.5 text-right font-medium">{formatINR(Number(r.amount))}</td>
                      <td className="px-3 py-2.5 font-mono text-xs">{r.gl_head_code}</td>
                      <td className="px-3 py-2.5">{r.gl_head_name}</td>
                      <td className="px-3 py-2.5">{r.gst_applicable}</td>
                      <td className="px-3 py-2.5 text-right">{formatINR(Number(r.gst_amount || 0))}</td>
                      <td className="px-3 py-2.5">
                        <Badge variant="outline" className={confidenceClass(r.confidence)}>{r.confidence}</Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge variant="outline" className={
                          isAuthorisedStatus(r.status)
                            ? "bg-success/15 text-success border-success/30"
                            : "bg-warning/15 text-warning border-warning/30"
                        }>
                          {isAuthorisedStatus(r.status) ? "Authorised" : "Pending"}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground">{r.maker_email || "—"}</td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => setViewing(r)}>
                            <Eye className="w-4 h-4 mr-1" />View
                          </Button>
                          {isChecker && canCheckerAct(r) && (
                            <>
                              <Button size="sm" variant="outline" onClick={() => handleApprove(r)}>
                                <CheckCircle2 className="w-4 h-4 mr-1" />Approve
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => handleDelete(r)}
                                className="text-destructive hover:text-destructive">
                                <Trash2 className="w-4 h-4 mr-1" />Reject
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-muted/40 border-t-2 border-border font-semibold">
                  <tr>
                    <td className="px-3 py-2.5" colSpan={2}>Total ({filtered.length} entries)</td>
                    <td className="px-3 py-2.5 text-right">{formatINR(totalAmount)}</td>
                    <td colSpan={4}></td>
                    <td className="px-3 py-2.5 text-right">{formatINR(totalGST)}</td>
                    <td colSpan={3}></td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="px-4 py-3 border-t border-border flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                <Button size="sm" variant="outline" disabled={page === totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </div>
            </div>
          </>
        )}
      </div>

      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-2xl">
          {viewing && (
            <>
              <DialogHeader>
                <DialogTitle>Entry Details</DialogTitle>
                <DialogDescription>
                  {new Date(viewing.created_at).toLocaleString("en-IN")}
                </DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                <Detail label="Charge Type" value={viewing.charge_type} />
                <Detail label="Amount" value={formatINR(Number(viewing.amount))} />
                <Detail label="Branch" value={viewing.branch} />
                <Detail label="Status" value={isAuthorisedStatus(viewing.status) ? "Authorised" : "Pending"} />
                <Detail label="LC Reference" value={viewing.lc_reference || "—"} />
                <Detail label="Applicant" value={viewing.applicant_name || "—"} />
                <Detail label="Maker" value={viewing.maker_email || "—"} />
                <Detail label="Checker" value={viewing.checker_email || "—"} />
                <Detail label="GL Head Code" value={viewing.gl_head_code} mono />
                <Detail label="GL Head Name" value={viewing.gl_head_name} />
                <Detail label="Cost Centre" value={viewing.cost_centre} />
                <Detail label="GST Applicable" value={viewing.gst_applicable} />
                <Detail label="GST Rate" value={viewing.gst_rate} />
                <Detail label="GST Amount" value={formatINR(Number(viewing.gst_amount || 0))} />
                <Detail label="Confidence" value={viewing.confidence} />
              </div>
              <div className="col-span-2">
                <p className="text-xs uppercase tracking-wide text-muted-foreground font-medium mb-1">Description</p>
                <p className="text-sm">{viewing.description}</p>
              </div>
              <div className="col-span-2">
                <p className="text-xs uppercase tracking-wide text-muted-foreground font-medium mb-1">Reasoning</p>
                <p className="text-sm bg-muted/60 border border-border rounded-md p-3">{viewing.reasoning}</p>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-muted-foreground font-medium">{label}</p>
      <p className={`mt-0.5 font-medium ${mono ? "font-mono" : ""}`}>{value}</p>
    </div>
  );
}
