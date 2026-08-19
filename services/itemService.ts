import Constants from "expo-constants";
import { normalizeScanValue } from "../constants/scanNormalizer";
import type { Item } from "../types/item";
import { apiRequest, postFiltered, replacePathParams } from "./apiClient";

type ScanItemApiConfig = {
  itemUnitFilteredPath: string;
  itemUnitUpdatePath: string;
  itemFilteredPath: string;
  inventoryFilteredPath: string;
  locationFilteredPath: string;
  itemConditionFilteredPath: string;
};

const itemUnitApiExtra =
  (Constants.expoConfig?.extra?.itemUnitApi as
    | { filteredPath?: string; updatePath?: string }
    | undefined) ?? {};

const locationApiExtra =
  (Constants.expoConfig?.extra?.locationApi as
    | { filteredPath?: string }
    | undefined) ?? {};

const itemConditionApiExtra =
  (Constants.expoConfig?.extra?.itemConditionApi as
    | { filteredPath?: string }
    | undefined) ?? {};

const resolvedScanItemApiConfig = (Constants.expoConfig?.extra?.scanItemApi as
  | ScanItemApiConfig
  | undefined) ?? {
  itemUnitFilteredPath: itemUnitApiExtra.filteredPath ?? "/item-unit/filtered",
  itemUnitUpdatePath: itemUnitApiExtra.updatePath ?? "/item-unit/:id",
  itemFilteredPath: "/item/filtered",
  inventoryFilteredPath: "/inventory/filtered",
  locationFilteredPath: locationApiExtra.filteredPath ?? "/location/filtered",
  itemConditionFilteredPath:
    itemConditionApiExtra.filteredPath ?? "/item-condition/filtered",
};

const toScanStatus = (value: string | null | undefined): Item["status"] => {
  const normalized = String(value ?? "")
    .trim()
    .toUpperCase();
  if (normalized === "AVAILABLE") {
    return "available";
  }
  if (normalized === "IN_USE" || normalized === "RESERVED") {
    return "reserved";
  }
  if (normalized === "SCRAP" || normalized === "DAMAGED") {
    return "damaged";
  }
  if (normalized === "LOST" || normalized === "MISSING") {
    return "missing";
  }
  return "available";
};

const toScanCondition = (
  value: string | null | undefined,
): Item["condition"] => {
  const normalized = String(value ?? "")
    .trim()
    .toUpperCase();
  if (normalized === "EXCELLENT") {
    return "excellent";
  }
  if (normalized === "GOOD" || normalized === "BAIK") {
    return "good";
  }
  if (normalized === "FAIR" || normalized === "BEKAS") {
    return "fair";
  }
  if (normalized === "POOR" || normalized === "RUSAK") {
    return "poor";
  }
  return "good";
};

const getRecordId = (record: Record<string, unknown> | null | undefined) => {
  return Number(record?.id ?? record?.item_id ?? record?.location_id ?? 0);
};

const toUpper = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toUpperCase();

const isCodeMatch = (
  record: Record<string, unknown> | null | undefined,
  normalizedCode: string,
  keys: string[],
) => {
  if (!record) {
    return false;
  }

  return keys.some((key) => toUpper(record[key]) === normalizedCode);
};

const findByPayloadCandidates = async (
  path: string,
  payloadCandidates: Record<string, unknown>[],
) => {
  for (const payload of payloadCandidates) {
    const result = await postFiltered<{ data?: Record<string, unknown>[] }>(
      path,
      payload,
    ).catch(() => ({ data: [] }));

    if (result.data?.[0]) {
      return result.data[0];
    }
  }

  return null;
};

const findUnitByCode = async (normalizedCode: string) => {
  const payloadCandidates: Record<string, unknown>[] = [
    {
      unique_qr_code: normalizedCode,
      page: 1,
      perPage: 20,
    },
    {
      qr_code: normalizedCode,
      page: 1,
      perPage: 20,
    },
    {
      code: normalizedCode,
      page: 1,
      perPage: 20,
    },
  ];

  for (const payload of payloadCandidates) {
    const result = await postFiltered<{ data?: Record<string, unknown>[] }>(
      resolvedScanItemApiConfig.itemUnitFilteredPath,
      payload,
    ).catch(() => ({ data: [] }));

    const matched = (result.data ?? []).find((record) =>
      isCodeMatch(record, normalizedCode, [
        "unique_qr_code",
        "uniqueQrCode",
        "qr_code",
        "qrCode",
        "code",
      ]),
    );

    if (matched) {
      return matched;
    }
  }

  return null;
};

const findItemByCode = async (normalizedCode: string) => {
  const numericId = Number(normalizedCode);

  const payloadCandidates: Record<string, unknown>[] = [
    {
      id: Number.isFinite(numericId) && numericId > 0 ? numericId : null,
      category_id: null,
      sku: null,
      internal_barcode: normalizedCode,
      name: null,
      brand: null,
      is_serialized: null,
      page: 1,
      perPage: 20,
    },
    {
      id: Number.isFinite(numericId) && numericId > 0 ? numericId : null,
      category_id: null,
      sku: normalizedCode,
      internal_barcode: null,
      name: null,
      brand: null,
      is_serialized: null,
      page: 1,
      perPage: 20,
    },
    {
      id: Number.isFinite(numericId) && numericId > 0 ? numericId : null,
      category_id: null,
      sku: null,
      internal_barcode: null,
      name: normalizedCode,
      brand: null,
      is_serialized: null,
      page: 1,
      perPage: 20,
    },
  ];

  for (const payload of payloadCandidates) {
    const result = await postFiltered<{ data?: Record<string, unknown>[] }>(
      resolvedScanItemApiConfig.itemFilteredPath,
      payload,
    ).catch(() => ({ data: [] }));

    const matched = (result.data ?? []).find((record) => {
      if (Number.isFinite(numericId) && numericId > 0) {
        const recordId = Number(record.id ?? record.item_id ?? 0);
        if (recordId === numericId) {
          return true;
        }
      }

      return isCodeMatch(record, normalizedCode, [
        "internal_barcode",
        "internalBarcode",
        "sku",
        "name",
      ]);
    });

    if (matched) {
      return matched;
    }
  }

  return null;
};

const findItemById = async (itemId: number) => {
  if (itemId <= 0) {
    return null;
  }

  return findByPayloadCandidates(resolvedScanItemApiConfig.itemFilteredPath, [
    {
      id: itemId,
      category_id: null,
      sku: null,
      internal_barcode: null,
      name: null,
      brand: null,
      is_serialized: null,
      page: 1,
      perPage: 1,
    },
  ]);
};

const findInventoryByItem = async (params: {
  itemId: number;
  locationId: number;
  conditionId: number;
}) => {
  if (params.itemId <= 0) {
    return null;
  }

  return findByPayloadCandidates(
    resolvedScanItemApiConfig.inventoryFilteredPath,
    [
      {
        item_id: params.itemId,
        location_id: params.locationId > 0 ? params.locationId : null,
        condition_id: params.conditionId > 0 ? params.conditionId : null,
        page: 1,
        perPage: 1,
      },
      {
        item_id: params.itemId,
        location_id: null,
        condition_id: null,
        page: 1,
        perPage: 1,
      },
    ],
  );
};

const findLocationById = async (locationId: number) => {
  if (locationId <= 0) {
    return null;
  }

  return findByPayloadCandidates(
    resolvedScanItemApiConfig.locationFilteredPath,
    [
      {
        id: locationId,
        rack_code: null,
        code: null,
        page: 1,
        perPage: 1,
      },
      {
        location_id: locationId,
        rack_code: null,
        code: null,
        page: 1,
        perPage: 1,
      },
      {
        id: [locationId],
        page: 1,
        perPage: 1,
      },
    ],
  );
};

const findConditionById = async (conditionId: number) => {
  if (conditionId <= 0) {
    return null;
  }

  return findByPayloadCandidates(
    resolvedScanItemApiConfig.itemConditionFilteredPath,
    [
      {
        id: conditionId,
        name: null,
        page: 1,
        perPage: 1,
      },
      {
        id: [conditionId],
        page: 1,
        perPage: 1,
      },
    ],
  );
};

export const fetchItemByBarcode = async (
  barcode: string,
): Promise<Item | null> => {
  const normalizedBarcode = normalizeScanValue(barcode);
  if (!normalizedBarcode) {
    return null;
  }

  const unit = await findUnitByCode(normalizedBarcode);
  const directItem = unit ? null : await findItemByCode(normalizedBarcode);
  if (!unit && !directItem) {
    return null;
  }

  const itemId = Number(
    unit?.item_id ?? unit?.itemId ?? directItem?.id ?? directItem?.item_id ?? 0,
  );
  const locationId = Number(
    unit?.current_location_id ??
      unit?.currentLocationId ??
      unit?.location_id ??
      directItem?.location_id ??
      0,
  );
  const conditionId = Number(
    unit?.condition_id ?? unit?.conditionId ?? directItem?.condition_id ?? 0,
  );

  const [itemRecordFromId, inventoryRecord] = await Promise.all([
    itemId > 0 && !directItem ? findItemById(itemId) : Promise.resolve(null),
    findInventoryByItem({ itemId, locationId, conditionId }),
  ]);

  const itemRecord = directItem ?? itemRecordFromId ?? null;
  const resolvedLocationId = Number(
    locationId ||
      inventoryRecord?.location_id ||
      inventoryRecord?.current_location_id ||
      0,
  );
  const resolvedConditionId = Number(
    conditionId || inventoryRecord?.condition_id || 0,
  );

  const [locationRecord, conditionRecord] = await Promise.all([
    findLocationById(resolvedLocationId),
    findConditionById(resolvedConditionId),
  ]);

  return {
    id: String(
      getRecordId(unit ?? undefined) ||
        getRecordId(itemRecord) ||
        normalizedBarcode,
    ),
    name: String(
      itemRecord?.name ??
        itemRecord?.item_name ??
        unit?.item_name ??
        unit?.itemName ??
        "Item",
    ),
    sku: String(itemRecord?.sku ?? unit?.sku ?? "-"),
    barcode: normalizedBarcode,
    quantity: Number(inventoryRecord?.quantity ?? unit?.quantity ?? 0),
    location: {
      rack: String(
        inventoryRecord?.rack_code ??
          inventoryRecord?.rackCode ??
          locationRecord?.rack_code ??
          locationRecord?.rackCode ??
          unit?.rack_code ??
          unit?.rackCode ??
          "-",
      ),
      shelf: String(
        inventoryRecord?.room_name ??
          inventoryRecord?.roomName ??
          locationRecord?.room_name ??
          locationRecord?.roomName ??
          "-",
      ),
      position: String(
        inventoryRecord?.position ??
          inventoryRecord?.bin_code ??
          unit?.position ??
          "-",
      ),
    },
    status: toScanStatus(
      String(
        unit?.status ?? itemRecord?.status ?? inventoryRecord?.status ?? "",
      ),
    ),
    condition: toScanCondition(
      String(
        conditionRecord?.name ??
          unit?.condition ??
          unit?.condition_name ??
          itemRecord?.condition ??
          "",
      ),
    ),
    lastUpdated: String(
      unit?.updated_at ??
        unit?.updatedAt ??
        itemRecord?.updated_at ??
        itemRecord?.updatedAt ??
        new Date().toISOString(),
    ),
    warehouse: String(
      locationRecord?.warehouse_name ?? locationRecord?.room_name ?? "Gudang",
    ),
  };
};

export const updateItemStatus = async (
  itemId: string,
  status: "available" | "reserved" | "damaged" | "missing",
): Promise<Item | null> => {
  const backendStatus =
    status === "available"
      ? "AVAILABLE"
      : status === "reserved"
        ? "IN_USE"
        : status === "damaged"
          ? "SCRAP"
          : "LOST";

  await apiRequest<{ data?: Record<string, unknown> }>(
    replacePathParams(resolvedScanItemApiConfig.itemUnitUpdatePath, {
      id: itemId,
    }),
    {
      method: "PUT",
      body: JSON.stringify({ status: backendStatus }),
    },
  );

  return null;
};

export const updateItemCondition = async (
  itemId: string,
  condition: "excellent" | "good" | "fair" | "poor",
): Promise<Item | null> => {
  const backendConditionName =
    condition === "excellent"
      ? "EXCELLENT"
      : condition === "good"
        ? "GOOD"
        : condition === "fair"
          ? "FAIR"
          : "POOR";

  await apiRequest<{ data?: Record<string, unknown> }>(
    replacePathParams(resolvedScanItemApiConfig.itemUnitUpdatePath, {
      id: itemId,
    }),
    {
      method: "PUT",
      body: JSON.stringify({ condition_name: backendConditionName }),
    },
  );

  return null;
};
