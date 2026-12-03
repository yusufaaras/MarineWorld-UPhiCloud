import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import {
  X,
  FileSpreadsheet,
  Upload,
  Calendar,
  User,
  Trash2,
  CheckCircle,
  Eye,
  AlertCircle,
  Layers,
  FileText,
} from 'lucide-react';
import { cls } from './ui';
import type { AppState } from '../types';
import {
  type ExchangeUploadedReport,
  fetchUploadedReportsFromFirestore,
  deleteUploadedReportFromFirestore,
  saveUploadedReportToFirestore,
} from '../lib/firestoreRepository';
import { stockImport, ensureUniqueIds, uid, now, norm } from '../lib/domain';

interface ReportsModalProps {
  open: boolean;
  onClose: () => void;
  db: AppState;
  operatorEmail?: string;
  onApplyReportToState: (nextDb: AppState, report: ExchangeUploadedReport) => Promise<void>;
  onNotify: (msg: string, isWarning?: boolean) => void;
  selectedReportId?: string | null;
  onSelectReportFilter?: (report: ExchangeUploadedReport | null) => void;
}

export function ReportsModal({
  open,
  onClose,
  db,
  operatorEmail,
  onApplyReportToState,
  onNotify,
  selectedReportId,
  onSelectReportFilter,
}: ReportsModalProps) {
  const [reports, setReports] = useState<ExchangeUploadedReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null);

  const loadReports = async () => {
    setLoading(true);
    try {
      const list = await fetchUploadedReportsFromFirestore();
      setReports(list);
    } catch {
      setReports([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      void loadReports();
    }
  }, [open]);

  if (!open) return null;

  const handleProcessFile = async (file: File) => {
    setErrorMsg('');
    if (file.size > 25 * 1024 * 1024) {
      setErrorMsg('Dosya boyutu 25 MB sınırını aşıyor.');
      return;
    }
    setUploading(true);
    try {
      const name = file.name.toLowerCase();
      let txt = '';
      if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
        const buffer = await file.arrayBuffer();
        const wb = XLSX.read(buffer, { type: 'array' });
        const chunks: string[] = [];
        wb.SheetNames.forEach((sheetName) => {
          const ws = wb.Sheets[sheetName];
          if (ws) {
            const csv = XLSX.utils.sheet_to_csv(ws, { FS: '\t' });
            if (csv.trim()) chunks.push(csv.trim());
          }
        });
        txt = chunks.join('\n');
      } else {
        txt = await file.text();
      }

      if (!txt.trim()) {
        throw new Error('Dosya içeriği boş.');
      }

      // Parse using domain stockImport with auto-creation of dealers & areas
      const out = stockImport(db, txt, {
        autoCreateFirmsAndAreas: true,
        defaultEcosystemId: db.ecosystems[0]?.id,
      });

      if (!out.added.length && !out.updated?.length && !out.autoFirms?.length) {
        if (out.bad.length) {
          throw new Error(`Geçerli hesap bulunamadı: ${out.bad[0]}`);
        }
        throw new Error('Yeni veya güncellenecek hesap bulunamadı.');
      }

      const reportId = `rep_${uid()}`;
      const allAccounts = [...out.added, ...(out.updated || [])];
      const reportDoc: ExchangeUploadedReport = {
        id: reportId,
        fileName: file.name,
        uploadedAt: now(),
        uploadedBy: operatorEmail || 'Admin / Operator',
        totalRows: allAccounts.length,
        accountsCount: allAccounts.length,
        firmsCount: out.autoFirms?.length || 0,
        areasCount: out.autoAreas?.length || 0,
        notes: `İçe aktarım: ${allAccounts.length} hesap, ${out.autoFirms?.length || 0} bayi`,
        accountEmails: allAccounts.map((a) => a.email),
        data: {
          accounts: allAccounts,
          firms: out.autoFirms,
          areas: out.autoAreas,
        },
      };

      // 1. Save report snapshot to dedicated Firebase collection
      await saveUploadedReportToFirestore(reportDoc);

      // 2. Merge into active state
      const nextDb = structuredClone(db);

      if (out.updated && out.updated.length > 0) {
        const updateMap = new Map(out.updated.map((u) => [u.id, u]));
        nextDb.accounts = nextDb.accounts.map((acc) => updateMap.get(acc.id) || acc);
      }

      if (out.added.length > 0) {
        const currentEmails = new Set(nextDb.accounts.map((a) => norm(a.email)));
        const currentIds = new Set(nextDb.accounts.map((a) => a.id));
        out.added.forEach((a) => {
          if (!currentEmails.has(norm(a.email)) && !currentIds.has(a.id)) {
            nextDb.accounts.push(a);
            currentEmails.add(norm(a.email));
            currentIds.add(a.id);
          }
        });
      }

      if (out.autoFirms && out.autoFirms.length > 0) {
        const existingFirmIds = new Set(nextDb.firms.map((f) => f.id));
        const existingFirmNames = new Set(nextDb.firms.map((f) => norm(f.name)));
        out.autoFirms.forEach((f) => {
          if (!existingFirmIds.has(f.id) && !existingFirmNames.has(norm(f.name))) {
            nextDb.firms.push(f);
            existingFirmIds.add(f.id);
            existingFirmNames.add(norm(f.name));
          }
        });
      }

      if (out.autoAreas && out.autoAreas.length > 0) {
        const existingAreaIds = new Set(nextDb.areas.map((a) => a.id));
        out.autoAreas.forEach((a) => {
          if (!existingAreaIds.has(a.id)) {
            nextDb.areas.push(a);
            existingAreaIds.add(a.id);
          }
        });
      }

      const sanitizedDb = ensureUniqueIds(nextDb);

      await onApplyReportToState(sanitizedDb, reportDoc);
      onNotify(
        `✅ Rapor yüklendi: ${file.name} (+${out.added.length} hesap, +${out.autoFirms?.length || 0} bayi). Firebase veritabanına kaydedildi.`
      );
      await loadReports();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (rep: ExchangeUploadedReport) => {
    const accCount = rep.accountEmails?.length || 0;
    const confirmMsg = accCount > 0
      ? `"${rep.fileName}" raporunu Firebase kayıtlarından silmek istediğinize emin misiniz?\n\nBu rapora ait ${accCount} adet hesap da aktif listeden temizlenecektir.`
      : `"${rep.fileName}" raporunu Firebase kayıtlarından silmek istediğinize emin misiniz?`;

    if (!window.confirm(confirmMsg)) {
      return;
    }
    try {
      await deleteUploadedReportFromFirestore(rep.id);
      setReports((prev) => prev.filter((r) => r.id !== rep.id));
      if (selectedReportId === rep.id && onSelectReportFilter) {
        onSelectReportFilter(null);
      }

      if (rep.accountEmails && rep.accountEmails.length > 0) {
        const emailsToRemove = new Set(rep.accountEmails.map((em) => norm(em)));
        const nextDb = structuredClone(db);
        const prevLen = nextDb.accounts.length;
        nextDb.accounts = nextDb.accounts.filter((a) => !emailsToRemove.has(norm(a.email)));
        if (nextDb.accounts.length !== prevLen) {
          await onApplyReportToState(nextDb, { ...rep, fileName: `${rep.fileName} (Silindi)` });
        }
      }

      onNotify('Rapor ve ilişkili hesaplar Firebase kayıtlarından silindi.');
    } catch {
      onNotify('Rapor silinirken hata oluştu.', true);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-[#10245f]/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
    >
      <div className="bg-white rounded-[14px] border border-[#d6dbe4] shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4.5 border-b border-[#e5e9f0] bg-[#fafbfd]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
            </div>
            <div>
              <h2 className="text-[17px] font-bold text-[#182033] m-0 leading-snug">
                Yüklenen Excel & CSV Raporları
              </h2>
              <p className="text-[12px] text-[#657084] m-0 mt-0.5">
                Bu panel Firebase’deki izole veritabanını kullanır; yalnızca yüklenen raporlardaki kayıtlar görüntülenir.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-1.5 rounded-md hover:bg-gray-100 text-[#657084] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {errorMsg && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[13px] flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Upload Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleProcessFile(file);
            }}
            className={`border-2 border-dashed rounded-xl p-6 text-center transition-all ${
              dragActive
                ? 'border-emerald-500 bg-emerald-50/60'
                : 'border-[#cbd5e1] hover:border-emerald-400 bg-[#f8fafc]'
            }`}
          >
            <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mb-3">
              <Upload className={`w-6 h-6 ${uploading ? 'animate-bounce' : ''}`} />
            </div>
            <h3 className="text-[15px] font-semibold text-[#182033] mb-1">
              {uploading ? 'Rapor işleniyor ve Firebase’e kaydediliyor…' : 'Yeni Excel veya CSV Raporu Yükle'}
            </h3>
            <p className="text-[12.5px] text-[#64748b] max-w-md mx-auto mb-4">
              Admin panelinden indirilen setup e-postaları, rezerve kodları ve firma bilgilerini içeren .xlsx veya .csv dosyasını buraya sürükleyin.
            </p>

            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-[13.5px] font-semibold bg-emerald-700 text-white hover:bg-emerald-800 transition-colors cursor-pointer shadow-sm">
              <FileSpreadsheet className="w-4 h-4" />
              <span>Bilgisayardan Dosya Seç</span>
              <input
                type="file"
                disabled={uploading}
                accept=".xlsx,.xls,.csv,.tsv,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleProcessFile(file);
                }}
              />
            </label>
          </div>

          {/* Uploaded Reports List */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[14.5px] font-bold text-[#182033] flex items-center gap-2 m-0">
                <Layers className="w-4 h-4 text-emerald-700" />
                <span>Kayıtlı Raporlar ({reports.length})</span>
              </h3>
              {selectedReportId && onSelectReportFilter && (
                <button
                  type="button"
                  onClick={() => onSelectReportFilter(null)}
                  className="text-[12px] text-emerald-700 hover:underline font-semibold"
                >
                  Filtreyi Temizle (Tümünü Göster)
                </button>
              )}
            </div>

            {loading ? (
              <div className="py-8 text-center text-[#64748b] text-[13px]">
                Firebase raporları yükleniyor…
              </div>
            ) : reports.length === 0 ? (
              <div className="py-10 text-center border rounded-xl bg-white border-dashed border-[#e2e8f0]">
                <FileText className="w-9 h-9 text-[#94a3b8] mx-auto mb-2 opacity-50" />
                <p className="text-[14px] font-medium text-[#475569] m-0">
                  Henüz yüklenmiş bir rapor bulunmuyor.
                </p>
                <p className="text-[12px] text-[#94a3b8] mt-1 max-w-sm mx-auto">
                  Yukarıdaki alandan ilk Excel/CSV raporunuzu yükleyerek hesapları oluşturabilir ve takip edebilirsiniz.
                </p>
              </div>
            ) : (
              <div className="border border-[#e2e8f0] rounded-xl overflow-hidden divide-y divide-[#f1f5f9] bg-white">
                {reports.map((rep) => {
                  const isSelected = selectedReportId === rep.id;
                  return (
                    <div key={rep.id} className="transition-colors">
                      <div
                        className={`p-4 flex items-center justify-between gap-3 ${
                          isSelected ? 'bg-emerald-50/70 border-l-4 border-l-emerald-600' : 'hover:bg-gray-50/80'
                        }`}
                      >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[14px] text-[#0f172a] truncate">
                            {rep.fileName}
                          </span>
                          {isSelected && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-100 text-emerald-800">
                              <CheckCircle className="w-3 h-3" /> Aktif Filtre
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-[12px] text-[#64748b]">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-[#94a3b8]" />
                            {new Date(rep.uploadedAt).toLocaleString('tr-TR')}
                          </span>
                          <span className="flex items-center gap-1">
                            <User className="w-3.5 h-3.5 text-[#94a3b8]" />
                            {rep.uploadedBy}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 mt-2">
                          <span className="inline-block px-2 py-0.5 rounded text-[11.5px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                            {rep.accountsCount} Hesap
                          </span>
                          {rep.firmsCount > 0 && (
                            <span className="inline-block px-2 py-0.5 rounded text-[11.5px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                              {rep.firmsCount} Bayi
                            </span>
                          )}
                          {rep.areasCount > 0 && (
                            <span className="inline-block px-2 py-0.5 rounded text-[11.5px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              {rep.areasCount} Saha Alanı
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {/* Toggle Preview Button */}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedReportId(
                              expandedReportId === rep.id ? null : rep.id
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-semibold bg-[#f1f5f9] text-[#334155] hover:bg-[#e2e8f0] transition-colors cursor-pointer"
                        >
                          <span>
                            {expandedReportId === rep.id
                              ? 'İçeriği Gizle'
                              : 'İçeriği Gör'}
                          </span>
                        </button>

                        {onSelectReportFilter && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectReportFilter(isSelected ? null : rep);
                              onClose();
                            }}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12.5px] font-semibold transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                : 'bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100'
                            }`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>
                              {isSelected ? 'Filtreyi Kaldır' : 'Tabloda Göster'}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDelete(rep)}
                          className="p-1.5 rounded-md text-[#94a3b8] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                          title="Raporu Firebase'den sil"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Inline Expanded Table */}
                    {expandedReportId === rep.id && (
                      <div className="bg-[#f8fafc] border-t border-[#e2e8f0] p-4">
                        <div className="flex items-center justify-between mb-2">
                          <div className="text-[12px] font-bold text-[#10245f] uppercase tracking-wider">
                            Rapor İçeriğindeki Hesap ve Şifreler ({rep.data?.accounts?.length || 0})
                          </div>
                          {onSelectReportFilter && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectReportFilter(rep);
                                onClose();
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[12px] font-semibold bg-emerald-700 text-white hover:bg-emerald-800 transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Bu Raporu Ana Tabloda Aç</span>
                            </button>
                          )}
                        </div>

                        {(!rep.data?.accounts || rep.data.accounts.length === 0) ? (
                          <div className="text-[12px] text-gray-500 italic py-2">
                            Detaylı hesap kaydı bulunamadı.
                          </div>
                        ) : (
                          <div className="overflow-x-auto border border-[#e2e8f0] rounded-lg bg-white">
                            <table className="w-full text-left text-[12px]">
                              <thead className="bg-[#f1f5f9] text-[#475569] font-semibold">
                                <tr>
                                  <th className="p-2 border-b">E-posta (Demo Mail)</th>
                                  <th className="p-2 border-b">Giriş Şifresi</th>
                                  <th className="p-2 border-b">Rezerve Kodu</th>
                                  <th className="p-2 border-b">Durum</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#f1f5f9]">
                                {rep.data.accounts.map((acc, idx) => (
                                  <tr key={acc.id || idx} className="hover:bg-gray-50">
                                    <td className="p-2 font-mono font-medium text-[#0f172a] select-all">
                                      {acc.email}
                                      {acc.claimEmail && (
                                        <div className="text-[11px] text-emerald-700">
                                          Canlı: {acc.claimEmail}
                                        </div>
                                      )}
                                    </td>
                                    <td className="p-2 font-mono text-[#10245f] font-bold select-all">
                                      {acc.vaultRef ? (
                                        <span className="bg-[#eef3fb] px-1.5 py-0.5 rounded border border-[#d2def2]">
                                          {acc.vaultRef}
                                        </span>
                                      ) : (
                                        <span className="text-gray-400 italic">Tanımlanmadı</span>
                                      )}
                                    </td>
                                    <td className="p-2 font-mono text-amber-900 font-bold select-all">
                                      {acc.reserveCode ? (
                                        <span className="bg-amber-50 px-1.5 py-0.5 rounded border border-amber-300">
                                          {acc.reserveCode}
                                        </span>
                                      ) : (
                                        <span className="text-gray-400">—</span>
                                      )}
                                    </td>
                                    <td className="p-2">
                                      <span
                                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                                          acc.status === 'Kullanılabilir'
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : acc.status === 'Devredildi'
                                              ? 'bg-blue-100 text-blue-800'
                                              : 'bg-amber-100 text-amber-800'
                                        }`}
                                      >
                                        {acc.status === 'Devredildi' ? 'SAHİPLENİLDİ' : acc.status}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-[#f8fafc] border-t border-[#e2e8f0] flex items-center justify-between">
          <span className="text-[12px] text-[#64748b]">
            Bu alandaki tüm raporlar Cloud Firestore üzerinde güvenle saklanır.
          </span>
          <button type="button" onClick={onClose} className={cls.btn}>
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
}
