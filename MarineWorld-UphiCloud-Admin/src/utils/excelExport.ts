import type { ReservedCompany, ReservedCompanyCollection } from "../types";

export interface ExcelColumnSpec {
  header: string;
  width?: number;
  highlight?: boolean;
}

export interface ExcelSheetInput {
  name: string;
  columns: ExcelColumnSpec[];
  rows: Array<Array<string | number | boolean | null | undefined>>;
}

/**
 * Standard RFC-4180 CSV export with UTF-8 BOM.
 * Opens automatically formatted across Excel, Numbers, and Google Sheets without encoding issues.
 */
export function downloadCsvFile(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
  filename: string
): void {
  const escapeCell = (val: unknown): string => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const headerLine = headers.map(escapeCell).join(",");
  const dataLines = rows.map((r) => r.map(escapeCell).join(",")).join("\r\n");
  // \uFEFF: UTF-8 Byte Order Mark (BOM) ensures spreadsheet apps parse UTF-8 seamlessly
  const csvContent = "\uFEFF" + headerLine + (dataLines.length > 0 ? "\r\n" + dataLines : "");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const cleanFilename = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = cleanFilename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

/**
 * All CSV headers strictly in English
 */
const RESERVED_COMPANY_HEADERS: string[] = [
  "#",
  "Company Name",
  "Legal Name",
  "Collection",
  "Sector City",
  "Reservation Code",
  "Login Email",
  "Login Password",
  "Status",
  "Claimed By Email",
  "Company URL",
  "Claim URL",
  "Studio Login URL",
  "Notes",
  "Created At",
];

function formatDateEN(iso?: string): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
  } catch {
    return iso;
  }
}

function mapCompanyToCsvRow(
  company: ReservedCompany,
  index: number,
  collectionLabel: string
): Array<string | number> {
  const isClaimed = company.reservationStatus === "CLAIMED" || !company.isReserved;
  const statusStr = isClaimed ? "CLAIMED" : "RESERVED";
  const slug = company.slug || company.id || "";
  const origin = "https://marineworld.city";
  const companyUrl = company.businessTwinUrl || (slug ? `${origin}/${slug}` : "");
  const claimUrl = company.claimUrl || (slug ? `${origin}/${slug}/claim` : "");
  const studioUrl = company.workspaceUrl || `${origin}/login`;

  return [
    index + 1,
    company.displayName || "",
    company.legalName || company.displayName || "",
    collectionLabel || "Unassigned",
    company.sectorCityName || company.sectorCityId || "",
    company.reservationCode || "",
    company.setupEmail || "",
    company.setupPassword || (company as any).plainPasswordDraft || "",
    statusStr,
    company.claimedByEmail || "",
    companyUrl,
    claimUrl,
    studioUrl,
    company.notes || "",
    formatDateEN(company.createdAt),
  ];
}

function slugifyFilePart(str: string): string {
  return (str || "collection")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i")
    .replace(/İ/g, "I")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Downloads a single collection's companies as a clean CSV list.
 */
export function exportCollectionToCSV(
  collection: ReservedCompanyCollection,
  allCompanies: ReservedCompany[]
): void {
  const companyMap = new Map<string, ReservedCompany>();
  allCompanies.forEach((c) => {
    companyMap.set(c.id, c);
    if (c.slug) companyMap.set(c.slug, c);
  });

  const matchedCompanies: ReservedCompany[] = [];
  const seen = new Set<string>();
  (collection.companyIds || []).forEach((cid) => {
    const found = companyMap.get(cid);
    if (found && !seen.has(found.id)) {
      seen.add(found.id);
      matchedCompanies.push(found);
    }
  });

  const collectionLabel = collection.collectionCode
    ? `${collection.name} [${collection.collectionCode}]`
    : collection.name;

  const rows = matchedCompanies.map((comp, idx) =>
    mapCompanyToCsvRow(comp, idx, collectionLabel)
  );

  const dateStamp = new Date().toISOString().slice(0, 10);
  const filePart = slugifyFilePart(collection.name);
  const codePart = collection.collectionCode ? `_${collection.collectionCode}` : "";

  downloadCsvFile(
    RESERVED_COMPANY_HEADERS,
    rows,
    `MarineWorld_Collection_${filePart}${codePart}_${dateStamp}.csv`
  );
}

// Backward-compatible alias
export const exportCollectionToExcel = exportCollectionToCSV;

/**
 * Downloads all companies as a complete, flat, sequential CSV list
 * with their respective collections clearly displayed.
 */
export function exportAllCollectionsToCSV(
  collections: ReservedCompanyCollection[],
  allCompanies: ReservedCompany[]
): void {
  const companyToCollectionsMap = new Map<string, string[]>();
  collections.forEach((col) => {
    (col.companyIds || []).forEach((cid) => {
      const prev = companyToCollectionsMap.get(cid) || [];
      if (!prev.includes(col.name)) {
        prev.push(col.name);
      }
      companyToCollectionsMap.set(cid, prev);
    });
  });

  const masterRows: Array<Array<string | number>> = allCompanies.map((comp, idx) => {
    const colNames =
      companyToCollectionsMap.get(comp.id) ||
      (comp.slug ? companyToCollectionsMap.get(comp.slug) : undefined) ||
      [];
    const collectionLabel = colNames.length > 0 ? colNames.join("; ") : "Unassigned";
    return mapCompanyToCsvRow(comp, idx, collectionLabel);
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  downloadCsvFile(
    RESERVED_COMPANY_HEADERS,
    masterRows,
    `MarineWorld_All_Reserved_Companies_${dateStamp}.csv`
  );
}

// Backward-compatible alias
export const exportAllCollectionsToExcel = exportAllCollectionsToCSV;

/**
 * Downloads the Reserved Companies page list as a clean, sequential CSV list.
 */
export function exportReservedCompaniesListToCSV(
  companies: ReservedCompany[],
  collections: ReservedCompanyCollection[],
  filenamePrefix: string = "MarineWorld_Reserved_Companies"
): void {
  const companyToCollectionsMap = new Map<string, string[]>();
  collections.forEach((col) => {
    (col.companyIds || []).forEach((cid) => {
      const prev = companyToCollectionsMap.get(cid) || [];
      if (!prev.includes(col.name)) {
        prev.push(col.name);
      }
      companyToCollectionsMap.set(cid, prev);
    });
  });

  const rows = companies.map((comp, idx) => {
    const colNames =
      companyToCollectionsMap.get(comp.id) ||
      (comp.slug ? companyToCollectionsMap.get(comp.slug) : undefined) ||
      [];
    const collectionLabel = colNames.length > 0 ? colNames.join("; ") : "Unassigned";
    return mapCompanyToCsvRow(comp, idx, collectionLabel);
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  downloadCsvFile(
    RESERVED_COMPANY_HEADERS,
    rows,
    `${filenamePrefix}_${dateStamp}.csv`
  );
}

// Backward-compatible alias
export const exportReservedCompaniesListToExcel = exportReservedCompaniesListToCSV;

