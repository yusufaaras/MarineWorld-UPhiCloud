import React, { useState } from "react";
import { X, Code2, Terminal, CheckCircle2, ShieldCheck, Copy, Check, RefreshCw } from "lucide-react";

interface WebhookConsoleModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const WebhookConsoleModal: React.FC<WebhookConsoleModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const [selectedEndpoint, setSelectedEndpoint] = useState("stripe");

  if (!isOpen) return null;

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const webhookPayloads: Record<string, string> = {
    stripe: `{
  "id": "evt_1P8x9q2eZvKYlo2CSm9F10",
  "object": "event",
  "type": "customer.subscription.created",
  "data": {
    "object": {
      "id": "sub_1Ou92...",
      "customer": "cus_99348...",
      "plan": { "id": "tier_enterprise_2499", "amount": 249900, "currency": "usd" },
      "status": "active"
    }
  },
  "livemode": true,
  "created": 1727768400
}`,
    gcp: `{
  "procurementEvent": {
    "account": "accounts/marineworld-tenant-42",
    "eventType": "ENTITLEMENT_ACTIVE",
    "licenseCount": 42,
    "product": "marineworld-enterprise-sovereign-v2",
    "tier": "ENTERPRISE",
    "monthlyArrContribution": 89000
  },
  "gcpZone": "europe-west3-a",
  "verifiedSignature": "SHA256:8f4c20e..."
}`,
    ads: `{
  "escrowAgreement": {
    "contractId": "escrow-ad-monaco-01",
    "sponsor": "Crust Group Maritime Materials",
    "slot": "DIGITAL_PROPERTY_FLAGSHIP",
    "monthlyDeposit": 2500,
    "payoutStatus": "DISPERSED_TO_TREASURY"
  }
}`,
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#0b1324] text-white rounded-2xl shadow-2xl border border-slate-800 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center font-mono">
              &gt;_
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold text-white">
                  Canlı Webhook & Telemetri Konsolu
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-800">
                  LIVE STREAM
                </span>
              </div>
              <p className="text-xs text-slate-400 font-normal">
                Stripe, Google Cloud Marketplace ve Escrow ödeme ağ geçitlerinin anlık telemetrisi.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab selector */}
        <div className="p-4 border-b border-slate-800 flex items-center gap-2 bg-slate-950/50">
          <button
            onClick={() => setSelectedEndpoint("stripe")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              selectedEndpoint === "stripe"
                ? "bg-purple-600 text-white shadow-sm"
                : "text-slate-400 hover:bg-slate-800"
            }`}
          >
            1. Stripe Webhook (514 Abone)
          </button>
          <button
            onClick={() => setSelectedEndpoint("gcp")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              selectedEndpoint === "gcp"
                ? "bg-sky-600 text-white shadow-sm"
                : "text-slate-400 hover:bg-slate-800"
            }`}
          >
            2. GCP Procurement
          </button>
          <button
            onClick={() => setSelectedEndpoint("ads")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              selectedEndpoint === "ads"
                ? "bg-amber-600 text-white shadow-sm"
                : "text-slate-400 hover:bg-slate-800"
            }`}
          >
            3. Ads Escrow Gateway
          </button>
        </div>

        {/* Payload display */}
        <div className="p-5 space-y-3 font-mono text-xs">
          <div className="flex items-center justify-between text-slate-400">
            <span>Canlı Gelen JSON Veri Akışı:</span>
            <button
              onClick={() => handleCopy(webhookPayloads[selectedEndpoint])}
              className="flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? "Kopyalandı" : "JSON Kopyala"}</span>
            </button>
          </div>

          <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-emerald-400 overflow-x-auto text-[11px] leading-relaxed max-h-60">
            {webhookPayloads[selectedEndpoint]}
          </pre>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-2 text-emerald-400 font-semibold">
            <CheckCircle2 className="w-4 h-4" />
            <span>Webhook Uç Noktaları 200 OK ile Dinliyor</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
};
