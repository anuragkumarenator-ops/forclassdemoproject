import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Plus, FileText, IndianRupee, ReceiptText, Clock, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  supabase,
  formatINR,
  currentMonthYear,
  deleteLocalCharge,
  getBranchLocalCharges,
  isAuthorisedStatus,
  updateLocalCharge,
  type GLCharge,
} from "@/lib/supabase";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/dashboard")({ component: DashboardPage });

function confidenceBadge(c?: string) {
  const v = (c || "").toLowerCase();
  if (v === "high") return "bg-success/15 text-success border-success/30";
  if (v === "medium") return "bg-warning/15 text-warning border-warning/30";
  if (v === "low") return "bg-destructive/15 text-destructive border-destructive/30";
  return "bg-muted text-muted-foreground border-border";
}

function DashboardPage() {
  const { user, staffProfile } = useAuth();
  const [rows, setRows] = useState<GLCharge[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const localRows = getBranchLocalCharges(staffProfile.branch);
        const { data, error } = await supabase
          .from("gl_charges")
          .select("*")
          .eq("branch", staffProfile.branch)
          .order("created_at", { ascending: false });
        if (error) throw error;
        setRows([...(data ?? []), ...localRows].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        ));
      } catch (err) {
        setError("Showing locally saved entries because the online register could not be loaded.");
        setRows(getBranchLocalCharges(staffProfile.branch));
      }
    })();
  }, [user, staffProfile.branch]);

  const month = currentMonthYear();
  const branchRows = rows ?? [];
  const makerRows = branchRows.filter((r) => (
    r.maker_email?.toLowerCase() === user?.email?.toLowerCase() || r.user_id === user?.id
  ));
  const checkerQueueRows = branchRows.filter((r) => (
    !isAuthorisedStatus(r.status)
  ));
  const visibleRows = staffProfile.role === "checker"
    ? checkerQueueRows
    : staffProfile.role === "maker"
      ? makerRows
      : [];
  const monthRows = visibleRows.filter((r) => r.month_year === month);
  const total = monthRows.length;
  const totalAmount = monthRows.reduce((s, r) => s + Number(r.amount || 0), 0);
  const pending = monthRows.filter((r) => !isAuthorisedStatus(r.status)).length;
  const authorised = monthRows.filter((r) => isAuthorisedStatus(r.status)).length;
  const recent = visibleRows.slice(0, 5);

  async function handleApprove(row: GLCharge) {
    if (staffProfile.role !== "checker" || isAuthorisedStatus(row.status)) return;
    const patch = {
      status: "authorised",
      checker_email: user?.email ?? null,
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
    toast.success("Entry authorised");
  }

  async function handleReject(row: GLCharge) {
    if (staffProfile.role !== "checker" || isAuthorisedStatus(row.status)) return;
    try {
      const { error } = await supabase.from("gl_charges").delete().eq("id", row.id);
      if (error) throw error;
    } catch (err) {
      console.warn("Online rejection/delete failed, deleting local entry:", err);
    }
    deleteLocalCharge(row.id);
    setRows((current) => (current ?? []).filter((item) => item.id !== row.id));
    toast.success("Entry rejected");
  }

  if (staffProfile.role === "viewer") {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <h1 className="text-lg font-semibold">Access not configured</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Choose Maker or Checker while creating the account. Existing accounts without a role need their role assigned before access is enabled.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            {staffProfile.role === "checker"
              ? `Pending maker entries for ${staffProfile.branch}`
              : `${month} overview for your maker submissions in ${staffProfile.branch}`}
          </p>
        </div>
        {staffProfile.role === "maker" && (
          <Button asChild className="bg-primary text-primary-foreground hover:bg-primary/90">
            <Link to="/entry/new"><Plus className="w-4 h-4 mr-1.5" />New Entry</Link>
          </Button>
        )}
      </div>

      {rows === null ? (
        <div className="flex items-center justify-center py-16"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatTile label="Total Entries This Month" value={String(total)} icon={FileText} />
            <StatTile label="Total Amount Processed" value={formatINR(totalAmount)} icon={IndianRupee} />
            <StatTile label="Authorised Entries" value={String(authorised)} icon={ReceiptText} />
            <StatTile label={staffProfile.role === "checker" ? "Awaiting Your Action" : "Pending Approval"} value={String(pending)} icon={Clock} />
          </div>

          <div className="bg-card border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h2 className="font-semibold">
                {staffProfile.role === "checker" ? "Authorisation Queue" : "Recent Entries"}
              </h2>
              <Link to="/register" className="text-sm text-primary hover:underline">View all</Link>
            </div>
            {error && <div className="px-4 py-3 text-sm text-destructive">{error}</div>}
            {recent.length === 0 ? (
              <div className="px-4 py-16 text-center text-sm text-muted-foreground">
                {staffProfile.role === "checker"
                  ? "No pending entries for authorisation."
                  : "No entries yet. Create your first GL charge entry to get started."}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50">
                    <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="px-4 py-2.5 font-medium">Charge Type</th>
                      <th className="px-4 py-2.5 font-medium">Amount</th>
                      <th className="px-4 py-2.5 font-medium">GL Head</th>
                      {staffProfile.role === "checker" && <th className="px-4 py-2.5 font-medium">Maker</th>}
                      <th className="px-4 py-2.5 font-medium">GST</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5 font-medium">Date</th>
                      <th className="px-4 py-2.5 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {recent.map((r) => (
                      <tr key={r.id} className="hover:bg-muted/30">
                        <td className="px-4 py-2.5">{r.charge_type}</td>
                        <td className="px-4 py-2.5 font-medium">{formatINR(Number(r.amount))}</td>
                        <td className="px-4 py-2.5">
                          <div className="font-medium">{r.gl_head_code}</div>
                          <div className="text-xs text-muted-foreground">{r.gl_head_name}</div>
                        </td>
                        {staffProfile.role === "checker" && (
                          <td className="px-4 py-2.5 text-muted-foreground">{r.maker_email || "—"}</td>
                        )}
                        <td className="px-4 py-2.5">
                          <Badge variant="outline" className={confidenceBadge(r.gst_applicable === "Yes" ? "high" : "low")}>
                            {r.gst_applicable || "—"}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge variant="outline" className={confidenceBadge(isAuthorisedStatus(r.status) ? "high" : "medium")}>
                            {isAuthorisedStatus(r.status) ? "Authorised" : "Pending"}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-muted-foreground">
                          {new Date(r.created_at).toLocaleDateString("en-IN")}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {staffProfile.role === "checker" ? (
                            <div className="flex justify-end gap-2">
                              <Button size="sm" variant="outline" onClick={() => handleApprove(r)}>
                                <CheckCircle2 className="w-4 h-4 mr-1" />Approve
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => handleReject(r)}
                                className="text-destructive hover:text-destructive">
                                <Trash2 className="w-4 h-4 mr-1" />Reject
                              </Button>
                            </div>
                          ) : (
                            <Link to="/register" className="text-primary hover:underline text-sm">View</Link>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function StatTile({ label, value, icon: Icon }: { label: string; value: string; icon: React.ComponentType<{ className?: string }> }) {
  return (
    <div className="bg-card border border-border rounded-lg p-4">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground font-medium">{label}</p>
          <p className="mt-2 text-2xl font-bold text-foreground">{value}</p>
        </div>
        <div className="w-9 h-9 rounded-md bg-primary/10 flex items-center justify-center">
          <Icon className="w-4.5 h-4.5 text-primary" />
        </div>
      </div>
    </div>
  );
}
