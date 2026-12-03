import React, { useMemo, useRef, useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  Building2,
  Calendar,
  Check,
  CheckCircle,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Globe,
  Key,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import {
  ACCOUNT_STATES,
  ASSIGN,
  CURRENCIES,
  OPS,
  OS_STAGES,
  USES,
  active,
  amounts,
  areaName,
  canWriteFinance,
  canWriteOperations,
  canWriteSecrets,
  conflictPairs,
  downloadFile,
  ecoName,
  ecoSubtitle,
  exportAreasCsv,
  exportFinanceCsv,
  exportOSCsv,
  findArea,
  findEco,
  findFirm,
  initCommercial,
  logHistory,
  migrateLegacy,
  money,
  norm,
  now,
  operatorShare,
  osName,
  osRows,
  paid,
  receiptStatus,
  round,
  slugify,
  stockImport,
  targetEntity,
  targetFirm,
  targetLabel,
  uid,
  ensureUniqueIds,
  validateBackup,
} from '../lib/domain';
import {
  type ExchangeUploadedReport,
  fetchUploadedReportsFromFirestore,
  deleteUploadedReportFromFirestore,
  saveUploadedReportToFirestore,
} from '../lib/firestoreRepository';
import type {
  AppState,
  Ecosystem,
  FranchiseArea,
  ModalState,
  RoleName,
  StockAccount,
  TabId,
  UserPermissions,
} from '../types';
import {
  cls,
  NoticeBox,
  SafeExternalLink,
  StatCard,
  StatusBadge,
} from './ui';

interface DashboardSectionsProps {
  tab: TabId;
  db: AppState;
  role: RoleName;
  permissions: UserPermissions;
  lastSaveInfo: string;
  onOpenModal: (modal: ModalState) => void;
  onSaveState: (nextDb: AppState, message: string) => Promise<void>;
  onNotify: (msg: string, isWarning?: boolean) => void;
  onCopyText: (value: string) => void;
  onAskConfirm: (message: string, onConfirm: () => void) => void;
  onOpenReportsModal?: () => void;
  activeReportName?: string | null;
  onClearReportFilter?: () => void;
  onSelectReportFilter?: (report: ExchangeUploadedReport | null) => void;
  selectedReportId?: string | null;
  onApplyReportToState?: (nextDb: AppState, report: ExchangeUploadedReport) => Promise<void>;
  operatorEmail?: string;
}

export function DashboardSections({
  tab,
  db,
  role,
  permissions,
  lastSaveInfo,
  onOpenModal,
  onSaveState,
  onNotify,
  onCopyText,
  onAskConfirm,
  onOpenReportsModal,
  activeReportName,
  onClearReportFilter,
  onSelectReportFilter,
  selectedReportId,
  onApplyReportToState,
  operatorEmail,
}: DashboardSectionsProps) {
  const canOps = canWriteOperations(role);
  const canSecrets = canWriteSecrets(permissions, role);
  const canFin = canWriteFinance(permissions, role);

  // Filter states
  const [ecoSearch, setEcoSearch] = useState('');
  const [ecoKind, setEcoKind] = useState('');
  const [ecoCategory, setEcoCategory] = useState('');

  const [areaSearch, setAreaSearch] = useState('');
  const [areaKind, setAreaKind] = useState('');
  const [areaStatus, setAreaStatus] = useState('');
  const [areaOp, setAreaOp] = useState('');

  const [stockSearch, setStockSearch] = useState('');
  const [stockType, setStockType] = useState('');
  const [stockState, setStockState] = useState('');
  const [showPasswords, setShowPasswords] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (text: string, key: string, label = 'Kopyalandı') => {
    if (!text) return;
    if (onCopyText) {
      onCopyText(text);
    } else {
      navigator.clipboard.writeText(text);
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
    onNotify(`${label}: ${text}`);
  };

  const togglePassword = (accId: string) => {
    setShowPasswords((prev) => ({ ...prev, [accId]: !prev[accId] }));
  };

  const [financeSearch, setFinanceSearch] = useState('');
  const [financeCurrency, setFinanceCurrency] = useState('');

  const [osSearch, setOsSearch] = useState('');
  const [osStageFilter, setOsStageFilter] = useState('');

  const [firmSearch, setFirmSearch] = useState('');

  const [uploadedReports, setUploadedReports] = useState<ExchangeUploadedReport[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [uploadingReport, setUploadingReport] = useState(false);
  const [reportsError, setReportsError] = useState('');
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null);

  const loadFirebaseReports = async () => {
    setLoadingReports(true);
    try {
      const list = await fetchUploadedReportsFromFirestore();
      setUploadedReports(list);
    } catch {
      setUploadedReports([]);
    } finally {
      setLoadingReports(false);
    }
  };

  useEffect(() => {
    if (tab === 'reports') {
      void loadFirebaseReports();
    }
  }, [tab]);

  const categories = useMemo(() => Object.keys(db?.groups || {}), [db?.groups]);
  const [groupCategory, setGroupCategory] = useState(
    () => Object.keys(db?.groups || {})[0] || 'Motor Yachts'
  );
  const [newGroup, setNewGroup] = useState('');
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Filtered areas (also used by Settings Excel export)
  const visibleAreas = useMemo(() => {
    const q = norm(areaSearch);
    return active(db.areas).filter((a) => {
      const k =
        a.model === 'independent'
          ? 'independent'
          : findEco(db, a.ecosystemId)?.kind;
      if (areaKind && k !== areaKind) return false;
      if (areaStatus && a.assignment !== areaStatus) return false;
      if (areaOp && a.operation !== areaOp) return false;
      if (!q) return true;
      const haystack = norm(
        [
          areaName(db, a),
          findFirm(db, a.firmId)?.name,
          a.country,
          a.region,
          a.city,
          a.digitalId,
          a.uses.join(' '),
          a.subgroups.join(' '),
        ].join(' ')
      );
      return haystack.includes(q);
    });
  }, [db, areaSearch, areaKind, areaStatus, areaOp]);

  // Archive handler
  const handleArchive = (kind: 'area' | 'firm' | 'eco', id: string) => {
    if (
      kind === 'firm' &&
      (active(db.areas).some((a) => a.firmId === id) ||
        active(db.ecosystems).some((e) => e.operatorId === id))
    ) {
      onNotify(
        'Önce işletmecinin bağlı firma alanlarını devredin veya arşivleyin.',
        true
      );
      return;
    }
    if (
      kind === 'eco' &&
      active(db.areas).some((a) => a.ecosystemId === id)
    ) {
      onNotify(
        'Önce ekosistem altındaki firma alanlarını arşivleyin.',
        true
      );
      return;
    }
    if (kind === 'area' && active(db.areas).some((a) => a.parentId === id)) {
      onNotify(
        'Önce bağlı alt franchise alanlarını düzenleyin veya arşivleyin.',
        true
      );
      return;
    }

    const nextDb = structuredClone(db);
    const list =
      kind === 'area'
        ? nextDb.areas
        : kind === 'firm'
          ? nextDb.firms
          : nextDb.ecosystems;
    const item = list.find((x) => x.id === id);
    if (!item) return;
    item.archived = true;
    logHistory(
      nextDb,
      'Arşivlendi',
      kind,
      id,
      kind === 'area' ? areaName(nextDb, item as FranchiseArea) : item.name
    );
    void onSaveState(nextDb, 'Kayıt arşivlendi. Arşivden geri alınabilir.');
  };

  const handleRestore = (kind: 'area' | 'firm' | 'eco', id: string) => {
    const nextDb = structuredClone(db);
    const list =
      kind === 'area'
        ? nextDb.areas
        : kind === 'firm'
          ? nextDb.firms
          : nextDb.ecosystems;
    const item = list.find((x) => x.id === id);
    if (!item) return;

    if (kind === 'area') {
      const areaItem = item as FranchiseArea;
      if (
        findEco(nextDb, areaItem.ecosystemId)?.archived ||
        findFirm(nextDb, areaItem.firmId)?.archived ||
        findArea(nextDb, areaItem.parentId)?.archived
      ) {
        onNotify(
          'Önce bağlı ekosistem, işletmeci veya üst alanı geri alın.',
          true
        );
        return;
      }
    }

    item.archived = false;
    logHistory(
      nextDb,
      'Geri alındı',
      kind,
      id,
      kind === 'area' ? areaName(nextDb, item as FranchiseArea) : item.name
    );
    void onSaveState(nextDb, 'Kayıt geri alındı.');
  };

  const handleReleaseAccount = (id: string) => {
    const acc = db.accounts.find((a) => a.id === id);
    if (!acc || acc.status !== 'Rezerve' || acc.everUsed) {
      onNotify('Yalnız OS’de kullanılmamış rezervasyon çözülebilir.', true);
      return;
    }

    onAskConfirm(
      'Bu hesap OS’de henüz kullanılmadı mı? Onaylarsanız rezervasyon çözülüp tekrar kullanılabilir stoğuna alınır.',
      () => {
        const nextDb = structuredClone(db);
        const targetAcc = nextDb.accounts.find((a) => a.id === id);
        if (!targetAcc) return;
        const t = targetEntity(nextDb, targetAcc.target);
        if (t?.os?.stockId === id) {
          delete t.os.stockId;
          t.os.loginEmail = '';
          t.os.reserveCode = '';
        }
        targetAcc.target = '';
        targetAcc.firmId = '';
        targetAcc.assignedAt = '';
        targetAcc.status = 'Kullanılabilir';
        logHistory(
          nextDb,
          'Kullanılmamış rezervasyon çözüldü',
          'account',
          id,
          targetAcc.email
        );
        void onSaveState(nextDb, 'Hesap kullanılabilir stoğuna döndü.');
      }
    );
  };

  const handleDeleteAccount = (accId: string, email: string) => {
    onAskConfirm(
      `"${email}" OS kurulum hesabını stok listesinden kalıcı olarak silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`,
      () => {
        const nextDb = structuredClone(db);
        nextDb.accounts = nextDb.accounts.filter((a) => a.id !== accId);
        nextDb.firms.forEach((f) => {
          if (f.os?.stockId === accId) {
            delete f.os;
          }
        });
        nextDb.areas.forEach((a) => {
          if (a.os?.stockId === accId) {
            delete a.os;
          }
        });
        logHistory(nextDb, 'OS hesabı silindi', 'account', accId, email);
        void onSaveState(nextDb, `"${email}" hesabı başarıyla silindi.`);
      }
    );
  };

  const handleClearAccounts = (targetAccounts: StockAccount[]) => {
    const count = targetAccounts.length;
    if (count === 0) return;
    const label = activeReportName ? `"${activeReportName}" raporundaki ${count} hesabı` : `tablodaki ${count} hesabı`;
    onAskConfirm(
      `DİKKAT: ${label} kalıcı olarak silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`,
      () => {
        const nextDb = structuredClone(db);
        const idsToDelete = new Set(targetAccounts.map((a) => a.id));
        nextDb.accounts = nextDb.accounts.filter((a) => !idsToDelete.has(a.id));
        nextDb.firms.forEach((f) => {
          if (f.os?.stockId && idsToDelete.has(f.os.stockId)) {
            delete f.os;
          }
        });
        nextDb.areas.forEach((a) => {
          if (a.os?.stockId && idsToDelete.has(a.os.stockId)) {
            delete a.os;
          }
        });
        logHistory(nextDb, `${count} adet OS hesabı toplu silindi`, 'account', 'bulk', label);
        void onSaveState(nextDb, `${count} adet OS hesabı başarıyla silindi.`);
      }
    );
  };

  const handleArchivePrice = (id: string) => {
    const nextDb = structuredClone(db);
    const p = nextDb.prices.find((item) => item.id === id);
    if (!p) return;
    p.archived = true;
    logHistory(nextDb, 'Fiyat kuralı arşivlendi', 'price', id, p.name);
    void onSaveState(
      nextDb,
      'Fiyat kuralı arşivlendi; önceki satışlar korundu.'
    );
  };

  const handleCancelSale = (id: string) => {
    if (db.receipts.some((r) => r.saleId === id && !r.voided)) {
      onNotify(
        'Ödeme kaydı bulunan satış iptal edilemez. Önce gerçek iade veya hatalı kayıt düzeltmesini tamamlayın.',
        true
      );
      return;
    }
    const nextDb = structuredClone(db);
    const s = nextDb.sales.find((item) => item.id === id);
    if (!s) return;
    s.cancelled = true;
    logHistory(nextDb, 'Satış iptal edildi', 'sale', id, s.number);
    void onSaveState(nextDb, 'Satış kaydı iptal edildi.');
  };

  const handleVoidReceipt = (id: string) => {
    const r = db.receipts.find((item) => item.id === id);
    if (!r || r.voided) return;
    if (r.kind === 'Müşteri ödemesi') {
      const s = db.sales.find((item) => item.id === r.saleId);
      if (s && paid(db, s).net - r.amount < 0) {
        onNotify('Önce bu ödemeye bağlı iade kaydını düzeltin.', true);
        return;
      }
    }
    const nextDb = structuredClone(db);
    const targetRec = nextDb.receipts.find((item) => item.id === id);
    if (!targetRec) return;
    targetRec.voided = true;
    targetRec.voidedAt = now();
    logHistory(
      nextDb,
      'Ödeme kaydı geçersizleştirildi',
      'receipt',
      id,
      targetRec.reference
    );
    void onSaveState(
      nextDb,
      'Takip kaydı geçersizleştirildi. Gerçek ödeme/iade yapılmadı.'
    );
  };

  // TAB: OVERVIEW
  if (tab === 'overview') {
    const activeAreas = active(db.areas);
    const activeEcos = active(db.ecosystems);
    const pairs = conflictPairs(db);
    const today = new Date().toISOString().slice(0, 10);
    const limit = new Date(Date.now() + 90 * 86400000)
      .toISOString()
      .slice(0, 10);
    const dueRenewals = activeAreas.filter(
      (a) => a.renewal && a.renewal <= limit && a.assignment !== 'Sona erdi'
    );
    const pendingSetup = activeAreas.filter(
      (a) => a.assignment === 'Atandı' && a.operation !== 'Aktif'
    );

    const stats: Array<[string, number]> = [
      ['Aktif ekosistem', activeEcos.filter((e) => e.status === 'Aktif').length],
      [
        'Planlı boş alan',
        activeAreas.filter((a) => a.assignment === 'Atanmadı').length,
      ],
      [
        'Görüşme / rezervasyon',
        activeAreas.filter((a) =>
          ['Görüşülüyor', 'Rezerve'].includes(a.assignment)
        ).length,
      ],
      [
        'Aktif firma alanı',
        activeAreas.filter((a) => a.operation === 'Aktif').length,
      ],
      ['Kapsam uyarısı', pairs.length],
    ];

    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
          {stats.map(([label, val]) => (
            <StatCard key={label} label={label} value={val} />
          ))}
        </div>

        <div className={cls.panel}>
          <h2 className="text-[19px] font-bold text-[#182033] mb-3.5">
            İşletim modeli
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div className="p-3.5 rounded-[10px] bg-[#fafbfd] border border-[#e0e5ec]">
              <span className={cls.eyebrow}>Global operatör</span>
              <h3 className="text-[15.5px] font-bold text-[#182033] mt-1 mb-1">
                ARGENTO Digital Marine City
              </h3>
              <p className="text-[13px] text-[#657084] m-0">
                Ekosistemleri ve franchise ağını yönetir.
              </p>
            </div>
            <div className="p-3.5 rounded-[10px] bg-[#fafbfd] border border-[#e0e5ec]">
              <span className={cls.eyebrow}>Gerçek işletmeci</span>
              <h3 className="text-[15.5px] font-bold text-[#182033] mt-1 mb-1">
                Bir hukuki firma kaydı
              </h3>
              <p className="text-[13px] text-[#657084] m-0">
                Aynı işletmeci birden fazla marka ve kategoride çalışabilir.
              </p>
            </div>
            <div className="p-3.5 rounded-[10px] bg-[#fafbfd] border border-[#e0e5ec]">
              <span className={cls.eyebrow}>Her ekosistemde ayrı firma</span>
              <h3 className="text-[15.5px] font-bold text-[#182033] mt-1 mb-1">
                Ayrı AI-native işletim alanı
              </h3>
              <p className="text-[13px] text-[#657084] m-0">
                Her marka/kategori için ayrı kimlik, URL, portföy, hizmetler ve
                RFQ akışı.
              </p>
            </div>
          </div>

          <NoticeBox>
            <strong>ABC Yachting Ltd.</strong>
            <br />
            MARINE EXCHANGE | AZIMUT · Antalya → ayrı firma alanı
            <br />
            MARINE EXCHANGE | LAGOON · Antalya → ayrı firma alanı
            <br />
            MARINE EXCHANGE | CATAMARANS & MULTIHULLS · Bodrum → ayrı firma
            alanı
            <br />
            <span className="text-[12px] text-[#657084] block mt-1">
              Örnek isimlerdir. Her alan kendi ekosistemine ve gerçek
              işletmecisine bağlanır.
            </span>
          </NoticeBox>
        </div>

        <div className={cls.panel}>
          <h2 className="text-[19px] font-bold text-[#182033] m-0">
            Taraflar ve işleyiş
          </h2>
          <p className="text-[13px] text-[#657084] mt-1 mb-3.5">
            New / Pre-Owned / Charter / Owner Portfolio / Services
          </p>
          <div className="overflow-x-auto border border-[#e0e5ec] rounded-[10px]">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr>
                  <th className={`${cls.th} w-[210px]`}>TARAF</th>
                  <th className={cls.th}>İŞLEVİ</th>
                </tr>
              </thead>
              <tbody>
                <tr className="hover:bg-[#f8fafc]/70">
                  <td className={cls.td}>
                    <strong>ARGENTO</strong>
                  </td>
                  <td className={cls.td}>
                    Markaya özel ekosistemi kurar, altyapıyı ve ağ standartlarını
                    sağlar, yerel işletme haklarını verir.
                  </td>
                </tr>
                <tr className="hover:bg-[#f8fafc]/70">
                  <td className={cls.td}>
                    <strong>Yerel franchise firması</strong>
                  </td>
                  <td className={cls.td}>
                    Kendi AI-native şirket alanını, portföyünü, envanterini ve
                    müşteri ilişkilerini yönetir.
                  </td>
                </tr>
                <tr className="hover:bg-[#f8fafc]/70">
                  <td className={cls.td}>
                    <strong>Global ekosistem</strong>
                  </td>
                  <td className={cls.td}>
                    Firmaların kaynaklarından yönettiği portföyleri dünya
                    çapında erişime açar.
                  </td>
                </tr>
                <tr className="hover:bg-[#f8fafc]/70">
                  <td className={`${cls.td} border-b-0`}>
                    <strong>Ticari işlem</strong>
                  </td>
                  <td className={`${cls.td} border-b-0`}>
                    Talebi alan firma, kendi satış veya aracılık yetkisi
                    kapsamında görüşmeyi ve işlemi yürütür.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={cls.panel}>
            <h2 className="text-[18px] font-bold text-[#182033] mb-3">
              Kurulum bekleyen atamalar
            </h2>
            {pendingSetup.length === 0 ? (
              <p className="text-[13.5px] text-[#657084] m-0">
                Bekleyen atama yok.
              </p>
            ) : (
              <div className="divide-y divide-[#e0e5ec]">
                {pendingSetup.map((a) => (
                  <div
                    key={a.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <strong className="text-[13.5px] text-[#182033] block truncate">
                        {areaName(db, a)}
                      </strong>
                      <span className="text-[12px] text-[#657084]">
                        {a.operation}
                      </span>
                    </div>
                    {canOps && (
                      <button
                        type="button"
                        onClick={() => onOpenModal({ kind: 'area', id: a.id })}
                        className={cls.btnSm}
                      >
                        Aç
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={cls.panel}>
            <h2 className="text-[18px] font-bold text-[#182033] mb-3">
              90 gün içindeki yenilemeler
            </h2>
            {dueRenewals.length === 0 ? (
              <p className="text-[13.5px] text-[#657084] m-0">
                Yaklaşan yenileme yok.
              </p>
            ) : (
              <div className="divide-y divide-[#e0e5ec]">
                {dueRenewals.map((a) => (
                  <div
                    key={a.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex items-center gap-2 flex-wrap">
                      <span className="text-[13.5px] font-medium text-[#182033]">
                        {areaName(db, a)}
                      </span>
                      <StatusBadge
                        tone={a.renewal >= today ? 'green' : 'amber'}
                      >
                        <span className="tabular-nums">{a.renewal}</span>
                      </StatusBadge>
                    </div>
                    {canOps && (
                      <button
                        type="button"
                        onClick={() => onOpenModal({ kind: 'area', id: a.id })}
                        className={cls.btnSm}
                      >
                        Aç
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className={cls.panel}>
          <h2 className="text-[18px] font-bold text-[#182033] m-0">
            Kapsam çakışması uyarıları
          </h2>
          <p className="text-[13px] text-[#657084] mt-1.5 mb-3">
            Aynı kategori, ortak faaliyet ve örtüşen marka/coğrafya kapsamında
            münhasırlık varsa uyarılır. Bölge kontrolü girilen ülke, bölge ve
            şehir bilgilerine dayanır; harita sınırları hesaplanmaz. Tarih
            aralıkları ayrıca değerlendirilmelidir.
          </p>
          {pairs.length === 0 ? (
            <p className="text-[13.5px] text-[#657084] m-0">
              Tespit edilen çakışma yok.
            </p>
          ) : (
            <div className="space-y-2.5">
              {pairs.map(([a, b]) => (
                <NoticeBox key={`${a.id}-${b.id}`} variant="warning">
                  <div className="font-medium">
                    {areaName(db, a)} ↔ {areaName(db, b)}
                  </div>
                  {canOps && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      <button
                        type="button"
                        onClick={() => onOpenModal({ kind: 'area', id: a.id })}
                        className={cls.btnSm}
                      >
                        İlk alanı aç
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenModal({ kind: 'area', id: b.id })}
                        className={cls.btnSm}
                      >
                        İkinci alanı aç
                      </button>
                    </div>
                  )}
                </NoticeBox>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // TAB: ECOSYSTEMS
  if (tab === 'ecosystems') {
    const q = norm(ecoSearch);
    const list = active(db.ecosystems).filter(
      (e) =>
        (!ecoKind || e.kind === ecoKind) &&
        (!ecoCategory || e.categories.includes(ecoCategory)) &&
        norm(`${e.name} ${e.categories.join(' ')}`).includes(q)
    );

    return (
      <div className={cls.panel}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[19px] font-bold text-[#182033] m-0">
              Global ekosistemler
            </h2>
            <p className="text-[13.5px] text-[#657084] mt-1 mb-0">
              Markaya özel ve çok markalı kategori merkezleri. Bir marka birden
              fazla teknik kategoriyle ilişkilendirilebilir; tek global
              ekosistem kaydı korunur.
            </p>
          </div>
          {canOps && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onAskConfirm(
                    "78 hazır marka ve kategori ekosistemi ile franchise alanlarını veritabanına eşitlemek ve kaydetmek istiyor musunuz?",
                    () => {
                      const updatedDb = initCommercial(db);
                      void onSaveState(updatedDb, "78 hazır global ekosistem ve franchise alanları senkronize edildi.");
                      onNotify("78 hazır ekosistem ve franchise alanları başarıyla eşitlendi ve kaydedildi.");
                    }
                  );
                }}
                className={cls.btn}
                title="Tüm 78 hazır ekosistemi ve varsayılan alanları eşitle"
              >
                <Layers className="w-4 h-4 text-[#0284c7]" />
                <span>78 Hazır Alanı Eşitle</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenModal({ kind: 'eco' })}
                className={cls.btnPrimary}
              >
                <Plus className="w-4 h-4" />
                <span>Ekosistem ekle</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 mt-4 mb-2.5">
          <input
            type="text"
            aria-label="Ekosistem ara"
            placeholder="Marka veya kategori ara…"
            value={ecoSearch}
            onChange={(e) => setEcoSearch(e.target.value)}
            className={cls.input}
          />
          <select
            aria-label="Ekosistem türü filtresi"
            value={ecoKind}
            onChange={(e) => setEcoKind(e.target.value)}
            className={cls.select}
          >
            <option value="">Tüm türler</option>
            <option value="brand">Markaya özel</option>
            <option value="category">Çok markalı kategori</option>
          </select>
          <select
            aria-label="Ekosistem kategori filtresi"
            value={ecoCategory}
            onChange={(e) => setEcoCategory(e.target.value)}
            className={cls.select}
          >
            <option value="">Tüm kategoriler</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <p className="text-[12px] text-[#657084] tabular-nums mb-3.5">
          {list.length} ekosistem
        </p>

        {list.length === 0 ? (
          <div className="py-10 text-center text-[#657084]">
            Ekosistem bulunamadı.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {list.map((e) => {
              const linkedCount = active(db.areas).filter(
                (a) => a.ecosystemId === e.id
              ).length;
              return (
                <article
                  key={e.id}
                  className="bg-white border border-[#e0e5ec] rounded-[12px] p-4 flex flex-col justify-between"
                >
                  <div>
                    <span className={cls.eyebrow}>
                      {e.model === 'private' ? 'Özel ekosistem · ' : ''}
                      {e.kind === 'brand'
                        ? 'Markaya özel'
                        : 'Çok markalı kategori'}
                    </span>
                    <h3 className="text-[16px] font-bold text-[#182033] mt-1 mb-1 break-words">
                      {ecoName(e)}
                    </h3>
                    <div className="text-[13px] text-[#182033]">
                      {ecoSubtitle(e)}
                    </div>
                    <div className="text-[12px] text-[#657084] my-2">
                      {USES.join(' / ')}
                    </div>
                    <div className="text-[12px] text-[#657084]">
                      {e.model === 'private'
                        ? `Kurulum: ${e.setupBy || 'ARGENTO Digital Marine City'}`
                        : 'Operated by ARGENTO Digital Marine City'}
                    </div>
                    {e.model === 'private' && (
                      <p className="text-[12.5px] text-[#657084] mt-2 mb-0">
                        Yönetim yetkilisi: {e.owner || 'Belirlenmedi'}
                        <br />
                        İşletmeci:{' '}
                        {findFirm(db, e.operatorId)?.name || 'Belirlenmedi'}
                      </p>
                    )}
                    <div className="mt-2.5">
                      <StatusBadge
                        tone={e.status === 'Aktif' ? 'green' : 'neutral'}
                      >
                        {e.status}
                      </StatusBadge>
                      <StatusBadge>
                        <span className="tabular-nums">
                          {linkedCount} firma alanı
                        </span>
                      </StatusBadge>
                    </div>
                    <div className="text-[12px] text-[#657084] mt-1.5">
                      {e.categories.join(' · ')}
                      <br />
                      <span className="font-mono text-[11px]">ID: {e.id}</span>
                    </div>
                    <SafeExternalLink url={e.url} label="Ekosistemi aç" />
                  </div>

                  {canOps && (
                    <div className="flex flex-wrap gap-1.5 mt-3.5 pt-3 border-t border-[#e0e5ec]">
                      <button
                        type="button"
                        onClick={() => onOpenModal({ kind: 'eco', id: e.id })}
                        className={cls.btnSm}
                      >
                        Düzenle
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenModal({
                            kind: 'area',
                            preset: { ecosystemId: e.id },
                          })
                        }
                        className={cls.btnSm}
                      >
                        + Firma / franchise alanı
                      </button>
                      <button
                        type="button"
                        onClick={() => handleArchive('eco', e.id)}
                        className={cls.btnDangerSm}
                      >
                        Arşivle
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // TAB: AREAS
  if (tab === 'areas') {
    return (
      <div className={cls.panel}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[19px] font-bold text-[#182033] m-0">
              Ekosistem altındaki bağımsız firma alanları
            </h2>
            <p className="text-[13.5px] text-[#657084] mt-1 mb-0">
              Her marka veya kategori işletimi için ayrı AI-native firma alanı,
              Digital ID, URL ve operasyon kaydı. Aynı gerçek firma bu alanların
              birden fazlasını işletebilir.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => exportAreasCsv(db, visibleAreas)}
              className={cls.btn}
            >
              <Download className="w-4 h-4" />
              <span>CSV indir</span>
            </button>
            {canOps && (
              <button
                type="button"
                onClick={() => onOpenModal({ kind: 'area' })}
                className={cls.btnPrimary}
              >
                <Plus className="w-4 h-4" />
                <span>Firma / franchise alanı</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mt-4 mb-2.5">
          <input
            type="text"
            aria-label="Firma alanı ara"
            placeholder="Marka, firma, ülke, şehir, ID ara…"
            value={areaSearch}
            onChange={(e) => setAreaSearch(e.target.value)}
            className={cls.input}
          />
          <select
            aria-label="Alan türü filtresi"
            value={areaKind}
            onChange={(e) => setAreaKind(e.target.value)}
            className={cls.select}
          >
            <option value="">Tüm ekosistem türleri</option>
            <option value="brand">Markaya özel</option>
            <option value="category">Çok markalı kategori</option>
            <option value="independent">Bağımsız şirket</option>
          </select>
          <select
            aria-label="Atama filtresi"
            value={areaStatus}
            onChange={(e) => setAreaStatus(e.target.value)}
            className={cls.select}
          >
            <option value="">Tüm atamalar</option>
            {ASSIGN.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <select
            aria-label="Operasyon filtresi"
            value={areaOp}
            onChange={(e) => setAreaOp(e.target.value)}
            className={cls.select}
          >
            <option value="">Tüm operasyonlar</option>
            {OPS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <p className="text-[12px] text-[#657084] tabular-nums mb-3.5">
          {visibleAreas.length} firma / franchise alanı
        </p>

        <div className={cls.tableWrap}>
          <table className={cls.table}>
            <thead>
              <tr>
                <th className={cls.th}>FİRMA ALANI / EKOSİSTEM</th>
                <th className={cls.th}>COĞRAFYA / HAK</th>
                <th className={cls.th}>İŞLETMECİ</th>
                <th className={cls.th}>ATAMA / OPERASYON</th>
                {canOps && <th className={cls.th}>İŞLEM</th>}
              </tr>
            </thead>
            <tbody>
              {visibleAreas.length === 0 ? (
                <tr>
                  <td
                    colSpan={canOps ? 5 : 4}
                    className="p-8 text-center text-[#657084]"
                  >
                    Kayıt bulunamadı.
                  </td>
                </tr>
              ) : (
                visibleAreas.map((a) => {
                  const linkedEco = findEco(db, a.ecosystemId);
                  return (
                    <tr key={a.id} className="hover:bg-[#f8fafc]/70">
                      <td className={cls.td}>
                        <strong className="text-[#182033] block">
                          {areaName(db, a)}
                        </strong>
                        <span className="text-[12px] text-[#657084] block">
                          {a.category} ·{' '}
                          {a.model === 'independent'
                            ? 'Bağımsız şirket'
                            : linkedEco?.model === 'private'
                              ? 'Özel ekosistem şirketi'
                              : linkedEco?.kind === 'brand'
                                ? 'Markaya özel'
                                : 'Çok markalı kategori'}
                        </span>
                        <span className="text-[12px] text-[#657084] block">
                          {a.uses.join(' / ')}
                        </span>
                        {a.subgroups.length > 0 && (
                          <span className="text-[12px] text-[#657084] block">
                            {a.subgroups.join(' · ')}
                          </span>
                        )}
                        <span className="text-[12px] text-[#657084] block font-mono">
                          {a.digitalId || 'Digital ID henüz girilmedi'}
                        </span>
                        <SafeExternalLink
                          url={a.url}
                          label="Firma alanını aç"
                          compact
                        />
                      </td>
                      <td className={cls.td}>
                        <div>
                          {[a.country, a.region, a.city]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                        <span className="text-[12px] text-[#657084] block">
                          {a.territory} · {a.exclusivity}
                        </span>
                        <span className="text-[12px] text-[#657084] block">
                          {a.parentId
                            ? `Üst alan: ${areaName(db, findArea(db, a.parentId))}`
                            : a.model === 'independent' ||
                                linkedEco?.model === 'private'
                              ? 'Üst işletim alanı yok'
                              : 'Doğrudan ARGENTO’ya bağlı'}
                        </span>
                      </td>
                      <td className={cls.td}>
                        <div>
                          {findFirm(db, a.firmId)?.name || 'Atanmadı'}
                        </div>
                        <span className="text-[12px] text-[#657084] block">
                          {a.contract
                            ? `Sözleşme: ${a.contract}`
                            : 'Sözleşme referansı yok'}
                        </span>
                      </td>
                      <td className={cls.td}>
                        <StatusBadge
                          tone={a.assignment === 'Atandı' ? 'green' : 'neutral'}
                        >
                          {a.assignment}
                        </StatusBadge>
                        <StatusBadge
                          tone={a.operation === 'Aktif' ? 'green' : 'neutral'}
                        >
                          {a.operation}
                        </StatusBadge>
                      </td>
                      {canOps && (
                        <td className={cls.td}>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                onOpenModal({ kind: 'area', id: a.id })
                              }
                              className={cls.btnSm}
                            >
                              Düzenle
                            </button>
                            <button
                              type="button"
                              onClick={() => handleArchive('area', a.id)}
                              className={cls.btnDangerSm}
                            >
                              Arşivle
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // TAB: STOCK
  if (tab === 'stock') {
    const getAccountDetails = (a: StockAccount) => {
      const area = a.target?.startsWith('area:') ? findArea(db, a.target.slice(5)) : undefined;
      const eco = a.target?.startsWith('eco:') ? findEco(db, a.target.slice(4)) : undefined;
      const firm = findFirm(db, area?.firmId || a.firmId);

      const companyName =
        area?.os?.name ||
        firm?.name ||
        (area?.name ? area.name.replace(/\s*\([^)]*\)\s*$/, '') : '') ||
        eco?.name ||
        '—';

      const legalName = area?.os?.legalName || firm?.registration || '';
      const sectorCity = area?.os?.sector || area?.region || area?.city || '';
      const collection = area?.os?.collection || '';
      const reserveCode = a.reserveCode || area?.os?.reserveCode || '';
      const password = a.vaultRef || '';
      const claimEmail = a.claimEmail || area?.os?.claimEmail || '';
      const rawSlug = area?.os?.slug || (companyName !== '—' ? slugify(companyName) : '');
      const twinUrl =
        area?.url ||
        (rawSlug ? `https://marineworld.city/${rawSlug}` : firm?.url || '');
      const claimUrl =
        area?.os?.claimUrl ||
        (rawSlug ? `https://marineworld.city/${rawSlug}/claim` : '');
      const studioUrl =
        area?.os?.studioUrl ||
        'https://marineworld.city/login';

      return {
        companyName,
        legalName,
        sectorCity,
        collection,
        reserveCode,
        password,
        claimEmail,
        twinUrl,
        claimUrl,
        studioUrl,
      };
    };

    const q = norm(stockSearch);
    const activeAccounts = db.accounts.filter((a) => !a.archived);
    const filteredAccounts = activeAccounts.filter((a) => {
      if (stockType && a.type !== stockType) return false;
      if (stockState && a.status !== stockState) return false;
      if (!q) return true;
      const d = getAccountDetails(a);
      const searchHaystack = norm(
        `${a.email} ${d.companyName} ${d.legalName} ${d.sectorCity} ${d.collection} ${d.reserveCode} ${d.password} ${d.claimEmail} ${a.notes || ''} ${a.target || ''}`
      );
      return searchHaystack.includes(q);
    });

    const stockStats: Array<[string, number]> = [
      [
        'Kullanılabilir',
        activeAccounts.filter((a) => a.status === 'Kullanılabilir').length,
      ],
      ['Rezerve', activeAccounts.filter((a) => a.status === 'Rezerve').length],
      [
        'Kurulum / devir',
        activeAccounts.filter((a) =>
          ['Kurulumda', 'Devir bekliyor'].includes(a.status)
        ).length,
      ],
      [
        'Devredildi',
        activeAccounts.filter((a) => a.status === 'Devredildi').length,
      ],
    ];

    return (
      <div className={cls.panel}>
        <h2 className="text-[19px] font-bold text-[#182033] m-0">
          Hazır OS kurulum hesapları
        </h2>
        <p className="text-[13.5px] text-[#657084] mt-1 mb-4">
          MarineWorld.City OS’den alınan gerçek ekosistem ve şirket hesaplarını
          yükleyin. Her hesap tek yapıya tahsis edilir; kullanılan hesap
          silinmez, geçmişiyle izlenir.
        </p>

        {activeReportName && (
          <div className="flex items-center justify-between p-3 mb-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[13px] shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-700 shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <div>
                <span className="font-semibold text-[13.5px]">Seçili Rapor: {activeReportName}</span>
                <p className="text-[11.5px] text-emerald-700 m-0">Yalnızca bu raporda yer alan hesap ve firma kayıtları filtreleniyor.</p>
              </div>
            </div>
            {onClearReportFilter && (
              <button
                type="button"
                onClick={onClearReportFilter}
                className="px-3 py-1 rounded-md bg-white border border-emerald-300 text-emerald-800 text-[12px] font-semibold hover:bg-emerald-100 transition-colors cursor-pointer"
              >
                Tüm Raporları Göster
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          {stockStats.map(([label, val]) => (
            <StatCard key={label} label={label} value={val} />
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 mb-3">
          <input
            type="text"
            aria-label="Stok hesabı ara"
            placeholder="E-posta, kullanılan yapı veya işletmeci ara…"
            value={stockSearch}
            onChange={(e) => setStockSearch(e.target.value)}
            className={`${cls.input} flex-1 min-w-[220px]`}
          />
          <select
            aria-label="Stok hesap türü"
            value={stockType}
            onChange={(e) => setStockType(e.target.value)}
            className={`${cls.select} sm:w-[190px]`}
          >
            <option value="">Tüm hesap türleri</option>
            <option value="ecosystem">Ekosistem hesapları</option>
            <option value="company">Şirket hesapları</option>
          </select>
          <select
            aria-label="Stok durum filtresi"
            value={stockState}
            onChange={(e) => setStockState(e.target.value)}
            className={`${cls.select} sm:w-[190px]`}
          >
            <option value="">Tüm durumlar</option>
            {ACCOUNT_STATES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          {onOpenReportsModal && (
            <button
              type="button"
              onClick={onOpenReportsModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[7px] text-[13px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>Kayıtlı Raporlar</span>
            </button>
          )}
          {canSecrets && (
            <>
              <button
                type="button"
                onClick={() => onOpenModal({ kind: 'account' })}
                className={cls.btn}
              >
                + Hesap ekle
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[7px] text-[13px] font-semibold bg-[#10245f] text-white hover:bg-[#18307d] transition-colors cursor-pointer shadow-xs">
                <Upload className="w-3.5 h-3.5" />
                <span>Excel / CSV Raporu Yükle</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv,.tsv,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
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
                      onOpenModal({ kind: 'bulk', initialText: txt, initialFileName: file.name });
                    } catch (err) {
                      onNotify('Dosya okunamadı: ' + (err instanceof Error ? err.message : String(err)), true);
                    }
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => onOpenModal({ kind: 'bulk' })}
                className={cls.btnSm}
                title="CSV veya TSV metnini kopyalayıp yapıştırarak yükle"
              >
                Metin Yapıştır
              </button>
              {filteredAccounts.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleClearAccounts(filteredAccounts)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[7px] text-[13px] font-semibold bg-rose-50 text-rose-700 border border-rose-300 hover:bg-rose-100 transition-colors cursor-pointer"
                  title="Filtrelenen tüm hesapları temizle / sil"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                  <span>Hesapları Temizle ({filteredAccounts.length})</span>
                </button>
              )}
            </>
          )}
        </div>

        <NoticeBox className="mb-4">
          Ekosistem: setup.ecs.argento.001@marineworld.city · Şirket:
          setup.comp.argento1000@marineworld.city
          <br />
          Bunlar adlandırma örnekleridir; OS’de hesap oluşturmaz. Şifreler için
          güvenli kasa referansı tutulur. Rezervasyon çözülecekse hesabın OS’de
          kullanılmadığı kontrol edilir.
        </NoticeBox>

        <div className={cls.tableWrap}>
          <table className={cls.table}>
            <thead>
              <tr>
                <th className={cls.th}>FİRMA / ALAN BİLGİSİ</th>
                <th className={cls.th}>GİRİŞ E-POSTASI (DEMO MAIL)</th>
                <th className={cls.th}>GİRİŞ ŞİFRESİ (DEMO ŞİFRE)</th>
                <th className={cls.th}>6 HANELİ REZERVE KODU</th>
                <th className={cls.th}>DURUM</th>
                <th className={cls.th}>LİNKLER &amp; ERİŞİM</th>
                <th className={cls.th}>TARİHLER</th>
                {canSecrets && <th className={cls.th}>İŞLEM</th>}
              </tr>
            </thead>
            <tbody>
              {filteredAccounts.length === 0 ? (
                <tr>
                  <td
                    colSpan={canSecrets ? 8 : 7}
                    className="p-12 text-center"
                  >
                    <div className="max-w-md mx-auto text-center">
                      <FileSpreadsheet className="w-10 h-10 text-emerald-600/50 mx-auto mb-2.5" />
                      <div className="font-semibold text-[15px] text-[#182033] mb-1">
                        Henüz bir Excel / CSV raporu yüklenmedi
                      </div>
                      <p className="text-[12.5px] text-[#657084] mb-3.5 leading-relaxed">
                        Bu panel izole olarak çalışır. Yüklediğiniz Excel/CSV raporundaki tüm demo mail, şifre, rezerve kodu ve linkler burada eksiksiz listelenir.
                      </p>
                      <button
                        type="button"
                        onClick={() => onOpenModal({ kind: 'bulk' })}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 text-white text-[13px] font-semibold hover:bg-emerald-800 transition-colors cursor-pointer shadow-xs"
                      >
                        <Upload className="w-4 h-4" />
                        <span>Excel / CSV Raporu Yükle</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredAccounts.map((a) => {
                  const d = getAccountDetails(a);
                  const isPwdVisible = Boolean(showPasswords[a.id]);

                  return (
                    <tr key={a.id} className="hover:bg-[#f8fafc]/80 transition-colors">
                      {/* 1. Firma & Alan */}
                      <td className={cls.td}>
                        <div className="flex items-start gap-2">
                          <div className="w-8 h-8 rounded-lg bg-[#edf2fb] flex items-center justify-center text-[#10245f] shrink-0 mt-0.5 font-bold text-[12px]">
                            {d.companyName.charAt(0) || 'F'}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-[13.5px] text-[#152039] leading-snug">
                              {d.companyName}
                            </div>
                            {d.legalName && (
                              <div
                                className="text-[11.5px] text-[#657084] truncate max-w-[220px]"
                                title={d.legalName}
                              >
                                {d.legalName}
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              <span className="text-[10.5px] font-medium px-1.5 py-0.5 rounded bg-gray-100 text-gray-700">
                                {a.type === 'ecosystem' ? 'Ekosistem' : a.type === 'company' ? 'Şirket' : a.type}
                              </span>
                              {d.sectorCity && (
                                <span
                                  className="text-[10.5px] font-medium px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 truncate max-w-[180px]"
                                  title={d.sectorCity}
                                >
                                  {d.sectorCity}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 2. Giriş E-postası (Demo Mail) */}
                      <td className={cls.td}>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[13px] font-medium text-[#182033] select-all">
                            {a.email}
                          </span>
                          <button
                            type="button"
                            title="E-postayı kopyala"
                            onClick={() => handleCopy(a.email, `mail_${a.id}`, 'E-posta')}
                            className="p-1 rounded text-[#64748b] hover:text-[#10245f] hover:bg-[#edf2fb] transition-colors cursor-pointer"
                          >
                            {copiedKey === `mail_${a.id}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                        {d.claimEmail && (
                          <div className="mt-1 flex items-center gap-1 text-[11.5px] text-emerald-700 font-medium">
                            <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span
                              className="truncate max-w-[200px]"
                              title={`Sahiplenen: ${d.claimEmail}`}
                            >
                              Canlı: {d.claimEmail}
                            </span>
                          </div>
                        )}
                      </td>

                      {/* 3. Giriş Şifresi (Demo Şifre) */}
                      <td className={cls.td}>
                        {d.password ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#f0f4fd] border border-[#d2def2] text-[#10245f]">
                            <span className="font-mono text-[13px] font-bold select-all">
                              {isPwdVisible ? d.password : '••••••••'}
                            </span>
                            <button
                              type="button"
                              title={isPwdVisible ? 'Şifreyi gizle' : 'Şifreyi göster'}
                              onClick={() => togglePassword(a.id)}
                              className="text-[#64748b] hover:text-[#10245f] cursor-pointer ml-1"
                            >
                              {isPwdVisible ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              title="Şifreyi kopyala"
                              onClick={() => handleCopy(d.password, `pwd_${a.id}`, 'Şifre')}
                              className="text-[#64748b] hover:text-[#10245f] cursor-pointer"
                            >
                              {copiedKey === `pwd_${a.id}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[#94a3b8] text-[12px] italic">
                            Tanımlanmadı
                          </span>
                        )}
                      </td>

                      {/* 4. 6 Haneli Rezerve Kodu */}
                      <td className={cls.td}>
                        {d.reserveCode ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-amber-50 border border-amber-300 text-amber-900 font-mono text-[13px] font-bold tracking-wider">
                            <Key className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span className="select-all">{d.reserveCode}</span>
                            <button
                              type="button"
                              title="Kodu kopyala"
                              onClick={() =>
                                handleCopy(d.reserveCode, `code_${a.id}`, 'Rezerve Kodu')
                              }
                              className="text-amber-700 hover:text-amber-950 cursor-pointer"
                            >
                              {copiedKey === `code_${a.id}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[#94a3b8] text-[12px]">—</span>
                        )}
                      </td>

                      {/* 5. Durum */}
                      <td className={cls.td}>
                        <StatusBadge
                          tone={
                            a.status === 'Kullanılabilir'
                              ? 'green'
                              : a.status === 'Devredildi'
                                ? 'neutral'
                                : 'amber'
                          }
                        >
                          {a.status === 'Devredildi' ? 'SAHİPLENİLDİ' : a.status}
                        </StatusBadge>
                      </td>

                      {/* 6. Linkler & Erişim */}
                      <td className={cls.td}>
                        <div className="flex flex-col gap-1">
                          {d.twinUrl && (
                            <a
                              href={d.twinUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11.5px] text-[#10245f] hover:underline font-medium"
                              title="1. Business Twin Linki"
                            >
                              <Globe className="w-3 h-3 text-[#10245f]/70" />
                              <span>Business Twin</span>
                              <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                            </a>
                          )}
                          {d.claimUrl && (
                            <a
                              href={d.claimUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11.5px] text-amber-700 hover:underline font-medium"
                              title="2. Claim (Sahiplenme) Linki"
                            >
                              <Key className="w-3 h-3 text-amber-600" />
                              <span>Claim Linki</span>
                              <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                            </a>
                          )}
                          {d.studioUrl && (
                            <a
                              href={d.studioUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11.5px] text-emerald-700 hover:underline font-medium"
                              title="3. Studio Giriş Linki"
                            >
                              <Building2 className="w-3 h-3 text-emerald-600" />
                              <span>Studio Giriş</span>
                              <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                            </a>
                          )}
                        </div>
                      </td>

                      {/* 7. Tarihler */}
                      <td className={`${cls.td} tabular-nums text-[12px] text-[#657084]`}>
                        <div>Yükleme: {a.assignedAt?.slice(0, 10) || '—'}</div>
                        {a.transferredAt && (
                          <div className="text-emerald-700 font-medium">Devir: {a.transferredAt}</div>
                        )}
                      </td>

                      {/* 8. İşlemler */}
                      {canSecrets && (
                        <td className={cls.td}>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                onOpenModal({ kind: 'account', id: a.id })
                              }
                              className={cls.btnSm}
                            >
                              Düzenle
                            </button>
                            {a.status === 'Rezerve' && !a.everUsed && (
                              <button
                                type="button"
                                onClick={() => handleReleaseAccount(a.id)}
                                className={cls.btnSm}
                              >
                                Rezervasyonu çöz
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteAccount(a.id, a.email)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[12px] font-medium text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition-colors cursor-pointer"
                              title="Hesabı tablodan ve veritabanından kalıcı olarak sil"
                            >
                              <Trash2 className="w-3 h-3 text-rose-600" />
                              <span>Sil</span>
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // TAB: FINANCE
  if (tab === 'finance') {
    const q = norm(financeSearch);
    const filteredSales = db.sales.filter(
      (s) =>
        (!financeCurrency || s.currency === financeCurrency) &&
        norm(`${s.number} ${targetLabel(db, s.target)} ${s.customer}`).includes(
          q
        )
    );
    const currencyGroups = [
      ...new Set(filteredSales.map((s) => s.currency)),
    ];
    const filteredReceipts = db.receipts
      .filter((r) => {
        const s = db.sales.find((item) => item.id === r.saleId);
        return (
          s &&
          (!financeCurrency || s.currency === financeCurrency) &&
          filteredSales.includes(s)
        );
      })
      .slice()
      .reverse();

    const activePrices = db.prices.filter((p) => !p.archived);

    return (
      <div className="space-y-5">
        <div className={cls.panel}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[19px] font-bold text-[#182033] m-0">
                OS tahsilatları ve ARGENTO operatör payı
              </h2>
              <p className="text-[13.5px] text-[#657084] mt-1 mb-0">
                Müşteri ödemelerini MarineWorld.City | OS alır. ARGENTO müşteri
                tahsilatı yapmaz; iskonto sonrası vergi hariç net OS bedelinin
                %30’unu operatör payı olarak OS’den alır. OS müşteri tahsilatı
                ile ARGENTO’ya gelen pay ayrı izlenir.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => exportFinanceCsv(db)}
                className={cls.btn}
              >
                <Download className="w-4 h-4" />
                <span>Gelir listesini indir</span>
              </button>
              {canFin && (
                <button
                  type="button"
                  onClick={() => onOpenModal({ kind: 'sale' })}
                  className={cls.btnPrimary}
                >
                  <Plus className="w-4 h-4" />
                  <span>OS bedeli / operatör payı</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 my-4">
            <input
              type="text"
              aria-label="Ödeme kaydı ara"
              placeholder="Satış referansı, müşteri veya yapı ara…"
              value={financeSearch}
              onChange={(e) => setFinanceSearch(e.target.value)}
              className={`${cls.input} flex-1 min-w-[220px]`}
            />
            <select
              aria-label="Gelir para birimi"
              value={financeCurrency}
              onChange={(e) => setFinanceCurrency(e.target.value)}
              className={`${cls.select} sm:w-[210px]`}
            >
              <option value="">Tüm para birimleri</option>
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {currencyGroups.length === 0 ? (
            <p className="text-[13.5px] text-[#657084] my-3">
              Henüz OS bedeli / operatör payı kaydı yok.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 mb-4">
              {currencyGroups.map((currency) => {
                const rows = filteredSales.filter(
                  (s) => s.currency === currency && !s.cancelled
                );
                const sum = (fn: (s: (typeof rows)[number]) => number) =>
                  round(rows.reduce((n, s) => n + fn(s), 0));
                return (
                  <div
                    key={currency}
                    className="bg-[#fafbfd] border border-[#e0e5ec] rounded-[12px] p-4 tabular-nums"
                  >
                    <h3 className="text-[16px] font-bold text-[#10245f] mb-2">
                      {currency}
                    </h3>
                    <div className="space-y-1 text-[13px] text-[#657084]">
                      <div className="flex justify-between gap-2">
                        <span>OS bedeli (vergi hariç):</span>
                        <strong className="text-[#182033]">
                          {money(
                            sum((s) => amounts(s).net),
                            currency
                          )}
                        </strong>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span>OS net müşteri tahsilatı:</span>
                        <strong className="text-[#182033]">
                          {money(
                            sum((s) => paid(db, s).net),
                            currency
                          )}
                        </strong>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span>OS Platform tutarı:</span>
                        <span className="text-[#182033]">
                          {money(
                            sum((s) => amounts(s).os),
                            currency
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span>ARGENTO operatör payı (sözleşme):</span>
                        <span className="text-[#182033]">
                          {money(
                            sum((s) => amounts(s).argento),
                            currency
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span>ARGENTO’ya aktarılan tutar:</span>
                        <span className="text-[#182033]">
                          {money(
                            sum((s) => paid(db, s).settlement),
                            currency
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2 pt-1 border-t border-[#e0e5ec]">
                        <span>Henüz aktarılmayan sözleşme payı:</span>
                        <strong className="text-[#182033]">
                          {money(
                            sum((s) =>
                              Math.max(
                                0,
                                round(amounts(s).argento - paid(db, s).settlement)
                              )
                            ),
                            currency
                          )}
                        </strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <NoticeBox className="mb-4">
            Devir tamamlanması otomatik ödeme veya ciro üretmez. Gerçekleşen
            ödemeler işlem referansıyla girilir. Sözleşme payı, ARGENTO’ya
            gerçekleşen pay aktarımından ayrı gösterilir. Aktarım farkı,
            otomatik hakediş veya vade hesabı değildir. Kurulum, abonelik ve
            franchise bedelleri ayrı tutulur.
          </NoticeBox>

          <div className={cls.tableWrap}>
            <table className={cls.table}>
              <thead>
                <tr>
                  <th className={cls.th}>OS KAYDI / YAPI / MÜŞTERİ</th>
                  <th className={cls.th}>OS BEDELİ / TAHSİLAT</th>
                  <th className={cls.th}>PAY DAĞILIMI</th>
                  <th className={cls.th}>DURUM</th>
                  {canFin && <th className={cls.th}>İŞLEM</th>}
                </tr>
              </thead>
              <tbody>
                {filteredSales.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canFin ? 5 : 4}
                      className="p-8 text-center text-[#657084]"
                    >
                      Satış kaydı bulunamadı.
                    </td>
                  </tr>
                ) : (
                  filteredSales.map((s) => {
                    const a = amounts(s);
                    const p = paid(db, s);
                    const statusLabel = receiptStatus(db, s);
                    return (
                      <tr key={s.id} className="hover:bg-[#f8fafc]/70">
                        <td className={cls.td}>
                          <strong className="block">{s.number}</strong>
                          <span className="text-[12px] text-[#657084] block">
                            {targetLabel(db, s.target)}
                          </span>
                          <span className="text-[12px] text-[#657084] block">
                            {s.customer}
                          </span>
                          <span className="text-[12px] text-[#657084] block">
                            {s.type} · {s.period}
                          </span>
                        </td>
                        <td className={`${cls.td} tabular-nums`}>
                          <div className="font-semibold">
                            {money(a.total, s.currency)}
                          </div>
                          <span className="text-[12px] text-[#657084] block">
                            Vergi hariç: {money(a.net, s.currency)}
                          </span>
                          <span className="text-[12px] text-[#657084] block">
                            OS net tahsilatı: {money(p.net, s.currency)}
                          </span>
                          <span className="text-[12px] text-[#657084] block">
                            Bakiye: {money(round(a.total - p.net), s.currency)}
                          </span>
                        </td>
                        <td className={`${cls.td} tabular-nums`}>
                          <span className="text-[12px] text-[#657084] block">
                            OS: {money(a.os, s.currency)}
                          </span>
                          <span className="text-[12px] text-[#657084] block">
                            ARGENTO operatör payı:{' '}
                            {money(a.argento, s.currency)}
                          </span>
                          <span className="text-[12px] text-[#657084] block">
                            Aktarılan pay: {money(p.settlement, s.currency)}
                          </span>
                        </td>
                        <td className={cls.td}>
                          <StatusBadge
                            tone={statusLabel === 'Ödendi' ? 'green' : 'neutral'}
                          >
                            {statusLabel}
                          </StatusBadge>
                        </td>
                        {canFin && (
                          <td className={cls.td}>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenModal({ kind: 'sale', id: s.id })
                                }
                                className={cls.btnSm}
                              >
                                Düzenle
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenModal({
                                    kind: 'receipt',
                                    preset: { saleId: s.id },
                                  })
                                }
                                className={cls.btnSm}
                              >
                                + OS tahsilatı / pay aktarımı
                              </button>
                              {!s.cancelled && (
                                <button
                                  type="button"
                                  onClick={() => handleCancelSale(s.id)}
                                  className={cls.btnDangerSm}
                                >
                                  İptal
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className={cls.panel}>
          <h2 className="text-[18px] font-bold text-[#182033] mb-3.5">
            OS tahsilatı, iade ve operatör pay aktarımı kayıtları
          </h2>
          <div className={cls.tableWrap}>
            <table className={cls.table}>
              <thead>
                <tr>
                  <th className={cls.th}>TARİH / REFERANS</th>
                  <th className={cls.th}>OS KAYDI / İŞLEM</th>
                  <th className={cls.th}>TUTAR / KAYNAK</th>
                  <th className={cls.th}>DURUM</th>
                  {canFin && <th className={cls.th}>İŞLEM</th>}
                </tr>
              </thead>
              <tbody>
                {filteredReceipts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canFin ? 5 : 4}
                      className="p-8 text-center text-[#657084]"
                    >
                      Henüz tahsilat veya pay aktarımı kaydı yok.
                    </td>
                  </tr>
                ) : (
                  filteredReceipts.map((r) => {
                    const parentSale = db.sales.find(
                      (s) => s.id === r.saleId
                    );
                    return (
                      <tr key={r.id} className="hover:bg-[#f8fafc]/70">
                        <td className={`${cls.td} tabular-nums`}>
                          <div>{r.date}</div>
                          <span className="text-[12px] text-[#657084] block">
                            {r.reference}
                          </span>
                        </td>
                        <td className={cls.td}>
                          <div>{parentSale?.number || '—'}</div>
                          <span className="text-[12px] text-[#657084] block">
                            {r.kind}
                          </span>
                        </td>
                        <td className={`${cls.td} tabular-nums`}>
                          <div className="font-semibold">
                            {money(r.amount, parentSale?.currency || 'USD')}
                          </div>
                          <span className="text-[12px] text-[#657084] block">
                            {r.collector}
                          </span>
                        </td>
                        <td className={cls.td}>
                          <StatusBadge tone={!r.voided ? 'green' : 'neutral'}>
                            {r.voided ? 'Geçersiz kayıt' : 'Kaydedildi'}
                          </StatusBadge>
                        </td>
                        {canFin && (
                          <td className={cls.td}>
                            {!r.voided && (
                              <button
                                type="button"
                                onClick={() => handleVoidReceipt(r.id)}
                                className={cls.btnDangerSm}
                              >
                                Kaydı geçersizleştir
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className={cls.panel}>
          <div className="flex flex-wrap items-start justify-between gap-3 mb-3.5">
            <div>
              <h2 className="text-[18px] font-bold text-[#182033] m-0">
                OS fiyatları ve iskonto kuralları
              </h2>
              <p className="text-[13.5px] text-[#657084] mt-1 mb-0">
                Gerçek fiyatlarınızı ve anlaşma koşullarınızı girin. Kural
                seçimi satışa kopyalanır; sonraki fiyat değişiklikleri eski
                satış bedellerini değiştirmez.
              </p>
            </div>
            {canFin && (
              <button
                type="button"
                onClick={() => onOpenModal({ kind: 'price' })}
                className={cls.btn}
              >
                + Fiyat kuralı ekle
              </button>
            )}
          </div>

          {activePrices.length === 0 ? (
            <p className="text-[13.5px] text-[#657084] m-0">
              Fiyatlar henüz tanımlanmadı. Gerçek OS fiyat ve paylaşım
              koşullarını girin.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {activePrices.map((p) => (
                <div
                  key={p.id}
                  className="bg-white border border-[#e0e5ec] rounded-[12px] p-4 tabular-nums"
                >
                  <h3 className="text-[15.5px] font-bold text-[#182033] m-0">
                    {p.name}
                  </h3>
                  <p className="text-[13.5px] text-[#182033] mt-1.5 mb-1">
                    {money(p.listPrice, p.currency)} · İskonto %{p.discount}
                  </p>
                  <span className="text-[12px] text-[#657084] block">
                    {p.period} · ARGENTO operatör payı:{' '}
                    {p.shareMode === 'percent'
                      ? `%${operatorShare(p)}`
                      : money(operatorShare(p), p.currency)}
                  </span>
                  {canFin && (
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      <button
                        type="button"
                        onClick={() => onOpenModal({ kind: 'price', id: p.id })}
                        className={cls.btnSm}
                      >
                        Düzenle
                      </button>
                      <button
                        type="button"
                        onClick={() => handleArchivePrice(p.id)}
                        className={cls.btnDangerSm}
                      >
                        Arşivle
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // TAB: PRIVATE STRUCTURES
  if (tab === 'private') {
    const items: Array<
      { kind: 'eco'; x: Ecosystem } | { kind: 'area'; x: FranchiseArea }
    > = [
      ...active(db.ecosystems)
        .filter((x) => x.model === 'private')
        .map((x) => ({ kind: 'eco' as const, x })),
      ...active(db.areas)
        .filter(
          (x) =>
            x.model === 'independent' ||
            findEco(db, x.ecosystemId)?.model === 'private'
        )
        .map((x) => ({ kind: 'area' as const, x })),
    ];

    return (
      <div className={cls.panel}>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="text-[19px] font-bold text-[#182033] m-0">
              Özel marka ekosistemleri ve bağımsız şirketler
            </h2>
            <p className="text-[13.5px] text-[#657084] mt-1 mb-0">
              ARGENTO kurulumu yapabilir; yönetim yetkisi ilgili marka veya
              firmaya devredilebilir. Bu kayıtlar otomatik olarak MARINE
              EXCHANGE franchise ağına dahil edilmez.
            </p>
          </div>
          {canOps && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  onOpenModal({ kind: 'eco', preset: { model: 'private' } })
                }
                className={cls.btnPrimary}
              >
                + Özel ekosistem
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenModal({ kind: 'area', preset: { model: 'independent' } })
                }
                className={cls.btn}
              >
                + Bağımsız şirket
              </button>
            </div>
          )}
        </div>

        {items.length === 0 ? (
          <p className="text-[13.5px] text-[#657084] m-0">
            Henüz özel yapı yok. Özel ekosistem veya bağımsız şirket
            ekleyebilirsiniz.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {items.map(({ kind, x }) => {
              const title =
                kind === 'eco' ? ecoName(x) : areaName(db, x);
              const opFirm = findFirm(
                db,
                kind === 'eco' ? x.operatorId : x.firmId
              );
              return (
                <article
                  key={`${kind}:${x.id}`}
                  className="bg-white border border-[#e0e5ec] rounded-[12px] p-4"
                >
                  <span className={cls.eyebrow}>
                    {kind === 'eco'
                      ? 'Özel marka / firma ekosistemi'
                      : x.model === 'independent'
                        ? 'Bağımsız şirket'
                        : 'Özel ekosistem alt şirketi'}
                  </span>
                  <h3 className="text-[16px] font-bold text-[#182033] mt-1 mb-2">
                    {title}
                  </h3>
                  <p className="text-[13px] text-[#657084] leading-[1.6] my-2">
                    Kurulum: {x.setupBy || 'ARGENTO Digital Marine City'}
                    <br />
                    Yönetim yetkilisi: {x.owner || 'Belirlenmedi'}
                    <br />
                    İşletmeci: {opFirm?.name || 'Belirlenmedi'}
                    <br />
                    Ticari model: {x.businessModel || 'Belirlenmedi'}
                  </p>
                  <div className="mt-2">
                    <StatusBadge>
                      {x.os?.stage || 'Planlandı'}
                    </StatusBadge>
                  </div>
                  <SafeExternalLink url={x.url} label="OS kaydını aç" />
                  {canOps && (
                    <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-[#e0e5ec]">
                      <button
                        type="button"
                        onClick={() => onOpenModal({ kind, id: x.id })}
                        className={cls.btnSm}
                      >
                        Düzenle
                      </button>
                      {kind === 'eco' && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenModal({
                              kind: 'area',
                              preset: { ecosystemId: x.id },
                            })
                          }
                          className={cls.btnSm}
                        >
                          + Alt şirket
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleArchive(kind, x.id)}
                        className={cls.btnDangerSm}
                      >
                        Arşivle
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // TAB: OS SETUP & HANDOVER
  if (tab === 'os') {
    const q = norm(osSearch);
    const rows = osRows(db).filter(({ kind, x }) => {
      const stage = x.os?.stage || 'Planlandı';
      if (osStageFilter && stage !== osStageFilter) return false;
      const firmRef =
        kind === 'area'
          ? findFirm(db, x.firmId)?.name || ''
          : findFirm(db, x.operatorId)?.name || '';
      return norm(
        `${osName(db, kind, x)} ${x.os?.slug || ''} ${firmRef}`
      ).includes(q);
    });

    return (
      <div className={cls.panel}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[19px] font-bold text-[#182033] m-0">
              MarineWorld.City OS — kayıt, setup ve devir
            </h2>
            <p className="text-[13.5px] text-[#657084] mt-1 mb-0">
              Önerilen adı kopyalayın, OS’de kaydı oluşturun, ardından gerçek URL
              ve kurulum/devir bilgilerini buraya ekleyin. Ekosistemler ve alt
              firma alanları ayrı kayıtlardır.
            </p>
          </div>
          <button
            type="button"
            onClick={() => exportOSCsv(db)}
            className={cls.btn}
          >
            <Download className="w-4 h-4" />
            <span>OS kurulum listesini indir</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 my-4">
          <input
            type="text"
            aria-label="OS kaydı ara"
            placeholder="Ad, slug veya işletmeci ara…"
            value={osSearch}
            onChange={(e) => setOsSearch(e.target.value)}
            className={`${cls.input} flex-1 min-w-[220px]`}
          />
          <select
            aria-label="OS aşama filtresi"
            value={osStageFilter}
            onChange={(e) => setOsStageFilter(e.target.value)}
            className={`${cls.select} sm:w-[240px]`}
          >
            <option value="">Tüm kurulum aşamaları</option>
            {OS_STAGES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <NoticeBox className="mb-4">
          Önerilen ad ve slug birer taslaktır; OS’de otomatik kayıt açılmaz.
          Mevcut bir OS kaydının slug’ını yeniden üretmek yerine o kayıttaki
          gerçek değeri girin. Şifreler burada saklanmaz; ilgili OS hesabından
          yönetilir.
        </NoticeBox>

        <div className={cls.tableWrap}>
          <table className={cls.table}>
            <thead>
              <tr>
                <th className={cls.th}>OS’YE EKLENECEK AD</th>
                <th className={cls.th}>TÜR / İŞLETMECİ</th>
                <th className={cls.th}>SLUG / AŞAMA</th>
                <th className={cls.th}>OS BAĞLANTILARI</th>
                {canOps && <th className={cls.th}>İŞLEM</th>}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={canOps ? 5 : 4}
                    className="p-8 text-center text-[#657084]"
                  >
                    OS kaydı bulunamadı.
                  </td>
                </tr>
              ) : (
                rows.map(({ kind, x }) => {
                  const displayName = osName(db, kind, x);
                  const stage = x.os?.stage || 'Planlandı';
                  return (
                    <tr
                      key={`${kind}:${x.id}`}
                      className="hover:bg-[#f8fafc]/70"
                    >
                      <td className={cls.td}>
                        <strong className="block mb-1.5">{displayName}</strong>
                        <button
                          type="button"
                          onClick={() => onCopyText(displayName)}
                          className={cls.btnSm}
                        >
                          <Copy className="w-3 h-3" />
                          <span>Adı kopyala</span>
                        </button>
                      </td>
                      <td className={cls.td}>
                        <div>
                          {kind === 'eco'
                            ? x.model === 'private'
                              ? 'Özel ekosistem'
                              : 'MARINE EXCHANGE ekosistemi'
                            : x.model === 'independent'
                              ? 'Bağımsız şirket'
                              : 'Ekosistem altı firma'}
                        </div>
                        <span className="text-[12px] text-[#657084] block">
                          {kind === 'eco'
                            ? findFirm(db, x.operatorId)?.name ||
                              x.owner ||
                              (x.model === 'private'
                                ? 'Belirlenmedi'
                                : 'ARGENTO Digital Marine City')
                            : findFirm(db, x.firmId)?.name || 'Atanmadı'}
                        </span>
                      </td>
                      <td className={cls.td}>
                        <span className="text-[12px] text-[#657084] font-mono block mb-1">
                          {x.os?.slug || slugify(displayName)}
                        </span>
                        <StatusBadge
                          tone={stage === 'Devredildi' ? 'green' : 'neutral'}
                        >
                          {stage}
                        </StatusBadge>
                      </td>
                      <td className={cls.td}>
                        <div className="flex flex-col gap-0.5">
                          <SafeExternalLink
                            url={x.url}
                            label="Business Twin"
                            compact
                          />
                          <SafeExternalLink
                            url={x.os?.claimUrl}
                            label="Claim"
                            compact
                          />
                          <SafeExternalLink
                            url={x.os?.studioUrl}
                            label="Studio"
                            compact
                          />
                        </div>
                      </td>
                      {canOps && (
                        <td className={cls.td}>
                          <button
                            type="button"
                            onClick={() => onOpenModal({ kind, id: x.id })}
                            className={cls.btnSm}
                          >
                            Kurulum / Devir
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // TAB: FIRMS
  if (tab === 'firms') {
    const q = norm(firmSearch);
    const list = active(db.firms).filter((f) =>
      norm(`${f.name} ${f.registration} ${f.country}`).includes(q)
    );

    return (
      <div className={cls.panel}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[19px] font-bold text-[#182033] m-0">
              Gerçek işletmeci firmalar ve kişiler
            </h2>
            <p className="text-[13.5px] text-[#657084] mt-1 mb-0">
              Buradaki kayıt hukuki işletmecidir. Ekosistem altındaki dijital
              firma alanları bu işletmeciye ayrı ayrı bağlanır; birbirlerinin
              envanterini veya taleplerini otomatik paylaşmaz.
            </p>
          </div>
          {canOps && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[7px] text-[13px] font-semibold bg-white border border-[#d8dfe8] text-[#182033] hover:bg-[#f6f8fa] hover:border-[#91a1be] transition-colors cursor-pointer shadow-xs">
                <Upload className="w-3.5 h-3.5 text-[#657084]" />
                <span>Excel / CSV Raporu ile Bayi Yükle</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv,.tsv,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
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
                      onOpenModal({ kind: 'bulk', initialText: txt, initialFileName: file.name });
                    } catch (err) {
                      onNotify('Dosya okunamadı: ' + (err instanceof Error ? err.message : String(err)), true);
                    }
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => onOpenModal({ kind: 'firm' })}
                className={cls.btnPrimary}
              >
                <Plus className="w-4 h-4" />
                <span>İşletmeci ekle</span>
              </button>
            </div>
          )}
        </div>

        <div className="my-4">
          <input
            type="text"
            aria-label="İşletmeci ara"
            placeholder="Ticari unvan, kayıt numarası veya ülke ara…"
            value={firmSearch}
            onChange={(e) => setFirmSearch(e.target.value)}
            className={cls.input}
          />
        </div>

        {list.length === 0 ? (
          <div className="py-10 text-center text-[#657084]">
            Henüz işletmeci yok. Önce gerçek firma veya kişiyi ekleyin.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {list.map((f) => {
              const linkedAreas = active(db.areas).filter(
                (a) => a.firmId === f.id
              );
              return (
                <article
                  key={f.id}
                  className="bg-white border border-[#e0e5ec] rounded-[12px] p-4 flex flex-col justify-between"
                >
                  <div>
                    <h3 className="text-[16px] font-bold text-[#182033] m-0">
                      {f.name}
                    </h3>
                    <div className="text-[12px] text-[#657084] mt-1">
                      {f.type} · {f.country}
                      <br />
                      Kayıt no: {f.registration || 'Girilmedi'}
                      <br />
                      <span className="font-mono text-[11px]">
                        İşletmeci ID: {f.id}
                      </span>
                    </div>
                    {(f.person || f.contact) && (
                      <p className="text-[13px] text-[#657084] my-2">
                        {[f.person, f.contact].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    <SafeExternalLink url={f.url} label="Kurumsal kaydı aç" />

                    <div className="mt-3 pt-2.5 border-t border-[#e0e5ec]">
                      <strong className="text-[13px] text-[#182033] block mb-1.5 tabular-nums">
                        {linkedAreas.length} ayrı ekosistem firma alanı
                      </strong>
                      {linkedAreas.length > 0 && (
                        <div className="space-y-2">
                          {linkedAreas.map((a) => (
                            <div
                              key={a.id}
                              className="flex items-center justify-between gap-2 text-[12.5px] bg-[#fafbfd] border border-[#e0e5ec] rounded-[7px] px-2.5 py-2"
                            >
                              <div className="min-w-0">
                                <div className="font-medium text-[#182033] truncate">
                                  {areaName(db, a)}
                                </div>
                                <div className="text-[11.5px] text-[#657084]">
                                  {a.digitalId || 'Digital ID bekleniyor'} ·{' '}
                                  {a.operation}
                                </div>
                              </div>
                              {canOps && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenModal({ kind: 'area', id: a.id })
                                  }
                                  className={cls.btnSm}
                                >
                                  Aç
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {canOps && (
                    <div className="flex flex-wrap gap-1.5 mt-3.5 pt-3 border-t border-[#e0e5ec]">
                      <button
                        type="button"
                        onClick={() => onOpenModal({ kind: 'firm', id: f.id })}
                        className={cls.btnSm}
                      >
                        Düzenle
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenModal({
                            kind: 'area',
                            preset: { firmId: f.id },
                          })
                        }
                        className={cls.btnSm}
                      >
                        + Bağlı firma alanı
                      </button>
                      <button
                        type="button"
                        onClick={() => handleArchive('firm', f.id)}
                        className={cls.btnDangerSm}
                      >
                        Arşivle
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // TAB: SETTINGS
  if (tab === 'settings') {
    const activeCat = (db?.groups && db.groups[groupCategory]) ? groupCategory : (categories[0] || 'Motor Yachts');

    const handleAddGroup = () => {
      const g = newGroup.trim();
      if (!g || g.length > 100) {
        onNotify('1–100 karakterlik alt grup adı girin.', true);
        return;
      }
      if (((db?.groups && db.groups[activeCat]) || []).some((v) => norm(v) === norm(g))) {
        onNotify('Alt grup zaten var.', true);
        return;
      }
      const nextDb = structuredClone(db);
      if (!nextDb.groups) nextDb.groups = {};
      if (!nextDb.groups[activeCat]) nextDb.groups[activeCat] = [];
      nextDb.groups[activeCat].push(g);
      setNewGroup('');
      logHistory(nextDb, 'Alt grup eklendi', 'group', activeCat, g);
      void onSaveState(nextDb, 'Teknik alt grup eklendi.');
    };

    const handleRemoveGroup = (g: string) => {
      if (
        db.areas.some(
          (a) => a.category === activeCat && a.subgroups.includes(g)
        )
      ) {
        onNotify(
          'Bu grup mevcut veya arşivlenmiş firma alanlarında kullanılıyor.',
          true
        );
        return;
      }
      const nextDb = structuredClone(db);
      if (nextDb.groups && nextDb.groups[activeCat]) {
        nextDb.groups[activeCat] = nextDb.groups[activeCat].filter(
          (v) => v !== g
        );
      }
      logHistory(nextDb, 'Alt grup çıkarıldı', 'group', activeCat, g);
      void onSaveState(nextDb, 'Alt grup çıkarıldı.');
    };

    return (
      <div className="space-y-5">
        <div className={cls.panel}>
          <h2 className="text-[19px] font-bold text-[#182033] mb-3">
            Veri ve yedekleme
          </h2>
          <NoticeBox className="mb-4">
            Veriler sunucuda saklanır; her istek oturum ve yetki açısından
            doğrulanır. JSON yedeği özel iş verileri içerir; güvenli saklayın. Bu
            panel MarineWorld.City OS üzerinde otomatik firma veya hesap açmaz.
          </NoticeBox>

          <div className="flex flex-wrap gap-2.5">
            {role === 'admin' && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      JSON.stringify(db, null, 2),
                      'Marine_Exchange_Yedek.json',
                      'application/json'
                    )
                  }
                  className={cls.btn}
                >
                  <Download className="w-4 h-4" />
                  <span>JSON yedeği indir</span>
                </button>
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className={cls.btn}
                >
                  <Upload className="w-4 h-4" />
                  <span>Yedekten yükle</span>
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      if (file.size > 20 * 1024 * 1024) {
                        throw Error('Yedek 20 MB sınırını aşıyor.');
                      }
                      const raw = JSON.parse(await file.text()) as Record<
                        string,
                        unknown
                      >;
                      const incoming = validateBackup(
                        raw.version === 8
                          ? (raw as Partial<AppState>)
                          : migrateLegacy(raw, db)
                      );
                      onAskConfirm(
                        `${incoming.areas.length} firma alanı ve ${incoming.firms.length} işletmeci yüklenecek. Mevcut verinin yerini alacak. Önce yedeğinizi aldınız mı?`,
                        () => {
                          const nextDb = structuredClone(incoming);
                          logHistory(
                            nextDb,
                            'Yedek yüklendi',
                            'system',
                            'import',
                            file.name
                          );
                          void onSaveState(nextDb, 'Yedek yüklendi.');
                        }
                      );
                    } catch (err) {
                      onNotify(
                        `Yedek yüklenemedi: ${
                          err instanceof Error ? err.message : 'Geçersiz dosya'
                        }`,
                        true
                      );
                    } finally {
                      e.target.value = '';
                    }
                  }}
                />
              </>
            )}

            <button
              type="button"
              onClick={() => exportAreasCsv(db, visibleAreas)}
              className={cls.btn}
            >
              <Download className="w-4 h-4" />
              <span>Filtrelenmiş alanları Excel için indir</span>
            </button>
          </div>

          <p className="text-[12.5px] text-[#657084] mt-3 mb-0">
            {lastSaveInfo || 'Veriler güvenli sunucu oturumundan yüklendi.'}
          </p>
        </div>

        <div className={cls.panel}>
          <h2 className="text-[18px] font-bold text-[#182033] m-0">
            Teknik kategoriler ve alt gruplar
          </h2>
          <p className="text-[13.5px] text-[#657084] mt-1 mb-3.5">
            Teknik gruplar keşif içindir; ayrı franchise veya tüzel kişilik
            oluşturmaz. Kullanılan alt gruplar silinemez.
          </p>

          <div className="flex flex-wrap gap-2.5 mb-4">
            <select
              aria-label="Teknik kategori"
              value={activeCat}
              onChange={(e) => setGroupCategory(e.target.value)}
              className={`${cls.select} sm:w-[260px]`}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              aria-label="Yeni teknik alt grup"
              placeholder="Yeni teknik alt grup"
              value={newGroup}
              onChange={(e) => setNewGroup(e.target.value)}
              className={`${cls.input} flex-1 min-w-[200px]`}
            />
            {canOps && (
              <button
                type="button"
                onClick={handleAddGroup}
                className={cls.btnPrimary}
              >
                + Alt grup ekle
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {((db?.groups && db.groups[activeCat]) || []).map((grp) => (
              <span
                key={grp}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[7px] bg-[#edf1f6] text-[#182033] text-[12.5px] font-medium"
              >
                <span>{grp}</span>
                {canOps && (
                  <button
                    type="button"
                    onClick={() => handleRemoveGroup(grp)}
                    className="text-[11.5px] text-[#a32c2c] hover:underline bg-transparent border-0 p-0 cursor-pointer"
                  >
                    Çıkar
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>

        <div className={cls.panel}>
          <h2 className="text-[18px] font-bold text-[#182033] mb-2">
            İşletim ilkesi
          </h2>
          <p className="text-[13.5px] text-[#657084] leading-[1.6] my-2">
            Bir gerçek işletmeci → birden fazla ekosistem altı firma alanı. Her
            alan kendi portföyünü, envanterini, hizmetlerini, müşteri
            ilişkilerini ve RFQ akışını yönetir. Global görünürlük kaynak
            işletmecinin kaydına bağlanır.
          </p>
          <p className="text-[13.5px] text-[#657084] leading-[1.6] m-0">
            Kategori ekosistemi içinde görünür olmak bütün markaların franchise
            hakkına sahip olmak anlamına gelmez. Sözleşmedeki faaliyet, coğrafya
            ve marka kapsamı ayrıca kaydedilir. “Aktif” ve “Atandı” bu dosyadaki
            takip durumlarıdır.
          </p>
        </div>
      </div>
    );
  }

  // TAB: ARCHIVE & HISTORY
  if (tab === 'archive') {
    const archivedItems: Array<['area' | 'firm' | 'eco', string, string]> = [
      ...db.areas
        .filter((x) => x.archived)
        .map(
          (x): ['area', string, string] => ['area', x.id, areaName(db, x)]
        ),
      ...db.firms
        .filter((x) => x.archived)
        .map((x): ['firm', string, string] => ['firm', x.id, x.name]),
      ...db.ecosystems
        .filter((x) => x.archived)
        .map((x): ['eco', string, string] => ['eco', x.id, ecoName(x)]),
    ];

    return (
      <div className="space-y-5">
        <div className={cls.panel}>
          <h2 className="text-[19px] font-bold text-[#182033] m-0">Arşiv</h2>
          <p className="text-[13.5px] text-[#657084] mt-1 mb-3.5">
            Kayıtlar kalıcı silinmez. İlişkileri korunur; buradan geri
            alınabilir.
          </p>
          {archivedItems.length === 0 ? (
            <p className="text-[13.5px] text-[#657084] m-0">Arşiv boş.</p>
          ) : (
            <div className="divide-y divide-[#e0e5ec]">
              {archivedItems.map(([kind, id, label]) => (
                <div
                  key={`${kind}:${id}`}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <span className="text-[13.5px] text-[#182033]">{label}</span>
                  {canOps && (
                    <button
                      type="button"
                      onClick={() => handleRestore(kind, id)}
                      className={cls.btnSm}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Geri al</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={cls.panel}>
          <h2 className="text-[18px] font-bold text-[#182033] mb-3.5">
            İşlem geçmişi
          </h2>
          {db.history.length === 0 ? (
            <p className="text-[13.5px] text-[#657084] m-0">
              Henüz işlem yok.
            </p>
          ) : (
            <div className="divide-y divide-[#e0e5ec] max-h-[540px] overflow-y-auto">
              {db.history.slice(0, 250).map((h, idx) => (
                <div
                  key={`${h.at}-${idx}`}
                  className="py-2 text-[13px] text-[#182033]"
                >
                  <span className="text-[12px] text-[#657084] tabular-nums">
                    {new Date(h.at).toLocaleString('tr-TR')}
                  </span>{' '}
                  · <span className="font-medium">{h.action}</span> ·{' '}
                  <span className="text-[#657084]">{h.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // TAB: REPORTS
  if (tab === 'reports') {
    const handleProcessFileTab = async (file: File) => {
      setReportsError('');
      if (file.size > 25 * 1024 * 1024) {
        setReportsError('Dosya boyutu 25 MB sınırını aşıyor.');
        return;
      }
      setUploadingReport(true);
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
        if (onApplyReportToState) {
          await onApplyReportToState(sanitizedDb, reportDoc);
        } else {
          await onSaveState(sanitizedDb, `Rapor (${file.name}) kaydedildi.`);
        }

        onNotify(
          `✅ Rapor yüklendi: ${file.name} (+${allAccounts.length} hesap, +${out.autoFirms?.length || 0} bayi). Firebase veritabanına kaydedildi.`
        );
        await loadFirebaseReports();
      } catch (err) {
        setReportsError(err instanceof Error ? err.message : String(err));
      } finally {
        setUploadingReport(false);
      }
    };

    const handleDeleteReportTab = async (rep: ExchangeUploadedReport) => {
      onAskConfirm(
        `"${rep.fileName}" raporunu Firebase kayıtlarından silmek istediğinize emin misiniz?`,
        async () => {
          try {
            await deleteUploadedReportFromFirestore(rep.id);
            setUploadedReports((prev) => prev.filter((r) => r.id !== rep.id));
            if (selectedReportId === rep.id && onSelectReportFilter) {
              onSelectReportFilter(null);
            }
            onNotify('Rapor Firebase kayıtlarından silindi.');
          } catch {
            onNotify('Rapor silinirken hata oluştu.', true);
          }
        }
      );
    };

    const totalAccountsAcrossReports = uploadedReports.reduce(
      (sum, r) => sum + (r.accountsCount || 0),
      0
    );
    const totalFirmsAcrossReports = uploadedReports.reduce(
      (sum, r) => sum + (r.firmsCount || 0),
      0
    );

    return (
      <div className="space-y-5">
        <div className={cls.panel}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
            <div>
              <h2 className="text-[19px] font-bold text-[#182033] m-0">
                Yüklenen Excel &amp; CSV Raporları
              </h2>
              <p className="text-[13px] text-[#657084] mt-1 m-0">
                Tüm raporlar ayrı Firebase Cloud Firestore veritabanında (<code>marineworld_exchange_reports</code>) saklanır. Raporu seçtiğinizde tabloda yalnızca o rapordaki hesaplar filtrelenir.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadFirebaseReports()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d6dbe4] bg-white text-[13px] font-semibold text-[#182033] hover:bg-[#f6f8fa] cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingReports ? 'animate-spin' : ''}`} />
              <span>Yenile</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 my-4">
            <StatCard label="Kayıtlı Rapor Sayısı" value={uploadedReports.length} />
            <StatCard label="Toplam Rapor Hesabı" value={totalAccountsAcrossReports} />
            <StatCard label="Otomatik Bayi / Alan" value={totalFirmsAcrossReports} />
          </div>

          {reportsError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[13px] flex items-start gap-2.5 mb-4">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{reportsError}</span>
            </div>
          )}

          {/* Upload Zone */}
          <div className="border-2 border-dashed border-[#cbd5e1] hover:border-emerald-400 bg-[#f8fafc] rounded-xl p-6 text-center transition-all mb-6">
            <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mb-3">
              <Upload className={`w-6 h-6 ${uploadingReport ? 'animate-bounce' : ''}`} />
            </div>
            <h3 className="text-[15px] font-semibold text-[#182033] mb-1">
              {uploadingReport ? 'Rapor işleniyor ve Firebase’e kaydediliyor…' : 'Yeni Excel / CSV Raporu Yükle'}
            </h3>
            <p className="text-[12.5px] text-[#64748b] max-w-md mx-auto mb-4">
              Rezerve şirketler listesi, demo mail, şifre ve rezerve kodlarını içeren .xlsx veya .csv dosyasını buraya yükleyin.
            </p>
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-[13.5px] font-semibold bg-emerald-700 text-white hover:bg-emerald-800 transition-colors cursor-pointer shadow-sm">
              <FileSpreadsheet className="w-4 h-4" />
              <span>Bilgisayardan Dosya Seç (.xlsx, .csv)</span>
              <input
                type="file"
                disabled={uploadingReport}
                accept=".xlsx,.xls,.csv,.tsv,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleProcessFileTab(file);
                }}
              />
            </label>
          </div>

          {/* List of Reports */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[14.5px] font-bold text-[#182033] flex items-center gap-2 m-0">
                <Layers className="w-4 h-4 text-emerald-700" />
                <span>Kayıtlı Raporlar ({uploadedReports.length})</span>
              </h3>
              {selectedReportId && onSelectReportFilter && (
                <button
                  type="button"
                  onClick={() => onSelectReportFilter(null)}
                  className="text-[12px] text-emerald-700 hover:underline font-semibold cursor-pointer"
                >
                  Filtreyi Temizle (Tüm Verileri Göster)
                </button>
              )}
            </div>

            {loadingReports ? (
              <div className="py-10 text-center text-[#64748b] text-[13px]">
                Firebase raporları yükleniyor…
              </div>
            ) : uploadedReports.length === 0 ? (
              <div className="py-10 text-center border rounded-xl bg-white border-dashed border-[#e2e8f0]">
                <FileText className="w-9 h-9 text-[#94a3b8] mx-auto mb-2 opacity-50" />
                <p className="text-[14px] font-medium text-[#475569] m-0">
                  Henüz yüklenmiş bir rapor bulunmuyor.
                </p>
                <p className="text-[12px] text-[#94a3b8] mt-1 max-w-sm mx-auto">
                  Yukarıdaki alandan ilk Excel/CSV raporunuzu yükleyerek tüm hesapları görebilirsiniz.
                </p>
              </div>
            ) : (
              <div className="border border-[#e2e8f0] rounded-xl overflow-hidden divide-y divide-[#f1f5f9] bg-white">
                {uploadedReports.map((rep) => {
                  const isSelected = selectedReportId === rep.id;
                  const isExpanded = expandedReportId === rep.id;

                  return (
                    <div key={rep.id} className="transition-colors">
                      <div
                        className={`p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 ${
                          isSelected
                            ? 'bg-emerald-50/70 border-l-4 border-l-emerald-600'
                            : 'hover:bg-gray-50/80'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[14.5px] text-[#0f172a] break-all">
                              {rep.fileName}
                            </span>
                            {isSelected && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-100 text-emerald-800 shrink-0">
                                <CheckCircle className="w-3 h-3" /> Aktif Tabloda Gösteriliyor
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

                          <div className="flex flex-wrap items-center gap-2 mt-2">
                            <span className="inline-block px-2.5 py-0.5 rounded text-[11.5px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                              {rep.accountsCount} Hesap
                            </span>
                            {rep.firmsCount > 0 && (
                              <span className="inline-block px-2.5 py-0.5 rounded text-[11.5px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                                {rep.firmsCount} Bayi
                              </span>
                            )}
                            {rep.areasCount > 0 && (
                              <span className="inline-block px-2.5 py-0.5 rounded text-[11.5px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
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
                              setExpandedReportId(isExpanded ? null : rep.id)
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12.5px] font-semibold bg-[#f1f5f9] text-[#334155] hover:bg-[#e2e8f0] transition-colors cursor-pointer"
                          >
                            <span>{isExpanded ? 'İçeriği Kapat' : 'İçeriği Gör'}</span>
                          </button>

                          {/* Filter Table Button */}
                          {onSelectReportFilter && (
                            <button
                              type="button"
                              onClick={() =>
                                onSelectReportFilter(isSelected ? null : rep)
                              }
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

                          {/* Delete Button */}
                          <button
                            type="button"
                            onClick={() => void handleDeleteReportTab(rep)}
                            className="p-1.5 rounded-md text-[#94a3b8] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                            title="Raporu Firebase'den sil"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Expanded Records Table */}
                      {isExpanded && (
                        <div className="bg-[#f8fafc] border-t border-[#e2e8f0] p-4">
                          <div className="flex items-center justify-between mb-2.5">
                            <div className="text-[12.5px] font-bold text-[#10245f] uppercase tracking-wider">
                              Rapor İçeriğindeki Hesap ve Şifre Kayıtları ({rep.data?.accounts?.length || 0})
                            </div>
                            {onSelectReportFilter && (
                              <button
                                type="button"
                                onClick={() => onSelectReportFilter(rep)}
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
                              <table className="w-full text-left text-[12.5px]">
                                <thead className="bg-[#f1f5f9] text-[#475569] font-semibold">
                                  <tr>
                                    <th className="p-2.5 border-b">E-posta (Demo Mail)</th>
                                    <th className="p-2.5 border-b">Giriş Şifresi (Demo Şifre)</th>
                                    <th className="p-2.5 border-b">6 Haneli Rezerve Kodu</th>
                                    <th className="p-2.5 border-b">Durum</th>
                                    <th className="p-2.5 border-b">Firma / Not</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#f1f5f9]">
                                  {rep.data.accounts.map((acc, idx) => (
                                    <tr key={acc.id || idx} className="hover:bg-gray-50/70">
                                      <td className="p-2.5 font-mono font-medium text-[#0f172a] select-all">
                                        {acc.email}
                                        {acc.claimEmail && (
                                          <div className="text-[11.5px] text-emerald-700 font-semibold mt-0.5">
                                            Canlı: {acc.claimEmail}
                                          </div>
                                        )}
                                      </td>
                                      <td className="p-2.5 font-mono text-[#10245f] font-bold select-all">
                                        {acc.vaultRef ? (
                                          <span className="bg-[#eef3fb] px-2 py-0.5 rounded border border-[#d2def2]">
                                            {acc.vaultRef}
                                          </span>
                                        ) : (
                                          <span className="text-gray-400 italic text-[11.5px]">Tanımlanmadı</span>
                                        )}
                                      </td>
                                      <td className="p-2.5 font-mono text-amber-900 font-bold select-all">
                                        {acc.reserveCode ? (
                                          <span className="bg-amber-50 px-2 py-0.5 rounded border border-amber-300">
                                            {acc.reserveCode}
                                          </span>
                                        ) : (
                                          <span className="text-gray-400 text-[11.5px]">—</span>
                                        )}
                                      </td>
                                      <td className="p-2.5">
                                        <span className={`inline-block px-2 py-0.5 rounded text-[11.5px] font-semibold ${
                                          acc.status === 'Kullanılabilir'
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : acc.status === 'Devredildi'
                                              ? 'bg-blue-100 text-blue-800'
                                              : 'bg-amber-100 text-amber-800'
                                        }`}>
                                          {acc.status === 'Devredildi' ? 'SAHİPLENİLDİ' : acc.status}
                                        </span>
                                      </td>
                                      <td className="p-2.5 text-[11.5px] text-[#64748b] max-w-[200px] truncate">
                                        {acc.notes || acc.target || '—'}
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
      </div>
    );
  }

  return null;
}
