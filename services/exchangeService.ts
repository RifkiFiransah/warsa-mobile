import Constants from "expo-constants";
import {
  apiRequest,
  appendImageToFormData,
  buildAssetUrl,
  postFiltered,
  replacePathParams,
} from "./apiClient";
import { getStoredSession } from "./authService";

export type ExchangeMode = "out" | "return";
export type ExchangeRequestStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED";
export type ItemUnitStatus = "AVAILABLE" | "IN_USE" | "SCRAP" | "LOST";

export type ExchangeRequest = {
  id: string;
  reqNumber: string;
  vehicleId: string;
  requesterName: string;
  reqDocUrl: string | null;
  status: ExchangeRequestStatus;
  customerName: string;
  vehicleNumber: string;
  itemName: string;
  qty: number;
  requestedAt: string;
};

export type ExchangeRequestTransaction = {
  id: string;
  requestId: string;
  itemId?: number;
  internalBarcode?: string;
  unitId?: number;
  uniqueQrCode?: string;
  itemName: string;
  rackCode: string;
  quantity: number;
  type: string;
  createdAt: string;
  photoEvidenceUrl?: string;
};

export type ExchangeRequestFilter = {
  id?: string | string[];
  reqNumber?: string;
  vehicleId?: string;
  requesterName?: string;
  status?: string;
  page?: number;
  perPage?: number;
};

export type SaveExchangeRequestPayload = {
  reqNumber?: string;
  vehicleId: string;
  requesterName: string;
  status?: string;
  imageUri?: string;
};

export type ExchangeOutEntry = {
  requestId: string;
  itemUnitId: string;
  photoUri: string;
  itemName?: string;
  status: ItemUnitStatus;
  savedAt: string;
};

export type ExchangeReturnEntry = {
  requestId: string;
  sourcePhotoUri: string;
  condition: string;
  scrapItemUnitId: string;
  location: string;
  status: ItemUnitStatus;
  itemName?: string;
  savedAt: string;
};

export type ExchangeHistory = {
  outEntries: ExchangeOutEntry[];
  returnEntries: ExchangeReturnEntry[];
};

const outEntries: ExchangeOutEntry[] = [];
const returnEntries: ExchangeReturnEntry[] = [];
const outItemIdByRequestId: Record<string, number> = {};

type ExchangeApiConfig = {
  requestsPath: string;
  createRequestPath: string;
  updateRequestPath: string;
  deleteRequestPath: string;
  stockTransactionFilteredPath: string;
  stockTransactionCreatePath: string;
  stockTransactionUpdatePhotoPath: string;
  itemFilteredPath: string;
  inventoryFilteredPath: string;
  inventoryCreatePath: string;
  inventoryUpdatePath: string;
  itemUnitCreatePath: string;
  itemUnitFilteredPath: string;
  itemUnitUpdatePath: string;
  locationFilteredPath: string;
  itemConditionFilteredPath: string;
  scrapLocationCode: string;
  returnConditionName: string;
  outTransactionType: string;
  returnTransactionType: string;
  returnConditionId?: number;
  scrapLocationId?: number;
};

// const STATUS_PENDING: ExchangeRequestStatus = "PENDING";
const STATUS_IN_PROGRESS: ExchangeRequestStatus = "IN_PROGRESS";
const STATUS_COMPLETED: ExchangeRequestStatus = "COMPLETED";
const STATUS_AVAILABLE: ItemUnitStatus = "AVAILABLE";
const STATUS_IN_USE: ItemUnitStatus = "IN_USE";
const SCRAP_LOCATION = "RAK-SCRAP" as const;

const locationApiExtra =
  (Constants.expoConfig?.extra?.locationApi as
    | { filteredPath?: string }
    | undefined) ?? {};

const itemConditionApiExtra =
  (Constants.expoConfig?.extra?.itemConditionApi as
    | { filteredPath?: string }
    | undefined) ?? {};

const exchangeFlowExtra =
  (Constants.expoConfig?.extra?.exchangeFlow as
    | {
        scrapLocationCode?: string;
        returnConditionName?: string;
        outTransactionType?: string;
        returnTransactionType?: string;
      }
    | undefined) ?? {};

const defaultExchangeApiConfig: ExchangeApiConfig = {
  requestsPath: "/exchange-request/filtered",
  createRequestPath: "/exchange-request",
  updateRequestPath: "/exchange-request/:id",
  deleteRequestPath: "/exchange-request/:id",
  stockTransactionFilteredPath:
    (
      Constants.expoConfig?.extra?.stockTransactionApi as
        | { filteredPath?: string }
        | undefined
    )?.filteredPath ?? "/stock-transaction/filtered",
  stockTransactionCreatePath:
    (
      Constants.expoConfig?.extra?.stockTransactionApi as
        | { createPath?: string }
        | undefined
    )?.createPath ?? "/stock-transaction",
  stockTransactionUpdatePhotoPath:
    (
      Constants.expoConfig?.extra?.stockTransactionApi as
        | { updatePhotoPath?: string }
        | undefined
    )?.updatePhotoPath ?? "/stock-transaction/:id/photo",
  itemFilteredPath:
    (
      Constants.expoConfig?.extra?.itemApi as
        | { filteredPath?: string }
        | undefined
    )?.filteredPath ?? "/item/filtered",
  inventoryFilteredPath: "/inventory/filtered",
  inventoryCreatePath: "/inventory",
  inventoryUpdatePath: "/inventory/:id",
  itemUnitCreatePath: "/item-unit",
  itemUnitFilteredPath: "/item-unit/filtered",
  itemUnitUpdatePath: "/item-unit/:id",
  locationFilteredPath: locationApiExtra.filteredPath ?? "/location/filtered",
  itemConditionFilteredPath:
    itemConditionApiExtra.filteredPath ?? "/item-condition/filtered",
  scrapLocationCode: exchangeFlowExtra.scrapLocationCode ?? SCRAP_LOCATION,
  returnConditionName: exchangeFlowExtra.returnConditionName ?? "BEKAS",
  outTransactionType: exchangeFlowExtra.outTransactionType ?? "OUT",
  returnTransactionType: exchangeFlowExtra.returnTransactionType ?? "RETURN",
};

const exchangeApiExtra =
  (Constants.expoConfig?.extra?.exchangeApi as Partial<ExchangeApiConfig>) ??
  {};

const resolvedExchangeApiConfig: ExchangeApiConfig = {
  ...defaultExchangeApiConfig,
  ...exchangeApiExtra,
};

const requireNonEmpty = (value: string, fieldName: string) => {
  if (!value.trim()) {
    throw new Error(`${fieldName} wajib diisi.`);
  }
};

const normalizeRequest = (request: any): ExchangeRequest => ({
  id: String(request.id ?? request.request_id ?? ""),
  reqNumber: String(request.reqNumber ?? request.req_number ?? ""),
  vehicleId: String(request.vehicleId ?? request.vehicle_id ?? "-"),
  requesterName: String(request.requesterName ?? request.requester_name ?? "-"),
  reqDocUrl:
    (request.reqDocUrl ?? request.req_doc_url)
      ? String(request.reqDocUrl ?? request.req_doc_url)
      : null,
  status: (request.status ?? "PENDING") as ExchangeRequestStatus,
  customerName: String(
    request.customerName ??
      request.customer_name ??
      request.requester_name ??
      "-",
  ),
  vehicleNumber: String(
    request.vehicleNumber ??
      request.vehicle_number ??
      request.vehicle_id ??
      "-",
  ),
  itemName: String(request.itemName ?? request.item_name ?? ""),
  qty: Number(request.qty ?? request.quantity ?? 0),
  requestedAt: String(
    request.requestedAt ??
      request.requested_at ??
      request.createdAt ??
      request.created_at ??
      new Date().toISOString(),
  ),
});

const normalizeRequestForUi = (request: ExchangeRequest): ExchangeRequest => ({
  ...request,
  customerName: request.requesterName,
  vehicleNumber: request.vehicleId,
});

type ItemUnitRecord = {
  id: number;
  itemId: number;
  uniqueQrCode: string;
  status: string;
  currentLocationId?: number;
  conditionId?: number;
  itemName?: string;
};

type InventoryRecord = {
  id: number;
  quantity: number;
};

type LocationRecord = {
  id: number;
  rackCode: string;
};

type ItemConditionRecord = {
  id: number;
  name: string;
};

let cachedScrapLocationId: number | null = null;
const cachedConditionIdByName: Record<string, number> = {};

const normalizeItemUnit = (itemUnit: any): ItemUnitRecord => ({
  id: Number(itemUnit.id ?? 0),
  itemId: Number(itemUnit.itemId ?? itemUnit.item_id ?? 0),
  uniqueQrCode: String(
    itemUnit.uniqueQrCode ?? itemUnit.unique_qr_code ?? "",
  ).toUpperCase(),
  status: String(itemUnit.status ?? ""),
  currentLocationId:
    Number(itemUnit.currentLocationId ?? itemUnit.current_location_id ?? 0) ||
    undefined,
  conditionId:
    Number(itemUnit.conditionId ?? itemUnit.condition_id ?? 0) || undefined,
  itemName: itemUnit.itemName ?? itemUnit.item_name,
});

const normalizeInventory = (inventory: any): InventoryRecord => ({
  id: Number(inventory.id ?? 0),
  quantity: Number(inventory.quantity ?? 0),
});

const normalizeLocation = (location: any): LocationRecord => ({
  id: Number(location.id ?? 0),
  rackCode: String(location.rackCode ?? location.rack_code ?? "").toUpperCase(),
});

const normalizeItemCondition = (condition: any): ItemConditionRecord => ({
  id: Number(condition.id ?? 0),
  name: String(condition.name ?? condition.condition_name ?? "").toUpperCase(),
});

const findLocationIdByRackCode = async (
  rackCode: string,
): Promise<number | null> => {
  const result = await postFiltered<{ data?: any[] }>(
    resolvedExchangeApiConfig.locationFilteredPath,
    {
      rack_code: rackCode,
      code: rackCode,
      page: 1,
      perPage: 1,
    },
  );

  const first = result.data?.[0];
  if (!first) {
    return null;
  }

  const location = normalizeLocation(first);
  if (!location.id) {
    return null;
  }

  return location.id;
};

const findItemConditionIdByName = async (
  conditionName: string,
): Promise<number | null> => {
  const result = await postFiltered<{ data?: any[] }>(
    resolvedExchangeApiConfig.itemConditionFilteredPath,
    {
      name: conditionName,
      condition_name: conditionName,
      page: 1,
      perPage: 1,
    },
  );

  const first = result.data?.[0];
  if (!first) {
    return null;
  }

  const condition = normalizeItemCondition(first);
  if (!condition.id) {
    return null;
  }

  return condition.id;
};

const resolveScrapLocationId = async (): Promise<number> => {
  if (resolvedExchangeApiConfig.scrapLocationId) {
    return resolvedExchangeApiConfig.scrapLocationId;
  }

  if (cachedScrapLocationId) {
    return cachedScrapLocationId;
  }

  const foundId = await findLocationIdByRackCode(
    resolvedExchangeApiConfig.scrapLocationCode,
  );

  if (!foundId) {
    throw new Error(
      `Lokasi scrap dengan kode ${resolvedExchangeApiConfig.scrapLocationCode} tidak ditemukan.`,
    );
  }

  cachedScrapLocationId = foundId;
  return foundId;
};

const resolveConditionIdByName = async (
  conditionName: string,
): Promise<number> => {
  const normalizedConditionName = conditionName.trim().toUpperCase();
  if (!normalizedConditionName) {
    throw new Error("Nama kondisi item tidak boleh kosong.");
  }

  if (
    normalizedConditionName ===
      resolvedExchangeApiConfig.returnConditionName.trim().toUpperCase() &&
    resolvedExchangeApiConfig.returnConditionId
  ) {
    return resolvedExchangeApiConfig.returnConditionId;
  }

  if (cachedConditionIdByName[normalizedConditionName]) {
    return cachedConditionIdByName[normalizedConditionName];
  }

  const foundId = await findItemConditionIdByName(normalizedConditionName);
  if (!foundId) {
    throw new Error(`Kondisi item ${normalizedConditionName} tidak ditemukan.`);
  }

  cachedConditionIdByName[normalizedConditionName] = foundId;
  return foundId;
};

const resolveLocationIdByRackCode = async (
  rackCode?: string,
): Promise<number> => {
  const normalizedRackCode = rackCode?.trim().toUpperCase();
  if (!normalizedRackCode) {
    return resolveScrapLocationId();
  }

  const foundId = await findLocationIdByRackCode(normalizedRackCode);
  if (!foundId) {
    throw new Error(`Lokasi rack ${normalizedRackCode} tidak ditemukan.`);
  }

  return foundId;
};

const buildExchangeRequestFormData = (payload: SaveExchangeRequestPayload) => {
  requireNonEmpty(payload.vehicleId, "Vehicle ID");
  requireNonEmpty(payload.requesterName, "Requester");

  const formData = new FormData();

  if (payload.reqNumber?.trim()) {
    formData.append("req_number", payload.reqNumber.trim());
  }

  formData.append("vehicle_id", payload.vehicleId.trim());
  formData.append("requester_name", payload.requesterName.trim());

  formData.append("status", (payload.status ?? STATUS_IN_PROGRESS).trim());

  if (payload.imageUri?.trim()) {
    appendImageToFormData(
      formData,
      "image",
      payload.imageUri,
      "exchange-request",
    );
  }

  return formData;
};

const buildScrapItemUnitId = (requestId: string, count: number) => {
  const normalizedRequest = requestId
    .replace(/[^A-Z0-9]/gi, "")
    .slice(-6)
    .toUpperCase();
  const sequence = String(count).padStart(4, "0");
  return `SCRAP-${normalizedRequest}-${sequence}`;
};

const buildUpdateExchangeRequestFormData = (
  payload: Partial<SaveExchangeRequestPayload>,
) => {
  const formData = new FormData();

  if (payload.reqNumber !== undefined) {
    formData.append("req_number", payload.reqNumber.trim());
  }

  if (payload.vehicleId !== undefined) {
    formData.append("vehicle_id", payload.vehicleId.trim());
  }

  if (payload.requesterName !== undefined) {
    formData.append("requester_name", payload.requesterName.trim());
  }

  if (payload.status !== undefined) {
    formData.append("status", payload.status.trim());
  }

  if (payload.imageUri?.trim()) {
    appendImageToFormData(
      formData,
      "image",
      payload.imageUri,
      "exchange-request-update",
    );
  }

  return formData;
};

const getItemUnitByQrCode = async (
  qrCode: string,
): Promise<ItemUnitRecord | null> => {
  const result = await postFiltered<{ data?: any[] }>(
    resolvedExchangeApiConfig.itemUnitFilteredPath,
    {
      unique_qr_code: qrCode,
      page: 1,
      perPage: 1,
    },
  );

  const first = result.data?.[0];
  return first ? normalizeItemUnit(first) : null;
};

const getItemUnitById = async (
  unitId: number,
): Promise<ItemUnitRecord | null> => {
  if (!Number.isFinite(unitId) || unitId <= 0) {
    return null;
  }

  const result = await postFiltered<{ data?: any[] }>(
    resolvedExchangeApiConfig.itemUnitFilteredPath,
    {
      id: unitId,
      item_unit_id: unitId,
      page: 1,
      perPage: 1,
    },
  );

  const first = result.data?.[0];
  return first ? normalizeItemUnit(first) : null;
};

const resolveUserId = async (): Promise<number> => {
  const session = await getStoredSession();
  const userId = Number(session?.user?.id ?? 0);
  if (!Number.isFinite(userId) || userId <= 0) {
    throw new Error("Sesi user tidak ditemukan. Silakan login ulang.");
  }
  return userId;
};

const upsertInventory = async (payload: {
  itemId: number;
  locationId: number;
  conditionId: number;
  quantityDelta: number;
}) => {
  const result = await postFiltered<{ data?: any[] }>(
    resolvedExchangeApiConfig.inventoryFilteredPath,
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
    if (payload.quantityDelta < 0) {
      throw new Error("Stok inventory tidak cukup untuk proses OUT.");
    }

    await apiRequest<{ data?: any }>(
      resolvedExchangeApiConfig.inventoryCreatePath,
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

  const normalizedInventory = normalizeInventory(inventory);
  if (!normalizedInventory.id) {
    throw new Error("ID inventory tidak ditemukan saat update stok exchange.");
  }

  const nextQuantity = normalizedInventory.quantity + payload.quantityDelta;
  if (nextQuantity < 0) {
    throw new Error(
      `Stok inventory tidak cukup. Stok saat ini ${normalizedInventory.quantity}, kebutuhan ${Math.abs(payload.quantityDelta)}.`,
    );
  }

  await apiRequest<{ message?: string }>(
    replacePathParams(resolvedExchangeApiConfig.inventoryUpdatePath, {
      id: String(normalizedInventory.id),
    }),
    {
      method: "PUT",
      body: JSON.stringify({ quantity: nextQuantity }),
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
  unitId?: number;
  requestId?: string;
  imageUri?: string;
}) => {
  const hasImage = Boolean(payload.imageUri?.trim());

  const requestBody: Record<string, unknown> = {
    item_id: payload.itemId,
    location_id: payload.locationId,
    condition_id: payload.conditionId,
    type: payload.type,
    quantity: payload.quantity,
    user_id: payload.userId,
    unit_id: payload.unitId,
    request_id: payload.requestId,
  };

  Object.keys(requestBody).forEach((key) => {
    if (
      requestBody[key] === undefined ||
      requestBody[key] === null ||
      requestBody[key] === ""
    ) {
      delete requestBody[key];
    }
  });

  const created = await apiRequest<{
    data?: Record<string, unknown>;
    id?: number | string;
    transaction_id?: number | string;
  }>(resolvedExchangeApiConfig.stockTransactionCreatePath, {
    method: "POST",
    body: JSON.stringify(requestBody),
  });

  if (!hasImage) {
    return;
  }

  const createdTransactionId = Number(
    created.data?.id ??
      created.data?.transaction_id ??
      created.id ??
      created.transaction_id ??
      0,
  );

  if (!Number.isFinite(createdTransactionId) || createdTransactionId <= 0) {
    throw new Error(
      "ID stock transaction tidak ditemukan untuk upload foto evidence.",
    );
  }

  const photoFormData = new FormData();
  appendImageToFormData(
    photoFormData,
    "image",
    payload.imageUri!.trim(),
    "exchange-evidence",
  );

  await apiRequest<{ data?: Record<string, unknown> }>(
    replacePathParams(
      resolvedExchangeApiConfig.stockTransactionUpdatePhotoPath,
      {
        id: String(createdTransactionId),
      },
    ),
    {
      method: "PUT",
      body: photoFormData,
    },
  );
};

const updateStockTransactionPhoto = async (payload: {
  stockTransactionId: string;
  imageUri: string;
}) => {
  requireNonEmpty(payload.stockTransactionId, "Stock Transaction ID");
  requireNonEmpty(payload.imageUri, "Foto ban baru");

  const photoFormData = new FormData();
  appendImageToFormData(
    photoFormData,
    "image",
    payload.imageUri.trim(),
    "exchange-evidence",
  );

  await apiRequest<{ data?: Record<string, unknown> }>(
    replacePathParams(
      resolvedExchangeApiConfig.stockTransactionUpdatePhotoPath,
      {
        id: payload.stockTransactionId.trim(),
      },
    ),
    {
      method: "PUT",
      body: photoFormData,
    },
  );
};

export const fetchExchangeRequests = async (
  filters: ExchangeRequestFilter = {},
): Promise<ExchangeRequest[]> => {
  const normalizedIds =
    filters.id === undefined
      ? null
      : Array.isArray(filters.id)
        ? filters.id.length > 0
          ? filters.id
          : null
        : [filters.id];

  const payload = {
    id: normalizedIds,
    req_number: filters.reqNumber ?? null,
    vehicle_id: filters.vehicleId ?? null,
    requester_name: filters.requesterName ?? null,
    status: filters.status ?? null,
  };

  const result = await postFiltered<{ data?: any[]; total?: number }>(
    resolvedExchangeApiConfig.requestsPath,
    payload,
  );

  return (result.data ?? []).map((item) =>
    normalizeRequestForUi(normalizeRequest(item)),
  );
};

export const fetchExchangeRequestTransactions = async (
  requestId: string,
): Promise<ExchangeRequestTransaction[]> => {
  const normalizedRequestId = requestId.trim();
  if (!normalizedRequestId) {
    return [];
  }

  const numericRequestId = Number(normalizedRequestId);
  const requestIdFilter = Number.isFinite(numericRequestId)
    ? numericRequestId
    : normalizedRequestId;

  const result = await postFiltered<{ data?: any[] }>(
    resolvedExchangeApiConfig.stockTransactionFilteredPath,
    {
      request_id: requestIdFilter,
      page: 1,
      perPage: 100,
    },
  );

  const baseRows = result.data ?? [];
  const itemIds = Array.from(
    new Set(
      baseRows
        .map((row) => Number(row.item_id ?? row.itemId ?? 0))
        .filter((itemId) => Number.isFinite(itemId) && itemId > 0),
    ),
  );

  const internalBarcodeByItemId: Record<number, string> = {};
  await Promise.allSettled(
    itemIds.map(async (itemId) => {
      const itemResult = await postFiltered<{ data?: any[] }>(
        resolvedExchangeApiConfig.itemFilteredPath,
        {
          id: itemId,
          page: 1,
          perPage: 1,
        },
      );

      const itemRow = itemResult.data?.[0];
      const barcode = String(
        itemRow?.internal_barcode ?? itemRow?.internalBarcode ?? "",
      )
        .trim()
        .toUpperCase();

      if (barcode) {
        internalBarcodeByItemId[itemId] = barcode;
      }
    }),
  );

  const unitIds = Array.from(
    new Set(
      baseRows
        .map((row) => Number(row.unit_id ?? row.unitId ?? 0))
        .filter((unitId) => Number.isFinite(unitId) && unitId > 0),
    ),
  );

  const resolveTransactionPhotoUrl = (row: any): string | undefined => {
    if (!row || typeof row !== "object") {
      return undefined;
    }

    const candidates: unknown[] = [
      row.photo_evidence_url,
      // row.photoEvidenceUrl,
      // row.image_url,
      // row.imageUrl,
      // row.photo_url,
      // row.photoUrl,
      // row.image,
      // row.photo,
      // row.evidence_image,
      // row.evidenceImage,
      // row.evidence_url,
      // row.evidenceUrl,
    ];

    for (const candidate of candidates) {
      if (!candidate) {
        continue;
      }

      const rawValue =
        typeof candidate === "string"
          ? candidate
          : typeof candidate === "object" && candidate !== null
            ? String(
                (candidate as { url?: unknown; path?: unknown }).url ??
                  (candidate as { url?: unknown; path?: unknown }).path ??
                  "",
              )
            : "";

      const resolved = buildAssetUrl(rawValue.trim());
      if (resolved) {
        return resolved;
      }
    }

    return undefined;
  };

  const relatedRowsByUnitId: Record<number, any[]> = {};
  await Promise.allSettled(
    unitIds.map(async (unitId) => {
      const related = await postFiltered<{ data?: any[] }>(
        resolvedExchangeApiConfig.stockTransactionFilteredPath,
        {
          unit_id: unitId,
          page: 1,
          perPage: 100,
        },
      );

      relatedRowsByUnitId[unitId] = related.data ?? [];
    }),
  );

  const pickLatestRowWithPhoto = (rows: any[]): any | undefined => {
    const candidates = rows
      .filter((row) => Boolean(resolveTransactionPhotoUrl(row)))
      .sort((left, right) => {
        const leftTime = new Date(
          String(
            left.created_at ??
              left.createdAt ??
              left.saved_at ??
              left.savedAt ??
              0,
          ),
        ).getTime();
        const rightTime = new Date(
          String(
            right.created_at ??
              right.createdAt ??
              right.saved_at ??
              right.savedAt ??
              0,
          ),
        ).getTime();

        return rightTime - leftTime;
      });

    return candidates[0];
  };

  const isOutType = (typeValue: unknown) =>
    String(typeValue ?? "")
      .trim()
      .toUpperCase() === "OUT";

  return baseRows.map((row) => {
    const itemId = Number(row.item_id ?? row.itemId ?? 0) || undefined;
    const unitId = Number(row.unit_id ?? row.unitId ?? 0) || undefined;
    const relatedRows = unitId ? (relatedRowsByUnitId[unitId] ?? []) : [];
    const relatedWithPhoto = isOutType(row.type)
      ? pickLatestRowWithPhoto(relatedRows)
      : undefined;

    return {
      id: String(row.id ?? row.transaction_id ?? Math.random()),
      requestId: String(row.request_id ?? row.requestId ?? requestId),
      itemId,
      internalBarcode:
        String(
          row.internal_barcode ??
            row.internalBarcode ??
            row.item_internal_barcode ??
            row.itemInternalBarcode ??
            (itemId ? internalBarcodeByItemId[itemId] : "") ??
            "",
        )
          .trim()
          .toUpperCase() || undefined,
      unitId,
      uniqueQrCode: row.unique_qr_code
        ? String(row.unique_qr_code).toUpperCase()
        : row.uniqueQrCode
          ? String(row.uniqueQrCode).toUpperCase()
          : undefined,
      itemName: String(
        row.item_name ??
          row.itemName ??
          relatedWithPhoto?.item_name ??
          relatedWithPhoto?.itemName ??
          "-",
      ),
      rackCode: String(row.rack_code ?? row.rackCode ?? "-"),
      quantity: Number(row.quantity ?? row.qty ?? 0),
      type: String(row.type ?? "-"),
      createdAt: String(
        row.created_at ??
          row.createdAt ??
          row.saved_at ??
          row.savedAt ??
          new Date().toISOString(),
      ),
      photoEvidenceUrl:
        resolveTransactionPhotoUrl(row) ??
        (isOutType(row.type)
          ? resolveTransactionPhotoUrl(relatedWithPhoto)
          : undefined),
    };
  });
};

// FLOW 1 - REQUEST: data exchange_requests
export const createExchangeRequest = async (
  payload: SaveExchangeRequestPayload,
): Promise<ExchangeRequest> => {
  const result = await apiRequest<{ data?: any }>(
    resolvedExchangeApiConfig.createRequestPath,
    {
      method: "POST",
      body: buildExchangeRequestFormData(payload),
    },
  );

  return normalizeRequestForUi(normalizeRequest(result.data ?? {}));
};

// FLOW 1 - REQUEST: update data exchange_requests
export const updateExchangeRequest = async (
  id: string,
  payload: Partial<SaveExchangeRequestPayload>,
): Promise<void> => {
  await apiRequest<{ message?: string }>(
    replacePathParams(resolvedExchangeApiConfig.updateRequestPath, { id }),
    {
      method: "PUT",
      body: buildUpdateExchangeRequestFormData(payload),
    },
  );
};

export const completeExchangeRequest = async (
  requestId: string,
): Promise<void> => {
  requireNonEmpty(requestId, "Request ID");

  await apiRequest<{ message?: string }>(
    replacePathParams(resolvedExchangeApiConfig.updateRequestPath, {
      id: requestId,
    }),
    {
      method: "PUT",
      body: buildUpdateExchangeRequestFormData({
        status: STATUS_COMPLETED,
      }),
    },
  );
};

// FLOW 1 - REQUEST: delete data exchange_requests
export const deleteExchangeRequest = async (id: string): Promise<void> => {
  await apiRequest<{ message?: string }>(
    replacePathParams(resolvedExchangeApiConfig.deleteRequestPath, { id }),
    {
      method: "DELETE",
    },
  );
};

export const resolveExchangeAssetUrl = (path: string | null | undefined) => {
  if (!path) {
    return null;
  }

  return buildAssetUrl(path);
};

// FLOW 2/3 - read riwayat OUT dan RETURN untuk request yang sama
export const getExchangeHistoryByRequest = async (
  requestId: string,
): Promise<ExchangeHistory> => {
  return {
    outEntries: outEntries.filter((entry) => entry.requestId === requestId),
    returnEntries: returnEntries.filter(
      (entry) => entry.requestId === requestId,
    ),
  };
};

// FLOW 2 - OUT: item_units existing unit -> status IN_USE (+ wajib foto)
export const saveExchangeOut = async (payload: {
  requestId: string;
  stockTransactionId: string;
  itemUnitId: string;
  photoUri: string;
  itemName?: string;
}): Promise<ExchangeOutEntry> => {
  requireNonEmpty(payload.requestId, "Request ID");
  requireNonEmpty(payload.stockTransactionId, "Stock Transaction ID");
  requireNonEmpty(payload.itemUnitId, "Item Unit ID ban baru");
  requireNonEmpty(payload.photoUri, "Foto ban baru");

  const normalizedQrCode = payload.itemUnitId.trim().toUpperCase();
  const unit = await getItemUnitByQrCode(normalizedQrCode);
  if (!unit) {
    throw new Error(`Item unit dengan QR ${normalizedQrCode} tidak ditemukan.`);
  }

  const locationId = Number(unit.currentLocationId ?? 0);
  const conditionId = Number(unit.conditionId ?? 0);
  if (!Number.isFinite(locationId) || locationId <= 0) {
    throw new Error("Lokasi item unit tidak valid untuk proses OUT.");
  }
  if (!Number.isFinite(conditionId) || conditionId <= 0) {
    throw new Error("Kondisi item unit tidak valid untuk proses OUT.");
  }

  await apiRequest<{ message?: string }>(
    replacePathParams(resolvedExchangeApiConfig.updateRequestPath, {
      id: payload.requestId,
    }),
    {
      method: "PUT",
      body: buildUpdateExchangeRequestFormData({
        status: STATUS_IN_PROGRESS,
      }),
    },
  );

  await updateStockTransactionPhoto({
    stockTransactionId: payload.stockTransactionId,
    imageUri: payload.photoUri,
  });

  await upsertInventory({
    itemId: unit.itemId,
    locationId,
    conditionId,
    quantityDelta: -1,
  });

  await apiRequest<{ message?: string }>(
    replacePathParams(resolvedExchangeApiConfig.itemUnitUpdatePath, {
      id: String(unit.id),
    }),
    {
      method: "PUT",
      body: JSON.stringify({ status: STATUS_IN_USE }),
    },
  );

  outItemIdByRequestId[payload.requestId] = unit.itemId;

  const entry: ExchangeOutEntry = {
    requestId: payload.requestId,
    itemUnitId: normalizedQrCode,
    photoUri: payload.photoUri,
    itemName: payload.itemName ?? unit.itemName,
    status: STATUS_IN_USE,
    savedAt: new Date().toISOString(),
  };

  outEntries.unshift(entry);

  return entry;
};

// FLOW 3 - RETURN: update item_units existing + update inventory + stock transaction + close request
export const saveExchangeReturn = async (payload: {
  requestId: string;
  sourcePhotoUri: string;
  conditionName?: string;
  scrapRackCode?: string;
  itemUnitId?: string;
  unitId?: number;
  itemName?: string;
}): Promise<ExchangeReturnEntry> => {
  requireNonEmpty(payload.requestId, "Request ID");
  requireNonEmpty(payload.sourcePhotoUri, "Foto ban bekas");

  let unit: ItemUnitRecord | null = null;
  if (payload.unitId && payload.unitId > 0) {
    unit = await getItemUnitById(payload.unitId);
  }

  if (!unit && payload.itemUnitId?.trim()) {
    unit = await getItemUnitByQrCode(payload.itemUnitId.trim().toUpperCase());
  }

  if (!unit) {
    throw new Error("Item unit untuk RETURN tidak ditemukan.");
  }

  if (!unit.itemId || unit.itemId <= 0) {
    throw new Error("Item ID pada item unit RETURN tidak valid.");
  }

  const nextId =
    unit.uniqueQrCode ||
    buildScrapItemUnitId(payload.requestId, returnEntries.length + 1);
  const resolvedConditionName =
    payload.conditionName?.trim().toUpperCase() ||
    resolvedExchangeApiConfig.returnConditionName;
  const [resolvedConditionId, resolvedLocationId] = await Promise.all([
    resolveConditionIdByName(resolvedConditionName),
    resolveLocationIdByRackCode(payload.scrapRackCode),
  ]);

  const userId = await resolveUserId();

  const updatePayload: Record<string, unknown> = {
    condition_id: resolvedConditionId,
    status: STATUS_AVAILABLE,
    current_location_id: resolvedLocationId,
  };

  Object.keys(updatePayload).forEach((key) => {
    if (updatePayload[key] === undefined) {
      delete updatePayload[key];
    }
  });

  await upsertInventory({
    itemId: unit.itemId,
    locationId: resolvedLocationId,
    conditionId: resolvedConditionId,
    quantityDelta: 1,
  });

  await createStockTransaction({
    itemId: unit.itemId,
    locationId: resolvedLocationId,
    conditionId: resolvedConditionId,
    type: resolvedExchangeApiConfig.returnTransactionType,
    quantity: 1,
    userId,
    unitId: unit.id,
    requestId: payload.requestId,
    imageUri: payload.sourcePhotoUri,
  });

  await apiRequest<{ message?: string }>(
    replacePathParams(resolvedExchangeApiConfig.itemUnitUpdatePath, {
      id: String(unit.id),
    }),
    {
      method: "PUT",
      body: JSON.stringify(updatePayload),
    },
  );

  const entry: ExchangeReturnEntry = {
    requestId: payload.requestId,
    sourcePhotoUri: payload.sourcePhotoUri,
    condition: resolvedConditionName,
    scrapItemUnitId: nextId,
    location: payload.scrapRackCode?.trim().toUpperCase() || SCRAP_LOCATION,
    status: STATUS_AVAILABLE,
    itemName: payload.itemName ?? unit.itemName,
    savedAt: new Date().toISOString(),
  };

  returnEntries.unshift(entry);

  return entry;
};

export const getExchangeOutEntries = () => outEntries;
export const getExchangeReturnEntries = () => returnEntries;

export const EXCHANGE_REQUEST_STATUS_OPTIONS: ExchangeRequestStatus[] = [
  "PENDING",
  "IN_PROGRESS",
  "COMPLETED",
];

export const getStatusLabel = (status: ExchangeRequestStatus): string => {
  const labels: Record<ExchangeRequestStatus, string> = {
    PENDING: "Menunggu",
    IN_PROGRESS: "Berlangsung",
    COMPLETED: "Selesai",
  };
  return labels[status] || status;
};
