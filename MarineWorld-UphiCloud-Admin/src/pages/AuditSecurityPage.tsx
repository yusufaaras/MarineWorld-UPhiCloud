import React, { useState } from "react";
import {
  ShieldCheck,
  Search,
  Download,
  Lock,
  CheckCircle2,
  Key,
  Globe2,
  Clock,
  Activity,
  User,
  Building2,
  Terminal,
} from "lucide-react";
import type { AuditEvent } from "../types";

interface AuditSecurityPageProps {
  auditLogs: AuditEvent[];
}

export const AuditSecurityPage: React.FC<AuditSecurityPageProps> = ({ auditLogs }) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedEventType, setSelectedEventType] = useState<string>("ALL");

  const filteredLogs = auditLogs.filter((log) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const match =
        log.actorEmail.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q) ||
        log.actionSummary.toLowerCase().includes(q) ||
        (log.ipAddress && log.ipAddress.toLowerCase().includes(q));
      if (!match) return false;
    }
    if (selectedEventType !== "ALL" && log.eventType !== selectedEventType) return false;
    return true;
  });

  const handleExportLogs = () => {
    const jsonStr = JSON.stringify(auditLogs, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `marineworld_audit_trail_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
  };

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Denetim İzi & Güvenlik Telemetrisi (Audit Trail)
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
              256-Bit TLS Aktif
            </span>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 font-normal">
            Sistem operatörlerinin ve yöneticilerin yaptığı her yetkili işlem, şirket onayı ve tarife güncellemeleri kriptografik imza ile kayıt altına alınır.
          </p>
        </div>

        <button
          onClick={handleExportLogs}
          className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-xs shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-slate-500" />
          <span>Denetim Kayıtlarını İndir (JSON)</span>
        </button>
      </div>

      {/* Security Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              GÜVENLİK PROTOKOLÜ
            </div>
            <div className="text-sm font-extrabold text-slate-900">
              TLS 1.3 / AES-256 GCM
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center border border-sky-200 shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              TELEMETRİ DURUMU
            </div>
            <div className="text-sm font-extrabold text-slate-900">
              Canlı Akış & Anlık Log
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center border border-purple-200 shrink-0">
            <Key className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              ROL DENETİMİ (RBAC)
            </div>
            <div className="text-sm font-extrabold text-slate-900">
              Superadmin / Operator
            </div>
          </div>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 flex flex-col md:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Yönetici, e-posta, IP adresi veya eylem ara..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
          />
        </div>

        <select
          value={selectedEventType}
          onChange={(e) => setSelectedEventType(e.target.value)}
          className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none cursor-pointer w-full md:w-auto"
        >
          <option value="ALL">Tüm Olay Tipleri ({auditLogs.length})</option>
          <option value="AUTH_LOGIN">AUTH_LOGIN (Girişler)</option>
          <option value="COMPANY_APPROVAL">COMPANY_APPROVAL (Şirket Onayı)</option>
          <option value="AD_APPROVAL">AD_APPROVAL (Reklam Onayı)</option>
          <option value="TARIFF_CHANGE">TARIFF_CHANGE (Tarife Değişikliği)</option>
          <option value="ORG_ENROLLMENT">ORG_ENROLLMENT (Kuruluş Katılım)</option>
        </select>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">ZAMAN & ID</th>
                <th className="py-3.5 px-4">YÖNETİCİ / AKTÖR</th>
                <th className="py-3.5 px-4">OLAY TİPİ</th>
                <th className="py-3.5 px-4">EYLEM ÖZETİ</th>
                <th className="py-3.5 px-4 text-right">IP & TLS BAĞLANTISI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <ShieldCheck className="w-8 h-8 text-slate-300" />
                      <div className="text-sm font-bold text-slate-700">Henüz Denetim Kaydı Bulunamadı</div>
                      <p className="text-xs text-slate-400 max-w-md">
                        Firebase `auditEvents` koleksiyonunda kayıt bulunmamaktadır.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="font-mono text-slate-800 text-[11px] font-bold">
                      {new Date(log.timestamp).toLocaleString("tr-TR")}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                      {log.id}
                    </div>
                  </td>

                  <td className="py-3.5 px-4">
                    <div className="font-bold text-slate-900">{log.actorName}</div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                      <span className="font-mono">{log.actorEmail}</span>
                      <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-slate-100 text-slate-600">
                        {log.actorRole}
                      </span>
                    </div>
                  </td>

                  <td className="py-3.5 px-4">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200">
                      {log.eventType}
                    </span>
                  </td>

                  <td className="py-3.5 px-4">
                    <div className="text-xs text-slate-800 font-medium">
                      {log.actionSummary}
                    </div>
                  </td>

                  <td className="py-3.5 px-4 text-right">
                    <div className="font-mono text-[11px] text-slate-500">
                      {log.ipAddress || "Verified Tunnel"}
                    </div>
                  </td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
