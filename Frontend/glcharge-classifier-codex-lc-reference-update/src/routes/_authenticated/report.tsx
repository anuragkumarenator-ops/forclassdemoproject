import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Loader2, Download } from "lucide-react";
import {
  supabase,
  formatINR,
  currentMonthYear,
  getBranchLocalCharges,
  isAuthorisedStatus,
  type GLCharge,
} from "@/lib/supabase";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/report")({ component: ReportPage });

function ReportPage() {
  const { user, staffProfile } = useAuth();
  const [rows, setRows] = useState<GLCharge[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState<string>(currentMonthYear());

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const localRows = getBranchLocalCharges(staffProfile.branch);
        const { data, error } = await supabase
          .from("gl_charges").select("*")
          .eq("branch", staffProfile.branch).order("created_at", { ascending: false });
        if (error) throw error;
        setRows([...(data ?? []), ...localRows].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        ));
      } catch (err) {
        setError("Showing locally saved entries because the online report could not be loaded.");
        setRows(getBranchLocalCharges(staffProfile.branch));
      }
    })();
  }, [user, staffProfile.branch]);

  const months = useMemo(() => {
    const set = new Set<string>([currentMonthYear()]);
    (rows ?? []).forEach((r) => r.month_year && set.add(r.month_year));
    return Array.from(set);
  }, [rows]);

  const monthRows = useMemo(() =>
    (rows ?? []).filter((r) => r.month_year === month), [rows, month]);

  const totals = useMemo(() => ({
    count: monthRows.length,
    authorised: monthRows.filter((r) => isAuthorisedStatus(r.status)).length,
    pending: monthRows.filter((r) => !isAuthorisedStatus(r.status)).length,
    amount: monthRows.reduce((s, r) => s + Number(r.amount || 0), 0),
    gst: monthRows.reduce((s, r) => s + Number(r.gst_amount || 0), 0),
  }), [monthRows]);

  const breakdown = useMemo(() => {
    const map = new Map<string, { code: string; name: string; count: number; amount: number; gst: number }>();
    monthRows.forEach((r) => {
      const key = `${r.gl_head_code}||${r.gl_head_name}`;
      const cur = map.get(key) ?? { code: r.gl_head_code, name: r.gl_head_name, count: 0, amount: 0, gst: 0 };
      cur.count += 1;
      cur.amount += Number(r.amount || 0);
      cur.gst += Number(r.gst_amount || 0);
      map.set(key, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.amount - a.amount);
  }, [monthRows]);

  function exportCSV() {
    const headers = ["GL Head Code", "GL Head Name", "Count", "Total Amount (INR)", "Total GST (INR)"];
    const lines = [headers.join(",")];
    breakdown.forEach((b) => {
      lines.push([
        `"${b.code}"`, `"${b.name.replace(/"/g, '""')}"`,
        b.count, b.amount.toFixed(2), b.gst.toFixed(2),
      ].join(","));
    });
    lines.push(["", "Total", totals.count, totals.amount.toFixed(2), totals.gst.toFixed(2)].join(","));
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gl-report-${month.replace(/\s/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Monthly GL Summary Report</h1>
          <p className="text-sm text-muted-foreground">GL head-wise breakdown for {staffProfile.branch}.</p>
        </div>
        <div className="flex gap-2">
          <Select value={month} onValueChange={setMonth}>
            <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {months.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button onClick={exportCSV} disabled={breakdown.length === 0}
            className="bg-primary text-primary-foreground hover:bg-primary/90">
            <Download className="w-4 h-4 mr-1.5" />Export CSV
          </Button>
        </div>
      </div>

      {rows === null ? (
        <div className="flex items-center justify-center py-16"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
      ) : (
        <>
          {error && <div className="text-sm text-destructive">{error}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <SummaryCard label="Total Entries" value={String(totals.count)} />
            <SummaryCard label="Authorised" value={String(totals.authorised)} />
            <SummaryCard label="Pending" value={String(totals.pending)} />
            <SummaryCard label="Total Amount" value={formatINR(totals.amount)} />
            <SummaryCard label="Total GST" value={formatINR(totals.gst)} />
          </div>

          <div className="bg-card border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-border">
              <h2 className="font-semibold">GL Head Breakdown — {month}</h2>
            </div>
            {breakdown.length === 0 ? (
              <div className="px-4 py-16 text-center text-sm text-muted-foreground">
                No entries for {month}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50">
                    <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="px-4 py-2.5 font-medium">GL Head</th>
                      <th className="px-4 py-2.5 font-medium text-right">Count</th>
                      <th className="px-4 py-2.5 font-medium text-right">Total Amount</th>
                      <th className="px-4 py-2.5 font-medium text-right">Total GST</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {breakdown.map((b) => (
                      <tr key={b.code + b.name} className="hover:bg-muted/30">
                        <td className="px-4 py-2.5">
                          <div className="font-mono text-xs">{b.code}</div>
                          <div className="font-medium">{b.name}</div>
                        </td>
                        <td className="px-4 py-2.5 text-right">{b.count}</td>
                        <td className="px-4 py-2.5 text-right font-medium">{formatINR(b.amount)}</td>
                        <td className="px-4 py-2.5 text-right">{formatINR(b.gst)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-muted/40 border-t-2 border-border font-semibold">
                    <tr>
                      <td className="px-4 py-2.5">Total</td>
                      <td className="px-4 py-2.5 text-right">{totals.count}</td>
                      <td className="px-4 py-2.5 text-right">{formatINR(totals.amount)}</td>
                      <td className="px-4 py-2.5 text-right">{formatINR(totals.gst)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card border border-border rounded-lg p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground font-medium">{label}</p>
      <p className="mt-2 text-2xl font-bold">{value}</p>
    </div>
  );
}
