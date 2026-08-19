import Constants from "expo-constants";
import { normalizeScanValue } from "../constants/scanNormalizer";
import { apiRequest, appendImageToFormData, postFiltered } from "./apiClient";

// ============================================================================
// TYPES
// ============================================================================

export type OpnameSession = {
  id: number;
  title: string;
  status: "OPEN" | "CLOSED" | string;
  created_at?: string;
  updated_at?: string;
};

export type OpnameDetail = {
  id: number;
  session_id: number;
  item_id: number;
  unit_id: number | null;
  location_id: number;
  system_qty: number;
  physical_qty: number;
  discrepancy: number; // physical_qty - system_qty
  evidence_photo: string | null;
  session_title?: string;
  item_name?: string;
  unique_qr_code?: string;
  rack_code?: string;
  created_at?: string;
  updated_at?: string;
};

export type InventoryItem = {
  id: number;
  item_id: number;
  location_id: number;
  condition_id: number;
  quantity: number;
  item_name?: string;
  rack_code?: string;
};

// ============================================================================
// CONFIG
// ============================================================================

type OpnameApiConfig = {
  opnameSessionCreatePath: string;
  opnameSessionFilteredPath: string;
  opnameSessionUpdatePath: string;
  opnameDetailCreatePath: string;
  opnameDetailFilteredPath: string;
  opnameDetailUpdatePath: string;
  inventoryFilteredPath: string;
  locationFilteredPath: string;
  itemUnitFilteredPath: string;
  itemFilteredPath: string;
};

const locationApiExtra =
  (Constants.expoConfig?.extra?.locationApi as
    | { filteredPath?: string }
    | undefined) ?? {};

const itemUnitApiExtra =
  (Constants.expoConfig?.extra?.itemUnitApi as
    | { filteredPath?: string }
    | undefined) ?? {};

const inboundApiExtra =
  (Constants.expoConfig?.extra?.inboundApi as
    | { itemFilteredPath?: string }
    | undefined) ?? {};

const defaultOpnameApiConfig: OpnameApiConfig = {
  opnameSessionCreatePath: "/opname-session",
  opnameSessionFilteredPath: "/opname-session/filtered",
  opnameSessionUpdatePath: "/opname-session/:id",
  opnameDetailCreatePath: "/opname-detail",
  opnameDetailFilteredPath: "/opname-detail/filtered",
  opnameDetailUpdatePath: "/opname-detail/:id",
  inventoryFilteredPath: "/inventory/filtered",
  locationFilteredPath: locationApiExtra.filteredPath ?? "/location/filtered",
  itemUnitFilteredPath: itemUnitApiExtra.filteredPath ?? "/item-unit/filtered",
  itemFilteredPath: inboundApiExtra.itemFilteredPath ?? "/item/filtered",
};

const resolvedOpnameApiConfig: OpnameApiConfig = {
  ...defaultOpnameApiConfig,
  ...((Constants.expoConfig?.extra?.opnameApi as
    | Partial<OpnameApiConfig>
    | undefined) ?? {}),
};

const toNumber = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const toUpper = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toUpperCase();

export type ResolvedRackScan = {
  locationId: number;
  rackCode: string;
};

export type ResolvedItemScan = {
  unitId: number | null;
  itemId: number;
  locationId: number;
  uniqueQrCode: string;
  itemName?: string;
};

// ============================================================================
// OPNAME SESSIONS
// ============================================================================

/**
 * Fetch all opname sessions (active/open by default)
 */
export const fetchOpnameSessions = async (filters?: {
  status?: string;
}): Promise<OpnameSession[]> => {
  try {
    const result = await postFiltered<{ data: OpnameSession[]; total: number }>(
      resolvedOpnameApiConfig.opnameSessionFilteredPath,
      {
        status: filters?.status || "OPEN",
        page: 1,
        perPage: 50,
      },
    );
    return result.data || [];
  } catch (error) {
    console.error("Error fetching opname sessions:", error);
    return [];
  }
};

/**
 * Create a new opname session
 */
export const createOpnameSession = async (params?: {
  title?: string;
  status?: string;
}): Promise<OpnameSession | null> => {
  try {
    const result = await apiRequest<{ data: OpnameSession }>(
      resolvedOpnameApiConfig.opnameSessionCreatePath,
      {
        method: "POST",
        body: JSON.stringify({
          title:
            params?.title || `Opname ${new Date().toLocaleString("id-ID")}`,
          status: params?.status || "OPEN",
        }),
      },
    );
    return result.data || null;
  } catch (error) {
    console.error("Error creating opname session:", error);
    return null;
  }
};

/**
 * Update opname session (typically to change status OPEN -> CLOSED)
 */
export const updateOpnameSession = async (
  sessionId: number,
  updates: { status?: string; title?: string },
): Promise<boolean> => {
  try {
    const path = resolvedOpnameApiConfig.opnameSessionUpdatePath.replace(
      ":id",
      String(sessionId),
    );
    await apiRequest(path, {
      method: "PUT",
      body: JSON.stringify(updates),
    });
    return true;
  } catch (error) {
    console.error("Error updating opname session:", error);
    return false;
  }
};

// ============================================================================
// OPNAME DETAILS
// ============================================================================

/**
 * Fetch opname details for a session
 */
export const fetchOpnameDetails = async (filters?: {
  sessionId?: number;
  itemId?: number;
  locationId?: number;
  page?: number;
  perPage?: number;
}): Promise<OpnameDetail[]> => {
  try {
    const result = await postFiltered<{
      data: OpnameDetail[];
      total: number;
    }>(resolvedOpnameApiConfig.opnameDetailFilteredPath, {
      session_id: filters?.sessionId,
      item_id: filters?.itemId,
      location_id: filters?.locationId,
      page: filters?.page || 1,
      perPage: filters?.perPage || 50,
    });
    return result.data || [];
  } catch (error) {
    console.error("Error fetching opname details:", error);
    return [];
  }
};

/**
 * Create a single opname detail entry
 */
export const createOpnameDetail = async (detail: {
  session_id: number;
  item_id: number;
  unit_id?: number | null;
  location_id: number;
  system_qty: number;
  physical_qty: number;
  discrepancy: number;
  evidence_photo?: string | null;
  imageUri?: string;
}): Promise<OpnameDetail | null> => {
  try {
    const imageUri = detail.imageUri?.trim() || "";
    const formData = new FormData();
    formData.append("session_id", String(detail.session_id));
    formData.append("item_id", String(detail.item_id));
    // Keep unit_id optional as text field (empty string when no resolved unit)
    formData.append(
      "unit_id",
      typeof detail.unit_id === "number" && detail.unit_id > 0
        ? String(detail.unit_id)
        : "",
    );
    formData.append("location_id", String(detail.location_id));
    formData.append("system_qty", String(detail.system_qty));
    formData.append("physical_qty", String(detail.physical_qty));
    formData.append("discrepancy", String(detail.discrepancy));

    if (imageUri) {
      appendImageToFormData(formData, "image", imageUri, "opname-detail");
    }

    const result = await apiRequest<{ data: OpnameDetail }>(
      resolvedOpnameApiConfig.opnameDetailCreatePath,
      {
        method: "POST",
        body: formData,
      },
    );
    return result.data || null;
  } catch (error) {
    console.error("Error creating opname detail:", error);
    return null;
  }
};

/**
 * Batch create multiple opname details
 * We'll call createOpnameDetail for each detail sequentially
 */
export const batchCreateOpnameDetails = async (
  details: {
    session_id: number;
    item_id: number;
    unit_id?: number | null;
    location_id: number;
    system_qty: number;
    physical_qty: number;
    discrepancy: number;
    evidence_photo?: string | null;
  }[],
): Promise<OpnameDetail[]> => {
  const created: OpnameDetail[] = [];

  for (const detail of details) {
    const result = await createOpnameDetail(detail);
    if (result) {
      created.push(result);
    }
  }

  return created;
};

/**
 * Update an opname detail entry
 */
export const updateOpnameDetail = async (
  detailId: number,
  updates: {
    system_qty?: number;
    physical_qty?: number;
    discrepancy?: number;
    evidence_photo?: string | null;
  },
): Promise<boolean> => {
  try {
    const path = resolvedOpnameApiConfig.opnameDetailUpdatePath.replace(
      ":id",
      String(detailId),
    );
    await apiRequest(path, {
      method: "PUT",
      body: JSON.stringify(updates),
    });
    return true;
  } catch (error) {
    console.error("Error updating opname detail:", error);
    return false;
  }
};

// ============================================================================
// INVENTORY (System Stock)
// ============================================================================

/**
 * Get inventory for a specific location to determine system stock
 */
export const getInventoryByLocation = async (
  locationId: number,
  itemId?: number,
): Promise<InventoryItem[]> => {
  try {
    const result = await postFiltered<{
      data: InventoryItem[];
      total: number;
    }>(resolvedOpnameApiConfig.inventoryFilteredPath, {
      location_id: locationId,
      item_id: itemId,
      page: 1,
      perPage: 100,
    });
    return result.data || [];
  } catch (error) {
    console.error("Error fetching inventory:", error);
    return [];
  }
};

/**
 * Get total system stock for a location
 */
export const getSystemStockForLocation = async (
  locationId: number,
): Promise<number> => {
  try {
    const inventory = await getInventoryByLocation(locationId);
    return inventory.reduce((total, item) => total + (item.quantity || 0), 0);
  } catch (error) {
    console.error("Error calculating system stock:", error);
    return 0;
  }
};

// ============================================================================
// HELPERS
// ============================================================================

/**
 * Calculate discrepancy: physical - system
 * Positive = surplus, Negative = deficit
 */
export const calculateDiscrepancy = (
  physical_qty: number,
  system_qty: number,
): number => {
  return physical_qty - system_qty;
};

/**
 * Format opname detail for display
 */
export const formatOpnameDetail = (detail: OpnameDetail): OpnameDetail => ({
  ...detail,
  discrepancy:
    detail.discrepancy ??
    calculateDiscrepancy(detail.physical_qty, detail.system_qty),
});

// ============================================================================
// LOCATIONS (RACKS)
// ============================================================================

export type Location = {
  id: number;
  rack_code: string;
  location_type?: string;
  item_count?: number;
  created_at?: string;
  updated_at?: string;
};

/**
 * Fetch all locations/racks from backend
 */
export const fetchLocations = async (): Promise<Location[]> => {
  try {
    const result = await postFiltered<{
      data: Location[];
      total: number;
    }>(resolvedOpnameApiConfig.locationFilteredPath, {
      page: 1,
      perPage: 100,
    });
    return result.data || [];
  } catch (error) {
    console.error("Error fetching locations:", error);
    return [];
  }
};

/**
 * Convert Location to RackStockConfig for compatibility with StockScreen
 */
export const convertLocationToRackConfig = (
  location: Location,
  systemStock: number,
): any => ({
  rackId: location.rack_code || `RAK-${location.id}`,
  itemName: location.location_type || "Lokasi Stok",
  systemStock,
  expectedQrs: [], // Would need to fetch from inventory/item-units
});

/**
 * Resolve scanned rack QR/code into location id.
 */
export const fetchLocationByRackCode = async (
  rawRackCode: string,
): Promise<ResolvedRackScan | null> => {
  const normalizedRackCode = normalizeScanValue(rawRackCode);
  if (!normalizedRackCode) {
    return null;
  }

  const payloadCandidates: Record<string, unknown>[] = [
    {
      rack_code: normalizedRackCode,
      code: null,
      page: 1,
      perPage: 20,
    },
    {
      rack_code: null,
      code: normalizedRackCode,
      page: 1,
      perPage: 20,
    },
    {
      id: toNumber(normalizedRackCode) || null,
      rack_code: null,
      code: null,
      page: 1,
      perPage: 20,
    },
  ];

  for (const payload of payloadCandidates) {
    const result = await postFiltered<{ data?: Record<string, unknown>[] }>(
      resolvedOpnameApiConfig.locationFilteredPath,
      payload,
    ).catch(() => ({ data: [] }));

    const matched = (result.data ?? []).find((row) => {
      if (toUpper(row.rack_code) === normalizedRackCode) {
        return true;
      }
      if (toUpper(row.rackCode) === normalizedRackCode) {
        return true;
      }
      if (toUpper(row.code) === normalizedRackCode) {
        return true;
      }

      return false;
    });

    if (matched) {
      const locationId =
        toNumber(matched.id) || toNumber(matched.location_id) || 0;
      if (locationId > 0) {
        return {
          locationId,
          rackCode: String(
            matched.rack_code ?? matched.rackCode ?? normalizedRackCode,
          )
            .trim()
            .toUpperCase(),
        };
      }
    }
  }

  return null;
};

/**
 * Resolve scanned item QR/code into unit id and item id.
 */
export const fetchItemUnitByQrCode = async (
  rawQrCode: string,
): Promise<ResolvedItemScan | null> => {
  const normalizedQrCode = normalizeScanValue(rawQrCode);
  if (!normalizedQrCode) {
    return null;
  }

  const payloadCandidates: Record<string, unknown>[] = [
    {
      unique_qr_code: normalizedQrCode,
      qr_code: null,
      code: null,
      page: 1,
      perPage: 20,
    },
    {
      unique_qr_code: null,
      qr_code: normalizedQrCode,
      code: null,
      page: 1,
      perPage: 20,
    },
    {
      unique_qr_code: null,
      qr_code: null,
      code: normalizedQrCode,
      page: 1,
      perPage: 20,
    },
  ];

  for (const payload of payloadCandidates) {
    const result = await postFiltered<{ data?: Record<string, unknown>[] }>(
      resolvedOpnameApiConfig.itemUnitFilteredPath,
      payload,
    ).catch(() => ({ data: [] }));

    const matched = (result.data ?? []).find((row) => {
      if (toUpper(row.unique_qr_code) === normalizedQrCode) {
        return true;
      }
      if (toUpper(row.uniqueQrCode) === normalizedQrCode) {
        return true;
      }
      if (toUpper(row.qr_code) === normalizedQrCode) {
        return true;
      }
      if (toUpper(row.qrCode) === normalizedQrCode) {
        return true;
      }
      if (toUpper(row.code) === normalizedQrCode) {
        return true;
      }

      return false;
    });

    if (matched) {
      const unitId = toNumber(matched.id) || toNumber(matched.unit_id) || 0;
      const itemId = toNumber(matched.item_id) || toNumber(matched.itemId) || 0;
      const locationId =
        toNumber(matched.current_location_id) ||
        toNumber(matched.currentLocationId) ||
        toNumber(matched.location_id) ||
        0;

      if (unitId > 0 && itemId > 0) {
        return {
          unitId,
          itemId,
          locationId,
          uniqueQrCode: String(
            matched.unique_qr_code ??
              matched.uniqueQrCode ??
              matched.qr_code ??
              matched.qrCode ??
              normalizedQrCode,
          )
            .trim()
            .toUpperCase(),
          itemName:
            typeof matched.item_name === "string"
              ? matched.item_name
              : typeof matched.itemName === "string"
                ? matched.itemName
                : undefined,
        };
      }
    }
  }

  // Fallback untuk QR yang berasal dari tabel items (internal_barcode, sku, id, name)
  const numericId = toNumber(normalizedQrCode);
  const itemPayloadCandidates: Record<string, unknown>[] = [
    {
      id: numericId > 0 ? numericId : null,
      category_id: null,
      sku: null,
      internal_barcode: normalizedQrCode,
      name: null,
      brand: null,
      is_serialized: null,
      page: 1,
      perPage: 20,
    },
    {
      id: numericId > 0 ? numericId : null,
      category_id: null,
      sku: normalizedQrCode,
      internal_barcode: null,
      name: null,
      brand: null,
      is_serialized: null,
      page: 1,
      perPage: 20,
    },
    {
      id: numericId > 0 ? numericId : null,
      category_id: null,
      sku: null,
      internal_barcode: null,
      name: normalizedQrCode,
      brand: null,
      is_serialized: null,
      page: 1,
      perPage: 20,
    },
  ];

  for (const payload of itemPayloadCandidates) {
    const result = await postFiltered<{ data?: Record<string, unknown>[] }>(
      resolvedOpnameApiConfig.itemFilteredPath,
      payload,
    ).catch(() => ({ data: [] }));

    const matchedItem = (result.data ?? []).find((row) => {
      const rowId = toNumber(row.id) || toNumber(row.item_id);
      if (numericId > 0 && rowId === numericId) {
        return true;
      }

      if (toUpper(row.internal_barcode) === normalizedQrCode) {
        return true;
      }
      if (toUpper(row.internalBarcode) === normalizedQrCode) {
        return true;
      }
      if (toUpper(row.sku) === normalizedQrCode) {
        return true;
      }
      if (toUpper(row.name) === normalizedQrCode) {
        return true;
      }

      return false;
    });

    if (matchedItem) {
      const itemId = toNumber(matchedItem.id) || toNumber(matchedItem.item_id);
      if (itemId > 0) {
        return {
          unitId: null,
          itemId,
          locationId:
            toNumber(matchedItem.location_id) ||
            toNumber(matchedItem.current_location_id) ||
            0,
          uniqueQrCode: normalizedQrCode,
          itemName:
            typeof matchedItem.name === "string"
              ? matchedItem.name
              : typeof matchedItem.item_name === "string"
                ? matchedItem.item_name
                : undefined,
        };
      }
    }
  }

  return null;
};

/**
 * Resolve one unit id by item and optional location.
 * Used when barcode comes from item master (internal_barcode) and not item_units.
 */
export const resolveUnitIdByItem = async (params: {
  itemId: number;
  locationId?: number;
}): Promise<number | null> => {
  if (!params.itemId) {
    return null;
  }

  const payloadCandidates: Record<string, unknown>[] = [
    {
      item_id: params.itemId,
      current_location_id: params.locationId || null,
      location_id: null,
      unique_qr_code: null,
      status: null,
      condition_id: null,
      page: 1,
      perPage: 50,
    },
    {
      item_id: params.itemId,
      current_location_id: null,
      location_id: params.locationId || null,
      unique_qr_code: null,
      status: null,
      condition_id: null,
      page: 1,
      perPage: 50,
    },
    {
      item_id: params.itemId,
      current_location_id: null,
      location_id: null,
      unique_qr_code: null,
      status: null,
      condition_id: null,
      page: 1,
      perPage: 50,
    },
  ];

  for (const payload of payloadCandidates) {
    const result = await postFiltered<{ data?: Record<string, unknown>[] }>(
      resolvedOpnameApiConfig.itemUnitFilteredPath,
      payload,
    ).catch(() => ({ data: [] }));

    const candidates = result.data ?? [];
    if (candidates.length === 0) {
      continue;
    }

    const matchedByLocation = candidates.find((row) => {
      const rowItemId = toNumber(row.item_id) || toNumber(row.itemId);
      const rowLocationId =
        toNumber(row.current_location_id) ||
        toNumber(row.currentLocationId) ||
        toNumber(row.location_id);
      if (rowItemId !== params.itemId) {
        return false;
      }

      if (!params.locationId) {
        return true;
      }

      return rowLocationId === params.locationId;
    });

    const fallback = matchedByLocation ?? candidates[0];
    const unitId = toNumber(fallback.id) || toNumber(fallback.unit_id);
    if (unitId > 0) {
      return unitId;
    }
  }

  return null;
};

// ============================================================================
// OPNAME HISTORY & AUDIT DATA
// ============================================================================

/**
 * Fetch all opname details for a session (used as audit history)
 */
export const fetchOpnameDetailsBySession = async (
  sessionId: number,
  filters?: {
    locationId?: number;
    page?: number;
    perPage?: number;
  },
): Promise<{
  data: OpnameDetail[];
  total: number;
}> => {
  try {
    const result = await postFiltered<{
      data: OpnameDetail[];
      total: number;
    }>(resolvedOpnameApiConfig.opnameDetailFilteredPath, {
      session_id: sessionId,
      location_id: filters?.locationId,
      page: filters?.page || 1,
      perPage: filters?.perPage || 50,
    });
    return result;
  } catch (error) {
    console.error("Error fetching opname details by session:", error);
    return { data: [], total: 0 };
  }
};

/**
 * Get summary statistics for a location's audit across all sessions
 */
export const getLocationAuditStats = async (
  locationId: number,
): Promise<{
  totalAudits: number;
  avgDiscrepancy: number;
  lastAuditDate: string | null;
}> => {
  try {
    const result = await postFiltered<{
      data: OpnameDetail[];
      total: number;
    }>(resolvedOpnameApiConfig.opnameDetailFilteredPath, {
      location_id: locationId,
      page: 1,
      perPage: 100,
    });

    const details = result.data || [];
    const avgDiscrepancy =
      details.length > 0
        ? details.reduce((sum, d) => sum + (d.discrepancy || 0), 0) /
          details.length
        : 0;

    const lastEntry = details.sort(
      (a, b) =>
        (new Date(b.updated_at || "").getTime() || 0) -
        (new Date(a.updated_at || "").getTime() || 0),
    )[0];

    return {
      totalAudits: details.length,
      avgDiscrepancy: Math.round(avgDiscrepancy * 100) / 100,
      lastAuditDate: lastEntry?.updated_at || null,
    };
  } catch (error) {
    console.error("Error fetching location audit stats:", error);
    return {
      totalAudits: 0,
      avgDiscrepancy: 0,
      lastAuditDate: null,
    };
  }
};
