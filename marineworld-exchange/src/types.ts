export type AccountStatus =
  | 'Kullanılabilir'
  | 'Rezerve'
  | 'Kurulumda'
  | 'Devir bekliyor'
  | 'Devredildi'
  | 'Bloke';

export type CurrencyCode = 'USD' | 'EUR' | 'TRY' | 'GBP';

export type OSStage =
  | 'Planlandı'
  | 'OS Kaydı Oluşturuldu'
  | 'Setup Tamamlandı'
  | 'Devir Bekliyor'
  | 'Devredildi';

export type AssignmentStatus =
  | 'Atanmadı'
  | 'Görüşülüyor'
  | 'Rezerve'
  | 'Atandı'
  | 'Sona erdi';

export type OperationStatus =
  | 'Kurulmadı'
  | 'Kurulumda'
  | 'Aktivasyon bekliyor'
  | 'Aktif'
  | 'Askıda'
  | 'Kapalı';

export type LifecycleStatus = 'Taslak' | 'Hazır' | 'Aktif';

export type RoleName = 'admin' | 'operations' | 'finance' | 'viewer';

export type TabId =
  | 'overview'
  | 'ecosystems'
  | 'areas'
  | 'stock'
  | 'finance'
  | 'private'
  | 'os'
  | 'firms'
  | 'settings'
  | 'archive'
  | 'users'
  | 'reports';

export interface OSConfig {
  stockId?: string;
  name?: string;
  slug?: string;
  manualName?: boolean;
  manualSlug?: boolean;
  collection?: string;
  sector?: string;
  legalName?: string;
  stage?: OSStage;
  reserveCode?: string;
  loginEmail?: string;
  claimEmail?: string;
  created?: string;
  setupDate?: string;
  transferDate?: string;
  claimUrl?: string;
  studioUrl?: string;
}

export interface Ecosystem {
  id: string;
  model?: 'exchange' | 'private';
  kind: 'brand' | 'category';
  name: string;
  categories: string[];
  status: LifecycleStatus;
  url: string;
  archived: boolean;
  setupBy?: string;
  owner?: string;
  businessModel?: string;
  operatorId?: string;
  os?: OSConfig;
}

export interface Firm {
  id: string;
  name: string;
  type: 'Firma' | 'Kişi' | string;
  country: string;
  registration: string;
  person: string;
  contact: string;
  url: string;
  digitalId: string;
  archived: boolean;
}

export interface FranchiseArea {
  id: string;
  model?: 'ecosystem' | 'independent';
  ecosystemId: string;
  firmId: string;
  category: string;
  country: string;
  region: string;
  city: string;
  territory: 'Ülke' | 'Bölge' | 'Şehir' | string;
  parentId: string;
  exclusivity: 'Belirlenmedi' | 'Münhasır' | 'Münhasır olmayan' | string;
  subfranchise: 'Yok' | 'Var' | string;
  includedBrands: string[];
  excludedBrands: string[];
  assignment: AssignmentStatus;
  operation: OperationStatus;
  uses: string[];
  services: string[];
  subgroups: string[];
  name: string;
  url: string;
  digitalId: string;
  contract: string;
  start: string;
  end: string;
  renewal: string;
  notes: string;
  archived: boolean;
  setupBy?: string;
  owner?: string;
  businessModel?: string;
  os?: OSConfig;
}

export interface StockAccount {
  id: string;
  type: 'ecosystem' | 'company' | string;
  email: string;
  vaultRef: string;
  reserveCode: string;
  status: AccountStatus;
  target: string;
  firmId: string;
  assignedAt: string;
  transferredAt: string;
  claimEmail: string;
  everUsed: boolean;
  notes: string;
  archived: boolean;
  password?: string;
  secret?: string;
  şifre?: string;
}

export interface PriceRule {
  id: string;
  name: string;
  type: 'ecosystem' | 'company' | 'franchise';
  currency: CurrencyCode;
  period: 'Tek seferlik' | 'Aylık' | 'Yıllık' | string;
  listPrice: number;
  discount: number;
  shareMode: 'fixed' | 'percent';
  osValue: number;
  shareBasis?: 'os' | 'argento';
  archived: boolean;
}

export interface SaleRecord {
  id: string;
  target: string;
  priceId: string;
  number: string;
  customer: string;
  type: string;
  period: string;
  date: string;
  currency: CurrencyCode;
  listPrice: number;
  discount: number;
  taxRate: number;
  shareMode: 'fixed' | 'percent';
  osValue: number;
  shareBasis?: 'os' | 'argento';
  notes: string;
  cancelled: boolean;
}

export interface ReceiptRecord {
  id: string;
  saleId: string;
  kind: 'Müşteri ödemesi' | 'Müşteri iadesi' | 'ARGENTO pay aktarımı';
  collector: string;
  amount: number;
  reference: string;
  date: string;
  notes: string;
  voided: boolean;
  voidedAt?: string;
}

export interface HistoryEntry {
  at: string;
  action: string;
  kind: string;
  id: string;
  label: string;
}

export interface AppState {
  version: number;
  groups: Record<string, string[]>;
  ecosystems: Ecosystem[];
  firms: Firm[];
  areas: FranchiseArea[];
  accounts: StockAccount[];
  prices: PriceRule[];
  sales: SaleRecord[];
  receipts: ReceiptRecord[];
  history: HistoryEntry[];
  updatedAt: string;
}

export interface UserPermissions {
  label: string;
  write: string[];
  secrets: boolean;
  finance: boolean;
}

export interface UserInfo {
  id: string;
  email: string;
  name: string;
  role: RoleName;
  status: 'active' | 'pending' | 'disabled';
  created?: string;
  code_used?: string;
  codeUsed?: string;
}

export interface InviteCodeItem {
  code: string;
  role: RoleName;
  created: string;
  created_by: string;
  note?: string;
  used: number | boolean;
  used_at?: string | null;
  used_by?: string | null;
}

export interface SessionPayload {
  user: UserInfo;
  csrf: string;
  permissions: UserPermissions;
}

export interface AuditEvent {
  at: string;
  email: string;
  action: string;
  detail: string;
}

export type EditorKind =
  | 'firm'
  | 'eco'
  | 'area'
  | 'account'
  | 'bulk'
  | 'price'
  | 'sale'
  | 'receipt';

export interface ModalState {
  kind: EditorKind;
  id?: string;
  initialText?: string;
  initialFileName?: string;
  preset?: {
    model?: 'private' | 'exchange' | 'independent' | 'ecosystem';
    ecosystemId?: string;
    firmId?: string;
    target?: string;
    saleId?: string;
    initialText?: string;
    initialFileName?: string;
  };
}
