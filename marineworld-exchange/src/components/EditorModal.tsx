import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { X } from 'lucide-react';
import {
  ACCOUNT_STATES,
  ASSIGN,
  CURRENCIES,
  LIFE,
  OPS,
  OS_STAGES,
  SERVICES,
  USES,
  active,
  amounts,
  areaName,
  checkOS,
  ecoName,
  ensureUniqueIds,
  exportStockTemplate,
  findArea,
  findEco,
  findFirm,
  logHistory,
  money,
  norm,
  now,
  operatorShare,
  paid,
  parentValid,
  round,
  slugify,
  stockImport,
  targetEntity,
  targetFirm,
  targetLabel,
  targetOptions,
  uid,
  type BulkImportResult,
} from '../lib/domain';
import {
  saveUploadedReportToFirestore,
  type ExchangeUploadedReport,
} from '../lib/firestoreRepository';
import type {
  AccountStatus,
  AppState,
  AssignmentStatus,
  CurrencyCode,
  Ecosystem,
  Firm,
  FranchiseArea,
  LifecycleStatus,
  ModalState,
  OSConfig,
  OSStage,
  OperationStatus,
  PriceRule,
  ReceiptRecord,
  SaleRecord,
  StockAccount,
} from '../types';
import { cls, NoticeBox } from './ui';

interface EditorModalProps {
  modal: ModalState | null;
  db: AppState;
  canManageSecrets: boolean;
  operatorEmail?: string;
  onClose: () => void;
  onSaveState: (nextDb: AppState, message: string) => Promise<void>;
  onCopyText: (value: string) => void;
}

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  const idx = list.findIndex((x) => x.id === item.id);
  if (idx < 0) return [...list, item];
  const copy = [...list];
  copy[idx] = item;
  return copy;
}

export function EditorModal({
  modal,
  db,
  canManageSecrets,
  operatorEmail,
  onClose,
  onSaveState,
  onCopyText,
}: EditorModalProps) {
  const [errorMsg, setErrorMsg] = useState('');

  // Firm form state
  const [fName, setFName] = useState('');
  const [fType, setFType] = useState('Firma');
  const [fCountry, setFCountry] = useState('');
  const [fRegistration, setFRegistration] = useState('');
  const [fPerson, setFPerson] = useState('');
  const [fContact, setFContact] = useState('');
  const [fUrl, setFUrl] = useState('');
  const [fDigital, setFDigital] = useState('');

  // Eco / Area shared role + OS state
  const [setupBy, setSetupBy] = useState('ARGENTO Digital Marine City');
  const [owner, setOwner] = useState('');
  const [businessModel, setBusinessModel] = useState('Franchise');
  const [operatorId, setOperatorId] = useState('');

  const [osStockId, setOsStockId] = useState('');
  const [osNameVal, setOsNameVal] = useState('');
  const [osSlugVal, setOsSlugVal] = useState('');
  const [manualName, setManualName] = useState(false);
  const [manualSlug, setManualSlug] = useState(false);
  const [osCollection, setOsCollection] = useState(
    'Argento Marine | Rezerv Company'
  );
  const [osSector, setOsSector] = useState('YACHTSALES.CITY');
  const [osLegalName, setOsLegalName] = useState('');
  const [osStage, setOsStage] = useState<OSStage>('Planlandı');
  const [osReserve, setOsReserve] = useState('');
  const [osLoginEmail, setOsLoginEmail] = useState('');
  const [osClaimEmail, setOsClaimEmail] = useState('');
  const [osCreated, setOsCreated] = useState('');
  const [osSetupDate, setOsSetupDate] = useState('');
  const [osTransferDate, setOsTransferDate] = useState('');
  const [recordUrl, setRecordUrl] = useState('');
  const [osClaimUrl, setOsClaimUrl] = useState('');
  const [osStudioUrl, setOsStudioUrl] = useState('');

  // Eco specific state
  const [eModel, setEModel] = useState<'exchange' | 'private'>('exchange');
  const [eKind, setEKind] = useState<'brand' | 'category'>('brand');
  const [eName, setEName] = useState('');
  const [eCats, setECats] = useState<string[]>([]);
  const [eStatus, setEStatus] = useState<LifecycleStatus>('Taslak');

  // Area specific state
  const [aModel, setAModel] = useState<'ecosystem' | 'independent'>('ecosystem');
  const [aEco, setAEco] = useState('');
  const [aCategory, setACategory] = useState('');
  const [aFirm, setAFirm] = useState('');
  const [aDigital, setADigital] = useState('');
  const [aTerritory, setATerritory] = useState('Şehir');
  const [aCountry, setACountry] = useState('');
  const [aRegion, setARegion] = useState('');
  const [aCity, setACity] = useState('');
  const [aParent, setAParent] = useState('');
  const [aExclusive, setAExclusive] = useState('Belirlenmedi');
  const [aSub, setASub] = useState('Yok');
  const [aAssign, setAAssign] = useState<AssignmentStatus>('Atanmadı');
  const [aOperation, setAOperation] = useState<OperationStatus>('Kurulmadı');
  const [aContract, setAContract] = useState('');
  const [aStart, setAStart] = useState('');
  const [aEnd, setAEnd] = useState('');
  const [aRenewal, setARenewal] = useState('');
  const [aUses, setAUses] = useState<string[]>(USES);
  const [aServices, setAServices] = useState<string[]>([]);
  const [aGroups, setAGroups] = useState<string[]>([]);
  const [aIncluded, setAIncluded] = useState('');
  const [aExcluded, setAExcluded] = useState('');
  const [aNotes, setANotes] = useState('');

  // Stock account state
  const [cType, setCType] = useState<string>('ecosystem');
  const [cEmail, setCEmail] = useState('');
  const [cVault, setCVault] = useState('');
  const [cReserve, setCReserve] = useState('');
  const [cStatus, setCStatus] = useState<AccountStatus>('Kullanılabilir');
  const [cTarget, setCTarget] = useState('');
  const [cClaim, setCClaim] = useState('');
  const [cTransfer, setCTransfer] = useState('');
  const [cNotes, setCNotes] = useState('');

  // Stock account OS & devir states
  const [cCompanyName, setCCompanyName] = useState('');
  const [cSlug, setCSlug] = useState('');
  const [cLegalName, setCLegalName] = useState('');
  const [cSector, setCSector] = useState('');
  const [cCollection, setCCollection] = useState('');
  const [cTwinUrl, setCTwinUrl] = useState('');
  const [cClaimUrl, setCClaimUrl] = useState('');
  const [cStudioUrl, setCStudioUrl] = useState('');

  // Bulk stock state
  const [bulkText, setBulkText] = useState('');
  const [bulkFileName, setBulkFileName] = useState('');
  const [autoCreateDealers, setAutoCreateDealers] = useState(true);
  const [bulkPreviewResult, setBulkPreviewResult] =
    useState<BulkImportResult | null>(null);

  // Price state
  const [pName, setPName] = useState('');
  const [pType, setPType] = useState<'ecosystem' | 'company' | 'franchise'>(
    'company'
  );
  const [pCurrency, setPCurrency] = useState<CurrencyCode>('USD');
  const [pPeriod, setPPeriod] = useState('Yıllık');
  const [pList, setPList] = useState('');
  const [pDiscount, setPDiscount] = useState('0');
  const [pShare, setPShare] = useState<'fixed' | 'percent'>('percent');
  const [pOs, setPOs] = useState('30');

  // Sale state
  const [sTarget, setSTarget] = useState('');
  const [sPrice, setSPrice] = useState('');
  const [sNumber, setSNumber] = useState('');
  const [sCustomer, setSCustomer] = useState('');
  const [sType, setSType] = useState('OS aboneliği');
  const [sPeriod, setSPeriod] = useState('Yıllık');
  const [sDate, setSDate] = useState('');
  const [sCurrency, setSCurrency] = useState<CurrencyCode>('USD');
  const [sList, setSList] = useState('');
  const [sDiscount, setSDiscount] = useState('0');
  const [sTax, setSTax] = useState('0');
  const [sShare, setSShare] = useState<'fixed' | 'percent'>('percent');
  const [sOs, setSOs] = useState('30');
  const [sNotes, setSNotes] = useState('');

  // Receipt state
  const [rKind, setRKind] = useState<ReceiptRecord['kind']>('Müşteri ödemesi');
  const [rAmount, setRAmount] = useState('');
  const [rReference, setRReference] = useState('');
  const [rDate, setRDate] = useState('');
  const [rNotes, setRNotes] = useState('');

  const categories = useMemo(() => Object.keys(db?.groups || {}), [db?.groups]);

  // Populate modal fields when modal changes
  useEffect(() => {
    if (!modal) return;
    setErrorMsg('');

    const { kind, id, preset } = modal;

    if (kind === 'firm') {
      const x = findFirm(db, id);
      setFName(x?.name || '');
      setFType(x?.type || 'Firma');
      setFCountry(x?.country || '');
      setFRegistration(x?.registration || '');
      setFPerson(x?.person || '');
      setFContact(x?.contact || '');
      setFUrl(x?.url || '');
      setFDigital(x?.digitalId || '');
    } else if (kind === 'eco') {
      const x = findEco(db, id);
      const modelVal: 'exchange' | 'private' =
        x?.model || (preset?.model === 'private' ? 'private' : 'exchange');
      setEModel(modelVal);
      setEKind(x?.kind || 'brand');
      setEName(x?.name || '');
      setECats(x?.categories || []);
      setEStatus(x?.status || 'Taslak');
      setSetupBy(x?.setupBy || 'ARGENTO Digital Marine City');
      setOwner(x?.owner || '');
      setBusinessModel(
        x?.businessModel ||
          (modelVal === 'private' ? 'Özel ekosistem kurulumu' : 'Franchise')
      );
      setOperatorId(x?.operatorId || '');

      const suggested = x?.name
        ? ecoName({ ...x, model: modelVal })
        : ecoName({
            name:
              modelVal === 'private'
                ? '[Özel ekosistem adı]'
                : '[Marka / Kategori]',
            model: modelVal,
          });
      const o = x?.os || {};
      const initialOsName = o.name || suggested;
      let initialSlug = o.slug || '';
      if (!initialSlug) {
        try {
          initialSlug =
            new URL(x?.url || '').pathname.split('/').filter(Boolean).pop() || '';
        } catch {
          initialSlug = slugify(initialOsName);
        }
      }

      setOsStockId(o.stockId || '');
      setOsNameVal(initialOsName);
      setOsSlugVal(initialSlug);
      setManualName(Boolean(x?.os ? x.os.manualName : false));
      setManualSlug(Boolean(x?.os ? x.os.manualSlug || Boolean(x.url) : Boolean(x?.url)));
      setOsCollection(o.collection || 'Argento Marine | Rezerv Company');
      setOsSector(o.sector || 'YACHTSALES.CITY');
      setOsLegalName(o.legalName || '');
      setOsStage(o.stage || 'Planlandı');
      setOsReserve(o.reserveCode || '');
      setOsLoginEmail(o.loginEmail || '');
      setOsClaimEmail(o.claimEmail || '');
      setOsCreated(o.created || '');
      setOsSetupDate(o.setupDate || '');
      setOsTransferDate(o.transferDate || '');
      setRecordUrl(x?.url || '');
      setOsClaimUrl(o.claimUrl || '');
      setOsStudioUrl(o.studioUrl || '');
    } else if (kind === 'area') {
      const existing = findArea(db, id);
      const modelVal: 'ecosystem' | 'independent' =
        existing?.model ||
        (preset?.model === 'independent' ? 'independent' : 'ecosystem');
      const ecoId =
        existing?.ecosystemId ??
        (modelVal === 'independent'
          ? ''
          : preset?.ecosystemId || active(db.ecosystems)[0]?.id || '');
      const linkedEco = findEco(db, ecoId);
      const cat =
        existing?.category || linkedEco?.categories[0] || categories[0] || '';
      const firmVal = existing?.firmId || preset?.firmId || '';

      setAModel(modelVal);
      setAEco(ecoId);
      setACategory(cat);
      setAFirm(firmVal);
      setADigital(existing?.digitalId || '');
      setATerritory(existing?.territory || 'Şehir');
      setACountry(existing?.country || '');
      setARegion(existing?.region || '');
      setACity(existing?.city || '');
      setAParent(existing?.parentId || '');
      setAExclusive(existing?.exclusivity || 'Belirlenmedi');
      setASub(existing?.subfranchise || 'Yok');
      setAAssign(existing?.assignment || 'Atanmadı');
      setAOperation(existing?.operation || 'Kurulmadı');
      setAContract(existing?.contract || '');
      setAStart(existing?.start || '');
      setAEnd(existing?.end || '');
      setARenewal(existing?.renewal || '');
      setAUses(existing?.uses || USES);
      setAServices(existing?.services || []);
      setAGroups(existing?.subgroups || []);
      setAIncluded((existing?.includedBrands || []).join(', '));
      setAExcluded((existing?.excludedBrands || []).join(', '));
      setANotes(existing?.notes || '');

      setSetupBy(existing?.setupBy || 'ARGENTO Digital Marine City');
      setOwner(existing?.owner ?? (linkedEco?.owner || ''));
      setBusinessModel(
        existing?.businessModel ||
          (modelVal === 'independent'
            ? 'Bağımsız şirket kurulumu'
            : linkedEco?.model === 'private'
              ? 'Özel ekosistem kurulumu'
              : 'Franchise')
      );

      const suggested =
        modelVal === 'independent'
          ? existing?.name || findFirm(db, firmVal)?.name || '[Şirket adı]'
          : existing
            ? areaName(db, existing)
            : `${ecoName(linkedEco)} · [Konum]`;

      const o = existing?.os || {};
      const initialName = existing?.name || suggested;
      let initialSlug = o.slug || '';
      if (!initialSlug) {
        try {
          initialSlug =
            new URL(existing?.url || '')
              .pathname.split('/')
              .filter(Boolean)
              .pop() || '';
        } catch {
          initialSlug = slugify(initialName);
        }
      }

      setOsStockId(o.stockId || '');
      setOsNameVal(initialName);
      setOsSlugVal(initialSlug);
      setManualName(Boolean(existing?.os ? existing.os.manualName : Boolean(existing?.name)));
      setManualSlug(
        Boolean(existing?.os ? existing.os.manualSlug || Boolean(existing.url) : Boolean(existing?.url))
      );
      setOsCollection(o.collection || 'Argento Marine | Rezerv Company');
      setOsSector(o.sector || 'YACHTSALES.CITY');
      setOsLegalName(o.legalName || '');
      setOsStage(o.stage || 'Planlandı');
      setOsReserve(o.reserveCode || '');
      setOsLoginEmail(o.loginEmail || '');
      setOsClaimEmail(o.claimEmail || '');
      setOsCreated(o.created || '');
      setOsSetupDate(o.setupDate || '');
      setOsTransferDate(o.transferDate || '');
      setRecordUrl(existing?.url || '');
      setOsClaimUrl(o.claimUrl || '');
      setOsStudioUrl(o.studioUrl || '');
    } else if (kind === 'account') {
      const x = db.accounts.find((a) => a.id === id);
      setCType(x?.type || 'company');
      setCEmail(x?.email || '');
      setCVault(x?.vaultRef || '');
      setCReserve(x?.reserveCode || '');
      setCStatus(x?.status || 'Kullanılabilir');
      setCTarget(x?.target || '');
      setCClaim(x?.claimEmail || '');
      setCTransfer(x?.transferredAt || '');
      setCNotes(x?.notes || '');

      const area = x?.target?.startsWith('area:') ? findArea(db, x.target.slice(5)) : undefined;
      const eco = x?.target?.startsWith('eco:') ? findEco(db, x.target.slice(4)) : undefined;
      const firm = findFirm(db, area?.firmId || x?.firmId);

      const compName =
        area?.os?.name ||
        firm?.name ||
        (area?.name ? area.name.replace(/\s*\([^)]*\)\s*$/, '') : '') ||
        eco?.name ||
        (x?.email ? x.email.split('@')[0].replace(/^setup\./, '').replace(/\./g, ' ') : '');

      const rawSlug = area?.os?.slug || (compName ? slugify(compName) : '');
      const legal = area?.os?.legalName || firm?.registration || '';
      const sector = area?.os?.sector || area?.region || area?.city || '';
      const coll = area?.os?.collection || '';
      const twin = area?.url || (rawSlug ? `https://marineworld.city/${rawSlug}` : firm?.url || '');
      const claim = area?.os?.claimUrl || (rawSlug ? `https://marineworld.city/${rawSlug}/claim` : '');
      const studio = area?.os?.studioUrl || 'https://marineworld.city/login';

      setCCompanyName(compName);
      setCSlug(rawSlug);
      setCLegalName(legal);
      setCSector(sector);
      setCCollection(coll);
      setCTwinUrl(twin);
      setCClaimUrl(claim);
      setCStudioUrl(studio);
    } else if (kind === 'bulk') {
      const init = modal.initialText || modal.preset?.initialText || '';
      const initFile = modal.initialFileName || modal.preset?.initialFileName || '';
      setBulkText(init);
      setBulkFileName(initFile);
      if (init) {
        handleBulkPreview(init, autoCreateDealers);
      } else {
        setBulkPreviewResult(null);
      }
    } else if (kind === 'price') {
      const x = db.prices.find((p) => p.id === id);
      setPName(x?.name || '');
      setPType(x?.type || 'company');
      setPCurrency(x?.currency || 'USD');
      setPPeriod(x?.period || 'Yıllık');
      setPList(x?.listPrice !== undefined ? String(x.listPrice) : '');
      setPDiscount(String(x?.discount ?? 0));
      setPShare(x?.shareMode || 'percent');
      setPOs(String(x ? operatorShare(x) : 30));
    } else if (kind === 'sale') {
      const x = db.sales.find((s) => s.id === id);
      setSTarget(x?.target || preset?.target || '');
      setSPrice(x?.priceId || '');
      setSNumber(x?.number || '');
      setSCustomer(x?.customer || '');
      setSType(x?.type || 'OS aboneliği');
      setSPeriod(x?.period || 'Yıllık');
      setSDate(x?.date || now().slice(0, 10));
      setSCurrency(x?.currency || 'USD');
      setSList(x?.listPrice !== undefined ? String(x.listPrice) : '');
      setSDiscount(String(x?.discount ?? 0));
      setSTax(String(x?.taxRate ?? 0));
      setSShare(x?.shareMode || 'percent');
      setSOs(String(x ? operatorShare(x) : 30));
      setSNotes(x?.notes || '');
    } else if (kind === 'receipt') {
      setRKind('Müşteri ödemesi');
      setRAmount('');
      setRReference('');
      setRDate(now().slice(0, 10));
      setRNotes('');
    }
  }, [modal, db, categories]);

  if (!modal) return null;

  const { kind, id, preset } = modal;

  const updateSuggestedOsFields = (suggested: string, forceAuto = false) => {
    const nextName = forceAuto || !manualName ? suggested : osNameVal;
    if (forceAuto) {
      setManualName(false);
      setManualSlug(false);
    }
    if (forceAuto || !manualName) {
      setOsNameVal(nextName);
    }
    if (forceAuto || !manualSlug) {
      setOsSlugVal(slugify(nextName));
    }
  };

  const buildSuggestedEcoName = (
    modelVal: 'exchange' | 'private',
    rawName: string
  ) => {
    const trimmed = rawName.trim();
    return modelVal === 'private'
      ? trimmed || '[Özel ekosistem adı]'
      : `MARINE EXCHANGE | ${(trimmed || '[Marka / Kategori]').toLocaleUpperCase('en')}`;
  };

  const buildSuggestedAreaName = (
    modelVal: 'ecosystem' | 'independent',
    ecoIdVal: string,
    firmIdVal: string,
    countryVal: string,
    regionVal: string,
    cityVal: string
  ) => {
    if (modelVal === 'independent') {
      return findFirm(db, firmIdVal)?.name || '[Şirket adı]';
    }
    const loc =
      cityVal.trim() || regionVal.trim() || countryVal.trim() || '[Konum]';
    return `${ecoName(findEco(db, ecoIdVal))} · ${loc}`;
  };

  const assertStockAssignment = (o: OSConfig, prefix: 'e' | 'a') => {
    if (!canManageSecrets) return;
    const stockId = o.stockId || '';
    const entityKey = `${prefix === 'e' ? 'eco' : 'area'}:${id || ''}`;
    const previous = targetEntity(db, entityKey)?.os?.stockId;
    if (previous && previous !== stockId) {
      throw Error(
        'Önce mevcut hesabın kullanılmamış rezervasyonunu stok ekranından çözün.'
      );
    }
    if (!stockId) return;
    const acc = db.accounts.find((a) => a.id === stockId);
    if (
      !acc ||
      acc.archived ||
      acc.type !== (prefix === 'e' ? 'ecosystem' : 'company')
    ) {
      throw Error('Uygun stok hesabı bulunamadı.');
    }
    if (acc.target && acc.target !== entityKey) {
      throw Error('Bu OS hesabı başka bir yapıya tahsis edilmiş.');
    }
    if (acc.status !== 'Kullanılabilir' && acc.target !== entityKey) {
      throw Error('Hesap kullanılabilir durumda değil.');
    }
    if (norm(acc.email) !== norm(o.loginEmail)) {
      throw Error('Giriş e-postası seçilen stok hesabıyla aynı olmalı.');
    }
    if (
      previous &&
      previous !== stockId &&
      db.accounts.find((a) => a.id === previous)?.everUsed
    ) {
      throw Error(
        'Kullanılmış hesabı değiştirmeden önce stok kaydını kontrol edin.'
      );
    }
  };

  const buildOSPayload = (): OSConfig => ({
    ...(canManageSecrets ? { stockId: osStockId.trim() } : {}),
    name: osNameVal.trim(),
    slug: osSlugVal.trim(),
    manualName,
    manualSlug,
    collection: osCollection.trim(),
    sector: osSector.trim(),
    legalName: osLegalName.trim(),
    stage: osStage,
    ...(canManageSecrets
      ? {
          reserveCode: osReserve.trim(),
          loginEmail: osLoginEmail.trim(),
          claimEmail: osClaimEmail.trim(),
          claimUrl: osClaimUrl.trim(),
          studioUrl: osStudioUrl.trim(),
        }
      : {}),
    created: osCreated.trim(),
    setupDate: osSetupDate.trim(),
    transferDate: osTransferDate.trim(),
  });

  const handleBulkPreview = (rawText = bulkText, autoCreate = autoCreateDealers) => {
    try {
      setErrorMsg('');
      const res = stockImport(db, rawText.trim(), {
        autoCreateFirmsAndAreas: autoCreate,
        defaultEcosystemId: db.ecosystems[0]?.id,
      });
      setBulkPreviewResult(res);
    } catch (err) {
      setBulkPreviewResult(null);
      setErrorMsg(err instanceof Error ? err.message : 'Önizleme hatası.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    try {
      let nextDb = structuredClone(db);

      if (kind === 'firm') {
        const x: Firm = {
          ...(findFirm(nextDb, id) || ({} as Firm)),
          id: id || uid(),
          name: fName.trim(),
          type: fType,
          country: fCountry.trim(),
          registration: fRegistration.trim(),
          person: fPerson.trim(),
          contact: fContact.trim(),
          url: fUrl.trim(),
          digitalId: fDigital.trim(),
          archived: false,
        };
        if (!x.name || !x.country) {
          throw Error('Unvan ve kayıtlı ülke gerekli.');
        }
        if (
          nextDb.firms.some(
            (f) =>
              f.id !== x.id &&
              (norm(f.name) === norm(x.name) ||
                (x.registration &&
                  norm(f.country) === norm(x.country) &&
                  norm(f.registration) === norm(x.registration)))
          )
        ) {
          throw Error(
            'Bu işletmeci zaten kayıtlı. Mevcut kaydı kullanın veya arşivden geri alın.'
          );
        }
        nextDb.firms = upsert(nextDb.firms, x);
        logHistory(
          nextDb,
          id ? 'Güncellendi' : 'Oluşturuldu',
          'firm',
          x.id,
          x.name
        );
        await onSaveState(nextDb, 'Kayıt tamamlandı.');
        onClose();
        return;
      }

      if (kind === 'eco') {
        const existing = findEco(nextDb, id);
        const osObj: OSConfig = {
          ...(existing?.os || {}),
          ...buildOSPayload(),
        };
        const x: Ecosystem = {
          ...(existing || ({} as Ecosystem)),
          id: id || uid(),
          kind: eKind,
          setupBy: setupBy.trim(),
          owner: owner.trim(),
          businessModel,
          operatorId,
          model: eModel,
          name:
            eModel === 'private'
              ? eName.trim()
              : eName.trim().toLocaleUpperCase('en'),
          categories: eCats,
          status: eStatus,
          url: recordUrl.trim(),
          os: osObj,
          archived: false,
        };
        checkOS(x.os, x.url);
        if (!x.name || !x.categories.length) {
          throw Error('Ad ve en az bir kategori gerekli.');
        }
        if (x.kind === 'category' && x.categories.length !== 1) {
          throw Error('Kategori ekosistemi tek teknik kategoriye bağlı olmalı.');
        }
        if (
          nextDb.ecosystems.some(
            (item) =>
              item.id !== x.id &&
              (((item.model || 'exchange') === x.model &&
                item.kind === x.kind &&
                norm(item.name) === norm(x.name)) ||
                (x.model === 'exchange' &&
                  (item.model || 'exchange') === 'exchange' &&
                  x.kind === 'category' &&
                  item.kind === 'category' &&
                  item.categories.includes(x.categories[0])))
          )
        ) {
          throw Error('Ekosistem zaten kayıtlı.');
        }
        if (
          nextDb.areas.some(
            (a) => a.ecosystemId === x.id && !x.categories.includes(a.category)
          )
        ) {
          throw Error('Firma alanlarında kullanılan kategori çıkarılamaz.');
        }
        assertStockAssignment(osObj, 'e');
        nextDb.ecosystems = upsert(nextDb.ecosystems, x);
        logHistory(
          nextDb,
          id ? 'Güncellendi' : 'Oluşturuldu',
          'eco',
          x.id,
          x.name
        );
        await onSaveState(nextDb, 'Kayıt tamamlandı.');
        onClose();
        return;
      }

      if (kind === 'area') {
        const existing = findArea(nextDb, id);
        const splitBrands = (raw: string) => [
          ...new Set(
            raw
              .split(',')
              .map((v) => v.trim().toLocaleUpperCase('en'))
              .filter(Boolean)
          ),
        ];
        const linkedEco = findEco(nextDb, aEco);
        const osObj: OSConfig = {
          ...(existing?.os || {}),
          ...buildOSPayload(),
        };
        const x: FranchiseArea = {
          ...(existing || ({} as FranchiseArea)),
          id: id || uid(),
          setupBy: setupBy.trim(),
          owner: owner.trim(),
          businessModel,
          model: aModel,
          ecosystemId: aModel === 'independent' ? '' : aEco,
          firmId: aFirm,
          category: aCategory,
          name: osNameVal.trim(),
          os: osObj,
          url: recordUrl.trim(),
          digitalId: aDigital.trim(),
          territory: aTerritory,
          country: aCountry.trim(),
          region: aTerritory === 'Ülke' ? '' : aRegion.trim(),
          city:
            aTerritory === 'Ülke' || aTerritory === 'Bölge'
              ? ''
              : aCity.trim(),
          parentId: aModel === 'independent' ? '' : aParent,
          exclusivity: aExclusive,
          subfranchise: aSub,
          assignment: aAssign,
          operation: aOperation,
          contract: aContract.trim(),
          start: aStart,
          end: aEnd,
          renewal: aRenewal,
          uses: aUses,
          services: aUses.includes('Services') ? aServices : [],
          subgroups: aGroups.filter((g) =>
            ((nextDb?.groups && nextDb.groups[aCategory]) || []).includes(g)
          ),
          includedBrands:
            linkedEco?.kind === 'category' ? splitBrands(aIncluded) : [],
          excludedBrands:
            linkedEco?.kind === 'category' ? splitBrands(aExcluded) : [],
          notes: aNotes.trim(),
          archived: false,
        };

        checkOS(x.os, x.url);
        if (x.model !== 'independent' && !x.ecosystemId) {
          throw Error('Bağlı ekosistemi seçin.');
        }
        if (x.model === 'independent' && !x.name) {
          throw Error('Bağımsız şirket adını girin.');
        }
        if (
          !aCountry.trim() ||
          (aTerritory === 'Bölge' && !aRegion.trim()) ||
          (aTerritory === 'Şehir' && !aCity.trim())
        ) {
          throw Error(
            'Seçilen alan türü için ülke, bölge veya şehir bilgisini tamamlayın.'
          );
        }
        if (!x.uses.length) {
          throw Error('En az bir faaliyet alanı seçin.');
        }
        if (['Rezerve', 'Atandı'].includes(x.assignment) && !x.firmId) {
          throw Error(
            'Rezerve veya atanmış alan için gerçek işletmeciyi seçin.'
          );
        }
        if (
          x.operation === 'Aktif' &&
          (x.assignment !== 'Atandı' ||
            !x.url ||
            !x.digitalId ||
            !x.firmId ||
            !x.contract)
        ) {
          throw Error(
            'Aktif alan için atama, işletmeci, ayrı firma URL’si, Digital ID ve sözleşme referansı gerekli.'
          );
        }
        if (x.end && x.start && x.end < x.start) {
          throw Error('Bitiş tarihi başlangıç tarihinden önce olamaz.');
        }
        if (x.includedBrands.some((b) => x.excludedBrands.includes(b))) {
          throw Error('Aynı marka kapsanan ve hariç listelerinde olamaz.');
        }
        if (
          nextDb.areas.some(
            (a) =>
              a.id !== x.id &&
              !a.archived &&
              ((x.url && norm(a.url) === norm(x.url)) ||
                (x.digitalId && norm(a.digitalId) === norm(x.digitalId)))
          )
        ) {
          throw Error('Her firma alanının URL ve Digital ID’si ayrı olmalı.');
        }
        if (
          nextDb.areas.some(
            (a) =>
              a.id !== x.id &&
              !a.archived &&
              a.ecosystemId === x.ecosystemId &&
              norm(a.country) === norm(x.country) &&
              norm(a.region) === norm(x.region) &&
              norm(a.city) === norm(x.city) &&
              a.firmId === x.firmId
          )
        ) {
          throw Error('Aynı ekosistem, konum ve işletmeci için alan zaten var.');
        }
        parentValid(nextDb, x);
        assertStockAssignment(osObj, 'a');
        nextDb.areas = upsert(nextDb.areas, x);

        // Synchronize linked stock account with OS setup & handover
        const linkedStockId = osObj.stockId || existing?.os?.stockId;
        const linkedLoginEmail = osObj.loginEmail || existing?.os?.loginEmail;
        if (linkedStockId || linkedLoginEmail) {
          const accIndex = nextDb.accounts.findIndex(
            (a) =>
              (linkedStockId && a.id === linkedStockId) ||
              (linkedLoginEmail && norm(a.email) === norm(linkedLoginEmail))
          );
          if (accIndex >= 0) {
            const acc = { ...nextDb.accounts[accIndex] };
            acc.target = `area:${x.id}`;
            if (osObj.claimEmail) acc.claimEmail = osObj.claimEmail;
            if (osObj.transferDate) acc.transferredAt = osObj.transferDate;
            if (osObj.reserveCode) acc.reserveCode = osObj.reserveCode;
            if (osObj.stage === 'Devredildi') {
              acc.status = 'Devredildi';
              acc.everUsed = true;
            } else if (osObj.stage === 'Kurulumda') {
              acc.status = 'Kurulumda';
              acc.everUsed = true;
            } else if (osObj.stage === 'Devir bekliyor') {
              acc.status = 'Devir bekliyor';
              acc.everUsed = true;
            }
            nextDb.accounts[accIndex] = acc;
          }
        }

        logHistory(
          nextDb,
          id ? 'Güncellendi' : 'Oluşturuldu',
          'area',
          x.id,
          areaName(nextDb, x)
        );
        await onSaveState(nextDb, 'Kayıt tamamlandı.');
        onClose();
        return;
      }

      if (kind === 'account') {
        const old = nextDb.accounts.find((a) => a.id === id);
        const x: StockAccount = {
          ...(old || ({} as StockAccount)),
          id: id || uid(),
          type: cType,
          email: cEmail.trim().toLowerCase(),
          vaultRef: cVault.trim(),
          reserveCode: cReserve.trim(),
          status: cStatus,
          target: cTarget,
          firmId: old?.firmId || '',
          assignedAt: old?.assignedAt || '',
          claimEmail: cClaim.trim(),
          transferredAt: cTransfer,
          notes: cNotes.trim(),
          everUsed:
            Boolean(old?.everUsed) ||
            ['Kurulumda', 'Devir bekliyor', 'Devredildi'].includes(cStatus),
          archived: false,
        };

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.email)) {
          throw Error('Geçerli bir e-posta girin.');
        }
        if (
          nextDb.accounts.some(
            (a) => a.id !== id && norm(a.email) === norm(x.email)
          )
        ) {
          throw Error('E-posta stokta zaten var.');
        }
        if (x.reserveCode && !/^[A-Z0-9]{6}$/i.test(x.reserveCode)) {
          throw Error('Rezerve kodu 6 karakter olmalı.');
        }

        if (x.status === 'Devredildi') {
          if (!x.claimEmail) x.claimEmail = cClaim.trim() || x.email;
          if (!x.transferredAt) x.transferredAt = cTransfer || now().slice(0, 10);
        }

        let targetKey = cTarget;
        const effectiveCompanyName =
          cCompanyName.trim() ||
          (x.email ? x.email.split('@')[0].replace(/^setup\./, '').replace(/[-_.]/g, ' ') : 'Firma');
        const effectiveSlug =
          cSlug.trim() || slugify(effectiveCompanyName) || uid();

        let linkedArea = targetKey?.startsWith('area:')
          ? findArea(nextDb, targetKey.slice(5))
          : undefined;
        let linkedFirm = linkedArea
          ? findFirm(nextDb, linkedArea.firmId)
          : x.firmId
            ? findFirm(nextDb, x.firmId)
            : undefined;

        const stageVal =
          x.status === 'Devredildi'
            ? 'Devredildi'
            : x.status === 'Kurulumda'
              ? 'Kurulumda'
              : x.status === 'Devir bekliyor'
                ? 'Devir bekliyor'
                : 'OS Kaydı Oluşturuldu';

        // If no target selected, automatically create/link FranchiseArea and Firm so it appears in OS section
        if (!targetKey || !linkedArea) {
          const newFirmId = uid();
          const newAreaId = uid();
          const defaultEcoId = nextDb.ecosystems[0]?.id || 'eco-category-1';
          const defaultCategory =
            Object.keys(nextDb.groups || {})[0] || 'Motor Yachts';

          const newFirm: Firm = {
            id: newFirmId,
            name: effectiveCompanyName,
            type: 'Firma',
            country: 'Türkiye',
            registration: cLegalName.trim() || effectiveCompanyName,
            person: cClaim.trim()
              ? cClaim.trim().split('@')[0]
              : 'Saha Bayi Temsilcisi',
            contact: cClaim.trim() || x.email,
            digitalId: x.reserveCode || effectiveSlug,
            url: cTwinUrl.trim() || `https://marineworld.city/${effectiveSlug}`,
            archived: false,
          };
          nextDb.firms = upsert(nextDb.firms, newFirm);
          linkedFirm = newFirm;

          const newArea: FranchiseArea = {
            id: newAreaId,
            model: 'ecosystem',
            ecosystemId: defaultEcoId,
            firmId: newFirmId,
            category: defaultCategory,
            country: 'Türkiye',
            region: cSector.trim() || 'Marmara Bölgesi',
            city: cSector.trim() || 'İstanbul',
            territory: 'Bölge',
            parentId: '',
            exclusivity: 'Münhasır olmayan',
            subfranchise: 'Yok',
            includedBrands: [],
            excludedBrands: [],
            assignment: x.status === 'Devredildi' ? 'Atandı' : 'Rezerve',
            operation: x.status === 'Devredildi' ? 'Aktif' : 'Kurulumda',
            uses: ['Services'],
            services: ['Bakım'],
            subgroups: [nextDb.groups[defaultCategory]?.[0] || 'Flybridge'],
            name: `${effectiveCompanyName} (${cSector.trim() || 'Saha'})`,
            url: cTwinUrl.trim() || `https://marineworld.city/${effectiveSlug}`,
            digitalId: x.reserveCode || effectiveSlug,
            contract: cCollection.trim()
              ? `Koleksiyon: ${cCollection.trim()}`
              : 'Standart Saha Bayilik',
            start: now().slice(0, 10),
            end: '',
            renewal: '',
            notes: `OS Stok Düzenlemesi · ${cNotes.trim()}`,
            archived: false,
            os: {
              stockId: x.id,
              name: effectiveCompanyName,
              slug: effectiveSlug,
              collection: cCollection.trim(),
              sector: cSector.trim(),
              legalName: cLegalName.trim(),
              reserveCode: x.reserveCode,
              loginEmail: x.email,
              claimEmail: x.claimEmail,
              claimUrl:
                cClaimUrl.trim() ||
                `https://marineworld.city/${effectiveSlug}/claim`,
              studioUrl: cStudioUrl.trim() || 'https://marineworld.city/login',
              stage: stageVal,
              transferDate: x.transferredAt,
            },
          };
          nextDb.areas = upsert(nextDb.areas, newArea);
          linkedArea = newArea;
          targetKey = `area:${newAreaId}`;
          x.target = targetKey;
          x.firmId = newFirmId;
        } else if (linkedArea) {
          linkedArea.name = `${effectiveCompanyName} (${cSector.trim() || linkedArea.city || 'Saha'})`;
          linkedArea.url =
            cTwinUrl.trim() ||
            linkedArea.url ||
            `https://marineworld.city/${effectiveSlug}`;
          if (cCollection.trim()) {
            linkedArea.contract = `Koleksiyon: ${cCollection.trim()}`;
          }
          if (x.status === 'Devredildi') {
            linkedArea.assignment = 'Atandı';
            linkedArea.operation = 'Aktif';
          }
          linkedArea.os = {
            ...(linkedArea.os || {}),
            stockId: x.id,
            name: effectiveCompanyName,
            slug: effectiveSlug,
            collection: cCollection.trim() || linkedArea.os?.collection || '',
            sector: cSector.trim() || linkedArea.os?.sector || '',
            legalName: cLegalName.trim() || linkedArea.os?.legalName || '',
            reserveCode: x.reserveCode,
            loginEmail: x.email,
            claimEmail: x.claimEmail,
            claimUrl:
              cClaimUrl.trim() ||
              linkedArea.os?.claimUrl ||
              `https://marineworld.city/${effectiveSlug}/claim`,
            studioUrl:
              cStudioUrl.trim() ||
              linkedArea.os?.studioUrl ||
              'https://marineworld.city/login',
            stage: stageVal,
            transferDate: x.transferredAt || linkedArea.os?.transferDate,
          };
          nextDb.areas = upsert(nextDb.areas, linkedArea);

          if (linkedFirm) {
            linkedFirm.name = effectiveCompanyName;
            if (cLegalName.trim()) linkedFirm.registration = cLegalName.trim();
            if (x.claimEmail) linkedFirm.contact = x.claimEmail;
            nextDb.firms = upsert(nextDb.firms, linkedFirm);
          }
          x.target = targetKey;
          x.firmId = linkedArea.firmId;
        } else if (targetKey) {
          x.firmId = targetFirm(nextDb, targetKey);
          const t = targetEntity(nextDb, targetKey);
          if (t) {
            t.os = {
              ...(t.os || {}),
              stockId: x.id,
              name: effectiveCompanyName,
              slug: effectiveSlug,
              loginEmail: x.email,
              claimEmail: x.claimEmail,
              transferDate: x.transferredAt,
              stage: stageVal,
              ...(x.reserveCode ? { reserveCode: x.reserveCode } : {}),
            };
          }
        }

        x.assignedAt = x.assignedAt || now();
        nextDb.accounts = upsert(nextDb.accounts, x);
        logHistory(nextDb, 'OS hesabı kaydedildi', 'account', x.id, x.email);
        await onSaveState(nextDb, 'Kaydedildi.');
        onClose();
        return;
      }

      if (kind === 'bulk') {
        if (!bulkPreviewResult) {
          throw Error('Önce Önizle düğmesiyle kontrol edin.');
        }
        const out = stockImport(nextDb, bulkText.trim(), {
          autoCreateFirmsAndAreas: autoCreateDealers,
          defaultEcosystemId: nextDb.ecosystems[0]?.id,
        });
        if (!out.added.length && !out.updated?.length && !out.autoFirms?.length) {
          if (out.bad.length) {
            throw Error(`Geçerli hesap bulunamadı: ${out.bad[0]}`);
          }
          throw Error('Yeni veya güncellenecek hesap bulunamadı; e-postalar stokta zaten mevcut olabilir.');
        }

        // Apply updated accounts
        if (out.updated && out.updated.length > 0) {
          const updateMap = new Map(out.updated.map((u) => [u.id, u]));
          nextDb.accounts = nextDb.accounts.map((acc) => updateMap.get(acc.id) || acc);
        }

        // Append new accounts with strict deduplication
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

        // Sanitize and guarantee compliant IDs, targets, and category schemas
        nextDb = ensureUniqueIds(nextDb);

        const msgDetails = [
          out.added.length ? `${out.added.length} yeni OS hesabı` : '',
          out.updated?.length ? `${out.updated.length} güncellenen hesap` : '',
          out.autoFirms?.length ? `${out.autoFirms.length} bayi` : '',
          out.autoAreas?.length ? `${out.autoAreas.length} saha alanı` : '',
        ]
          .filter(Boolean)
          .join(', ');

        const repName =
          bulkFileName ||
          modal.initialFileName ||
          modal.preset?.initialFileName ||
          `Rapor-${now().slice(0, 10)}.xlsx`;

        try {
          const allReportAccounts = [...out.added, ...(out.updated || [])];
          const reportDoc: ExchangeUploadedReport = {
            id: `rep_${uid()}`,
            fileName: repName,
            uploadedAt: now(),
            uploadedBy: operatorEmail || 'Admin / Operator',
            totalRows: allReportAccounts.length,
            accountsCount: allReportAccounts.length,
            firmsCount: out.autoFirms?.length || 0,
            areasCount: out.autoAreas?.length || 0,
            notes: msgDetails,
            accountEmails: allReportAccounts.map((a) => a.email),
            data: {
              accounts: allReportAccounts,
              firms: out.autoFirms,
              areas: out.autoAreas,
            },
          };
          await saveUploadedReportToFirestore(reportDoc);
        } catch (repErr) {
          console.warn('Failed to save report to firestore:', repErr);
        }

        logHistory(
          nextDb,
          'Admin Setup / Toplu OS hesabı eklendi',
          'account',
          'bulk',
          msgDetails || 'Hesaplar işlendi'
        );
        await onSaveState(nextDb, `Rapor (${repName}) içe aktarıldı (${msgDetails}).`);
        onClose();
        return;
      }

      if (kind === 'price') {
        const listPriceNum = Number(pList);
        const discountNum = Number(pDiscount);
        const osValNum = Number(pOs);
        if (
          !Number.isFinite(listPriceNum) ||
          !Number.isFinite(discountNum) ||
          !Number.isFinite(osValNum)
        ) {
          throw Error('Geçerli bir sayı girin.');
        }
        const x: PriceRule = {
          id: id || uid(),
          name: pName.trim(),
          type: pType,
          currency: pCurrency,
          period: pPeriod,
          listPrice: listPriceNum,
          discount: discountNum,
          shareMode: pShare,
          osValue: osValNum,
          shareBasis: 'argento',
          archived: false,
        };
        if (
          !x.name ||
          x.discount < 0 ||
          x.discount > 100 ||
          (x.shareMode === 'percent' && x.osValue > 100)
        ) {
          throw Error('Ad ve oranları kontrol edin.');
        }
        const calc = amounts({ ...x, taxRate: 0 });
        if (calc.os < 0 || calc.argento < 0) {
          throw Error('Operatör payı, vergi hariç net OS bedelini aşamaz.');
        }
        nextDb.prices = upsert(nextDb.prices, x);
        logHistory(nextDb, 'Fiyat kuralı kaydedildi', 'price', x.id, x.name);
        await onSaveState(nextDb, 'Kaydedildi.');
        onClose();
        return;
      }

      if (kind === 'sale') {
        const listPriceNum = Number(sList);
        const discountNum = Number(sDiscount);
        const taxNum = Number(sTax);
        const osValNum = Number(sOs);
        if (
          !Number.isFinite(listPriceNum) ||
          !Number.isFinite(discountNum) ||
          !Number.isFinite(taxNum) ||
          !Number.isFinite(osValNum)
        ) {
          throw Error('Geçerli bir sayı girin.');
        }
        const old = nextDb.sales.find((s) => s.id === id);
        const x: SaleRecord = {
          ...(old || ({} as SaleRecord)),
          id: id || uid(),
          target: sTarget,
          priceId: sPrice,
          number: sNumber.trim(),
          customer: sCustomer.trim(),
          type: sType,
          period: sPeriod,
          date: sDate,
          currency: sCurrency,
          listPrice: listPriceNum,
          discount: discountNum,
          taxRate: taxNum,
          shareMode: sShare,
          osValue: osValNum,
          shareBasis: 'argento',
          notes: sNotes.trim(),
          cancelled: old?.cancelled || false,
        };
        if (!targetEntity(nextDb, x.target) || !x.customer || !x.number) {
          throw Error('Bağlı yapı, müşteri ve satış referansı gerekli.');
        }
        if (
          nextDb.sales.some(
            (s) => s.id !== x.id && norm(s.number) === norm(x.number)
          )
        ) {
          throw Error('Satış referansı zaten var.');
        }
        const calc = amounts(x);
        if (
          x.discount > 100 ||
          x.taxRate > 100 ||
          (x.shareMode === 'percent' && x.osValue > 100) ||
          calc.argento < 0 ||
          calc.os < 0
        ) {
          throw Error('Oranları ve ARGENTO operatör payını kontrol edin.');
        }
        if (
          old &&
          nextDb.receipts.some((r) => r.saleId === id && !r.voided)
        ) {
          for (const field of [
            'target',
            'currency',
            'listPrice',
            'discount',
            'taxRate',
          ] as const) {
            if (x[field] !== old[field]) {
              throw Error(
                'Ödeme kaydı olan satışın bedeli, hedefi, para birimi veya payı değiştirilemez. Yeni dönem için ayrı kayıt açın.'
              );
            }
          }
          if (amounts(x).argento !== amounts(old).argento) {
            throw Error(
              'Ödeme kaydı olan OS bedelinin operatör payı değiştirilemez.'
            );
          }
        }
        nextDb.sales = upsert(nextDb.sales, x);
        logHistory(
          nextDb,
          'Satış / bedel kaydedildi',
          'sale',
          x.id,
          x.number
        );
        await onSaveState(nextDb, 'Kaydedildi.');
        onClose();
        return;
      }

      if (kind === 'receipt') {
        const s = nextDb.sales.find((item) => item.id === preset?.saleId);
        if (!s) throw Error('Satış kaydı bulunamadı.');
        if (s.cancelled) {
          throw Error('İptal edilen satışa ödeme girilemez.');
        }
        const amountNum = Number(rAmount);
        if (!Number.isFinite(amountNum) || amountNum <= 0) {
          throw Error('Gerçek tutar, tarih ve işlem referansı gerekli.');
        }
        const collector =
          rKind === 'ARGENTO pay aktarımı'
            ? 'MarineWorld.City OS → ARGENTO'
            : 'MarineWorld.City OS';
        const x: ReceiptRecord = {
          id: uid(),
          saleId: s.id,
          kind: rKind,
          collector,
          amount: amountNum,
          reference: rReference.trim(),
          date: rDate,
          notes: rNotes.trim(),
          voided: false,
        };
        if (!x.reference || !x.date) {
          throw Error('Gerçek tutar, tarih ve işlem referansı gerekli.');
        }
        if (
          nextDb.receipts.some(
            (r) => !r.voided && norm(r.reference) === norm(x.reference)
          )
        ) {
          throw Error('Bu işlem referansı daha önce kaydedilmiş.');
        }
        const p = paid(nextDb, s);
        if (x.kind === 'Müşteri iadesi') {
          const channel = nextDb.receipts
            .filter(
              (r) =>
                r.saleId === s.id &&
                !r.voided &&
                r.collector === x.collector &&
                r.kind !== 'ARGENTO pay aktarımı'
            )
            .reduce(
              (n, r) =>
                n + (r.kind === 'Müşteri iadesi' ? -r.amount : r.amount),
              0
            );
          if (x.amount > round(channel)) {
            throw Error('İade, seçilen kanaldaki net tahsilatı aşamaz.');
          }
        }
        if (x.kind === 'ARGENTO pay aktarımı') {
          if (round(p.settlement + x.amount) > amounts(s).argento) {
            throw Error(
              'Toplam pay aktarımı beklenen ARGENTO payını aşamaz.'
            );
          }
        }
        nextDb.receipts = [...nextDb.receipts, x];
        logHistory(
          nextDb,
          x.kind,
          'receipt',
          x.id,
          `${s.number} · ${x.reference}`
        );
        await onSaveState(nextDb, 'Kaydedildi.');
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Kayıt başarısız.');
    }
  };

  // Render OS fieldset shared by Eco & Area
  const renderOSFieldset = (prefix: 'e' | 'a') => {
    const stockType = prefix === 'e' ? 'ecosystem' : 'company';
    const entityKey = `${prefix === 'e' ? 'eco' : 'area'}:${id || ''}`;
    const availableStock = db.accounts.filter(
      (a) =>
        a.type === stockType &&
        !a.archived &&
        ((a.status === 'Kullanılabilir' && !a.target) ||
          a.id === osStockId ||
          a.target === entityKey)
    );

    return (
      <fieldset className="border border-[#e0e5ec] rounded-[8px] bg-[#fafbfd] p-4 mt-4">
        <legend className="px-1.5 text-[12px] font-bold text-[#10245f]">
          MarineWorld.City OS — oluşturma, setup ve devir
        </legend>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {canManageSecrets && (
            <div className="md:col-span-2">
              <label className="block text-[13px] font-medium text-[#182033]">
                Hazır OS hesabı — stoktan seç
                <select
                  value={osStockId}
                  onChange={(e) => {
                    const selectedId = e.target.value;
                    setOsStockId(selectedId);
                    const acc = db.accounts.find((a) => a.id === selectedId);
                    if (acc) {
                      setOsLoginEmail(acc.email);
                      if (acc.reserveCode) setOsReserve(acc.reserveCode);
                    }
                  }}
                  className={`${cls.select} mt-1.5`}
                >
                  <option value="">Stok hesabı seçilmedi</option>
                  {availableStock.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.email} · {a.status}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-[12px] text-[#657084] mt-1 mb-0">
                Hesabı seçip kaydettiğinizde bu yapıya rezerve edilir. Gerçek
                şifre güvenli kasada kalır.
              </p>
            </div>
          )}

          <label className="block text-[13px] font-medium text-[#182033]">
            OS’ye eklenecek ad *
            <input
              type="text"
              required
              maxLength={250}
              value={osNameVal}
              onChange={(e) => {
                const next = e.target.value;
                setOsNameVal(next);
                setManualName(true);
                if (!manualSlug) {
                  setOsSlugVal(slugify(next));
                }
              }}
              className={`${cls.input} mt-1.5`}
            />
          </label>

          <label className="block text-[13px] font-medium text-[#182033]">
            URL slug
            <input
              type="text"
              maxLength={250}
              value={osSlugVal}
              onChange={(e) => {
                setOsSlugVal(e.target.value);
                setManualSlug(true);
              }}
              className={`${cls.input} mt-1.5`}
            />
          </label>

          <div className="md:col-span-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onCopyText(osNameVal)}
              className={cls.btnSm}
            >
              Adı kopyala
            </button>
            <button
              type="button"
              onClick={() => onCopyText(osSlugVal)}
              className={cls.btnSm}
            >
              Slug kopyala
            </button>
            <button
              type="button"
              onClick={() => {
                const suggested =
                  prefix === 'e'
                    ? buildSuggestedEcoName(eModel, eName)
                    : buildSuggestedAreaName(
                        aModel,
                        aEco,
                        aFirm,
                        aCountry,
                        aRegion,
                        aCity
                      );
                updateSuggestedOsFields(suggested, true);
              }}
              className={cls.btnSm}
            >
              Otomatik adı kullan
            </button>
          </div>

          <label className="block text-[13px] font-medium text-[#182033]">
            Koleksiyon
            <input
              type="text"
              maxLength={250}
              value={osCollection}
              onChange={(e) => setOsCollection(e.target.value)}
              className={`${cls.input} mt-1.5`}
            />
          </label>

          <label className="block text-[13px] font-medium text-[#182033]">
            OS sektör şehri
            <input
              type="text"
              maxLength={250}
              value={osSector}
              onChange={(e) => setOsSector(e.target.value)}
              className={`${cls.input} mt-1.5`}
            />
          </label>

          <label className="block text-[13px] font-medium text-[#182033]">
            OS kaydındaki resmi yasal ad
            <input
              type="text"
              maxLength={250}
              value={osLegalName}
              onChange={(e) => setOsLegalName(e.target.value)}
              className={`${cls.input} mt-1.5`}
            />
          </label>

          <label className="block text-[13px] font-medium text-[#182033]">
            Kurulum / devir aşaması
            <select
              value={osStage}
              onChange={(e) => setOsStage(e.target.value as OSStage)}
              className={`${cls.select} mt-1.5`}
            >
              {OS_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </label>

          {canManageSecrets && (
            <>
              <label className="block text-[13px] font-medium text-[#182033]">
                6 haneli rezerve kodu
                <input
                  type="password"
                  maxLength={6}
                  value={osReserve}
                  onChange={(e) => setOsReserve(e.target.value)}
                  className={`${cls.input} mt-1.5`}
                />
              </label>

              <label className="block text-[13px] font-medium text-[#182033]">
                Giriş e-postası
                <input
                  type="email"
                  maxLength={250}
                  value={osLoginEmail}
                  onChange={(e) => setOsLoginEmail(e.target.value)}
                  className={`${cls.input} mt-1.5`}
                />
              </label>

              <label className="block text-[13px] font-medium text-[#182033]">
                Devralan / sahiplenen e-posta
                <input
                  type="email"
                  maxLength={250}
                  value={osClaimEmail}
                  onChange={(e) => setOsClaimEmail(e.target.value)}
                  className={`${cls.input} mt-1.5`}
                />
              </label>
            </>
          )}

          <label className="block text-[13px] font-medium text-[#182033]">
            OS kayıt tarihi
            <input
              type="date"
              value={osCreated}
              onChange={(e) => setOsCreated(e.target.value)}
              className={`${cls.input} mt-1.5`}
            />
          </label>

          <label className="block text-[13px] font-medium text-[#182033]">
            Setup tamamlanma tarihi
            <input
              type="date"
              value={osSetupDate}
              onChange={(e) => setOsSetupDate(e.target.value)}
              className={`${cls.input} mt-1.5`}
            />
          </label>

          <label className="block text-[13px] font-medium text-[#182033]">
            Devir tamamlanma tarihi
            <input
              type="date"
              value={osTransferDate}
              onChange={(e) => setOsTransferDate(e.target.value)}
              className={`${cls.input} mt-1.5`}
            />
          </label>

          <label className="block text-[13px] font-medium text-[#182033]">
            Business Twin / gerçek kayıt URL’si
            <input
              type="url"
              maxLength={500}
              value={recordUrl}
              onChange={(e) => setRecordUrl(e.target.value)}
              className={`${cls.input} mt-1.5`}
            />
          </label>

          {canManageSecrets && (
            <>
              <label className="block text-[13px] font-medium text-[#182033]">
                Claim / sahiplenme bağlantısı
                <input
                  type="url"
                  maxLength={500}
                  value={osClaimUrl}
                  onChange={(e) => setOsClaimUrl(e.target.value)}
                  className={`${cls.input} mt-1.5`}
                />
              </label>

              <label className="block text-[13px] font-medium text-[#182033]">
                Studio giriş bağlantısı
                <input
                  type="url"
                  maxLength={500}
                  value={osStudioUrl}
                  onChange={(e) => setOsStudioUrl(e.target.value)}
                  className={`${cls.input} mt-1.5`}
                />
              </label>
            </>
          )}
        </div>

        <p className="text-[12px] text-[#657084] mt-3 mb-0">
          Adı ve slug’ı elle değiştirebilirsiniz. Buradaki devir durumu takip
          içindir; OS’de kod göndermez veya hesabı devretmez. Şifre kaydedilmez.
        </p>
      </fieldset>
    );
  };

  // Title selection
  const titles: Record<ModalState['kind'], string> = {
    firm: id ? 'İşletmeciyi düzenle' : 'Gerçek işletmeci ekle',
    eco: id ? 'Ekosistemi düzenle' : 'Global ekosistem ekle',
    area: id
      ? 'Firma / franchise alanını düzenle'
      : 'Ekosistem altında ayrı firma alanı aç',
    account: id ? 'OS stok hesabını düzenle' : 'Hazır OS hesabı ekle',
    bulk: 'OS hesaplarını toplu ekle',
    price: id ? 'Fiyat kuralını düzenle' : 'Fiyat kuralı ekle',
    sale: id
      ? 'OS bedeli ve operatör payını düzenle'
      : 'OS bedeli ve operatör payı ekle',
    receipt: 'OS tahsilatı / iadesi / operatör pay aktarımı',
  };

  const editingAccount = id ? db.accounts.find((a) => a.id === id) : undefined;
  const accountLocked = Boolean(
    editingAccount && (editingAccount.everUsed || editingAccount.target)
  );

  const selectedAreaEco = findEco(db, aEco);
  const receiptSale =
    kind === 'receipt'
      ? db.sales.find((s) => s.id === preset?.saleId)
      : undefined;

  const salePreviewText = (() => {
    if (kind !== 'sale') return '';
    const lp = Number(sList);
    const dc = Number(sDiscount);
    const tx = Number(sTax);
    const ov = Number(sOs);
    if (
      !sList.trim() ||
      !Number.isFinite(lp) ||
      !Number.isFinite(dc) ||
      !Number.isFinite(tx) ||
      !Number.isFinite(ov)
    ) {
      return 'Bedelleri girin.';
    }
    const a = amounts({
      listPrice: lp,
      discount: dc,
      taxRate: tx,
      shareMode: sShare,
      osValue: ov,
      shareBasis: 'argento',
    });
    return `İskontolu net bedel: ${money(a.net, sCurrency)} · Vergi: ${money(a.tax, sCurrency)} · Müşteri toplamı: ${money(a.total, sCurrency)} · OS Platform tutarı: ${money(a.os, sCurrency)} · ARGENTO operatör payı (sözleşme): ${money(a.argento, sCurrency)}`;
  })();

  const toggleCheck = (
    list: string[],
    setter: (next: string[]) => void,
    item: string
  ) => {
    setter(
      list.includes(item) ? list.filter((x) => x !== item) : [...list, item]
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#182033]/25 grid place-items-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div className="bg-white border border-[#e0e5ec] rounded-[16px] w-full max-w-[850px] max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-[0_24px_80px_rgba(16,36,95,0.14)]">
        <div className="flex items-start justify-between gap-4 pb-3.5 border-b border-[#e0e5ec]">
          <h2
            id="modal-title"
            className="text-[19px] font-bold text-[#182033] m-0"
          >
            {titles[kind]}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-1.5 rounded-[6px] text-[#657084] hover:text-[#182033] hover:bg-[#f6f8fa] border border-transparent cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4">
          {kind === 'firm' && (
            <div className="space-y-4">
              <NoticeBox>
                Bu hukuki işletmeci kaydıdır. Her ekosistem altında açılacak
                dijital firma alanı ayrıca oluşturulur.
              </NoticeBox>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <label className="block text-[13px] font-medium text-[#182033]">
                  Ticari unvan / kişi adı *
                  <input
                    type="text"
                    required
                    maxLength={250}
                    value={fName}
                    onChange={(e) => setFName(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>
                <label className="block text-[13px] font-medium text-[#182033]">
                  Kayıt türü
                  <select
                    value={fType}
                    onChange={(e) => setFType(e.target.value)}
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="Firma">Firma</option>
                    <option value="Kişi">Kişi</option>
                  </select>
                </label>
                <label className="block text-[13px] font-medium text-[#182033]">
                  Kayıtlı ülke *
                  <input
                    type="text"
                    required
                    maxLength={250}
                    value={fCountry}
                    onChange={(e) => setFCountry(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>
                <label className="block text-[13px] font-medium text-[#182033]">
                  Ticaret sicil / kayıt numarası
                  <input
                    type="text"
                    maxLength={250}
                    value={fRegistration}
                    onChange={(e) => setFRegistration(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>
                <label className="block text-[13px] font-medium text-[#182033]">
                  Yetkili kişi
                  <input
                    type="text"
                    maxLength={250}
                    value={fPerson}
                    onChange={(e) => setFPerson(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>
                <label className="block text-[13px] font-medium text-[#182033]">
                  İletişim
                  <input
                    type="text"
                    maxLength={250}
                    value={fContact}
                    onChange={(e) => setFContact(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>
                <label className="block text-[13px] font-medium text-[#182033]">
                  Kurumsal kayıt URL’si
                  <input
                    type="url"
                    maxLength={500}
                    value={fUrl}
                    onChange={(e) => setFUrl(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>
                <label className="block text-[13px] font-medium text-[#182033]">
                  Kurumsal Digital ID
                  <input
                    type="text"
                    maxLength={250}
                    value={fDigital}
                    onChange={(e) => setFDigital(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>
              </div>
            </div>
          )}

          {kind === 'eco' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <label className="block text-[13px] font-medium text-[#182033]">
                  İşletim modeli
                  <select
                    value={eModel}
                    onChange={(e) => {
                      const nextModel = e.target.value as 'exchange' | 'private';
                      setEModel(nextModel);
                      setBusinessModel(
                        nextModel === 'private'
                          ? 'Özel ekosistem kurulumu'
                          : 'Franchise'
                      );
                      updateSuggestedOsFields(
                        buildSuggestedEcoName(nextModel, eName)
                      );
                    }}
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="exchange">MARINE EXCHANGE ağı</option>
                    <option value="private">
                      Özel marka / firma ekosistemi
                    </option>
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Ekosistem türü
                  <select
                    value={eKind}
                    onChange={(e) => {
                      const nextKind = e.target.value as 'brand' | 'category';
                      setEKind(nextKind);
                      updateSuggestedOsFields(
                        buildSuggestedEcoName(eModel, eName)
                      );
                    }}
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="brand">Markaya özel</option>
                    <option value="category">Çok markalı kategori</option>
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Marka / ekosistem adı *
                  <input
                    type="text"
                    required
                    maxLength={250}
                    value={eName}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setEName(nextName);
                      updateSuggestedOsFields(
                        buildSuggestedEcoName(eModel, nextName)
                      );
                    }}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Kurulumu yapan
                  <input
                    type="text"
                    maxLength={250}
                    value={setupBy}
                    onChange={(e) => setSetupBy(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Sahip / yönetim yetkilisi
                  <input
                    type="text"
                    maxLength={250}
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Ticari model
                  <select
                    value={businessModel}
                    onChange={(e) => setBusinessModel(e.target.value)}
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="Franchise">Franchise</option>
                    <option value="Özel ekosistem kurulumu">
                      Özel ekosistem kurulumu
                    </option>
                    <option value="Bağımsız şirket kurulumu">
                      Bağımsız şirket kurulumu
                    </option>
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  İşleten gerçek firma
                  <select
                    value={operatorId}
                    onChange={(e) => setOperatorId(e.target.value)}
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="">Henüz belirlenmedi</option>
                    {active(db.firms).map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Hazırlık durumu
                  <select
                    value={eStatus}
                    onChange={(e) =>
                      setEStatus(e.target.value as LifecycleStatus)
                    }
                    className={`${cls.select} mt-1.5`}
                  >
                    {LIFE.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </label>

                <fieldset className="md:col-span-2 border border-[#e0e5ec] rounded-[8px] bg-[#fafbfd] p-3.5">
                  <legend className="px-1 text-[12px] text-[#657084]">
                    İlişkili teknik kategoriler — en az birini seçin
                  </legend>
                  <div className="flex flex-wrap gap-x-4 gap-y-2">
                    {categories.map((cat) => (
                      <label
                        key={cat}
                        className="inline-flex items-center gap-2 text-[13px] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={eCats.includes(cat)}
                          onChange={() => toggleCheck(eCats, setECats, cat)}
                          className="accent-[#10245f]"
                        />
                        <span>{cat}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>

              {renderOSFieldset('e')}

              <NoticeBox>
                Bir marka bir kez kaydedilir. Çok markalı ekosistem için tek
                teknik kategori seçin. Alt başlık seçilen kategoriye göre
                üretilir.
              </NoticeBox>
            </div>
          )}

          {kind === 'area' && (
            <div className="space-y-4">
              <NoticeBox>
                Aynı gerçek işletmeci farklı ekosistemlerde ayrı firma alanları
                açar. Bu kayıt kendi URL, Digital ID, portföy ve talep akışına
                sahiptir.
              </NoticeBox>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <label className="block text-[13px] font-medium text-[#182033]">
                  Şirket modeli
                  <select
                    value={aModel}
                    onChange={(e) => {
                      const nextModel = e.target.value as
                        | 'ecosystem'
                        | 'independent';
                      setAModel(nextModel);
                      let nextEcoId = aEco;
                      if (nextModel === 'independent') {
                        nextEcoId = '';
                        setAEco('');
                        setAParent('');
                        setBusinessModel('Bağımsız şirket kurulumu');
                      } else {
                        if (!nextEcoId) {
                          nextEcoId = active(db.ecosystems)[0]?.id || '';
                          setAEco(nextEcoId);
                        }
                        const ecoItem = findEco(db, nextEcoId);
                        setBusinessModel(
                          ecoItem?.model === 'private'
                            ? 'Özel ekosistem kurulumu'
                            : 'Franchise'
                        );
                        if (ecoItem?.categories.length) {
                          setACategory(ecoItem.categories[0]);
                        }
                      }
                      updateSuggestedOsFields(
                        buildSuggestedAreaName(
                          nextModel,
                          nextEcoId,
                          aFirm,
                          aCountry,
                          aRegion,
                          aCity
                        )
                      );
                    }}
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="ecosystem">
                      Ekosistem altında ayrı şirket
                    </option>
                    <option value="independent">Bağımsız şirket</option>
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Kurulumu yapan
                  <input
                    type="text"
                    maxLength={250}
                    value={setupBy}
                    onChange={(e) => setSetupBy(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Sahip / yönetim yetkilisi
                  <input
                    type="text"
                    maxLength={250}
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Ticari model
                  <select
                    value={businessModel}
                    onChange={(e) => setBusinessModel(e.target.value)}
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="Franchise">Franchise</option>
                    <option value="Özel ekosistem kurulumu">
                      Özel ekosistem kurulumu
                    </option>
                    <option value="Bağımsız şirket kurulumu">
                      Bağımsız şirket kurulumu
                    </option>
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Bağlı ekosistem
                  <select
                    value={aEco}
                    disabled={aModel === 'independent'}
                    onChange={(e) => {
                      const nextEcoId = e.target.value;
                      setAEco(nextEcoId);
                      const ecoItem = findEco(db, nextEcoId);
                      const nextCat =
                        ecoItem?.categories[0] || categories[0] || '';
                      setACategory(nextCat);
                      setAGroups([]);
                      setAParent('');
                      updateSuggestedOsFields(
                        buildSuggestedAreaName(
                          aModel,
                          nextEcoId,
                          aFirm,
                          aCountry,
                          aRegion,
                          aCity
                        )
                      );
                    }}
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="">Bağımsız şirket — ekosistem yok</option>
                    {active(db.ecosystems).map((ecoItem) => (
                      <option key={ecoItem.id} value={ecoItem.id}>
                        {ecoName(ecoItem)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Teknik kategori
                  <select
                    value={aCategory}
                    onChange={(e) => {
                      setACategory(e.target.value);
                      setAGroups([]);
                    }}
                    className={`${cls.select} mt-1.5`}
                  >
                    {(selectedAreaEco?.categories || categories).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Gerçek işletmeci
                  <select
                    value={aFirm}
                    onChange={(e) => {
                      const nextFirm = e.target.value;
                      setAFirm(nextFirm);
                      if (aModel === 'independent') {
                        updateSuggestedOsFields(
                          buildSuggestedAreaName(
                            aModel,
                            aEco,
                            nextFirm,
                            aCountry,
                            aRegion,
                            aCity
                          )
                        );
                      }
                    }}
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="">Henüz atanmadı</option>
                    {active(db.firms).map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Firma alanı Digital ID
                  <input
                    type="text"
                    maxLength={250}
                    value={aDigital}
                    onChange={(e) => setADigital(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Coğrafi alan türü
                  <select
                    value={aTerritory}
                    onChange={(e) => setATerritory(e.target.value)}
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="Ülke">Ülke</option>
                    <option value="Bölge">Bölge</option>
                    <option value="Şehir">Şehir</option>
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Ülke *
                  <input
                    type="text"
                    required
                    maxLength={250}
                    value={aCountry}
                    onChange={(e) => {
                      const val = e.target.value;
                      setACountry(val);
                      if (aModel !== 'independent') {
                        updateSuggestedOsFields(
                          buildSuggestedAreaName(
                            aModel,
                            aEco,
                            aFirm,
                            val,
                            aRegion,
                            aCity
                          )
                        );
                      }
                    }}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Bölge
                  <input
                    type="text"
                    maxLength={250}
                    value={aRegion}
                    onChange={(e) => {
                      const val = e.target.value;
                      setARegion(val);
                      if (aModel !== 'independent') {
                        updateSuggestedOsFields(
                          buildSuggestedAreaName(
                            aModel,
                            aEco,
                            aFirm,
                            aCountry,
                            val,
                            aCity
                          )
                        );
                      }
                    }}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Şehir
                  <input
                    type="text"
                    maxLength={250}
                    value={aCity}
                    onChange={(e) => {
                      const val = e.target.value;
                      setACity(val);
                      if (aModel !== 'independent') {
                        updateSuggestedOsFields(
                          buildSuggestedAreaName(
                            aModel,
                            aEco,
                            aFirm,
                            aCountry,
                            aRegion,
                            val
                          )
                        );
                      }
                    }}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Bağlı üst franchise
                  <select
                    value={aParent}
                    disabled={aModel === 'independent'}
                    onChange={(e) => setAParent(e.target.value)}
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="">Doğrudan ARGENTO</option>
                    {active(db.areas)
                      .filter((a) => a.id !== id && a.ecosystemId === aEco)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {areaName(db, a)}
                        </option>
                      ))}
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Münhasırlık
                  <select
                    value={aExclusive}
                    onChange={(e) => setAExclusive(e.target.value)}
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="Belirlenmedi">Belirlenmedi</option>
                    <option value="Münhasır">Münhasır</option>
                    <option value="Münhasır olmayan">Münhasır olmayan</option>
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Alt franchise verme yetkisi
                  <select
                    value={aSub}
                    onChange={(e) => setASub(e.target.value)}
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="Yok">Yok</option>
                    <option value="Var">Var</option>
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Atama durumu
                  <select
                    value={aAssign}
                    onChange={(e) =>
                      setAAssign(e.target.value as AssignmentStatus)
                    }
                    className={`${cls.select} mt-1.5`}
                  >
                    {ASSIGN.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Operasyon durumu
                  <select
                    value={aOperation}
                    onChange={(e) =>
                      setAOperation(e.target.value as OperationStatus)
                    }
                    className={`${cls.select} mt-1.5`}
                  >
                    {OPS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Sözleşme referansı
                  <input
                    type="text"
                    maxLength={250}
                    value={aContract}
                    onChange={(e) => setAContract(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Başlangıç tarihi
                  <input
                    type="date"
                    value={aStart}
                    onChange={(e) => setAStart(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Bitiş tarihi
                  <input
                    type="date"
                    value={aEnd}
                    onChange={(e) => setAEnd(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Yenileme tarihi
                  <input
                    type="date"
                    value={aRenewal}
                    onChange={(e) => setARenewal(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <fieldset className="md:col-span-2 border border-[#e0e5ec] rounded-[8px] bg-[#fafbfd] p-3.5">
                  <legend className="px-1 text-[12px] text-[#657084]">
                    Faaliyet kapsamı — en az birini seçin
                  </legend>
                  <div className="flex flex-wrap gap-x-4 gap-y-2">
                    {USES.map((u) => (
                      <label
                        key={u}
                        className="inline-flex items-center gap-2 text-[13px] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={aUses.includes(u)}
                          onChange={() => toggleCheck(aUses, setAUses, u)}
                          className="accent-[#10245f]"
                        />
                        <span>{u}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                {aUses.includes('Services') && (
                  <fieldset className="md:col-span-2 border border-[#e0e5ec] rounded-[8px] bg-[#fafbfd] p-3.5">
                    <legend className="px-1 text-[12px] text-[#657084]">
                      Hizmet alt alanları
                    </legend>
                    <div className="flex flex-wrap gap-x-4 gap-y-2">
                      {SERVICES.map((srv) => (
                        <label
                          key={srv}
                          className="inline-flex items-center gap-2 text-[13px] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={aServices.includes(srv)}
                            onChange={() =>
                              toggleCheck(aServices, setAServices, srv)
                            }
                            className="accent-[#10245f]"
                          />
                          <span>{srv}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}

                <fieldset className="md:col-span-2 border border-[#e0e5ec] rounded-[8px] bg-[#fafbfd] p-3.5">
                  <legend className="px-1 text-[12px] text-[#657084]">
                    Teknik alt gruplar
                  </legend>
                  <div className="flex flex-wrap gap-x-4 gap-y-2">
                    {((db?.groups && db.groups[aCategory]) || []).map((grp) => (
                      <label
                        key={grp}
                        className="inline-flex items-center gap-2 text-[13px] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={aGroups.includes(grp)}
                          onChange={() => toggleCheck(aGroups, setAGroups, grp)}
                          className="accent-[#10245f]"
                        />
                        <span>{grp}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                {selectedAreaEco?.kind === 'category' && (
                  <>
                    <label className="block text-[13px] font-medium text-[#182033]">
                      Kapsanan markalar — virgülle ayırın; boşsa kategori geneli
                      <input
                        type="text"
                        maxLength={250}
                        value={aIncluded}
                        onChange={(e) => setAIncluded(e.target.value)}
                        className={`${cls.input} mt-1.5`}
                      />
                    </label>
                    <label className="block text-[13px] font-medium text-[#182033]">
                      Hariç markalar — virgülle ayırın
                      <input
                        type="text"
                        maxLength={250}
                        value={aExcluded}
                        onChange={(e) => setAExcluded(e.target.value)}
                        className={`${cls.input} mt-1.5`}
                      />
                    </label>
                  </>
                )}

                <label className="md:col-span-2 block text-[13px] font-medium text-[#182033]">
                  Notlar
                  <textarea
                    rows={3}
                    maxLength={4000}
                    value={aNotes}
                    onChange={(e) => setANotes(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>
              </div>

              {renderOSFieldset('a')}
            </div>
          )}

          {kind === 'account' && (
            <div className="space-y-4">
              <NoticeBox>
                Yalnız OS’den alınmış gerçek hesabı ekleyin. Burada düzenlenen hesap,
                MarineWorld.City OS — kayıt, setup ve devir bölümüyle tam senkronize
                kaydedilir ve devir işlemleri yürütülür.
              </NoticeBox>

              <div className="border border-[#e0e5ec] rounded-[8px] bg-[#fafbfd] p-3.5 space-y-3">
                <span className="text-[12.5px] font-bold text-[#10245f] block">
                  1. Hesap ve Giriş Bilgileri
                </span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <label className="block text-[13px] font-medium text-[#182033]">
                    Hesap türü
                    <input
                      type="text"
                      list="account-type-suggestions"
                      disabled={accountLocked}
                      value={cType}
                      onChange={(e) => setCType(e.target.value)}
                      placeholder="Örn: ecosystem, company, Şirket, Ekosistem..."
                      className={`${cls.input} mt-1.5`}
                    />
                    <datalist id="account-type-suggestions">
                      <option value="ecosystem">Ekosistem</option>
                      <option value="company">Şirket</option>
                      <option value="Ekosistem" />
                      <option value="Şirket" />
                    </datalist>
                  </label>

                  <label className="block text-[13px] font-medium text-[#182033]">
                    Giriş e-postası *
                    <input
                      type="email"
                      required
                      readOnly={accountLocked}
                      maxLength={250}
                      value={cEmail}
                      onChange={(e) => setCEmail(e.target.value)}
                      className={`${cls.input} mt-1.5`}
                    />
                  </label>

                  <label className="block text-[13px] font-medium text-[#182033]">
                    Güvenli kasa referansı / Şifre
                    <input
                      type="text"
                      maxLength={250}
                      value={cVault}
                      onChange={(e) => setCVault(e.target.value)}
                      className={`${cls.input} mt-1.5`}
                    />
                  </label>

                  <label className="block text-[13px] font-medium text-[#182033]">
                    6 haneli rezerve kodu
                    <input
                      type="password"
                      maxLength={6}
                      value={cReserve}
                      onChange={(e) => setCReserve(e.target.value)}
                      className={`${cls.input} mt-1.5`}
                    />
                  </label>

                  <label className="block text-[13px] font-medium text-[#182033]">
                    Hesap Durumu
                    <select
                      value={cStatus}
                      onChange={(e) => {
                        const st = e.target.value as AccountStatus;
                        setCStatus(st);
                        if (st === 'Devredildi' && !cTransfer) {
                          setCTransfer(now().slice(0, 10));
                        }
                      }}
                      className={`${cls.select} mt-1.5`}
                    >
                      {ACCOUNT_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-[13px] font-medium text-[#182033]">
                    Bağlı / Tahsis edilen yapı (Opsiyonel)
                    <select
                      value={cTarget}
                      disabled={accountLocked}
                      onChange={(e) => setCTarget(e.target.value)}
                      className={`${cls.select} mt-1.5`}
                    >
                      <option value="">Otomatik Şirket / Alan Oluştur</option>
                      {targetOptions(db)
                        .filter(([k]) => {
                          const isEco =
                            cType?.toLowerCase().includes('eco') ||
                            cType?.toLowerCase().includes('eko');
                          const isComp =
                            cType?.toLowerCase().includes('comp') ||
                            cType?.toLowerCase().includes('şirket') ||
                            cType?.toLowerCase().includes('sirket');
                          if (isEco && !isComp) return k.startsWith('eco:');
                          if (isComp && !isEco) return k.startsWith('area:');
                          return true;
                        })
                        .map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
              </div>

              <div className="border border-[#e0e5ec] rounded-[8px] bg-[#fafbfd] p-3.5 space-y-3">
                <span className="text-[12.5px] font-bold text-[#10245f] block">
                  2. MarineWorld.City OS — Şirket, Setup ve Devir Bilgileri
                </span>
                <p className="text-[12px] text-[#657084] m-0">
                  Bu alandaki bilgiler OS Kurulum &amp; Devir tablosunda ve canlı sistemde görüntülenecektir.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <label className="block text-[13px] font-medium text-[#182033]">
                    Şirket / OS Adı *
                    <input
                      type="text"
                      maxLength={250}
                      placeholder="Örn: Sirena Yachts, Sanlorenzo..."
                      value={cCompanyName}
                      onChange={(e) => {
                        const nextName = e.target.value;
                        setCCompanyName(nextName);
                        if (!cSlug || cSlug === slugify(cCompanyName)) {
                          const nextSlug = slugify(nextName);
                          setCSlug(nextSlug);
                          setCTwinUrl(`https://marineworld.city/${nextSlug}`);
                          setCClaimUrl(`https://marineworld.city/${nextSlug}/claim`);
                        }
                      }}
                      className={`${cls.input} mt-1.5`}
                    />
                  </label>

                  <label className="block text-[13px] font-medium text-[#182033]">
                    URL Slug
                    <input
                      type="text"
                      maxLength={250}
                      placeholder="Örn: sirena-yachts"
                      value={cSlug}
                      onChange={(e) => {
                        const s = e.target.value;
                        setCSlug(s);
                        if (s) {
                          setCTwinUrl(`https://marineworld.city/${s}`);
                          setCClaimUrl(`https://marineworld.city/${s}/claim`);
                        }
                      }}
                      className={`${cls.input} mt-1.5`}
                    />
                  </label>

                  <label className="block text-[13px] font-medium text-[#182033]">
                    Resmi Yasal Ad / Ticari Ünvan
                    <input
                      type="text"
                      maxLength={250}
                      placeholder="Örn: Sirena Marine Denizcilik A.Ş."
                      value={cLegalName}
                      onChange={(e) => setCLegalName(e.target.value)}
                      className={`${cls.input} mt-1.5`}
                    />
                  </label>

                  <label className="block text-[13px] font-medium text-[#182033]">
                    Sektör / Şehir
                    <input
                      type="text"
                      maxLength={250}
                      placeholder="Örn: YACHTSALES.CITY / İstanbul"
                      value={cSector}
                      onChange={(e) => setCSector(e.target.value)}
                      className={`${cls.input} mt-1.5`}
                    />
                  </label>

                  <label className="block text-[13px] font-medium text-[#182033]">
                    Koleksiyon
                    <input
                      type="text"
                      maxLength={250}
                      placeholder="Örn: Argento Marine | Rezerv Company"
                      value={cCollection}
                      onChange={(e) => setCCollection(e.target.value)}
                      className={`${cls.input} mt-1.5`}
                    />
                  </label>

                  <label className="block text-[13px] font-medium text-[#182033]">
                    Devralan (Sahiplenen) E-posta
                    <input
                      type="email"
                      maxLength={250}
                      placeholder="musteri@firma.com"
                      value={cClaim}
                      onChange={(e) => setCClaim(e.target.value)}
                      className={`${cls.input} mt-1.5`}
                    />
                  </label>

                  <label className="block text-[13px] font-medium text-[#182033]">
                    Devir Tarihi
                    <input
                      type="date"
                      value={cTransfer}
                      onChange={(e) => setCTransfer(e.target.value)}
                      className={`${cls.input} mt-1.5`}
                    />
                  </label>

                  <label className="block text-[13px] font-medium text-[#182033]">
                    Business Twin Linki
                    <input
                      type="url"
                      maxLength={300}
                      placeholder="https://marineworld.city/..."
                      value={cTwinUrl}
                      onChange={(e) => setCTwinUrl(e.target.value)}
                      className={`${cls.input} mt-1.5`}
                    />
                  </label>

                  <label className="block text-[13px] font-medium text-[#182033]">
                    Claim (Sahiplenme) Linki
                    <input
                      type="url"
                      maxLength={300}
                      placeholder="https://marineworld.city/.../claim"
                      value={cClaimUrl}
                      onChange={(e) => setCClaimUrl(e.target.value)}
                      className={`${cls.input} mt-1.5`}
                    />
                  </label>

                  <label className="block text-[13px] font-medium text-[#182033]">
                    Studio Giriş Linki
                    <input
                      type="url"
                      maxLength={300}
                      placeholder="https://marineworld.city/login"
                      value={cStudioUrl}
                      onChange={(e) => setCStudioUrl(e.target.value)}
                      className={`${cls.input} mt-1.5`}
                    />
                  </label>

                  <label className="md:col-span-2 block text-[13px] font-medium text-[#182033]">
                    Notlar &amp; Açıklama
                    <textarea
                      rows={2}
                      value={cNotes}
                      onChange={(e) => setCNotes(e.target.value)}
                      placeholder="Hesap ve OS setup notları..."
                      className={`${cls.input} mt-1.5`}
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {kind === 'bulk' && (
            <div className="space-y-3.5">
              <div className="bg-[#f0f9ff] border border-[#bae6fd] rounded-lg p-3 text-[13px] text-[#0369a1]">
                <strong>MarineWorld Admin Setup & Toplu Hesap Aktarımı:</strong>
                <p className="mt-1 text-[12px] text-[#0c4a6e] m-0">
                  Admin panelinden indirilen Setup CSV / Excel dosyalarını (<code>setup.*@marineworld.city</code> e-postaları, 6 haneli rezerve kodları, Şirket adları, Sektör/Şehir bilgileri) doğrudan yükleyebilir veya yapıştırabilirsiniz.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={exportStockTemplate}
                  className={cls.btnSm}
                >
                  Boş şablonu indir
                </button>
                <label className={`${cls.btnSm} cursor-pointer bg-blue-50 text-blue-700 hover:bg-blue-100 font-medium`}>
                  <span>Admin Setup Excel / CSV Seç (.xlsx, .csv)</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv,.tsv,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 20 * 1024 * 1024) {
                        setErrorMsg('Dosya 20 MB sınırını aşıyor.');
                        return;
                      }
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
                              // Use TSV (\t) so commas inside cells never break columns
                              const csv = XLSX.utils.sheet_to_csv(ws, { FS: '\t' });
                              if (csv.trim()) chunks.push(csv.trim());
                            }
                          });
                          txt = chunks.join('\n');
                        } else {
                          txt = await file.text();
                        }
                        setBulkText(txt);
                        setBulkFileName(file.name);
                        handleBulkPreview(txt, autoCreateDealers);
                      } catch (err) {
                        setErrorMsg('Dosya okuma hatası: ' + (err instanceof Error ? err.message : String(err)));
                      }
                    }}
                  />
                </label>
              </div>

              <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-gray-200 bg-gray-50/70 hover:bg-gray-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoCreateDealers}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setAutoCreateDealers(checked);
                    if (bulkText.trim()) {
                      handleBulkPreview(bulkText, checked);
                    }
                  }}
                  className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                />
                <span className="text-[13px] text-gray-800 select-none">
                  <strong>Otomatik Bayi / İşletmeci ve Saha Alanı Oluştur:</strong> CSV'deki her şirket için sistemde otomatik bayi kartı ve franchise saha alanı açılarak stok hesabıyla eşleştirilsin.
                </span>
              </label>

              <label className="block text-[13px] font-medium text-[#182033]">
                Tablo verisi (CSV / TSV veya Yapıştırılan Metin)
                <textarea
                  rows={7}
                  placeholder={
                    'Company Name\tLogin Email\tReservation Code\tSector City\tStatus\tNotes\n' +
                    'Marmara Marine\tsetup.marmara-marine@marineworld.city\tB7X9K2\tIstanbul\tPending\tSaha Bayisi'
                  }
                  value={bulkText}
                  onChange={(e) => {
                    setBulkText(e.target.value);
                    setBulkPreviewResult(null);
                  }}
                  className={`${cls.input} mt-1.5 font-mono text-[12px] leading-relaxed`}
                />
              </label>

              <div>
                <button
                  type="button"
                  onClick={() => handleBulkPreview(bulkText, autoCreateDealers)}
                  className={cls.btn}
                >
                  Önizle ve Doğrula
                </button>
              </div>

              <NoticeBox>
                {!bulkPreviewResult ? (
                  'Önce veriyi önizleyin. Mevcut e-postalar stokta güncellenir; şifre metinleri güvenli kasa referansı olarak saklanır.'
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-[13px]">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                        {bulkPreviewResult.added.length} yeni hesap
                      </span>
                      {bulkPreviewResult.updated && bulkPreviewResult.updated.length > 0 && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-semibold">
                          {bulkPreviewResult.updated.length} güncellenecek hesap
                        </span>
                      )}
                      {bulkPreviewResult.duplicates.length > 0 && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium">
                          {bulkPreviewResult.duplicates.length} mükerrer
                        </span>
                      )}
                      {bulkPreviewResult.bad.length > 0 && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-medium">
                          {bulkPreviewResult.bad.length} uyarı
                        </span>
                      )}
                    </div>

                    {bulkPreviewResult.autoFirms && bulkPreviewResult.autoFirms.length > 0 && (
                      <div className="p-2 rounded bg-blue-50 text-blue-900 text-[12.5px] border border-blue-200">
                        ⚡ <strong>{bulkPreviewResult.autoFirms.length} adet Bayi/İşletmeci</strong> ve{' '}
                        <strong>{bulkPreviewResult.autoAreas?.length || 0} adet Franchise Saha Alanı</strong> otomatik açılacak ve hesaplara bağlanacak.
                      </div>
                    )}

                    {bulkPreviewResult.passwordColumns && (
                      <div className="text-[#865d15] text-[12px]">
                        ℹ️ Şifre sütunları bulundu; gizlilik gereği kasa referansı olarak kaydedilecek.
                      </div>
                    )}

                    {bulkPreviewResult.added.length > 0 && (
                      <div className="text-[12px] text-gray-700 bg-white p-2 rounded border border-gray-100 space-y-1 max-h-36 overflow-y-auto">
                        <div className="text-[11px] font-bold text-emerald-700 uppercase">Yeni Eklenecekler:</div>
                        {bulkPreviewResult.added.slice(0, 10).map((a) => (
                          <div key={a.email} className="flex items-center justify-between font-mono">
                            <span>{a.email} ({a.target || (a.type === 'ecosystem' ? 'Ekosistem' : 'Şirket')})</span>
                            <span className="text-gray-500 font-bold">{a.reserveCode || '-'}</span>
                          </div>
                        ))}
                        {bulkPreviewResult.added.length > 10 && (
                          <div className="text-gray-400 italic text-center pt-1">
                            ...ve {bulkPreviewResult.added.length - 10} yeni hesap daha
                          </div>
                        )}
                      </div>
                    )}

                    {bulkPreviewResult.updated && bulkPreviewResult.updated.length > 0 && (
                      <div className="text-[12px] text-gray-700 bg-white p-2 rounded border border-gray-100 space-y-1 max-h-36 overflow-y-auto">
                        <div className="text-[11px] font-bold text-blue-700 uppercase">Güncellenecek Mevcut Hesaplar:</div>
                        {bulkPreviewResult.updated.slice(0, 10).map((a) => (
                          <div key={a.email} className="flex items-center justify-between font-mono">
                            <span>{a.email} ({a.target}) [{a.status}]</span>
                            <span className="text-blue-600 font-bold">{a.reserveCode || '-'}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {bulkPreviewResult.bad.length > 0 && (
                      <div className="text-[#a32c2c] text-[12px] bg-red-50 p-2 rounded border border-red-200">
                        <strong>Uyarılar:</strong>
                        {bulkPreviewResult.bad.slice(0, 5).map((err, i) => (
                          <div key={i}>{err}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </NoticeBox>
            </div>
          )}

          {kind === 'price' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <label className="block text-[13px] font-medium text-[#182033]">
                  Paket / fiyat kuralı adı *
                  <input
                    type="text"
                    required
                    maxLength={250}
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Kayıt türü
                  <select
                    value={pType}
                    onChange={(e) =>
                      setPType(
                        e.target.value as 'ecosystem' | 'company' | 'franchise'
                      )
                    }
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="ecosystem">Ekosistem</option>
                    <option value="company">Şirket</option>
                    <option value="franchise">Franchise</option>
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Para birimi
                  <select
                    value={pCurrency}
                    onChange={(e) =>
                      setPCurrency(e.target.value as CurrencyCode)
                    }
                    className={`${cls.select} mt-1.5`}
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Dönem
                  <select
                    value={pPeriod}
                    onChange={(e) => setPPeriod(e.target.value)}
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="Tek seferlik">Tek seferlik</option>
                    <option value="Aylık">Aylık</option>
                    <option value="Yıllık">Yıllık</option>
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  OS liste fiyatı — vergi hariç *
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={pList}
                    onChange={(e) => setPList(e.target.value)}
                    className={`${cls.input} mt-1.5 tabular-nums`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  OS’nin firmaya uyguladığı iskonto %
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={pDiscount}
                    onChange={(e) => setPDiscount(e.target.value)}
                    className={`${cls.input} mt-1.5 tabular-nums`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  ARGENTO operatör payı yöntemi
                  <select
                    value={pShare}
                    disabled
                    onChange={(e) =>
                      setPShare(e.target.value as 'fixed' | 'percent')
                    }
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="fixed">Sabit tutar</option>
                    <option value="percent">
                      İskontolu net bedelin yüzdesi
                    </option>
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  ARGENTO operatör payı %
                  <input
                    type="number"
                    readOnly
                    value={pOs}
                    className={`${cls.input} mt-1.5 bg-[#f8fafc] tabular-nums`}
                  />
                </label>
              </div>

              <p className="text-[13px] text-[#657084] m-0">
                ARGENTO operatör payı, OS’nin firmaya uyguladığı iskonto sonrası
                vergi hariç net bedelin %30’udur. İskonto değişse de %30 oranı
                korunur. OS müşteriden toplam bedeli alır; operatör payını
                ARGENTO’ya aktarır. Vergi pay hesabına dahil edilmez.
              </p>
            </div>
          )}

          {kind === 'sale' && (
            <div className="space-y-4">
              <NoticeBox>
                Müşteriden tahsilatı MarineWorld.City | OS yapar. ARGENTO payı,
                OS’nin firmaya uyguladığı iskonto sonrası vergi hariç net
                bedelin %30’udur. Bu form tahsilat veya fatura oluşturmaz.
              </NoticeBox>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <label className="block text-[13px] font-medium text-[#182033]">
                  Bağlı ekosistem / şirket *
                  <select
                    value={sTarget}
                    required
                    onChange={(e) => setSTarget(e.target.value)}
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="">Seçin</option>
                    {targetOptions(db).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Fiyat kuralı — isteğe bağlı
                  <select
                    value={sPrice}
                    onChange={(e) => {
                      const pid = e.target.value;
                      setSPrice(pid);
                      const rule = db.prices.find((p) => p.id === pid);
                      if (rule) {
                        setSCurrency(rule.currency);
                        setSPeriod(rule.period);
                        setSList(String(rule.listPrice));
                        setSDiscount(String(rule.discount));
                        setSShare('percent');
                        setSOs('30');
                      }
                    }}
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="">Elle gir</option>
                    {db.prices
                      .filter((p) => !p.archived)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  OS sipariş / fatura referansı *
                  <input
                    type="text"
                    required
                    maxLength={250}
                    value={sNumber}
                    onChange={(e) => setSNumber(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  OS müşterisi / ödeyen *
                  <input
                    type="text"
                    required
                    maxLength={250}
                    value={sCustomer}
                    onChange={(e) => setSCustomer(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  OS bedel türü
                  <select
                    value={sType}
                    onChange={(e) => setSType(e.target.value)}
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="OS kurulum bedeli">OS kurulum bedeli</option>
                    <option value="OS aboneliği">OS aboneliği</option>
                    <option value="Franchise bedeli">Franchise bedeli</option>
                    <option value="Özel ekosistem kurulumu">
                      Özel ekosistem kurulumu
                    </option>
                    <option value="Diğer">Diğer</option>
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Dönem
                  <select
                    value={sPeriod}
                    onChange={(e) => setSPeriod(e.target.value)}
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="Tek seferlik">Tek seferlik</option>
                    <option value="Aylık">Aylık</option>
                    <option value="Yıllık">Yıllık</option>
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  OS işlem tarihi *
                  <input
                    type="date"
                    required
                    value={sDate}
                    onChange={(e) => setSDate(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Para birimi
                  <select
                    value={sCurrency}
                    onChange={(e) =>
                      setSCurrency(e.target.value as CurrencyCode)
                    }
                    className={`${cls.select} mt-1.5`}
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  OS liste bedeli — vergi hariç *
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={sList}
                    onChange={(e) => setSList(e.target.value)}
                    className={`${cls.input} mt-1.5 tabular-nums`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  OS’nin firmaya uyguladığı iskonto %
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={sDiscount}
                    onChange={(e) => setSDiscount(e.target.value)}
                    className={`${cls.input} mt-1.5 tabular-nums`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Vergi oranı %
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={sTax}
                    onChange={(e) => setSTax(e.target.value)}
                    className={`${cls.input} mt-1.5 tabular-nums`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  ARGENTO operatör payı yöntemi
                  <select
                    value={sShare}
                    disabled
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="fixed">Sabit tutar</option>
                    <option value="percent">
                      İskontolu net bedelin yüzdesi
                    </option>
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  ARGENTO operatör payı %
                  <input
                    type="number"
                    readOnly
                    value={sOs}
                    className={`${cls.input} mt-1.5 bg-[#f8fafc] tabular-nums`}
                  />
                </label>

                <label className="md:col-span-2 block text-[13px] font-medium text-[#182033]">
                  Not
                  <textarea
                    rows={2}
                    value={sNotes}
                    onChange={(e) => setSNotes(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>
              </div>

              <NoticeBox className="tabular-nums">{salePreviewText}</NoticeBox>
            </div>
          )}

          {kind === 'receipt' && receiptSale && (
            <div className="space-y-4">
              <NoticeBox className="tabular-nums">
                <strong>{receiptSale.number}</strong> ·{' '}
                {targetLabel(db, receiptSale.target)}
                <br />
                Toplam bedel:{' '}
                {money(amounts(receiptSale).total, receiptSale.currency)} · OS
                net tahsilatı:{' '}
                {money(paid(db, receiptSale).net, receiptSale.currency)}
                <br />
                Bu işlem yalnız takip kaydıdır; ödeme veya transfer
                gerçekleştirmez.
              </NoticeBox>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <label className="block text-[13px] font-medium text-[#182033]">
                  İşlem türü
                  <select
                    value={rKind}
                    onChange={(e) =>
                      setRKind(e.target.value as ReceiptRecord['kind'])
                    }
                    className={`${cls.select} mt-1.5`}
                  >
                    <option value="Müşteri ödemesi">Müşteri ödemesi</option>
                    <option value="Müşteri iadesi">Müşteri iadesi</option>
                    <option value="ARGENTO pay aktarımı">
                      ARGENTO pay aktarımı
                    </option>
                  </select>
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Tahsilat / aktarım kaynağı
                  <input
                    type="text"
                    readOnly
                    value={
                      rKind === 'ARGENTO pay aktarımı'
                        ? 'MarineWorld.City OS → ARGENTO'
                        : 'MarineWorld.City OS'
                    }
                    className={`${cls.input} mt-1.5 bg-[#f8fafc]`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Gerçekleşen tutar — {receiptSale.currency} *
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={rAmount}
                    onChange={(e) => setRAmount(e.target.value)}
                    className={`${cls.input} mt-1.5 tabular-nums`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Ödeme / banka işlem referansı *
                  <input
                    type="text"
                    required
                    maxLength={250}
                    value={rReference}
                    onChange={(e) => setRReference(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <label className="block text-[13px] font-medium text-[#182033]">
                  Gerçekleşme tarihi *
                  <input
                    type="date"
                    required
                    value={rDate}
                    onChange={(e) => setRDate(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>

                <label className="md:col-span-2 block text-[13px] font-medium text-[#182033]">
                  Not
                  <textarea
                    rows={2}
                    value={rNotes}
                    onChange={(e) => setRNotes(e.target.value)}
                    className={`${cls.input} mt-1.5`}
                  />
                </label>
              </div>

              <p className="text-[13px] text-[#657084] m-0">
                Müşteri ödemesini ve iadesini OS gerçekleştirir. Yalnız OS’den
                ARGENTO’ya aktarılan pay, ARGENTO’ya gelen tutardır. Bu aktarım
                OS müşteri tahsilatına ikinci kez eklenmez.
              </p>
            </div>
          )}

          {errorMsg && (
            <NoticeBox variant="warning" className="mt-4">
              {errorMsg}
            </NoticeBox>
          )}

          <div className="flex justify-end gap-2.5 mt-6 pt-4 border-t border-[#e0e5ec]">
            <button type="button" onClick={onClose} className={cls.btn}>
              Vazgeç
            </button>
            <button type="submit" className={cls.btnPrimary}>
              Kaydet
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
