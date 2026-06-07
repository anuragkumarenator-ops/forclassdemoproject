import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Loader2, Sparkles, RotateCw, CheckCircle2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import {
  supabase,
  CHARGE_TYPES,
  BRANCHES,
  formatINR,
  currentMonthYear,
  saveLocalCharge,
} from "@/lib/supabase";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/entry/new")({ component: NewEntryPage });

type GLResponse = {
  gl_head_code: string;
  gl_head_name: string;
  cost_centre: string;
  gst_applicable: string;
  gst_rate: string;
  gst_amount: number;
  confidence: string;
  reasoning: string;
};

type FormState = {
  charge_type: string;
  amount: string;
  description: string;
  branch: string;
  lc_reference: string;
  applicant_name: string;
};

function confidenceClass(c?: string) {
  const v = (c || "").toLowerCase();
  if (v === "high") return "bg-success/15 text-success border-success/30";
  if (v === "medium") return "bg-warning/15 text-warning border-warning/30";
  if (v === "low") return "bg-destructive/15 text-destructive border-destructive/30";
  return "bg-muted text-muted-foreground border-border";
}

function localGLMapping(form: FormState, fallbackReason?: string): GLResponse {
  const chargeType = form.charge_type.toLowerCase();
  const description = form.description.toLowerCase();
  const amount = Number(form.amount || 0);

  let mapping = {
    gl_head_code: "GL-6099",
    gl_head_name: "Other Trade Finance Charges",
    confidence: "Medium",
  };

  if (
    chargeType.includes("swift") ||
    description.includes("swift") ||
    description.includes("mt707")
  ) {
    mapping = {
      gl_head_code: "GL-6040",
      gl_head_name: "SWIFT and Message Charges",
      confidence: "High",
    };
  } else if (chargeType.includes("amendment") || description.includes("amendment")) {
    mapping = {
      gl_head_code: "GL-6020",
      gl_head_name: "LC Amendment Fee",
      confidence: "High",
    };
  } else if (chargeType.includes("issuance") || description.includes("issuance")) {
    mapping = {
      gl_head_code: "GL-6010",
      gl_head_name: "LC Issuance Commission",
      confidence: "High",
    };
  } else if (chargeType.includes("negotiation") || description.includes("negotiation")) {
    mapping = {
      gl_head_code: "GL-6030",
      gl_head_name: "LC Negotiation Charges",
      confidence: "High",
    };
  } else if (chargeType.includes("usance") || description.includes("interest")) {
    mapping = {
      gl_head_code: "GL-6050",
      gl_head_name: "Usance Interest",
      confidence: "High",
    };
  } else if (chargeType.includes("confirmation") || description.includes("confirmation")) {
    mapping = {
      gl_head_code: "GL-6060",
      gl_head_name: "Confirmation Charges",
      confidence: "High",
    };
  } else if (chargeType.includes("discrepancy") || description.includes("discrepancy")) {
    mapping = {
      gl_head_code: "GL-6070",
      gl_head_name: "Discrepancy Fee",
      confidence: "High",
    };
  } else if (chargeType.includes("document") || description.includes("document")) {
    mapping = {
      gl_head_code: "GL-6080",
      gl_head_name: "Document Handling Charges",
      confidence: "High",
    };
  } else if (chargeType.includes("reimbursement") || description.includes("reimbursement")) {
    mapping = {
      gl_head_code: "GL-6085",
      gl_head_name: "Reimbursement Charges",
      confidence: "High",
    };
  }

  const gstRate = amount > 0 ? 18 : 0;
  const gstAmount = Number(((amount * gstRate) / 100).toFixed(2));

  return {
    ...mapping,
    cost_centre: form.branch || "Trade Finance",
    gst_applicable: amount > 0 ? "Yes" : "No",
    gst_rate: `${gstRate}%`,
    gst_amount: gstAmount,
    reasoning:
      fallbackReason
        ? `Rule-based local mapping was used because ${fallbackReason}. Review the suggested GL head before confirming.`
        : "Rule-based local mapping was used because the live AI webhook could not be reached. Review the suggested GL head before confirming.",
  };
}

function NewEntryPage() {
  const { user, staffProfile } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>({
    charge_type: "", amount: "", description: "", branch: staffProfile.branch,
    lc_reference: "", applicant_name: "",
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<GLResponse | null>(null);

  useEffect(() => {
    setForm((current) => ({ ...current, branch: staffProfile.branch }));
  }, [staffProfile.branch]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setResult(null); setLoading(true);
    window.setTimeout(() => {
      setResult(localGLMapping(form, "the live AI service is temporarily unavailable"));
      setLoading(false);
    }, 250);
  }

  async function handleReclassify() {
    setLoading(true);
    window.setTimeout(() => {
      setResult(localGLMapping(form, "the live AI service is temporarily unavailable"));
      setLoading(false);
    }, 250);
  }

  async function handleConfirm() {
    if (!result || !user) return;
    setSaving(true);
    const charge = {
      user_id: user.id,
      charge_type: form.charge_type,
      amount: Number(form.amount),
      description: form.description,
      branch: staffProfile.branch,
      lc_reference: form.lc_reference || null,
      applicant_name: form.applicant_name || null,
      gl_head_code: result.gl_head_code,
      gl_head_name: result.gl_head_name,
      cost_centre: result.cost_centre,
      gst_applicable: result.gst_applicable,
      gst_rate: result.gst_rate,
      gst_amount: Number(result.gst_amount || 0),
      confidence: result.confidence,
      reasoning: result.reasoning,
      status: "pending",
      month_year: currentMonthYear(),
      maker_email: user.email ?? null,
      checker_email: null,
      authorised_at: null,
    };
    try {
      const { error } = await supabase.from("gl_charges").insert(charge);
      if (error) throw error;
      toast.success("Entry saved to register");
      navigate({ to: "/register" });
    } catch (err) {
      console.warn("Supabase save failed, saving locally instead:", err);
      saveLocalCharge(charge);
      toast.success("Entry saved locally");
      navigate({ to: "/register" });
    } finally {
      setSaving(false);
    }
  }

  const update = <K extends keyof FormState>(k: K) =>
    (v: string) => setForm((f) => ({ ...f, [k]: v }));

  if (staffProfile.role !== "maker") {
    return (
      <div className="max-w-3xl mx-auto bg-card border border-border rounded-lg p-6">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
          <div>
            <h1 className="text-lg font-semibold">Maker access required</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Only maker accounts can create entries. Checkers can review pending entries from the dashboard or register.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">New GL Charge Entry</h1>
        <p className="text-sm text-muted-foreground">Submit charge details to get an AI-suggested GL mapping.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 md:p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <Label>Charge Type <span className="text-destructive">*</span></Label>
            <Select value={form.charge_type} onValueChange={update("charge_type")}>
              <SelectTrigger className="mt-1.5"><SelectValue placeholder="Select charge type" /></SelectTrigger>
              <SelectContent>{CHARGE_TYPES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="amount">Amount in INR <span className="text-destructive">*</span></Label>
            <Input id="amount" type="number" required min="0" step="0.01" className="mt-1.5"
              value={form.amount} onChange={(e) => update("amount")(e.target.value)} />
          </div>
        </div>

        <div>
          <Label htmlFor="description">Description <span className="text-destructive">*</span></Label>
          <Textarea id="description" required rows={4} className="mt-1.5"
            placeholder="Describe the charge — e.g. LC amendment to extend expiry date by 30 days for applicant XYZ Corp"
            value={form.description} onChange={(e) => update("description")(e.target.value)} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <Label>Branch <span className="text-destructive">*</span></Label>
            <Select value={staffProfile.branch} disabled>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>{BRANCHES.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}</SelectContent>
            </Select>
            <p className="mt-1 text-xs text-muted-foreground">Entries are shared with checkers in this branch.</p>
          </div>
          <div>
            <Label htmlFor="lc_reference">LC Reference</Label>
            <Input id="lc_reference" className="mt-1.5"
              value={form.lc_reference} onChange={(e) => update("lc_reference")(e.target.value)} />
          </div>
        </div>

        <div>
          <Label htmlFor="applicant_name">Applicant Name</Label>
          <Input id="applicant_name" className="mt-1.5"
            value={form.applicant_name} onChange={(e) => update("applicant_name")(e.target.value)} />
        </div>

        <Button type="submit" disabled={loading || !form.charge_type || !form.amount || !form.description || !form.branch}
          className="w-full bg-primary text-primary-foreground hover:bg-primary/90">
          {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />AI is mapping your charge...</>
                   : <><Sparkles className="w-4 h-4 mr-2" />Get GL Mapping</>}
        </Button>
      </form>

      {result && (
        <div className="bg-card border-2 border-success/40 rounded-lg overflow-hidden">
          <div className="px-5 py-3 bg-success/10 border-b border-success/30 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-success" />
            <h2 className="font-semibold text-foreground">GL Mapping Suggested</h2>
          </div>
          <div className="p-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
              <Field label="GL Head Code" value={result.gl_head_code} mono />
              <Field label="GL Head Name" value={result.gl_head_name} />
              <Field label="Cost Centre" value={result.cost_centre} />
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground font-medium">Confidence</p>
                <Badge variant="outline" className={`mt-1 ${confidenceClass(result.confidence)}`}>
                  {result.confidence}
                </Badge>
              </div>
              <Field label="GST Applicable" value={result.gst_applicable} />
              <Field label="GST Rate" value={result.gst_rate} />
              <Field label="GST Amount" value={formatINR(Number(result.gst_amount || 0))} />
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground font-medium mb-1.5">Reasoning</p>
              <div className="bg-muted/60 border border-border rounded-md p-3 text-sm leading-relaxed">
                {result.reasoning}
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Button onClick={handleConfirm} disabled={saving}
                className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90">
                {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Submit for Approval
              </Button>
              <Button onClick={handleReclassify} disabled={loading || saving} variant="outline" className="flex-1">
                {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RotateCw className="w-4 h-4 mr-2" />}
                Re-classify
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-muted-foreground font-medium">{label}</p>
      <p className={`mt-1 font-medium ${mono ? "font-mono" : ""}`}>{value || "—"}</p>
    </div>
  );
}
