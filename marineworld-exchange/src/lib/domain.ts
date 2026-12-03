import type {
  AccountStatus,
  AppState,
  AssignmentStatus,
  CurrencyCode,
  Ecosystem,
  Firm,
  FranchiseArea,
  LifecycleStatus,
  OSConfig,
  OSStage,
  OperationStatus,
  PriceRule,
  ReceiptRecord,
  RoleName,
  SaleRecord,
  StockAccount,
  TabId,
  UserPermissions,
} from '../types';
import { DEFAULT_ECOSYSTEMS, DEFAULT_AREAS } from '../constants/defaultEcosystems';

export const ACCOUNT_STATES: AccountStatus[] = [
  'Kullanılabilir',
  'Rezerve',
  'Kurulumda',
  'Devir bekliyor',
  'Devredildi',
  'Bloke',
];

export const CURRENCIES: CurrencyCode[] = ['USD', 'EUR', 'TRY', 'GBP'];

export const OS_STAGES: OSStage[] = [
  'Planlandı',
  'OS Kaydı Oluşturuldu',
  'Setup Tamamlandı',
  'Devir Bekliyor',
  'Devredildi',
];

export const ASSIGN: AssignmentStatus[] = [
  'Atanmadı',
  'Görüşülüyor',
  'Rezerve',
  'Atandı',
  'Sona erdi',
];

export const OPS: OperationStatus[] = [
  'Kurulmadı',
  'Kurulumda',
  'Aktivasyon bekliyor',
  'Aktif',
  'Askıda',
  'Kapalı',
];

export const LIFE: LifecycleStatus[] = ['Taslak', 'Hazır', 'Aktif'];

export const USES: string[] = [
  'New',
  'Pre-Owned',
  'Charter',
  'Owner Portfolio',
  'Services',
];

export const SERVICES: string[] = [
  'Bakım',
  'Teknik servis',
  'Refit',
  'Marina',
  'Sigorta',
];

export const SUBJECTS: Record<string, string> = {
  'Motor Yachts': 'Motor Yacht',
  'Sailing Yachts': 'Sailing Yacht',
  'Catamarans & Multihulls': 'Catamaran & Multihull',
  'Dayboats, Tenders & RIBs': 'Dayboat, Tender & RIB',
  'Commercial Vessels': 'Commercial Vessel',
};

export const DEFAULT_GROUPS: Record<string, string[]> = {
  'Motor Yachts': ['Flybridge', 'Open', 'Explorer', 'Sportfly'],
  'Sailing Yachts': ['Cruiser', 'Racer / Cruiser', 'Classic'],
  'Catamarans & Multihulls': ['Sailing Catamaran', 'Power Catamaran'],
  'Dayboats, Tenders & RIBs': ['RIB', 'Tender', 'Dayboat', 'Chase Boat'],
  'Commercial Vessels': ['Passenger', 'Crew Boat', 'Workboat'],
};

export const ROLE_LABELS: Record<RoleName, string> = {
  admin: 'Admin',
  operations: 'Operasyon',
  finance: 'Finans',
  viewer: 'Görüntüleyici',
};

export const uid = (): string => crypto.randomUUID();
export const now = (): string => new Date().toISOString();

export const norm = (v: unknown): string =>
  String(v || '')
    .trim()
    .normalize('NFKC')
    .toLocaleLowerCase('tr');

export const active = <T extends { archived?: boolean }>(items?: T[] | null): T[] =>
  Array.isArray(items) ? items.filter((x) => Boolean(x && !x.archived)) : [];

export const findEco = (db?: AppState | null, id?: string): Ecosystem | undefined =>
  db?.ecosystems?.find((x) => x.id === id);

export const findFirm = (db?: AppState | null, id?: string): Firm | undefined =>
  db?.firms?.find((x) => x.id === id);

export const findArea = (db?: AppState | null, id?: string): FranchiseArea | undefined => {
  if (!db || !id) return undefined;
  const direct = db.areas?.find((x) => x.id === id);
  if (direct) return direct;
  if (id.startsWith('area_acc_')) {
    const accId = id.replace('area_acc_', '');
    const acc = db.accounts?.find((a) => a.id === accId);
    if (acc) {
      const slugMatch = acc.email.match(/^setup\.([^@]+)@/);
      const name = slugMatch ? slugMatch[1].replace(/[-_.]/g, ' ') : acc.email.split('@')[0];
      const slug = slugMatch ? slugMatch[1] : slugify(name);
      return {
        id,
        model: 'ecosystem',
        ecosystemId: db.ecosystems[0]?.id || 'eco-category-1',
        firmId: acc.firmId || '',
        category: Object.keys(db.groups || {})[0] || 'Motor Yachts',
        country: 'Türkiye',
        region: 'Marmara',
        city: 'İstanbul',
        territory: 'Bölge',
        parentId: '',
        exclusivity: 'Münhasır olmayan',
        subfranchise: 'Yok',
        includedBrands: [],
        excludedBrands: [],
        assignment: acc.status === 'Devredildi' ? 'Atandı' : 'Rezerve',
        operation: acc.status === 'Devredildi' ? 'Aktif' : 'Kurulumda',
        uses: ['Services'],
        services: ['Bakım'],
        subgroups: [],
        name,
        url: `https://marineworld.city/${slug}`,
        digitalId: acc.reserveCode || slug,
        contract: '',
        start: acc.assignedAt ? acc.assignedAt.slice(0, 10) : now().slice(0, 10),
        end: '',
        renewal: '',
        notes: acc.notes || '',
        archived: false,
        os: {
          stockId: acc.id,
          name,
          slug,
          reserveCode: acc.reserveCode,
          loginEmail: acc.email,
          claimEmail: acc.claimEmail,
          claimUrl: `https://marineworld.city/${slug}/claim`,
          studioUrl: 'https://marineworld.city/login',
          stage: acc.status === 'Devredildi' ? 'Devredildi' : (acc.status === 'Kurulumda' ? 'Kurulumda' : (acc.status === 'Devir bekliyor' ? 'Devir bekliyor' : 'OS Kaydı Oluşturuldu')),
          transferDate: acc.transferredAt,
        },
      };
    }
  }
  return undefined;
};

export const ecoName = (e?: Partial<Ecosystem> | null): string =>
  e?.model === 'private'
    ? e.name || '[Özel ekosistem]'
    : 'MARINE EXCHANGE | ' + (e?.name || '[Ekosistem]');

export const place = (a: Pick<FranchiseArea, 'city' | 'region' | 'country'>): string =>
  a.city || a.region || a.country || '[Konum]';

export const areaName = (db: AppState, a?: FranchiseArea | null): string => {
  if (!a) return '[Firma alanı]';
  if (a.name) return a.name;
  if (a.model === 'independent') {
    return findFirm(db, a.firmId)?.name || '[Bağımsız şirket]';
  }
  return `${ecoName(findEco(db, a.ecosystemId))} · ${place(a)}`;
};

export const ecoSubtitle = (e?: Ecosystem): string =>
  e?.categories.length === 1
    ? `${SUBJECTS[e.categories[0]] || 'Yacht'} Ownership, Commerce & Services Ecosystem`
    : 'Yacht Ownership, Commerce & Services Ecosystem';

export function slugify(value: string): string {
  return String(value || '')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function osName(
  db: AppState,
  kind: 'eco' | 'area',
  x?: Ecosystem | FranchiseArea
): string {
  if (!x) return '';
  return kind === 'area'
    ? areaName(db, x as FranchiseArea)
    : x.os?.name || ecoName(x as Ecosystem);
}

export function osRows(
  db: AppState
): Array<{ kind: 'eco'; x: Ecosystem } | { kind: 'area'; x: FranchiseArea }> {
  const existingAreaIds = new Set(active(db.areas).map((a) => a.id));
  const virtualAreas: FranchiseArea[] = [];

  active(db.accounts).forEach((acc) => {
    const areaId = acc.target?.startsWith('area:') ? acc.target.slice(5) : '';
    if (!areaId || !existingAreaIds.has(areaId)) {
      const slugMatch = acc.email.match(/^setup\.([^@]+)@/);
      const name = slugMatch ? slugMatch[1].replace(/[-_.]/g, ' ') : acc.email.split('@')[0];
      const slug = slugMatch ? slugMatch[1] : slugify(name);
      virtualAreas.push({
        id: areaId || `area_acc_${acc.id}`,
        model: 'ecosystem',
        ecosystemId: db.ecosystems[0]?.id || 'eco-category-1',
        firmId: acc.firmId || '',
        category: Object.keys(db.groups || {})[0] || 'Motor Yachts',
        country: 'Türkiye',
        region: 'Marmara',
        city: 'İstanbul',
        territory: 'Bölge',
        parentId: '',
        exclusivity: 'Münhasır olmayan',
        subfranchise: 'Yok',
        includedBrands: [],
        excludedBrands: [],
        assignment: acc.status === 'Devredildi' ? 'Atandı' : 'Rezerve',
        operation: acc.status === 'Devredildi' ? 'Aktif' : 'Kurulumda',
        uses: ['Services'],
        services: ['Bakım'],
        subgroups: [],
        name,
        url: `https://marineworld.city/${slug}`,
        digitalId: acc.reserveCode || slug,
        contract: '',
        start: acc.assignedAt ? acc.assignedAt.slice(0, 10) : now().slice(0, 10),
        end: '',
        renewal: '',
        notes: acc.notes || '',
        archived: false,
        os: {
          stockId: acc.id,
          name,
          slug,
          reserveCode: acc.reserveCode,
          loginEmail: acc.email,
          claimEmail: acc.claimEmail,
          claimUrl: `https://marineworld.city/${slug}/claim`,
          studioUrl: 'https://marineworld.city/login',
          stage: acc.status === 'Devredildi' ? 'Devredildi' : (acc.status === 'Kurulumda' ? 'Kurulumda' : (acc.status === 'Devir bekliyor' ? 'Devir bekliyor' : 'OS Kaydı Oluşturuldu')),
          transferDate: acc.transferredAt,
        },
      });
    }
  });

  return [
    ...active(db.ecosystems).map((x) => ({ kind: 'eco' as const, x })),
    ...active(db.areas).map((x) => ({ kind: 'area' as const, x })),
    ...virtualAreas.map((x) => ({ kind: 'area' as const, x })),
  ];
}

export function targetEntity(
  db: AppState,
  key?: string
): Ecosystem | FranchiseArea | undefined {
  const [kind, id] = String(key || '').split(':');
  return kind === 'eco'
    ? findEco(db, id)
    : kind === 'area'
      ? findArea(db, id)
      : undefined;
}

export function targetLabel(db: AppState, key?: string): string {
  const [kind] = String(key || '').split(':');
  const x = targetEntity(db, key);
  if (!x) return '[Kayıt bulunamadı]';
  return kind === 'eco'
    ? ecoName(x as Ecosystem)
    : areaName(db, x as FranchiseArea);
}

export function targetFirm(db: AppState, key?: string): string {
  const [kind] = String(key || '').split(':');
  const x = targetEntity(db, key);
  if (!x) return '';
  return (kind === 'eco' ? (x as Ecosystem).operatorId : (x as FranchiseArea).firmId) || '';
}

export function targetOptions(db: AppState): Array<[string, string]> {
  return osRows(db).map(({ kind, x }) => [
    `${kind}:${x.id}`,
    `${kind === 'eco' ? 'Ekosistem · ' : 'Şirket · '}${osName(db, kind, x)}`,
  ]);
}

export function addressConflict(a: FranchiseArea, b: FranchiseArea): boolean {
  if (norm(a.country) !== norm(b.country)) return false;
  if (a.territory === 'Ülke' || b.territory === 'Ülke') return true;
  if (a.territory === 'Bölge' || b.territory === 'Bölge') {
    return Boolean(
      (a.region && b.region && norm(a.region) === norm(b.region)) ||
        (a.city && b.city && norm(a.city) === norm(b.city))
    );
  }
  return norm(a.city) === norm(b.city);
}

export function brandCoverage(
  db: AppState,
  a: FranchiseArea,
  b: FranchiseArea
): boolean {
  const x = findEco(db, a.ecosystemId);
  const y = findEco(db, b.ecosystemId);
  if (!x || !y) return false;
  if (x.id === y.id) return true;
  if (x.kind === 'brand' && y.kind === 'brand') return false;
  const catArea = x.kind === 'category' ? a : b;
  const brandEco = x.kind === 'brand' ? x : y;
  if (brandEco.kind === 'category') return true;
  if (catArea.excludedBrands.some((n) => norm(n) === norm(brandEco.name))) {
    return false;
  }
  return (
    !catArea.includedBrands.length ||
    catArea.includedBrands.some((n) => norm(n) === norm(brandEco.name))
  );
}

export function conflictPairs(db: AppState): Array<[FranchiseArea, FranchiseArea]> {
  const list = active(db.areas).filter((a) => a.assignment !== 'Sona erdi');
  const out: Array<[FranchiseArea, FranchiseArea]> = [];
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const a = list[i];
      const b = list[j];
      if (a.parentId === b.id || b.parentId === a.id) continue;
      if (
        a.category !== b.category ||
        !addressConflict(a, b) ||
        !brandCoverage(db, a, b) ||
        !a.uses.some((u) => b.uses.includes(u))
      ) {
        continue;
      }
      if (a.exclusivity === 'Münhasır' || b.exclusivity === 'Münhasır') {
        out.push([a, b]);
      }
    }
  }
  return out;
}

export function round(n: number): number {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function money(n: number, currency: CurrencyCode | string): string {
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: currency || 'USD',
  }).format(Number(n) || 0);
}

export function amounts(s: {
  listPrice: number;
  discount: number;
  taxRate?: number;
  shareMode: 'fixed' | 'percent';
  osValue: number;
  shareBasis?: 'os' | 'argento';
}): {
  net: number;
  tax: number;
  total: number;
  os: number;
  argento: number;
} {
  const net = round(s.listPrice * (1 - s.discount / 100));
  const tax = round((net * (s.taxRate || 0)) / 100);
  const total = round(net + tax);
  const share = round(
    s.shareMode === 'percent' ? (net * s.osValue) / 100 : s.osValue
  );
  const argento = s.shareBasis === 'argento' ? share : round(net - share);
  const os = round(net - argento);
  return { net, tax, total, os, argento };
}

export function operatorShare(s: Partial<PriceRule | SaleRecord>): number {
  if (s.shareBasis === 'argento') return s.osValue ?? 0;
  if (s.osValue === undefined) return 30;
  return s.shareMode === 'percent'
    ? round(100 - s.osValue)
    : amounts({
        listPrice: s.listPrice || 0,
        discount: s.discount || 0,
        shareMode: s.shareMode || 'percent',
        osValue: s.osValue,
        shareBasis: s.shareBasis,
      }).argento;
}

export function paid(
  db: AppState,
  s: SaleRecord
): {
  gross: number;
  refund: number;
  net: number;
  settlement: number;
  os: number;
} {
  const rows = db.receipts.filter((r) => r.saleId === s.id && !r.voided);
  const sum = (k: ReceiptRecord['kind']) =>
    round(rows.filter((r) => r.kind === k).reduce((n, r) => n + r.amount, 0));
  const gross = sum('Müşteri ödemesi');
  const refund = sum('Müşteri iadesi');
  return {
    gross,
    refund,
    net: round(gross - refund),
    settlement: sum('ARGENTO pay aktarımı'),
    os: round(
      rows
        .filter(
          (r) =>
            r.collector === 'MarineWorld.City OS' &&
            r.kind !== 'ARGENTO pay aktarımı'
        )
        .reduce(
          (n, r) => n + (r.kind === 'Müşteri iadesi' ? -r.amount : r.amount),
          0
        )
    ),
  };
}

export function receiptStatus(db: AppState, s: SaleRecord): string {
  const a = amounts(s);
  const p = paid(db, s);
  if (s.cancelled) return 'İptal';
  if (p.net <= 0) return p.refund ? 'İade edildi' : 'Ödeme bekliyor';
  if (p.net < a.total) return 'Kısmi ödeme';
  return 'Ödendi';
}

export function checkOS(o?: OSConfig, url?: string): void {
  if (!o) return;
  if (!o.stage || !OS_STAGES.includes(o.stage)) {
    throw Error('Geçersiz OS aşaması.');
  }
  if (o.reserveCode && !/^\d{6}$/.test(o.reserveCode)) {
    throw Error('Rezerve kodu 6 rakamdan oluşmalı.');
  }
  if (o.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(o.slug)) {
    throw Error('Slug yalnız küçük harf, rakam ve tire içermeli.');
  }
  if (o.stage !== 'Planlandı' && !url) {
    throw Error('OS’de oluşturulan kayıt için gerçek Business Twin URL’sini girin.');
  }
  if (o.created && o.setupDate && o.setupDate < o.created) {
    throw Error('Setup tarihi OS kayıt tarihinden önce olamaz.');
  }
  if (o.created && o.transferDate && o.transferDate < o.created) {
    throw Error('Devir tarihi OS kayıt tarihinden önce olamaz.');
  }
  if (o.stage === 'Devredildi' && (!o.claimEmail || !o.transferDate)) {
    throw Error('Devir tamamlandıysa devralan e-posta ve devir tarihini girin.');
  }
}

export function parentValid(db: AppState, a: FranchiseArea): void {
  if (!a.parentId) return;
  let id: string | undefined = a.parentId;
  const seen = new Set<string>([a.id]);
  while (id) {
    if (seen.has(id)) {
      throw Error('Üst franchise bağlantısı döngü oluşturamaz.');
    }
    seen.add(id);
    const p = findArea(db, id);
    if (!p || p.archived) {
      throw Error('Üst franchise aktif kayıtlarda bulunamadı.');
    }
    if (p.ecosystemId !== a.ecosystemId || norm(p.country) !== norm(a.country)) {
      throw Error('Üst alan aynı ekosistemde ve ülkede olmalı.');
    }
    if (p.subfranchise !== 'Var') {
      throw Error('Üst alanın alt franchise verme yetkisi yok.');
    }
    if (
      p.territory === 'Şehir' ||
      a.territory === 'Ülke' ||
      (p.territory === 'Bölge' && (!a.region || norm(p.region) !== norm(a.region)))
    ) {
      throw Error('Üst alan coğrafi kapsamı alt alanı karşılamıyor.');
    }
    id = p.parentId;
  }
}

export function logHistory(
  db: AppState,
  action: string,
  kind: string,
  id: string,
  label: string
): void {
  db.history = [{ at: now(), action, kind, id, label }, ...(db.history || [])];
}

export function syncAccounts(db: AppState): void {
  for (const { kind, x } of osRows(db)) {
    const id = x.os?.stockId;
    if (!id) continue;
    const a = db.accounts.find((acc) => acc.id === id);
    if (!a) continue;
    const key = `${kind}:${x.id}`;
    if (a.target && a.target !== key) continue;
    const oldTarget = a.target;
    const oldState = a.status;
    a.target = key;
    a.firmId = targetFirm(db, key);
    a.assignedAt = a.assignedAt || now();
    const stage = x.os?.stage || 'Planlandı';
    if (stage !== 'Planlandı') a.everUsed = true;
    if (a.status !== 'Bloke') {
      const next: AccountStatus =
        stage === 'Devredildi'
          ? 'Devredildi'
          : stage === 'Devir Bekliyor' || stage === 'Setup Tamamlandı'
            ? 'Devir bekliyor'
            : stage === 'OS Kaydı Oluşturuldu'
              ? 'Kurulumda'
              : 'Rezerve';
      const rank: Record<AccountStatus, number> = {
        Kullanılabilir: 0,
        Rezerve: 1,
        Kurulumda: 2,
        'Devir bekliyor': 3,
        Devredildi: 4,
        Bloke: 5,
      };
      a.status =
        rank[next] >= rank[a.status] || a.status === 'Kullanılabilir'
          ? next
          : a.status;
    }
    if (a.status === 'Devredildi') {
      a.transferredAt = x.os?.transferDate || now().slice(0, 10);
      a.claimEmail = x.os?.claimEmail || a.claimEmail || '';
    }
    if (oldTarget !== key || oldState !== a.status) {
      logHistory(db, `OS hesabı tahsisi: ${a.status}`, 'account', a.id, a.email);
    }
  }
}

export function ensureUniqueIds(inputDb: AppState): AppState {
  const db = inputDb;
  if (!db || typeof db !== 'object') return initCommercial(db);

  // 1. Ensure groups has DEFAULT_GROUPS
  if (!db.groups || typeof db.groups !== 'object' || Array.isArray(db.groups) || Object.keys(db.groups).length === 0) {
    db.groups = structuredClone(DEFAULT_GROUPS);
  }
  const defaultCategoryKey = Object.keys(db.groups)[0] || 'Motor Yachts';

  // 2. Ecosystems: ensure unique IDs and valid categories, and at least one default ecosystem
  const ecoIds = new Set<string>();
  const sanitizedEcos: Ecosystem[] = [];
  for (const e of db.ecosystems || []) {
    if (!e) continue;
    let ecoId = (e.id || '').trim();
    if (!ecoId || ecoIds.has(ecoId) || ecoId.length > 128) {
      ecoId = `eco_${uid()}`;
    }
    ecoIds.add(ecoId);
    e.id = ecoId;

    if (!['brand', 'category'].includes(e.kind)) {
      e.kind = 'brand';
    }

    if (typeof e.name !== 'string' || !e.name.trim()) {
      e.name = 'MARINE EXCHANGE PLATFORM';
    }

    if (!Array.isArray(e.categories) || e.categories.length === 0) {
      e.categories = [defaultCategoryKey];
    } else {
      e.categories.forEach((cat) => {
        if (!db.groups[cat]) {
          db.groups[cat] = ['Genel', 'Standart'];
        }
      });
    }
    sanitizedEcos.push(e);
  }

  if (sanitizedEcos.length === 0) {
    sanitizedEcos.push(structuredClone(DEFAULT_ECOSYSTEMS[0]));
  }

  db.ecosystems = sanitizedEcos;
  const validEcoIds = new Set(db.ecosystems.map((e) => e.id));

  // 3. Firms: ensure unique IDs and non-empty names
  const firmIds = new Set<string>();
  const sanitizedFirms: Firm[] = [];
  for (const f of db.firms || []) {
    if (!f || !f.name) continue;
    let firmId = (f.id || '').trim();
    if (!firmId || firmIds.has(firmId) || firmId.length > 128) {
      firmId = `firm_${uid()}`;
    }
    firmIds.add(firmId);
    f.id = firmId;
    f.name = f.name.trim();
    sanitizedFirms.push(f);
  }
  db.firms = sanitizedFirms;
  const validFirmIds = new Set(db.firms.map((f) => f.id));

  // 4. Areas: ensure unique IDs, valid uses, categories, and references
  const allowedUses = new Set(['New', 'Pre-Owned', 'Charter', 'Owner Portfolio', 'Services']);
  const areaIds = new Set<string>();
  const sanitizedAreas: FranchiseArea[] = [];
  for (const a of db.areas || []) {
    if (!a) continue;
    let areaId = (a.id || '').trim();
    if (!areaId || areaIds.has(areaId) || areaId.length > 128) {
      areaId = `area_${uid()}`;
    }
    areaIds.add(areaId);
    a.id = areaId;

    if (!a.category || !db.groups[a.category]) {
      if (a.category && typeof a.category === 'string') {
        db.groups[a.category] = ['Genel', 'Standart'];
      } else {
        a.category = defaultCategoryKey;
      }
    }

    if (!Array.isArray(a.uses) || a.uses.length === 0 || a.uses.some((u) => !allowedUses.has(u))) {
      a.uses = ['Services'];
    }

    if (!Array.isArray(a.services) || a.services.length === 0 || a.services.some((s) => !SERVICES.includes(s))) {
      a.services = ['Bakım'];
    }

    if (!Array.isArray(a.subgroups) || a.subgroups.length === 0) {
      a.subgroups = [db.groups[a.category]?.[0] || 'Genel'];
    }

    if (typeof a.country !== 'string' || !a.country.trim()) {
      a.country = 'Türkiye';
    }

    if (a.model !== 'independent') {
      if (!a.ecosystemId || !validEcoIds.has(a.ecosystemId)) {
        a.ecosystemId = db.ecosystems[0]?.id || 'eco-category-1';
      }
    }

    if (a.firmId && !validFirmIds.has(a.firmId)) {
      a.firmId = '';
      if (a.assignment === 'Atandı') {
        a.assignment = 'Rezerve';
      }
    }

    sanitizedAreas.push(a);
  }
  db.areas = sanitizedAreas;
  const validAreaIds = new Set(db.areas.map((a) => a.id));

  // 5. Accounts: deduplicate by email AND ensure unique IDs
  const accountIds = new Set<string>();
  const accountEmails = new Set<string>();
  const sanitizedAccounts: StockAccount[] = [];
  const assignedTargets = new Set<string>();

  for (const acc of db.accounts || []) {
    if (!acc || !acc.email) continue;
    const cleanEmail = norm(acc.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) continue;

    if (accountEmails.has(cleanEmail)) {
      continue;
    }
    accountEmails.add(cleanEmail);

    let accId = (acc.id || '').trim();
    if (!accId || accountIds.has(accId) || accId.length > 128) {
      accId = `acc_${uid()}`;
    }
    accountIds.add(accId);
    acc.id = accId;

    delete (acc as any).password;
    delete (acc as any).secret;
    delete (acc as any).şifre;

    if (!acc.type) {
      acc.type = 'company';
    }

    const allowedStatuses = ['Kullanılabilir', 'Rezerve', 'Kurulumda', 'Devir bekliyor', 'Devredildi', 'Bloke'];
    if (!allowedStatuses.includes(acc.status)) {
      acc.status = 'Kullanılabilir';
    }

    if (acc.target) {
      const parts = String(acc.target).split(':');
      if (parts.length === 2 && (parts[0] === 'area' || parts[0] === 'eco')) {
        const [kind, tId] = parts;
        const exists = kind === 'eco' ? validEcoIds.has(tId) : validAreaIds.has(tId);
        if (exists && !assignedTargets.has(acc.target)) {
          assignedTargets.add(acc.target);
          if (acc.status === 'Kullanılabilir') {
            acc.status = 'Rezerve';
          }
        } else {
          acc.target = '';
        }
      } else {
        acc.target = '';
      }
    }

    if (acc.status === 'Kullanılabilir') {
      acc.target = '';
      acc.everUsed = false;
    }

    sanitizedAccounts.push(acc);
  }
  db.accounts = sanitizedAccounts;
  const accountsById = new Map<string, StockAccount>();
  db.accounts.forEach((a) => accountsById.set(a.id, a));

  // 6. Reciprocal check between Area/Eco OS and Accounts
  for (const { kind, x } of [
    ...db.ecosystems.map((e) => ({ kind: 'eco' as const, x: e })),
    ...db.areas.map((a) => ({ kind: 'area' as const, x: a })),
  ]) {
    if (x.os?.stockId) {
      const a = accountsById.get(x.os.stockId);
      const targetStr = `${kind}:${x.id}`;
      if (a) {
        a.target = targetStr;
        if (a.status === 'Kullanılabilir') {
          a.status = 'Rezerve';
        }
        if (x.os.stage === 'Devredildi') {
          if (!x.url) x.url = `https://marineworld.city/${x.os.slug || x.id}`;
          if (!x.os.claimEmail) x.os.claimEmail = a.claimEmail || 'admin@marineworld.city';
          if (!x.os.transferDate) x.os.transferDate = a.transferredAt || now().slice(0, 10);
          a.status = 'Devredildi';
          a.everUsed = true;
          a.transferredAt = x.os.transferDate;
          a.claimEmail = x.os.claimEmail;
        }
      } else {
        delete x.os.stockId;
      }
    }
  }

  // 7. Prices, Sales, Receipts: unique IDs
  const priceIds = new Set<string>();
  db.prices = (db.prices || []).filter((p) => {
    if (!p) return false;
    let pid = (p.id || '').trim();
    if (!pid || priceIds.has(pid) || pid.length > 128) {
      p.id = `price_${uid()}`;
    }
    priceIds.add(p.id);
    return true;
  });

  const saleIds = new Set<string>();
  db.sales = (db.sales || []).filter((s) => {
    if (!s) return false;
    let sid = (s.id || '').trim();
    if (!sid || saleIds.has(sid) || sid.length > 128) {
      s.id = `sale_${uid()}`;
    }
    saleIds.add(s.id);
    return true;
  });

  const receiptIds = new Set<string>();
  const receiptRefs = new Set<string>();
  db.receipts = (db.receipts || []).filter((r) => {
    if (!r) return false;
    let rid = (r.id || '').trim();
    if (!rid || receiptIds.has(rid) || rid.length > 128) {
      r.id = `rec_${uid()}`;
    }
    receiptIds.add(r.id);
    if (!r.voided && r.reference) {
      const ref = norm(r.reference);
      if (receiptRefs.has(ref)) {
        r.reference = `${r.reference}-${uid().slice(0, 4)}`;
      }
      receiptRefs.add(norm(r.reference));
    }
    return true;
  });

  return db;
}

export function initCommercial(d?: Partial<AppState> | null): AppState {
  const target: Partial<AppState> = d && typeof d === 'object' ? d : {};
  target.version = typeof target.version === 'number' ? target.version : 8;
  target.groups =
    target.groups && typeof target.groups === 'object' && Object.keys(target.groups).length > 0
      ? target.groups
      : structuredClone(DEFAULT_GROUPS);

  // Strictly enforce ONLY the exact 78 authorized ecosystems (no extras like eco_main, none missing)
  const incomingMap = new Map<string, Ecosystem>();
  if (Array.isArray(target.ecosystems)) {
    for (const e of target.ecosystems) {
      if (e && e.id) incomingMap.set(e.id, e);
    }
  }

  target.ecosystems = DEFAULT_ECOSYSTEMS.map((defEco) => {
    const existing = incomingMap.get(defEco.id);
    if (existing) {
      return {
        ...structuredClone(defEco),
        status: existing.status || defEco.status,
        url: existing.url || defEco.url,
        archived: Boolean(existing.archived),
        os: existing.os || defEco.os,
      };
    }
    return structuredClone(defEco);
  });

  // Guarantee default franchise areas if empty or missing
  const incomingAreas = Array.isArray(target.areas) ? target.areas : [];
  if (incomingAreas.length === 0) {
    target.areas = structuredClone(DEFAULT_AREAS);
  } else {
    const existingAreaIds = new Set(incomingAreas.map((a) => a.id));
    const mergedAreas = [...incomingAreas];
    for (const defArea of DEFAULT_AREAS) {
      if (!existingAreaIds.has(defArea.id)) {
        mergedAreas.push(structuredClone(defArea));
        existingAreaIds.add(defArea.id);
      }
    }
    target.areas = mergedAreas;
  }

  target.firms = Array.isArray(target.firms) ? target.firms : [];
  target.accounts = Array.isArray(target.accounts) ? target.accounts : [];
  target.prices = Array.isArray(target.prices) ? target.prices : [];
  target.sales = Array.isArray(target.sales) ? target.sales : [];
  target.receipts = Array.isArray(target.receipts) ? target.receipts : [];
  target.history = Array.isArray(target.history) ? target.history : [];
  target.updatedAt = target.updatedAt || now();
  return ensureUniqueIds(target as AppState);
}

export function commercialValidate(d: AppState): AppState {
  for (const list of [d.accounts, d.prices, d.sales, d.receipts]) {
    if (!Array.isArray(list) || list.length > 20000) {
      throw Error('Ticari kayıt yapısı hatalı.');
    }
    const ids = new Set<string>();
    for (const x of list) {
      if (!x || typeof x.id !== 'string' || !x.id || ids.has(x.id)) {
        throw Error('Tekrarlanan ticari kayıt kimliği.');
      }
      ids.add(x.id);
    }
  }
  const emails = new Set<string>();
  const targets = new Set<string>();
  for (const a of d.accounts) {
    if (
      !a.type ||
      typeof a.type !== 'string' ||
      !ACCOUNT_STATES.includes(a.status) ||
      typeof a.email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email) ||
      emails.has(norm(a.email))
    ) {
      throw Error('Hesap stoğunda tür, durum veya e-posta hatalı.');
    }
    if (a.password || a.şifre || a.secret) {
      throw Error('Şifre içeren hesap stoğu yüklenemez; güvenli kasa referansı kullanın.');
    }
    emails.add(norm(a.email));
    if (a.target) {
      if (targets.has(a.target)) {
        throw Error('Aynı yapıya birden fazla stok hesabı tahsis edilmiş.');
      }
      targets.add(a.target);
      const [k, id] = a.target.split(':');
      const pool = k === 'eco' ? d.ecosystems : k === 'area' ? d.areas : [];
      if (!pool.some((x) => x.id === id)) {
        throw Error('Stok hesabının bağlı yapısı bulunamadı.');
      }
    }
    if (a.status === 'Kullanılabilir' && (a.target || a.everUsed)) {
      throw Error('Kullanılmış veya atanmış hesap kullanılabilir stoğunda olamaz.');
    }
  }
  for (const p of d.prices) {
    if (
      !CURRENCIES.includes(p.currency) ||
      !['ecosystem', 'company', 'franchise'].includes(p.type) ||
      !Number.isFinite(p.listPrice) ||
      p.listPrice < 0 ||
      !Number.isFinite(p.discount) ||
      p.discount < 0 ||
      p.discount > 100 ||
      !Number.isFinite(p.osValue) ||
      p.osValue < 0 ||
      (p.shareMode === 'percent' && p.osValue > 100) ||
      !['fixed', 'percent'].includes(p.shareMode)
    ) {
      throw Error('Fiyatlandırma kaydı hatalı.');
    }
  }
  for (const s of d.sales) {
    const [k, id] = String(s.target || '').split(':');
    const pool = k === 'eco' ? d.ecosystems : k === 'area' ? d.areas : [];
    if (
      !pool.some((x) => x.id === id) ||
      !CURRENCIES.includes(s.currency) ||
      (['listPrice', 'discount', 'taxRate', 'osValue'] as const).some(
        (v) => !Number.isFinite(s[v]) || s[v] < 0
      ) ||
      s.discount > 100 ||
      s.taxRate > 100 ||
      !['fixed', 'percent'].includes(s.shareMode) ||
      (s.shareMode === 'percent' && s.osValue > 100)
    ) {
      throw Error('Satış kaydı hatalı.');
    }
  }
  const refs = new Set<string>();
  for (const r of d.receipts) {
    if (
      !d.sales.some((s) => s.id === r.saleId) ||
      !['Müşteri ödemesi', 'Müşteri iadesi', 'ARGENTO pay aktarımı'].includes(r.kind) ||
      !Number.isFinite(r.amount) ||
      r.amount <= 0 ||
      !r.reference ||
      !r.date
    ) {
      throw Error('Ödeme kaydı hatalı.');
    }
    const ref = norm(r.reference);
    if (!r.voided && refs.has(ref)) {
      throw Error('Ödeme referansı tekrarlanıyor.');
    }
    if (!r.voided) refs.add(ref);
  }
  return d;
}

export function migrateLegacy(old: Record<string, unknown>, template: AppState): AppState {
  const d = structuredClone(template);
  const records = (Array.isArray(old) ? old : (old.records as Array<Record<string, unknown>>) || []) as Array<Record<string, unknown>>;
  if (old.catalog && typeof old.catalog === 'object') {
    for (const [category, brands] of Object.entries(old.catalog as Record<string, string[]>)) {
      if (!d.groups[category] || !Array.isArray(brands)) continue;
      for (const name of brands) {
        const existing = d.ecosystems.find(
          (e) => e.kind === 'brand' && norm(e.name) === norm(name)
        );
        if (existing) {
          if (!existing.categories.includes(category)) {
            existing.categories.push(category);
          }
        } else {
          d.ecosystems.push({
            id: uid(),
            kind: 'brand',
            name,
            categories: [category],
            status: 'Taslak',
            url: '',
            archived: false,
          });
        }
      }
    }
  }
  d.areas = [];
  d.firms = [];
  d.history = [];
  for (const r of records) {
    const scopeType = (r.scopeType as 'brand' | 'category') || 'brand';
    const category = String(r.category || 'Motor Yachts');
    const brand = String(r.brand || '');
    let e = d.ecosystems.find(
      (x) =>
        x.kind === scopeType &&
        (scopeType === 'category'
          ? x.categories.includes(category)
          : norm(x.name) === norm(brand))
    );
    if (!e) {
      e = {
        id: uid(),
        kind: scopeType,
        name: brand,
        categories: [category],
        status: 'Taslak',
        url: '',
        archived: false,
      };
      d.ecosystems.push(e);
    }
    const operator = String(r.operator || '');
    let f = operator
      ? d.firms.find((firmItem) => norm(firmItem.name) === norm(operator))
      : undefined;
    if (operator && !f) {
      f = {
        id: uid(),
        name: operator,
        type: 'Firma',
        country: String(r.country || ''),
        registration: '',
        contact: String(r.contact || ''),
        person: '',
        url: '',
        digitalId: '',
        archived: false,
      };
      d.firms.push(f);
    }
    d.areas.push({
      id: String(r.id || uid()),
      ecosystemId: e.id,
      firmId: f?.id || '',
      category: String(r.category || e.categories[0]),
      country: String(r.country || ''),
      region: '',
      city: String(r.city || ''),
      territory: r.city ? 'Şehir' : 'Ülke',
      parentId: '',
      exclusivity: 'Belirlenmedi',
      subfranchise: 'Yok',
      includedBrands: [],
      excludedBrands: [],
      assignment: (r.status as AssignmentStatus) || 'Atanmadı',
      operation: 'Kurulmadı',
      uses: Array.isArray(r.uses)
        ? (r.uses as string[])
        : r.condition === 'New'
          ? ['New']
          : r.condition === 'Pre-Owned'
            ? ['Pre-Owned']
            : ['New', 'Pre-Owned'],
      subgroups: Array.isArray(r.subgroups) ? (r.subgroups as string[]) : [],
      services: [],
      start: String(r.date || ''),
      end: '',
      renewal: '',
      contract: '',
      name: '',
      url: '',
      digitalId: '',
      notes: String(r.notes || ''),
      archived: false,
    });
  }
  if (old.ecosystems && typeof old.ecosystems === 'object') {
    for (const [key, status] of Object.entries(old.ecosystems as Record<string, LifecycleStatus>)) {
      const e = d.ecosystems.find((item) =>
        key.startsWith('category:')
          ? item.kind === 'category' && item.categories.includes(key.slice(9))
          : item.kind === 'brand' && item.name === key
      );
      if (e && LIFE.includes(status)) e.status = status;
    }
  }
  return d;
}

export function validateBackup(raw: Partial<AppState>): AppState {
  const d = initCommercial(raw);
  if (
    !d ||
    d.version !== 8 ||
    !d.groups ||
    !Array.isArray(d.ecosystems) ||
    !Array.isArray(d.firms) ||
    !Array.isArray(d.areas) ||
    !Array.isArray(d.history)
  ) {
    throw Error('Geçersiz yedek yapısı');
  }
  for (const list of [d.ecosystems, d.firms, d.areas]) {
    if (list.length > 20000) throw Error('Kayıt sınırı aşıldı');
    const ids = new Set<string>();
    for (const x of list) {
      if (!x || typeof x.id !== 'string' || !x.id || ids.has(x.id)) {
        throw Error('Kayıt kimliği hatalı');
      }
      ids.add(x.id);
    }
  }
  for (const [c, g] of Object.entries(d.groups)) {
    if (
      !Object.hasOwn(SUBJECTS, c) ||
      !Array.isArray(g) ||
      g.some((v) => typeof v !== 'string' || v.length > 100)
    ) {
      throw Error('Teknik grup hatalı');
    }
  }
  for (const e of d.ecosystems) {
    if (
      typeof e.name !== 'string' ||
      !['brand', 'category'].includes(e.kind) ||
      !LIFE.includes(e.status) ||
      !Array.isArray(e.categories) ||
      !e.categories.length ||
      e.categories.some((c) => !d.groups[c])
    ) {
      throw Error('Ekosistem hatalı');
    }
  }
  for (const f of d.firms) {
    if (typeof f.name !== 'string' || !f.name.trim()) {
      throw Error('İşletmeci hatalı');
    }
  }
  for (const a of d.areas) {
    if (
      (a.model !== 'independent' && !d.ecosystems.some((e) => e.id === a.ecosystemId)) ||
      (a.firmId && !d.firms.some((f) => f.id === a.firmId)) ||
      !d.groups[a.category] ||
      !ASSIGN.includes(a.assignment) ||
      !OPS.includes(a.operation) ||
      typeof a.country !== 'string' ||
      !a.country.trim() ||
      !Array.isArray(a.uses) ||
      !a.uses.length ||
      a.uses.some((v) => !USES.includes(v)) ||
      !Array.isArray(a.subgroups) ||
      a.subgroups.some((v) => !d.groups[a.category].includes(v)) ||
      !Array.isArray(a.services) ||
      a.services.some((v) => !SERVICES.includes(v)) ||
      !Array.isArray(a.includedBrands) ||
      !Array.isArray(a.excludedBrands)
    ) {
      throw Error('Firma alanı hatalı');
    }
    if (a.parentId && !d.areas.some((p) => p.id === a.parentId)) {
      throw Error('Üst franchise bulunamadı');
    }
    if (a.assignment === 'Atandı' && !a.firmId) {
      throw Error('Atanan alanın işletmecisi eksik');
    }
    if (a.operation === 'Aktif' && (!a.firmId || !a.url || !a.digitalId)) {
      throw Error('Aktif firma alanının kimliği eksik');
    }
  }
  for (const record of [...d.ecosystems, ...d.areas]) {
    if (record.os) checkOS(record.os, record.url);
  }
  return commercialValidate(d);
}

export function parseDelimited(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const line = text.split(/\r?\n/)[0] || '';
  const delimiter = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quote = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === '"') {
      if (quote && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else {
        quote = !quote;
      }
    } else if (!quote && c === delimiter) {
      row.push(field);
      field = '';
    } else if (!quote && (c === '\n' || c === '\r')) {
      if (c === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field);
      if (row.some((v) => v.trim())) rows.push(row);
      row = [];
      field = '';
    } else {
      field += c;
    }
  }
  if (quote) throw Error('CSV içinde kapanmamış tırnak var.');
  row.push(field);
  if (row.some((v) => v.trim())) rows.push(row);
  return rows;
}

export interface BulkImportItemMeta {
  account: StockAccount;
  companyName?: string;
  legalName?: string;
  collection?: string;
  sectorCity?: string;
  password?: string;
  claimUrl?: string;
  companyUrl?: string;
  isClaimed?: boolean;
}

export interface BulkImportResult {
  added: StockAccount[];
  updated: StockAccount[];
  duplicates: string[];
  bad: string[];
  passwordColumns: boolean;
  isAdminSetupCsv?: boolean;
  metaList?: BulkImportItemMeta[];
  autoFirms?: Firm[];
  autoAreas?: FranchiseArea[];
}

export function stockImport(
  db: AppState,
  text: string,
  options: { autoCreateFirmsAndAreas?: boolean; defaultEcosystemId?: string } = {}
): BulkImportResult {
  const rows = parseDelimited(text);
  if (rows.length < 2) {
    throw Error('Başlık ve en az bir hesap satırı gerekli.');
  }
  if (rows.length > 5001) {
    throw Error('Tek seferde en fazla 5.000 hesap yükleyin.');
  }
  const head = (rows.shift() || []).map((v) => norm(v).replace(/ı/g, 'i'));
  const find = (...terms: string[]) =>
    head.findIndex((h) => terms.some((t) => h === t || h.includes(t)));

  const emailIdx = find(
    'giris e-postasi',
    'login email',
    'loginemail',
    'email',
    'e-posta',
    'eposta',
    'setup email',
    'setup mail',
    'hesap e-postasi',
    'mail'
  );
  const typeIdx = find('hesap turu', 'hesap türü', 'type', 'tur', 'tür');
  const companyNameIdx = find(
    'company name',
    'firma adi',
    'sirket adi',
    'company',
    'firma',
    'şirket',
    'display name',
    'displayname',
    'ad',
    'hedef',
    'target',
    'unvan',
    'ticari unvan'
  );
  const legalNameIdx = find('resmi yasal ad', 'legal name', 'yasal ad', 'resmi ad', 'unvan', 'official name');
  const collectionIdx = find('koleksiyon', 'collection', 'koleksiyon adi', 'collection name');
  const sectorIdx = find('sektor sehri', 'sektör şehri', 'sector city', 'sektor', 'sehir', 'city', 'bolge', 'bölge');
  const vaultIdx = find(
    'giris sifresi',
    'giriş şifresi',
    'demo sifre',
    'demo şifre',
    'kasa',
    'vault',
    'login password',
    'sifre',
    'şifre',
    'password',
    'setup password'
  );
  const reserveIdx = find('6 haneli rezerve kodu', 'rezerve kodu', 'reservation code', 'rezerve', 'reserve', 'kod', 'code', 'rezervasyon kodu');
  const statusIdx = find('durum', 'status', 'reservation status');
  const claimEmailIdx = find(
    'sahiplenen e-posta',
    'sahiplenen',
    'canli e-posta',
    'canlı e-posta',
    'claimed by email',
    'claimed by',
    'devralan e-posta',
    'devralan',
    'claimed email',
    'sahip e-posta'
  );
  const slugIdx = find('url slug', 'slug', 'link slug');
  const claimUrlIdx = find('2. claim (sahiplenme) linki', 'claim linki', 'claim url', 'claim', 'sahiplenme linki');
  const companyUrlIdx = find('1. business twin linki', 'business twin linki', 'twin linki', 'company url', 'twin url', 'twin', 'business twin url', 'url');
  const studioUrlIdx = find('3. studio giris linki', 'studio giris linki', 'studio giriş linki', 'studio login url', 'studio url', 'studio', 'workspace url');
  const notesIdx = find('notlar', 'notes', 'not', 'aciklama', 'açıklama', 'description');

  if (emailIdx < 0 && companyNameIdx < 0 && slugIdx < 0) {
    throw Error('Tabloda Giriş E-postası, Şirket Adı veya URL Slug sütunu bulunamadı.');
  }

  const isAdminSetupCsv = companyNameIdx >= 0 || collectionIdx >= 0 || sectorIdx >= 0;

  const seen = new Set(db.accounts.map((a) => norm(a.email)));
  const existingAccountsByEmail = new Map<string, StockAccount>();
  db.accounts.forEach((a) => existingAccountsByEmail.set(norm(a.email), a));

  const added: StockAccount[] = [];
  const updated: StockAccount[] = [];
  const metaList: BulkImportItemMeta[] = [];
  const duplicates: string[] = [];
  const bad: string[] = [];
  const autoFirms: Firm[] = [];
  const autoAreas: FranchiseArea[] = [];

  const defaultEcoId = options.defaultEcosystemId || db.ecosystems[0]?.id || 'eco-category-1';

  rows.forEach((r, i) => {
    // Skip empty lines
    if (r.every((cell) => !cell || !cell.trim())) {
      return;
    }

    const companyName = companyNameIdx >= 0 ? (r[companyNameIdx] || '').trim() : '';
    const rowSlug = slugIdx >= 0 ? (r[slugIdx] || '').trim().toLowerCase() : '';
    let mail = emailIdx >= 0 ? (r[emailIdx] || '').trim().toLowerCase() : '';

    // Auto-generate email from slug or company name if email column is omitted
    if (!mail && rowSlug) {
      mail = `setup.${rowSlug}@marineworld.city`;
    } else if (!mail && companyName) {
      const genSlug = slugify(companyName);
      if (genSlug) {
        mail = `setup.${genSlug}@marineworld.city`;
      }
    }

    if (!mail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      bad.push(`Satır ${i + 2}: geçerli e-posta veya şirket adı bulunamadı (${mail || 'boş'})`);
      return;
    }

    const rawType = typeIdx >= 0 ? norm(r[typeIdx]) : '';
    const t: 'ecosystem' | 'company' = ['ecosystem', 'ekosistem', 'ecs'].includes(rawType)
      ? 'ecosystem'
      : mail.startsWith('setup.ecs.')
        ? 'ecosystem'
        : 'company';

    let code = reserveIdx >= 0 ? (r[reserveIdx] || '').trim().toUpperCase() : '';
    if (code === '-' || code === 'N/A' || code === 'YOK' || code === 'NULL' || code === 'NONE') {
      code = '';
    }
    // Allow 6-character alphanumeric code or blank
    if (code && !/^[A-Z0-9]{6}$/i.test(code)) {
      bad.push(`Satır ${i + 2} (${mail}): rezerve kodu 6 karakter olmalı (${code}), kodsuz işlendi.`);
      code = '';
    }

    const legalName = legalNameIdx >= 0 ? (r[legalNameIdx] || '').trim() : '';
    const collectionName = collectionIdx >= 0 ? (r[collectionIdx] || '').trim() : '';
    const sectorName = sectorIdx >= 0 ? (r[sectorIdx] || '').trim() : '';
    const password = vaultIdx >= 0 ? (r[vaultIdx] || '').trim() : '';
    const rawStatus = statusIdx >= 0 ? (r[statusIdx] || '').trim().toUpperCase() : '';
    const claimedByEmail = claimEmailIdx >= 0 ? (r[claimEmailIdx] || '').trim() : '';
    const isClaimed =
      rawStatus.includes('CLAIM') ||
      rawStatus.includes('SAHIP') ||
      rawStatus.includes('SAHİP') ||
      rawStatus.includes('DEVIR') ||
      rawStatus.includes('DEVİR') ||
      Boolean(claimedByEmail);
    const claimUrl = claimUrlIdx >= 0 ? (r[claimUrlIdx] || '').trim() : '';
    const companyUrl = companyUrlIdx >= 0 ? (r[companyUrlIdx] || '').trim() : '';
    const studioUrl = studioUrlIdx >= 0 ? (r[studioUrlIdx] || '').trim() : '';
    const rowNotes = notesIdx >= 0 ? (r[notesIdx] || '').trim() : '';

    // Extract slug from rowSlug or email or name
    const slugMatch = mail.match(/^setup\.([^@]+)@/);
    const slug = rowSlug || (slugMatch ? slugMatch[1] : companyName ? slugify(companyName) : uid());
    const targetLabel = companyName || slug;

    // Compose informative notes
    const composedNotes = [
      sectorName ? `[Sektör: ${sectorName}]` : '',
      collectionName ? `[Koleksiyon: ${collectionName}]` : '',
      rowNotes,
    ].filter(Boolean).join(' ');

    const accountId = uid();
    const firmId = options.autoCreateFirmsAndAreas && companyName ? uid() : '';
    const areaId = options.autoCreateFirmsAndAreas && companyName ? uid() : '';

    // If account already exists in stock, update its details
    if (seen.has(norm(mail))) {
      duplicates.push(mail);
      const existing = existingAccountsByEmail.get(norm(mail));
      if (existing) {
        let changed = false;
        const updatedAcc = { ...existing };
        if (code && updatedAcc.reserveCode !== code) {
          updatedAcc.reserveCode = code;
          changed = true;
        }
        if (isClaimed && updatedAcc.status !== 'Devredildi') {
          updatedAcc.status = 'Devredildi';
          updatedAcc.everUsed = true;
          updatedAcc.transferredAt = updatedAcc.transferredAt || now().slice(0, 10);
          changed = true;
        }
        if (claimedByEmail && updatedAcc.claimEmail !== claimedByEmail) {
          updatedAcc.claimEmail = claimedByEmail;
          changed = true;
        }
        if (password && updatedAcc.vaultRef !== password) {
          updatedAcc.vaultRef = password;
          changed = true;
        }
        if (changed) {
          updated.push(updatedAcc);
        }
      }
      return;
    }

    const defaultCategory = Object.keys(db.groups)[0] || 'Motor Yachts';
    const hasArea = Boolean(options.autoCreateFirmsAndAreas && companyName);

    const newAccount: StockAccount = {
      id: accountId,
      type: t,
      email: mail,
      vaultRef: password || (vaultIdx >= 0 ? (r[vaultIdx] || '').trim() : ''),
      reserveCode: code,
      status: isClaimed ? 'Devredildi' : (hasArea ? 'Rezerve' : 'Kullanılabilir'),
      target: hasArea ? `area:${areaId}` : '',
      firmId: firmId || '',
      assignedAt: now(),
      transferredAt: isClaimed ? now().slice(0, 10) : '',
      claimEmail: claimedByEmail,
      everUsed: isClaimed,
      notes: composedNotes,
      archived: false,
    };

    seen.add(norm(mail));
    added.push(newAccount);

    metaList.push({
      account: newAccount,
      companyName,
      legalName,
      collection: collectionName,
      sectorCity: sectorName,
      password,
      claimUrl,
      companyUrl,
      isClaimed,
    });

    if (hasArea) {
      // Create Bayi / İşletmeci record
      const firmRecord: Firm = {
        id: firmId,
        name: companyName,
        type: 'Firma',
        country: 'Türkiye',
        registration: legalName || companyName,
        person: claimedByEmail ? claimedByEmail.split('@')[0] : 'Saha Bayi / Firma Temsilcisi',
        contact: claimedByEmail || mail,
        digitalId: code || slug,
        url: companyUrl || claimUrl || `https://marineworld.city/${slug}`,
        archived: false,
      };
      autoFirms.push(firmRecord);

      // Create Franchise & Saha Alanı record
      const areaRecord: FranchiseArea = {
        id: areaId,
        model: 'ecosystem',
        ecosystemId: defaultEcoId,
        firmId: firmId,
        category: defaultCategory,
        country: 'Türkiye',
        region: sectorName || 'Marmara Bölgesi',
        city: sectorName || 'İstanbul',
        territory: 'Bölge',
        parentId: '',
        exclusivity: 'Münhasır olmayan',
        subfranchise: 'Yok',
        includedBrands: [],
        excludedBrands: [],
        assignment: isClaimed ? 'Atandı' : 'Rezerve',
        operation: isClaimed ? 'Aktif' : 'Kurulumda',
        uses: ['Services'],
        services: ['Bakım'],
        subgroups: [db.groups[defaultCategory]?.[0] || 'Flybridge'],
        name: `${companyName} (${sectorName || 'Saha'})`,
        url: companyUrl || claimUrl || `https://marineworld.city/${slug}`,
        digitalId: code,
        contract: collectionName ? `Koleksiyon: ${collectionName}` : 'Standart Saha Bayilik',
        start: now().slice(0, 10),
        end: '',
        renewal: '',
        notes: `Excel/CSV İçe Aktarım · ${composedNotes}`,
        archived: false,
        os: {
          stockId: accountId,
          name: companyName,
          slug: slug,
          collection: collectionName,
          sector: sectorName,
          legalName: legalName,
          reserveCode: code,
          loginEmail: mail,
          claimEmail: claimedByEmail || (isClaimed ? mail : ''),
          claimUrl: claimUrl,
          studioUrl: studioUrl,
          stage: isClaimed ? 'Devredildi' : 'OS Kaydı Oluşturuldu',
          transferDate: isClaimed ? now().slice(0, 10) : undefined,
        },
      };
      autoAreas.push(areaRecord);
    }
  });

  const passwordCols =
    head.some((h) => ['sifre', 'şifre', 'password', 'kasa', 'vault'].includes(h));

  return {
    added,
    updated,
    duplicates,
    bad,
    passwordColumns: passwordCols,
    isAdminSetupCsv,
    metaList,
    autoFirms,
    autoAreas,
  };
}

export function downloadFile(data: string, name: string, type: string): void {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const csvSafe = (value: unknown): string => {
  let v = String(value ?? '');
  if (/^[=+@\-\t\r]/.test(v)) v = "'" + v;
  return '"' + v.replaceAll('"', '""') + '"';
};

export function exportAreasCsv(db: AppState, areas: FranchiseArea[]): void {
  const cols: Array<[string, (a: FranchiseArea) => unknown]> = [
    [
      'Yapı modeli',
      (a) =>
        a.model === 'independent'
          ? 'Bağımsız şirket'
          : findEco(db, a.ecosystemId)?.model === 'private'
            ? 'Özel ekosistem alt şirketi'
            : 'Marine Exchange',
    ],
    ['Kurulumu yapan', (a) => a.setupBy || 'ARGENTO Digital Marine City'],
    ['Yönetim yetkilisi', (a) => a.owner || ''],
    ['Ticari model', (a) => a.businessModel || 'Franchise'],
    ['Alan ID', (a) => a.id],
    [
      'Ekosistem',
      (a) => (a.model === 'independent' ? '' : ecoName(findEco(db, a.ecosystemId))),
    ],
    ['Ekosistem türü', (a) => findEco(db, a.ecosystemId)?.kind || 'independent'],
    ['Firma alanı', (a) => areaName(db, a)],
    ['İşletmeci', (a) => findFirm(db, a.firmId)?.name || ''],
    ['İşletmeci ID', (a) => a.firmId],
    ['Kategori', (a) => a.category],
    ['Teknik alt gruplar', (a) => a.subgroups.join(' / ')],
    ['Faaliyetler', (a) => a.uses.join(' / ')],
    ['Hizmetler', (a) => a.services.join(' / ')],
    ['Ülke', (a) => a.country],
    ['Bölge', (a) => a.region],
    ['Şehir', (a) => a.city],
    ['Coğrafi tür', (a) => a.territory],
    ['Üst alan ID', (a) => a.parentId],
    ['Münhasırlık', (a) => a.exclusivity],
    ['Alt franchise yetkisi', (a) => a.subfranchise],
    ['Kapsanan markalar', (a) => a.includedBrands.join(' / ')],
    ['Hariç markalar', (a) => a.excludedBrands.join(' / ')],
    ['Atama', (a) => a.assignment],
    ['Operasyon', (a) => a.operation],
    ['Firma URL', (a) => a.url],
    ['Digital ID', (a) => a.digitalId],
    ['Sözleşme', (a) => a.contract],
    ['Başlangıç', (a) => a.start],
    ['Bitiş', (a) => a.end],
    ['Yenileme', (a) => a.renewal],
    ['Not', (a) => a.notes],
  ];
  const rows = [
    cols.map((c) => c[0]),
    ...areas.map((a) => cols.map((c) => c[1](a))),
  ];
  downloadFile(
    '\ufeff' + rows.map((r) => r.map(csvSafe).join(';')).join('\r\n'),
    'Marine_Exchange_Alanlar.csv',
    'text/csv;charset=utf-8'
  );
}

export function exportOSCsv(db: AppState): void {
  const headers = [
    'Tür',
    'Firma Adı',
    'Resmi Yasal Ad',
    'Koleksiyon',
    'URL Slug',
    'Sektör Şehri',
    'Durum',
    'Giriş E-postası',
    'Sahiplenen E-posta',
    'Business Twin Linki',
    'Claim Linki',
    'Studio Linki',
    'Oluşturulma Tarihi',
    'Setup Tarihi',
    'Devir Tarihi',
  ];
  const rows = osRows(db).map(({ kind, x }) => {
    const o = x.os || {};
    const name = osName(db, kind, x);
    return [
      kind === 'eco'
        ? (x as Ecosystem).model === 'private'
          ? 'Özel ekosistem'
          : 'MARINE EXCHANGE ekosistemi'
        : (x as FranchiseArea).model === 'independent'
          ? 'Bağımsız şirket'
          : 'Alt firma',
      name,
      o.legalName || '',
      o.collection || 'Argento Marine | Rezerv Company',
      o.slug || slugify(name),
      o.sector || 'YACHTSALES.CITY',
      o.stage || 'Planlandı',
      o.loginEmail || '',
      o.claimEmail || '',
      x.url || '',
      o.claimUrl || '',
      o.studioUrl || '',
      o.created || '',
      o.setupDate || '',
      o.transferDate || '',
    ];
  });
  downloadFile(
    '\ufeff' + [headers, ...rows].map((r) => r.map(csvSafe).join(';')).join('\r\n'),
    'Marine_Exchange_OS_Kurulum.csv',
    'text/csv;charset=utf-8'
  );
}

export function exportFinanceCsv(db: AppState): void {
  const headers = [
    'Satış Referansı',
    'Yapı',
    'Müşteri',
    'Para Birimi',
    'Vergi Hariç Net Bedel',
    'Vergi',
    'Müşteri Toplamı',
    'OS Net Müşteri Tahsilatı',
    'OS Platform Tutarı',
    'ARGENTO Operatör Payı Sözleşme',
    'OS’den ARGENTO’ya Aktarılan',
    'Durum',
  ];
  const rows = db.sales.map((s) => {
    const a = amounts(s);
    const p = paid(db, s);
    return [
      s.number,
      targetLabel(db, s.target),
      s.customer,
      s.currency,
      a.net,
      a.tax,
      a.total,
      p.net,
      a.os,
      a.argento,
      p.settlement,
      receiptStatus(db, s),
    ];
  });
  downloadFile(
    '\ufeff' + [headers, ...rows].map((r) => r.map(csvSafe).join(';')).join('\r\n'),
    'Marine_Exchange_Odeme_Gelir.csv',
    'text/csv;charset=utf-8'
  );
}

export function exportStockTemplate(): void {
  downloadFile(
    'Hesap Türü;Giriş E-postası;Güvenli Kasa Referansı;6 Haneli Rezerve Kodu;Notlar\r\n',
    'Marine_Exchange_Hesap_Stok_Sablonu.csv',
    'text/csv;charset=utf-8'
  );
}

export function isAllowedTab(
  tab: TabId,
  role: RoleName,
  permissions: UserPermissions
): boolean {
  if (role === 'admin') return true;
  if (tab === 'users' || tab === 'settings' || tab === 'archive') return false;
  if ((tab === 'stock' || tab === 'os') && !permissions.secrets) return false;
  if (tab === 'finance' && !permissions.finance) return false;
  return true;
}

export function canWriteOperations(role: RoleName): boolean {
  return role === 'admin' || role === 'operations';
}

export function canWriteSecrets(permissions: UserPermissions, role: RoleName): boolean {
  return permissions.secrets && (role === 'admin' || role === 'operations');
}

export function canWriteFinance(permissions: UserPermissions, role: RoleName): boolean {
  return permissions.finance && (role === 'admin' || role === 'finance');
}
