const N8N_WEBHOOK_URL =
  process.env.N8N_GL_WEBHOOK_URL || "https://kumaranurag.app.n8n.cloud/webhook/Gl-classifier";

type ApiRequest = {
  method?: string;
  body?: unknown;
};

type ApiResponse = {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => {
    json: (body: unknown) => void;
  };
};

type ChargeRequest = {
  charge_type?: string;
  amount?: number | string;
  description?: string;
  branch?: string;
};

function fallbackMapping(input: ChargeRequest, reason: string) {
  return {
    ...classifyCharge(input),
    reasoning: `Rule-based Vercel fallback was used because ${reason}. Review the suggested GL head before confirming.`,
  };
}

function classifyCharge(input: ChargeRequest) {
  const chargeType = String(input.charge_type ?? "").toLowerCase();
  const description = String(input.description ?? "").toLowerCase();
  const amount = Number(input.amount || 0);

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

  return {
    ...mapping,
    cost_centre: input.branch || "Trade Finance",
    gst_applicable: amount > 0 ? "Yes" : "No",
    gst_rate: gstRate ? "18%" : "Nil",
    gst_amount: Number(((amount * gstRate) / 100).toFixed(2)),
    reasoning: "Rule-based GL classification was used. Review the suggested GL head before confirming.",
  };
}

function normalizeGst(payload: Record<string, unknown>, input: ChargeRequest) {
  const amount = Number(input.amount || 0);
  const gstRate = amount > 0 ? 18 : 0;
  return {
    ...payload,
    gst_applicable: amount > 0 ? "Yes" : "No",
    gst_rate: gstRate ? "18%" : "Nil",
    gst_amount: Number(((amount * gstRate) / 100).toFixed(2)),
  };
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const input = (req.body ?? {}) as ChargeRequest;

  try {
    const response = await fetch(N8N_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });

    const text = await response.text();

    if (!response.ok) {
      return res.status(200).json(
        fallbackMapping(input, `n8n webhook returned ${response.status}`)
      );
    }

    if (!text.trim()) {
      return res.status(200).json(fallbackMapping(input, "n8n returned an empty response"));
    }

    try {
      const data = JSON.parse(text);
      const payload = Array.isArray(data) ? data[0] : data;
      if (!payload?.gl_head_code || payload.gl_head_code === "ERROR") {
        return res.status(200).json(fallbackMapping(input, "n8n returned incomplete JSON"));
      }
      const localMapping = classifyCharge(input);
      if (payload.gl_head_code === "GL-6099" && localMapping.gl_head_code !== "GL-6099") {
        return res.status(200).json({
          ...localMapping,
          reasoning: "Vercel corrected a generic n8n GL-6099 response using the transaction type and description.",
        });
      }
      return res.status(200).json(normalizeGst(payload, input));
    } catch {
      return res.status(200).json(fallbackMapping(input, "n8n returned non-JSON response"));
    }
  } catch (error) {
    return res.status(200).json(
      fallbackMapping(
        input,
        error instanceof Error ? error.message : "the n8n webhook could not be reached"
      )
    );
  }
}
