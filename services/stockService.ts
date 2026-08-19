import Constants from "expo-constants";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { getAuthToken } from "./authService";

export type RackStockConfig = {
  rackId: string;
  itemName: string;
  systemStock: number;
  expectedQrs: string[];
};

export type StockAuditResult = {
  rackId: string;
  itemName: string;
  systemStock: number;
  physicalStock: number;
  difference: number;
  missingQrs: string[];
  unexpectedQrs: string[];
};

export type StockAuditHistoryEntry = StockAuditResult & {
  id: string;
  auditDate: string;
  auditedAt: string;
  scannedQrs: string[];
  notes: string;
  source: "api" | "local";
};

type StockApiConfig = {
  racksPath: string;
  historyPath: string;
  saveAuditPath: string;
};

type SaveStockAuditPayload = {
  rack: RackStockConfig;
  scannedQrs: string[];
  notes?: string;
  auditDate?: string;
};

type ExportStockAuditReportPayload = {
  rack: RackStockConfig | undefined;
  currentAudit: StockAuditResult;
  scannedQrs: string[];
  historyEntries: StockAuditHistoryEntry[];
  dateFilter?: string;
};

const buildSeries = (prefix: string, count: number) =>
  Array.from(
    { length: count },
    (_, index) => `${prefix}-${String(index + 1).padStart(3, "0")}`,
  );

const fallbackRackConfigs: RackStockConfig[] = [
  {
    rackId: "RAK-A1",
    itemName: "Ban Ring 17",
    systemStock: 20,
    expectedQrs: buildSeries("QR-BAN-A1", 20),
  },
  {
    rackId: "RAK-B2",
    itemName: "Ban Ring 16",
    systemStock: 12,
    expectedQrs: buildSeries("QR-BAN-B2", 12),
  },
  {
    rackId: "RAK-C3",
    itemName: "Aki 45Ah",
    systemStock: 8,
    expectedQrs: buildSeries("QR-AKI-C3", 8),
  },
];

const localAuditHistory: StockAuditHistoryEntry[] = [];
let rackConfigs: RackStockConfig[] = fallbackRackConfigs;

const resolvedApiBaseUrl =
  process.env.EXPO_PUBLIC_API_URL ??
  (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ??
  "";

const resolvedStockApiConfig = (Constants.expoConfig?.extra?.stockApi as
  | StockApiConfig
  | undefined) ?? {
  racksPath: "/stock/racks",
  historyPath: "/stock/audits",
  saveAuditPath: "/stock/audits",
};

const buildApiUrl = (path: string) => {
  const trimmedBaseUrl = resolvedApiBaseUrl.trim().replace(/\/$/, "");
  if (!trimmedBaseUrl) {
    return null;
  }

  return `${trimmedBaseUrl}${path}`;
};

const parseJsonSafely = async <T>(response: Response): Promise<T> => {
  const text = await response.text();
  return text ? (JSON.parse(text) as T) : ({} as T);
};

const requestApi = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const url = buildApiUrl(path);
  if (!url) {
    throw new Error("API base URL belum dikonfigurasi.");
  }

  const token = await getAuthToken();

  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(token ? { Authorization: `${token}` } : {}),
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!response.ok) {
    throw new Error(`API request gagal dengan status ${response.status}`);
  }

  return parseJsonSafely<T>(response);
};

const normalizeQrValues = (qrs: string[]) =>
  Array.from(new Set(qrs.map((qr) => qr.trim().toUpperCase()).filter(Boolean)));

const getTodayAuditDate = () => new Date().toISOString().slice(0, 10);

const formatDateTime = (value: string) => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const buildAuditId = (rackId: string, count: number) => {
  const rackCode = rackId.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  return `AUD-${rackCode}-${String(count).padStart(4, "0")}`;
};

const buildQueryString = (params: Record<string, string | undefined>) => {
  const searchParams = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value) {
      searchParams.append(key, value);
    }
  });

  const query = searchParams.toString();
  return query ? `?${query}` : "";
};

const normalizeRackConfig = (rack: any): RackStockConfig => ({
  rackId: String(rack.rackId ?? rack.rack_id ?? ""),
  itemName: String(rack.itemName ?? rack.item_name ?? "-"),
  systemStock: Number(rack.systemStock ?? rack.system_stock ?? 0),
  expectedQrs: Array.isArray(rack.expectedQrs ?? rack.expected_qrs)
    ? normalizeQrValues(
        (rack.expectedQrs ?? rack.expected_qrs).map((value: unknown) =>
          String(value),
        ),
      )
    : [],
});

const normalizeStockAuditEntry = (entry: any): StockAuditHistoryEntry => ({
  id: String(entry.id ?? entry.audit_id ?? ""),
  rackId: String(entry.rackId ?? entry.rack_id ?? ""),
  itemName: String(entry.itemName ?? entry.item_name ?? "-"),
  systemStock: Number(entry.systemStock ?? entry.system_stock ?? 0),
  physicalStock: Number(entry.physicalStock ?? entry.physical_stock ?? 0),
  difference: Number(entry.difference ?? entry.stock_difference ?? 0),
  missingQrs: Array.isArray(entry.missingQrs ?? entry.missing_qrs)
    ? normalizeQrValues((entry.missingQrs ?? entry.missing_qrs).map(String))
    : [],
  unexpectedQrs: Array.isArray(entry.unexpectedQrs ?? entry.unexpected_qrs)
    ? normalizeQrValues(
        (entry.unexpectedQrs ?? entry.unexpected_qrs).map(String),
      )
    : [],
  scannedQrs: Array.isArray(entry.scannedQrs ?? entry.scanned_qrs)
    ? normalizeQrValues((entry.scannedQrs ?? entry.scanned_qrs).map(String))
    : [],
  auditDate: String(entry.auditDate ?? entry.audit_date ?? getTodayAuditDate()),
  auditedAt: String(
    entry.auditedAt ?? entry.audited_at ?? new Date().toISOString(),
  ),
  notes: String(entry.notes ?? entry.audit_notes ?? ""),
  source: entry.source === "local" ? "local" : "api",
});

const getAuditResultFromRack = (
  rackConfig: RackStockConfig | undefined,
  scannedQrs: string[],
): StockAuditResult => {
  if (!rackConfig) {
    return {
      rackId: "",
      itemName: "-",
      systemStock: 0,
      physicalStock: 0,
      difference: 0,
      missingQrs: [],
      unexpectedQrs: [],
    };
  }

  const normalizedScans = normalizeQrValues(scannedQrs);
  const missingQrs = rackConfig.expectedQrs.filter(
    (expectedQr) => !normalizedScans.includes(expectedQr),
  );
  const unexpectedQrs = normalizedScans.filter(
    (qr) => !rackConfig.expectedQrs.includes(qr),
  );

  return {
    rackId: rackConfig.rackId,
    itemName: rackConfig.itemName,
    systemStock: rackConfig.systemStock,
    physicalStock: normalizedScans.length,
    difference: normalizedScans.length - rackConfig.systemStock,
    missingQrs,
    unexpectedQrs,
  };
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");

const renderListItems = (values: string[], emptyLabel: string) => {
  if (values.length === 0) {
    return `<li>${escapeHtml(emptyLabel)}</li>`;
  }

  return values.map((value) => `<li>${escapeHtml(value)}</li>`).join("");
};

const buildStockAuditReportHtml = ({
  rack,
  currentAudit,
  scannedQrs,
  historyEntries,
  dateFilter,
}: ExportStockAuditReportPayload) => {
  const generatedAt = formatDateTime(new Date().toISOString());

  return `
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          body { font-family: Helvetica, Arial, sans-serif; color: #0f172a; padding: 24px; }
          h1 { font-size: 24px; margin-bottom: 4px; }
          h2 { font-size: 16px; margin-top: 24px; margin-bottom: 8px; }
          p { font-size: 12px; margin: 4px 0; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          th, td { border: 1px solid #cbd5e1; padding: 8px; font-size: 11px; text-align: left; vertical-align: top; }
          th { background: #e2e8f0; }
          .grid { display: table; width: 100%; margin-top: 12px; }
          .cell { display: table-cell; width: 33%; border: 1px solid #cbd5e1; padding: 10px; }
          ul { margin-top: 6px; padding-left: 18px; }
          .muted { color: #475569; }
        </style>
      </head>
      <body>
        <h1>Laporan Audit Stock</h1>
        <p class="muted">Dibuat pada: ${escapeHtml(generatedAt)}</p>
        <p>Rak: ${escapeHtml(rack?.rackId ?? currentAudit.rackId ?? "-")}</p>
        <p>Item: ${escapeHtml(rack?.itemName ?? currentAudit.itemName ?? "-")}</p>
        <p>Filter tanggal: ${escapeHtml(dateFilter || "Semua tanggal")}</p>

        <h2>Ringkasan Audit Saat Ini</h2>
        <div class="grid">
          <div class="cell"><strong>Stok Sistem</strong><br />${currentAudit.systemStock}</div>
          <div class="cell"><strong>Stok Fisik</strong><br />${currentAudit.physicalStock}</div>
          <div class="cell"><strong>Selisih</strong><br />${currentAudit.difference}</div>
        </div>
        <p>Total QR discan: ${scannedQrs.length}</p>

        <h2>QR Hilang</h2>
        <ul>${renderListItems(currentAudit.missingQrs, "Tidak ada QR hilang")}</ul>

        <h2>QR Tidak Terdaftar</h2>
        <ul>${renderListItems(currentAudit.unexpectedQrs, "Tidak ada QR tidak terdaftar")}</ul>

        <h2>Histori Audit</h2>
        <table>
          <thead>
            <tr>
              <th>ID Audit</th>
              <th>Tanggal</th>
              <th>Rak</th>
              <th>Sistem</th>
              <th>Fisik</th>
              <th>Selisih</th>
              <th>Catatan</th>
              <th>Sumber</th>
            </tr>
          </thead>
          <tbody>
            ${
              historyEntries.length > 0
                ? historyEntries
                    .map(
                      (entry) => `
                        <tr>
                          <td>${escapeHtml(entry.id)}</td>
                          <td>${escapeHtml(formatDateTime(entry.auditedAt))}</td>
                          <td>${escapeHtml(entry.rackId)}</td>
                          <td>${entry.systemStock}</td>
                          <td>${entry.physicalStock}</td>
                          <td>${entry.difference}</td>
                          <td>${escapeHtml(entry.notes || "-")}</td>
                          <td>${escapeHtml(entry.source.toUpperCase())}</td>
                        </tr>
                      `,
                    )
                    .join("")
                : '<tr><td colspan="8">Belum ada histori audit untuk filter ini.</td></tr>'
            }
          </tbody>
        </table>
      </body>
    </html>
  `;
};

export const getRackConfigs = (): RackStockConfig[] => rackConfigs;

export const getRackConfigById = (
  rackId: string,
): RackStockConfig | undefined =>
  rackConfigs.find((rack) => rack.rackId === rackId);

export const fetchRackConfigs = async (): Promise<RackStockConfig[]> => {
  try {
    const result = await requestApi<any[]>(resolvedStockApiConfig.racksPath);
    const normalized = result
      .map(normalizeRackConfig)
      .filter((rack) => rack.rackId);
    rackConfigs = normalized.length > 0 ? normalized : fallbackRackConfigs;
    return rackConfigs;
  } catch {
    rackConfigs = fallbackRackConfigs;
    return rackConfigs;
  }
};

export const calculateStockAudit = (
  rackId: string,
  scannedQrs: string[],
): StockAuditResult =>
  getAuditResultFromRack(getRackConfigById(rackId), scannedQrs);

export const fetchStockAuditHistory = async (filters?: {
  rackId?: string;
  auditDate?: string;
}): Promise<StockAuditHistoryEntry[]> => {
  try {
    const result = await requestApi<any[]>(
      `${resolvedStockApiConfig.historyPath}${buildQueryString({
        rack_id: filters?.rackId,
        audit_date: filters?.auditDate,
      })}`,
    );
    return result.map(normalizeStockAuditEntry).sort((left, right) => {
      return right.auditedAt.localeCompare(left.auditedAt);
    });
  } catch {
    return localAuditHistory
      .filter((entry) => !filters?.rackId || entry.rackId === filters.rackId)
      .filter(
        (entry) => !filters?.auditDate || entry.auditDate === filters.auditDate,
      )
      .sort((left, right) => right.auditedAt.localeCompare(left.auditedAt));
  }
};

export const saveStockAudit = async (
  payload: SaveStockAuditPayload,
): Promise<StockAuditHistoryEntry> => {
  const normalizedScans = normalizeQrValues(payload.scannedQrs);
  const auditResult = getAuditResultFromRack(payload.rack, normalizedScans);
  const auditDate = payload.auditDate || getTodayAuditDate();
  const localEntry: StockAuditHistoryEntry = {
    id: buildAuditId(payload.rack.rackId, localAuditHistory.length + 1),
    ...auditResult,
    scannedQrs: normalizedScans,
    auditDate,
    auditedAt: new Date().toISOString(),
    notes: payload.notes?.trim() ?? "",
    source: "local",
  };

  localAuditHistory.unshift(localEntry);

  try {
    const result = await requestApi<any>(resolvedStockApiConfig.saveAuditPath, {
      method: "POST",
      body: JSON.stringify({
        rack_id: localEntry.rackId,
        item_name: localEntry.itemName,
        audit_date: localEntry.auditDate,
        audited_at: localEntry.auditedAt,
        system_stock: localEntry.systemStock,
        physical_stock: localEntry.physicalStock,
        difference: localEntry.difference,
        missing_qrs: localEntry.missingQrs,
        unexpected_qrs: localEntry.unexpectedQrs,
        scanned_qrs: localEntry.scannedQrs,
        audit_notes: localEntry.notes,
      }),
    });

    return normalizeStockAuditEntry({
      ...result,
      rack_id: localEntry.rackId,
      item_name: localEntry.itemName,
      audit_date: localEntry.auditDate,
      audited_at: localEntry.auditedAt,
      system_stock: localEntry.systemStock,
      physical_stock: localEntry.physicalStock,
      difference: localEntry.difference,
      missing_qrs: localEntry.missingQrs,
      unexpected_qrs: localEntry.unexpectedQrs,
      scanned_qrs: localEntry.scannedQrs,
      audit_notes: localEntry.notes,
      source: "api",
    });
  } catch {
    return localEntry;
  }
};

export const exportStockAuditReport = async (
  payload: ExportStockAuditReportPayload,
): Promise<string> => {
  const html = buildStockAuditReportHtml(payload);
  const file = await Print.printToFileAsync({ html });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: "application/pdf",
      dialogTitle: "Bagikan laporan audit stock",
      UTI: "com.adobe.pdf",
    });
  }

  return file.uri;
};

export const buildPhysicalSample = (
  rackId: string,
  physicalCount: number,
): string[] => {
  const rackConfig = getRackConfigById(rackId);
  if (!rackConfig) {
    return [];
  }

  return rackConfig.expectedQrs.slice(0, physicalCount);
};
