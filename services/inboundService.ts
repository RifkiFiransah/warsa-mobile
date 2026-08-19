import Constants from "expo-constants";
import {
  apiRequest,
  appendImageToFormData,
  buildAssetUrl,
  postFiltered,
  replacePathParams,
} from "./apiClient";
import { getStoredSession } from "./authService";

export type SerializedUnit = {
  id?: string;
  itemId?: number;
  locationId?: number;
  conditionId?: number;
  itemUnitId: string;
  itemUnitCode?: string;
  batchId: string;
  itemName: string;
  qrCode: string;
  location: string;
  scannedAt: string;
};

export type BulkInboundEntry = {
  id?: string;
  itemId?: number;
  locationId?: number;
  conditionId?: number;
  batchId: string;
  itemName: string;
  qty: number;
  unit: string;
  location: string;
  savedAt: string;
};

export type InboundBatch = {
  id: string;
  batchNumber?: string;
  supplier: string;
  eta: string;
  status?: string;
};

export type InboundItemOption = {
  id: number;
  name: string;
  sku?: string;
  internalBarcode?: string;
  isSerialized?: boolean | null;
  itemType?: string;
};

export type InboundConditionOption = {
  id: number;
  name: string;
};

export type InboundLocationOption = {
  id: number;
  rackCode: string;
  roomName?: string;
};

export type InboundReferenceData = {
  batches: InboundBatch[];
  serializedItems: InboundItemOption[];
  bulkItems: InboundItemOption[];
  locations: InboundLocationOption[];
  conditions: InboundConditionOption[];
};

export type InboundBatchEntry = {
  id: string;
  itemName: string;
  rackCode: string;
  conditionId: number;
  conditionName: string;
  quantity: number;
  mode: "serialized" | "bulk";
  savedAt: string;
  photoEvidenceUrl?: string;
};

type InboundApiConfig = {
  inboundBatchFilteredPath: string;
  inboundBatchCreatePath: string;
  itemFilteredPath: string;
  itemUnitCreatePath: string;
  itemUnitFilteredPath: string;
  locationFilteredPath: string;
  itemConditionFilteredPath: string;
  inventoryCreatePath: string;
  inventoryFilteredPath: string;
  inventoryUpdatePath: string;
  stockTransactionCreatePath: string;
  stockTransactionFilteredPath: string;
  goodConditionName: string;
  defaultInboundType: string;
  defaultItemUnitStatus: string;
};

const defaultInboundApiConfig: InboundApiConfig = {
  inboundBatchFilteredPath: "/inbound-batch/filtered",
  inboundBatchCreatePath: "/inbound-batch",
  itemFilteredPath: "/item/filtered",
  itemUnitCreatePath: "/item-unit",
  itemUnitFilteredPath: "/item-unit/filtered",
  locationFilteredPath: "/location/filtered",
  itemConditionFilteredPath: "/item-condition/filtered",
  inventoryCreatePath: "/inventory",
  inventoryFilteredPath: "/inventory/filtered",
  inventoryUpdatePath: "/inventory/:id",
  stockTransactionCreatePath: "/stock-transaction",
  stockTransactionFilteredPath: "/stock-transaction/filtered",
  goodConditionName: "BARU",
  defaultInboundType: "IN",
  defaultItemUnitStatus: "AVAILABLE",
};

// Local fallback storage for offline support
const serializedUnitsByBatch: Record<string, SerializedUnit[]> = {};
const bulkInboundEntries: BulkInboundEntry[] = [];

const inboundApiExtra =
  (Constants.expoConfig?.extra?.inboundApi as Partial<InboundApiConfig>) ?? {};

const resolvedInboundApiConfig: InboundApiConfig = {
  ...defaultInboundApiConfig,
  ...inboundApiExtra,
};

const buildItemUnitId = (batchId: string, itemName: string, count: number) => {
  const normalizedBatch = batchId
    .replace(/[^A-Z0-9]/gi, "")
    .slice(-6)
    .toUpperCase();
  const normalizedItem = itemName.slice(0, 3).toUpperCase();
  const sequence = String(count).padStart(4, "0");
  return `IU-${normalizedBatch}-${normalizedItem}-${sequence}`;
};

const buildGeneratedQrCode = (
  seed: string,
  mode: "serialized" | "bulk",
  index?: number,
) => {
  const normalizedSeed = seed
    .replace(/[^A-Z0-9]/gi, "")
    .toUpperCase()
    .slice(0, 16);
  const suffix = `${Date.now()}${index ? `-${index}` : ""}`;
  return `${normalizedSeed || "ITEM"}-${mode.toUpperCase()}-${suffix}`;
};

const toDateLabel = (value: string | number | undefined) => {
  if (!value) {
    return "-";
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return String(value);
  }

  return parsed.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const normalizeText = (value: string) => value.trim().toUpperCase();

const normalizeBatch = (batch: Record<string, unknown>): InboundBatch => {
  const idValue =
    batch.batch_code ?? batch.batchCode ?? batch.id ?? batch.batch_id ?? "";
  const supplierValue =
    batch.supplier_name ?? batch.supplierName ?? batch.supplier ?? "-";
  const etaValue =
    batch.eta ??
    batch.arrival_date ??
    batch.arrivalDate ??
    batch.created_at ??
    batch.createdAt;

  return {
    id: String(idValue || "").trim(),
    batchNumber: String(
      batch.batch_code ?? batch.batchNumber ?? idValue ?? "",
    ).trim(),
    supplier: String(supplierValue || "-").trim(),
    eta: toDateLabel(etaValue as string | number | undefined),
    status: batch.status ? String(batch.status) : undefined,
  };
};

const normalizeItemOption = (
  item: Record<string, unknown>,
): InboundItemOption => {
  const rawSerializedPrimary =
    item.is_serialized ?? item.isSerialized ?? item.serialized ?? null;

  const rawSerialized =
    rawSerializedPrimary !== null && rawSerializedPrimary !== undefined
      ? rawSerializedPrimary
      : item.is_bulk === true
        ? false
        : item.is_bulk === false
          ? true
          : null;

  const normalizedSerialized =
    typeof rawSerialized === "boolean"
      ? rawSerialized
      : typeof rawSerialized === "number"
        ? rawSerialized === 1
        : typeof rawSerialized === "string"
          ? ["1", "TRUE", "YES", "Y", "SERIALIZED"].includes(
              rawSerialized.trim().toUpperCase(),
            )
          : null;

  const itemType = String(
    item.item_type ??
      item.itemType ??
      item.type ??
      item.category ??
      item.category_name ??
      "",
  )
    .trim()
    .toUpperCase();

  return {
    id: Number(item.id ?? item.item_id ?? 0),
    name: String(item.name ?? item.item_name ?? "").trim(),
    sku: item.sku ? String(item.sku) : undefined,
    internalBarcode: item.internal_barcode
      ? String(item.internal_barcode)
      : item.internalBarcode
        ? String(item.internalBarcode)
        : undefined,
    isSerialized: normalizedSerialized,
    itemType: itemType || undefined,
  };
};

const normalizeLocationOption = (
  location: Record<string, unknown>,
): InboundLocationOption => ({
  id: Number(location.id ?? location.location_id ?? 0),
  rackCode: String(location.rack_code ?? location.rackCode ?? "").trim(),
  roomName: location.room_name
    ? String(location.room_name)
    : location.roomName
      ? String(location.roomName)
      : undefined,
});

const normalizeConditionOption = (
  condition: Record<string, unknown>,
): InboundConditionOption => ({
  id: Number(condition.id ?? condition.condition_id ?? 0),
  name: String(condition.name ?? condition.condition_name ?? "").trim(),
});

const resolveInboundEntryMode = (
  row: Record<string, unknown>,
): "serialized" | "bulk" => {
  const rawSerialized = row.is_serialized ?? row.isSerialized;

  if (typeof rawSerialized === "number") {
    return rawSerialized === 1 ? "serialized" : "bulk";
  }

  if (typeof rawSerialized === "boolean") {
    return rawSerialized ? "serialized" : "bulk";
  }

  if (typeof rawSerialized === "string") {
    const normalized = rawSerialized.trim().toUpperCase();
    return ["1", "TRUE", "YES", "Y"].includes(normalized)
      ? "serialized"
      : "bulk";
  }

  return "bulk";
};

const resolveModeByUnitId = async (unitIds: number[]) => {
  const modeByUnitId: Record<number, "serialized" | "bulk"> = {};

  await Promise.allSettled(
    unitIds.map(async (unitId) => {
      const unitResult = await postFiltered<{
        data?: Record<string, unknown>[];
      }>(resolvedInboundApiConfig.itemUnitFilteredPath, {
        id: unitId,
        item_unit_id: unitId,
        page: 1,
        perPage: 1,
      });

      const unitRow = unitResult.data?.[0];
      if (!unitRow) {
        return;
      }

      modeByUnitId[unitId] = resolveInboundEntryMode(unitRow);
    }),
  );

  return modeByUnitId;
};

const resolveConditionId = async (): Promise<number> => {
  const conditionResult = await postFiltered<{
    data?: Record<string, unknown>[];
  }>(resolvedInboundApiConfig.itemConditionFilteredPath, {
    name: resolvedInboundApiConfig.goodConditionName,
    page: 1,
    perPage: 1,
  });

  const condition = conditionResult.data?.[0];
  if (condition) {
    const parsedConditionId = Number(
      condition.id ?? condition.condition_id ?? 0,
    );
    if (parsedConditionId > 0) {
      return parsedConditionId;
    }
  }

  // Fallback ambil kondisi pertama bila nama default tidak ada.
  const fallbackResult = await postFiltered<{
    data?: Record<string, unknown>[];
  }>(resolvedInboundApiConfig.itemConditionFilteredPath, {
    page: 1,
    perPage: 1,
  });
  const fallbackId = Number(
    fallbackResult.data?.[0]?.id ?? fallbackResult.data?.[0]?.condition_id ?? 0,
  );
  if (fallbackId <= 0) {
    throw new Error("Kondisi item tidak ditemukan.");
  }

  return fallbackId;
};

const resolveItemByName = async (
  itemName: string,
): Promise<InboundItemOption> => {
  const result = await postFiltered<{ data?: Record<string, unknown>[] }>(
    resolvedInboundApiConfig.itemFilteredPath,
    {
      name: itemName,
      item_name: itemName,
      page: 1,
      perPage: 1,
    },
  );

  const item = result.data?.[0];
  if (!item) {
    throw new Error(`Item ${itemName} tidak ditemukan di backend.`);
  }

  const normalized = normalizeItemOption(item);
  if (normalized.id <= 0) {
    throw new Error(`ID item untuk ${itemName} tidak valid.`);
  }

  return normalized;
};

const resolveLocationByCode = async (
  rackCode: string,
): Promise<InboundLocationOption> => {
  const normalizedRackCode = normalizeText(rackCode);
  const result = await postFiltered<{ data?: Record<string, unknown>[] }>(
    resolvedInboundApiConfig.locationFilteredPath,
    {
      rack_code: normalizedRackCode,
      code: normalizedRackCode,
      page: 1,
      perPage: 1,
    },
  );

  const location = result.data?.[0];
  if (!location) {
    throw new Error(`Lokasi ${normalizedRackCode} tidak ditemukan.`);
  }

  const normalized = normalizeLocationOption(location);
  if (normalized.id <= 0) {
    throw new Error(`ID lokasi untuk ${normalizedRackCode} tidak valid.`);
  }

  return normalized;
};

const resolveBatchNumericId = async (
  batchRef: string,
): Promise<number | null> => {
  if (!batchRef.trim()) {
    return null;
  }

  const asNumber = Number(batchRef);
  if (Number.isFinite(asNumber) && asNumber > 0) {
    return asNumber;
  }

  try {
    const filtered = await postFiltered<{ data?: Record<string, unknown>[] }>(
      resolvedInboundApiConfig.inboundBatchFilteredPath,
      {
        batch_code: batchRef,
        code: batchRef,
        page: 1,
        perPage: 1,
      },
    );

    const foundId = Number(
      filtered.data?.[0]?.id ?? filtered.data?.[0]?.batch_id ?? 0,
    );
    if (foundId > 0) {
      return foundId;
    }
  } catch {
    // Abaikan agar tetap bisa proses inbound walau endpoint batch tidak tersedia.
  }

  try {
    const created = await apiRequest<{
      data?: Record<string, unknown>;
      id?: number;
    }>(resolvedInboundApiConfig.inboundBatchCreatePath, {
      method: "POST",
      body: JSON.stringify({ batch_code: batchRef }),
    });

    const createdId = Number(created.data?.id ?? created.id ?? 0);
    return createdId > 0 ? createdId : null;
  } catch {
    return null;
  }
};

const upsertInventory = async (payload: {
  itemId: number;
  locationId: number;
  conditionId: number;
  quantityDelta: number;
}) => {
  const result = await postFiltered<{ data?: Record<string, unknown>[] }>(
    resolvedInboundApiConfig.inventoryFilteredPath,
    {
      item_id: payload.itemId,
      location_id: payload.locationId,
      condition_id: payload.conditionId,
      page: 1,
      perPage: 1,
    },
  );

  const inventory = result.data?.[0];
  if (!inventory) {
    await apiRequest<{ data?: Record<string, unknown> }>(
      resolvedInboundApiConfig.inventoryCreatePath,
      {
        method: "POST",
        body: JSON.stringify({
          item_id: payload.itemId,
          location_id: payload.locationId,
          condition_id: payload.conditionId,
          quantity: payload.quantityDelta,
        }),
      },
    );
    return;
  }

  const inventoryId = String(inventory.id ?? "").trim();
  const currentQty = Number(inventory.quantity ?? 0);
  const nextQty = currentQty + payload.quantityDelta;

  if (!inventoryId) {
    throw new Error("ID inventory tidak ditemukan saat update stok.");
  }

  await apiRequest<{ message?: string }>(
    replacePathParams(resolvedInboundApiConfig.inventoryUpdatePath, {
      id: inventoryId,
    }),
    {
      method: "PUT",
      body: JSON.stringify({ quantity: nextQty }),
    },
  );
};

const createStockTransaction = async (payload: {
  itemId: number;
  locationId: number;
  conditionId: number;
  type: string;
  quantity: number;
  userId: number;
  unitId?: number | null;
  batchId?: number | null;
  imageUri?: string;
}) => {
  const hasImage = Boolean(payload.imageUri?.trim());

  if (hasImage) {
    const formData = new FormData();
    formData.append("item_id", String(payload.itemId));
    formData.append("location_id", String(payload.locationId));
    formData.append("condition_id", String(payload.conditionId));
    formData.append("type", payload.type);
    formData.append("quantity", String(payload.quantity));
    formData.append("user_id", String(payload.userId));

    if (payload.unitId) {
      formData.append("unit_id", String(payload.unitId));
    }

    if (payload.batchId) {
      formData.append("batch_id", String(payload.batchId));
    }

    appendImageToFormData(
      formData,
      "image",
      payload.imageUri!.trim(),
      "stock-transaction",
    );

    await apiRequest<{ data?: Record<string, unknown> }>(
      resolvedInboundApiConfig.stockTransactionCreatePath,
      {
        method: "POST",
        body: formData,
      },
    );
    return;
  }

  const requestBody: Record<string, unknown> = {
    item_id: payload.itemId,
    location_id: payload.locationId,
    condition_id: payload.conditionId,
    type: payload.type,
    quantity: payload.quantity,
    user_id: payload.userId,
    unit_id: payload.unitId ?? undefined,
    batch_id: payload.batchId ?? undefined,
  };

  Object.keys(requestBody).forEach((key) => {
    if (requestBody[key] === undefined || requestBody[key] === null) {
      delete requestBody[key];
    }
  });

  await apiRequest<{ data?: Record<string, unknown> }>(
    resolvedInboundApiConfig.stockTransactionCreatePath,
    {
      method: "POST",
      body: JSON.stringify(requestBody),
    },
  );
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const normalizeSerializedUnit = (data: any): SerializedUnit => ({
  itemUnitId: String(data.itemUnitId ?? data.item_unit_id ?? ""),
  itemUnitCode: String(data.itemUnitCode ?? data.item_unit_code ?? ""),
  batchId: String(data.batchId ?? data.batch_id ?? ""),
  itemName: String(data.itemName ?? data.item_name ?? ""),
  qrCode: String(data.qrCode ?? data.qr_code ?? "").toUpperCase(),
  location: String(data.location ?? ""),
  scannedAt: String(
    data.scannedAt ?? data.scanned_at ?? new Date().toISOString(),
  ),
});

/**
 * Fetch saved inbound entries for a batch
 * Source of truth: stock_transaction filtered by batch_id
 */
export const fetchInboundEntriesByBatch = async (
  batchId: string,
): Promise<InboundBatchEntry[]> => {
  try {
    const batchNumericId = await resolveBatchNumericId(batchId);
    if (!batchNumericId) {
      console.log(
        `[InboundService] Batch ID ${batchId} tidak valid atau tidak ditemukan.`,
      );
      return [];
    }

    console.log(
      `[InboundService] Fetching inbound entries for batch ${batchNumericId}...`,
    );

    const stockTransResult = await postFiltered<{
      data?: Record<string, unknown>[];
    }>(resolvedInboundApiConfig.stockTransactionFilteredPath, {
      batch_id: batchNumericId,
      page: 1,
      perPage: 100,
    });

    const unitIds = Array.from(
      new Set(
        (stockTransResult.data ?? [])
          .map((row) => Number(row.unit_id ?? row.unitId ?? 0))
          .filter((unitId) => Number.isFinite(unitId) && unitId > 0),
      ),
    );

    const modeByUnitId = await resolveModeByUnitId(unitIds);

    const rows: InboundBatchEntry[] = (stockTransResult.data ?? []).map(
      (row) => {
        const unitId = Number(row.unit_id ?? row.unitId ?? 0);

        return {
          id: String(row.id ?? row.transaction_id ?? Math.random()),
          itemName: String(row.item_name ?? row.itemName ?? "-"),
          rackCode: String(row.rack_code ?? row.rackCode ?? "-"),
          conditionId: Number(row.condition_id ?? row.conditionId ?? 0),
          conditionName: String(row.condition_name ?? row.conditionName ?? "-"),
          quantity: Number(row.quantity ?? row.qty ?? 0),
          mode: modeByUnitId[unitId] ?? resolveInboundEntryMode(row),
          savedAt: String(
            row.created_at ??
              row.createdAt ??
              row.saved_at ??
              row.savedAt ??
              new Date().toISOString(),
          ),
          photoEvidenceUrl:
            buildAssetUrl(
              String(
                row.photo_evidence_url ??
                  row.photoEvidenceUrl ??
                  row.image_url ??
                  row.imageUrl ??
                  "",
              ),
            ) ?? undefined,
        };
      },
    );

    console.log(
      `[InboundService] Stock-transaction query result: ${rows.length} rows`,
    );
    return rows;
  } catch (error) {
    console.warn(`[InboundService] fetchInboundEntriesByBatch error:`, error);
    return [];
  }
};

/**
 * Get serialized units for a batch (cached locally)
 */
export const getSerializedUnitsByBatch = (
  batchId: string,
): SerializedUnit[] => {
  return serializedUnitsByBatch[batchId] ?? [];
};

export const fetchInboundReferenceData =
  async (): Promise<InboundReferenceData> => {
    const [
      batchResult,
      serializedItemResult,
      bulkItemResult,
      locationResult,
      conditionResult,
    ] = await Promise.all([
      postFiltered<{ data?: Record<string, unknown>[] }>(
        resolvedInboundApiConfig.inboundBatchFilteredPath,
        {
          page: 1,
          perPage: 50,
        },
      ).catch(() => ({ data: [] })),
      postFiltered<{ data?: Record<string, unknown>[] }>(
        resolvedInboundApiConfig.itemFilteredPath,
        {
          id: null,
          category_id: null,
          sku: null,
          internal_barcode: null,
          name: null,
          brand: null,
          is_serialized: 1,
          page: 1,
          perPage: 200,
        },
      ).catch(() => ({ data: [] })),
      postFiltered<{ data?: Record<string, unknown>[] }>(
        resolvedInboundApiConfig.itemFilteredPath,
        {
          id: null,
          category_id: null,
          sku: null,
          internal_barcode: null,
          name: null,
          brand: null,
          is_serialized: 0,
          page: 1,
          perPage: 200,
        },
      ).catch(() => ({ data: [] })),
      postFiltered<{ data?: Record<string, unknown>[] }>(
        resolvedInboundApiConfig.locationFilteredPath,
        {
          page: 1,
          perPage: 100,
        },
      ).catch(() => ({ data: [] })),
      postFiltered<{ data?: Record<string, unknown>[] }>(
        resolvedInboundApiConfig.itemConditionFilteredPath,
        {
          page: 1,
          perPage: 100,
        },
      ).catch(() => ({ data: [] })),
    ]);

    const batches = (batchResult.data ?? [])
      .map(normalizeBatch)
      .filter((batch) => batch.id.length > 0);

    const serializedItems = (serializedItemResult.data ?? [])
      .map(normalizeItemOption)
      .filter((item) => item.id > 0 && item.name.length > 0);

    const bulkItems = (bulkItemResult.data ?? [])
      .map(normalizeItemOption)
      .filter((item) => item.id > 0 && item.name.length > 0);

    const locations = (locationResult.data ?? [])
      .map(normalizeLocationOption)
      .filter((location) => location.id > 0 && location.rackCode.length > 0);

    const conditions = (conditionResult.data ?? [])
      .map(normalizeConditionOption)
      .filter((condition) => condition.id > 0 && condition.name.length > 0);

    return {
      batches,
      serializedItems,
      bulkItems,
      locations,
      conditions,
    };
  };

/**
 * Add serialized unit and sync with API
 * For Ban/Aki items - creates item_unit record
 */
export const addSerializedUnit = async (payload: {
  batchId: string;
  itemId?: number;
  itemName: string;
  qrCode: string;
  locationId?: number;
  location: string;
}): Promise<{ unit?: SerializedUnit; error?: string }> => {
  const qrCode = payload.qrCode.trim().toUpperCase();
  if (!qrCode) {
    return { error: "QR wajib diisi." };
  }

  const currentUnits = serializedUnitsByBatch[payload.batchId] ?? [];
  if (currentUnits.some((unit) => unit.qrCode === qrCode)) {
    return { error: "Kode QR ini sudah pernah discan di batch ini." };
  }

  const nextUnit: SerializedUnit = {
    itemId: payload.itemId,
    locationId: payload.locationId,
    itemUnitId: buildItemUnitId(
      payload.batchId,
      payload.itemName,
      currentUnits.length + 1,
    ),
    batchId: payload.batchId,
    itemName: payload.itemName,
    qrCode,
    location: payload.location,
    scannedAt: new Date().toISOString(),
  };

  serializedUnitsByBatch[payload.batchId] = [nextUnit, ...currentUnits];
  return { unit: nextUnit };
};

/**
 * Remove a serialized unit from batch
 */
export const removeSerializedUnit = (
  batchId: string,
  itemUnitId: string,
): SerializedUnit[] => {
  const currentUnits = serializedUnitsByBatch[batchId] ?? [];
  serializedUnitsByBatch[batchId] = currentUnits.filter(
    (unit) => unit.itemUnitId !== itemUnitId,
  );
  return serializedUnitsByBatch[batchId];
};

/**
 * Clear all serialized units for a batch
 */
export const clearSerializedUnits = (batchId: string) => {
  serializedUnitsByBatch[batchId] = [];
};

/**
 * Save bulk inbound entry and sync with API
 * For Oli/Baut items - stores quantity entry
 */
export const saveBulkInboundEntry = async (payload: {
  batchId: string;
  itemId?: number;
  itemName: string;
  qty: number;
  unit: string;
  locationId?: number;
  location: string;
}): Promise<BulkInboundEntry> => {
  const entry: BulkInboundEntry = {
    itemId: payload.itemId,
    locationId: payload.locationId,
    batchId: payload.batchId,
    itemName: payload.itemName,
    qty: payload.qty,
    unit: payload.unit,
    location: payload.location,
    savedAt: new Date().toISOString(),
  };

  bulkInboundEntries.unshift(entry);
  return entry;
};

/**
 * Get all bulk inbound entries
 */
export const getBulkInboundEntries = (): BulkInboundEntry[] => {
  return bulkInboundEntries;
};

/**
 * Submit inbound batch
 * Combines serialized units and bulk entries into single transaction
 */
export const submitInboundBatch = async (payload: {
  batchId: string;
  mode: "serialized" | "bulk";
  serializedUnits?: SerializedUnit[];
  bulkEntry?: BulkInboundEntry;
  quantity?: number;
  conditionId?: number | null;
  generatedQrSeed?: string;
  imageUri?: string;
}): Promise<{ success: boolean; message: string; error?: string }> => {
  try {
    const session = await getStoredSession();
    const userId = session?.user?.id ?? 0;
    if (!userId) {
      throw new Error(
        "Session user tidak valid. Login ulang agar user_id transaksi tersimpan.",
      );
    }

    const resolvedConditionId =
      payload.conditionId && payload.conditionId > 0
        ? payload.conditionId
        : await resolveConditionId();
    const batchNumericId = await resolveBatchNumericId(payload.batchId);

    if (payload.mode === "serialized") {
      const baseUnits = payload.serializedUnits ?? [];
      if (baseUnits.length === 0) {
        throw new Error("Belum ada unit serialized untuk disimpan.");
      }

      const requestedQty = Math.max(
        1,
        Number(payload.quantity ?? baseUnits.length),
      );
      const templateUnit = baseUnits[0];
      const qrSeed =
        payload.generatedQrSeed?.trim() ||
        templateUnit.qrCode?.trim() ||
        templateUnit.itemName ||
        "ITEM";

      const units: SerializedUnit[] = Array.from(
        { length: requestedQty },
        (_, index) => ({
          ...templateUnit,
          itemUnitId: `${templateUnit.itemUnitId || "IU"}-${Date.now()}-${index + 1}`,
          qrCode: `${qrSeed}-${Date.now()}-${index + 1}`.toUpperCase(),
          scannedAt: new Date().toISOString(),
        }),
      );

      for (const unit of units) {
        const resolvedItem =
          unit.itemId && unit.itemId > 0
            ? { id: unit.itemId, name: unit.itemName }
            : await resolveItemByName(unit.itemName);
        const resolvedLocation =
          unit.locationId && unit.locationId > 0
            ? { id: unit.locationId, rackCode: unit.location }
            : await resolveLocationByCode(unit.location);

        const itemUnitPayload: Record<string, unknown> = {
          item_id: resolvedItem.id,
          unique_qr_code: unit.qrCode,
          is_serialized: 1,
          condition_id: resolvedConditionId,
          status: resolvedInboundApiConfig.defaultItemUnitStatus,
          current_location_id: resolvedLocation.id,
          batch_id: batchNumericId,
        };

        Object.keys(itemUnitPayload).forEach((key) => {
          if (
            itemUnitPayload[key] === null ||
            itemUnitPayload[key] === undefined
          ) {
            delete itemUnitPayload[key];
          }
        });

        const createdItemUnit = await apiRequest<{
          data?: Record<string, unknown>;
          id?: number;
        }>(resolvedInboundApiConfig.itemUnitCreatePath, {
          method: "POST",
          body: JSON.stringify(itemUnitPayload),
        });

        const createdUnitId = Number(
          createdItemUnit.data?.id ?? createdItemUnit.id ?? 0,
        );

        await upsertInventory({
          itemId: resolvedItem.id,
          locationId: resolvedLocation.id,
          conditionId: resolvedConditionId,
          quantityDelta: 1,
        });

        await createStockTransaction({
          itemId: resolvedItem.id,
          unitId: createdUnitId > 0 ? createdUnitId : null,
          locationId: resolvedLocation.id,
          conditionId: resolvedConditionId,
          type: resolvedInboundApiConfig.defaultInboundType,
          quantity: 1,
          batchId: batchNumericId,
          userId,
          imageUri: payload.imageUri,
        });
      }

      return {
        success: true,
        message: `Inbound serialized tersimpan (${units.length} unit).`,
      };
    }

    const bulk = payload.bulkEntry;
    if (!bulk) {
      throw new Error("Data inbound bulk tidak ditemukan.");
    }

    const resolvedItem =
      bulk.itemId && bulk.itemId > 0
        ? { id: bulk.itemId, name: bulk.itemName }
        : await resolveItemByName(bulk.itemName);

    const resolvedLocation =
      bulk.locationId && bulk.locationId > 0
        ? { id: bulk.locationId, rackCode: bulk.location }
        : await resolveLocationByCode(bulk.location);

    const bulkItemUnitPayload: Record<string, unknown> = {
      item_id: resolvedItem.id,
      unique_qr_code: buildGeneratedQrCode(resolvedItem.name, "bulk"),
      is_serialized: 0,
      condition_id: resolvedConditionId,
      status: resolvedInboundApiConfig.defaultItemUnitStatus,
      current_location_id: resolvedLocation.id,
      batch_id: batchNumericId,
    };

    Object.keys(bulkItemUnitPayload).forEach((key) => {
      if (
        bulkItemUnitPayload[key] === null ||
        bulkItemUnitPayload[key] === undefined
      ) {
        delete bulkItemUnitPayload[key];
      }
    });

    const createdBulkItemUnit = await apiRequest<{
      data?: Record<string, unknown>;
      id?: number;
    }>(resolvedInboundApiConfig.itemUnitCreatePath, {
      method: "POST",
      body: JSON.stringify(bulkItemUnitPayload),
    });

    const createdBulkUnitId = Number(
      createdBulkItemUnit.data?.id ?? createdBulkItemUnit.id ?? 0,
    );

    await upsertInventory({
      itemId: resolvedItem.id,
      locationId: resolvedLocation.id,
      conditionId: resolvedConditionId,
      quantityDelta: bulk.qty,
    });

    await createStockTransaction({
      itemId: resolvedItem.id,
      unitId: createdBulkUnitId > 0 ? createdBulkUnitId : null,
      locationId: resolvedLocation.id,
      conditionId: resolvedConditionId,
      type: resolvedInboundApiConfig.defaultInboundType,
      quantity: bulk.qty,
      batchId: batchNumericId,
      userId,
      imageUri: payload.imageUri,
    });

    return {
      success: true,
      message: "Inbound bulk tersimpan.",
    };
  } catch (error) {
    console.error("[InboundService] submitInboundBatch failed", {
      payload,
      errorMessage: error instanceof Error ? error.message : String(error),
      errorStack: error instanceof Error ? error.stack : undefined,
    });

    return {
      success: false,
      message: "Gagal submit batch inbound",
      error: error instanceof Error ? error.message : String(error),
    };
  }
};
