import Constants from "expo-constants";
import {
  apiRequest,
  appendImageToFormData,
  buildAssetUrl,
  postFiltered,
  replacePathParams,
} from "./apiClient";

type AdminApiConfig = {
  dashboardSummaryPath: string;
  itemFilteredPath: string;
  itemUnitFilteredPath: string;
  inventoryFilteredPath: string;
  exchangeRequestFilteredPath: string;
  exchangeRequestUpdatePath: string;
  stockTransactionFilteredPath: string;
  inboundBatchFilteredPath: string;
  opnameSessionFilteredPath: string;
  opnameDetailFilteredPath: string;
  opnameDetailUpdatePath: string;
};

const defaultAdminApiConfig: AdminApiConfig = {
  dashboardSummaryPath: "/dashboard/summary",
  itemFilteredPath:
    (
      Constants.expoConfig?.extra?.inboundApi as
        | { itemFilteredPath?: string }
        | undefined
    )?.itemFilteredPath ?? "/item/filtered",
  itemUnitFilteredPath:
    (
      Constants.expoConfig?.extra?.itemUnitApi as
        | { filteredPath?: string }
        | undefined
    )?.filteredPath ?? "/item-unit/filtered",
  inventoryFilteredPath: "/inventory/filtered",
  exchangeRequestFilteredPath: "/exchange-request/filtered",
  exchangeRequestUpdatePath: "/exchange-request/:id",
  stockTransactionFilteredPath: "/stock-transaction/filtered",
  inboundBatchFilteredPath: "/inbound-batch/filtered",
  opnameSessionFilteredPath: "/opname-session/filtered",
  opnameDetailFilteredPath: "/opname-detail/filtered",
  opnameDetailUpdatePath: "/opname-detail/:id",
};

const resolvedAdminApiConfig: AdminApiConfig = {
  ...defaultAdminApiConfig,
  ...((Constants.expoConfig?.extra?.adminApi as
    | Partial<AdminApiConfig>
    | undefined) ?? {}),
};

const toNumber = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const toStringOrEmpty = (value: unknown) =>
  value === null || value === undefined ? "" : String(value);

const toDisplayDate = (value: unknown) => {
  const raw = toStringOrEmpty(value);
  if (!raw) {
    return "-";
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return raw;
  }

  return parsed.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export type AdminDashboardStats = {
  totalItems: number;
  totalStock: number;
  inboundThisMonth: number;
  activeOpnames: number;
  pendingExchange: number;
  lowStockCount: number;
  transactionsThisMonth: {
    type: string;
    totalTransactions: number;
    totalQuantity: number;
  }[];
  lowStockItems: {
    id: string;
    name: string;
    sku: string;
    minStock: number;
    currentStock: number;
  }[];
  exchangeStats: {
    status: string;
    total: number;
  }[];
  recentActivities: {
    type: string;
    quantity: number;
    itemName: string;
    createdAt: string;
  }[];
  unitStatus: {
    status: string;
    total: number;
  }[];
  stockConditions: {
    conditionName: string;
    totalQty: number;
  }[];
};

export type AdminDashboardItemFlow = {
  key: string;
  itemId: string;
  itemName: string;
  sku: string;
  itemType: string;
  imageUrl: string | null;
  minStock: number;
  is_serialized: boolean;
  totalIn: number;
  totalOut: number;
  totalOverall: number;
  unitStatusSummary: {
    status: string;
    total: number;
  }[];
  inventorySummary: {
    rackCode: string;
    conditionName: string;
    quantity: number;
  }[];
};

export type AdminItemUnitTransaction = {
  unitId: string;
  uniqueQrCode: string;
  status: string;
  itemName: string;
  latestTransactionType: string;
  latestTransactionAt: string;
  photoEvidenceUrl: string | null;
};

export type AdminExchangeRequest = {
  id: string;
  reqNumber: string;
  requesterName: string;
  vehicleId: string;
  status: string;
  requestedAt: string;
  reqDocUrl: string | null;
};

export type ExchangePhotoEvidence = {
  id: string;
  type: string;
  photoUrl: string | null;
  sourceLabel: string;
  createdAt: string;
};

export type AdminInboundBatch = {
  id: string;
  batchCode: string;
  supplierName: string;
  status: string;
  createdAt: string;
};

export type AdminInboundTransactionDetail = {
  id: string;
  itemName: string;
  qty: number;
  type: string;
  photoEvidenceUrl: string | null;
  createdAt: string;
};

export type AdminOpnameSession = {
  id: number;
  title: string;
  status: string;
  createdAt: string;
};

export type AdminOpnameDiscrepancyDetail = {
  id: number;
  sessionId: number;
  itemName: string;
  rackCode: string;
  systemQty: number;
  physicalQty: number;
  discrepancy: number;
  approvalStatus: string;
  createdAt: string;
};

const pickPhotoUrl = (item: Record<string, unknown>): string | null => {
  const direct =
    item.photo_evidence_url ??
    item.photoEvidenceUrl ??
    item.evidence_photo ??
    item.photo_url;

  const raw = toStringOrEmpty(direct).trim();
  if (!raw) {
    return null;
  }

  return buildAssetUrl(raw) ?? raw;
};

const normalizeExchangeRequest = (
  item: Record<string, unknown>,
): AdminExchangeRequest => {
  const requestedAtRaw =
    item.requested_at ?? item.requestedAt ?? item.created_at ?? item.createdAt;
  const rawReqDoc = toStringOrEmpty(item.req_doc_url ?? item.reqDocUrl).trim();

  return {
    id: toStringOrEmpty(item.id ?? item.request_id),
    reqNumber: toStringOrEmpty(item.req_number ?? item.reqNumber),
    requesterName: toStringOrEmpty(
      item.requester_name ?? item.requesterName ?? item.customer_name,
    ),
    vehicleId: toStringOrEmpty(item.vehicle_id ?? item.vehicleId),
    status: toStringOrEmpty(item.status || "PENDING"),
    requestedAt: toDisplayDate(requestedAtRaw),
    reqDocUrl: rawReqDoc ? (buildAssetUrl(rawReqDoc) ?? rawReqDoc) : null,
  };
};

const normalizeInboundBatch = (
  item: Record<string, unknown>,
): AdminInboundBatch => {
  const batchCode = toStringOrEmpty(
    item.batch_number ??
      item.batchNumber ??
      item.batch_code ??
      item.batchCode ??
      item.id,
  );

  return {
    id: toStringOrEmpty(item.id ?? batchCode),
    batchCode,
    supplierName: toStringOrEmpty(
      item.supplier_name ?? item.supplierName ?? item.supplier ?? "-",
    ),
    status: toStringOrEmpty(item.status ?? "-") || "-",
    createdAt: toDisplayDate(item.created_at ?? item.createdAt),
  };
};

const normalizeInboundTransaction = (
  item: Record<string, unknown>,
): AdminInboundTransactionDetail => ({
  id: toStringOrEmpty(item.id ?? item.transaction_id),
  itemName: toStringOrEmpty(item.item_name ?? item.itemName ?? "-"),
  qty: toNumber(item.quantity ?? item.qty, 0),
  type: toStringOrEmpty(item.type ?? "-") || "-",
  photoEvidenceUrl: pickPhotoUrl(item),
  createdAt: toDisplayDate(item.created_at ?? item.createdAt),
});

const normalizeOpnameSession = (
  item: Record<string, unknown>,
): AdminOpnameSession => ({
  id: toNumber(item.id, 0),
  title: toStringOrEmpty(item.title || `Session ${toStringOrEmpty(item.id)}`),
  status: toStringOrEmpty(item.status || "OPEN"),
  createdAt: toDisplayDate(item.created_at ?? item.createdAt),
});

const normalizeOpnameDetail = (
  item: Record<string, unknown>,
): AdminOpnameDiscrepancyDetail => {
  const approvalStatusRaw = toStringOrEmpty(
    item.approval_status ??
      item.adjustment_status ??
      (item.approved === true ? "APPROVED" : "PENDING"),
  );

  return {
    id: toNumber(item.id, 0),
    sessionId: toNumber(item.session_id ?? item.sessionId, 0),
    itemName: toStringOrEmpty(item.item_name ?? item.itemName ?? "-"),
    rackCode: toStringOrEmpty(item.rack_code ?? item.rackCode ?? "-"),
    systemQty: toNumber(item.system_qty ?? item.systemQty, 0),
    physicalQty: toNumber(item.physical_qty ?? item.physicalQty, 0),
    discrepancy: toNumber(item.discrepancy, 0),
    approvalStatus: approvalStatusRaw || "PENDING",
    createdAt: toDisplayDate(item.created_at ?? item.createdAt),
  };
};

const toObjectArray = (value: unknown): Record<string, unknown>[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter(
    (item): item is Record<string, unknown> =>
      typeof item === "object" && item !== null,
  );
};

const resolveItemConditionName = (
  value: unknown,
  conditionMapById: Map<number, string>,
  conditionIdValue: unknown,
): string => {
  const direct = toStringOrEmpty(value).trim();
  const conditionId = toNumber(conditionIdValue, 0);
  const mapped = toStringOrEmpty(
    conditionId > 0 ? (conditionMapById.get(conditionId) ?? "") : "",
  ).trim();
  const resolved = mapped || direct;
  return resolved ? resolved.toUpperCase() : "UNKNOWN";
};

const buildFlowKey = (itemId: string, itemName: string) => {
  return itemId || itemName.toUpperCase();
};

const pickItemPhotoUrl = (item: Record<string, unknown>): string | null => {
  const raw = toStringOrEmpty(
    item.image_url ??
      item.imageUrl ??
      item.image ??
      item.photo_url ??
      item.photoUrl ??
      item.thumbnail_url ??
      item.thumbnailUrl,
  ).trim();

  if (!raw) {
    return null;
  }

  return buildAssetUrl(raw) ?? raw;
};

const fetchAllFilteredRows = async (
  path: string,
  basePayload: Record<string, unknown>,
  options?: { perPage?: number; maxPages?: number },
) => {
  const perPage = options?.perPage ?? 200;
  const maxPages = options?.maxPages ?? 8;
  const rows: Record<string, unknown>[] = [];

  for (let page = 1; page <= maxPages; page += 1) {
    const response = await postFiltered<{ total?: unknown; data?: unknown }>(
      path,
      {
        ...basePayload,
        page,
        perPage,
      },
    );

    const data = toObjectArray(response.data);
    rows.push(...data);

    const total = toNumber(response.total, Number.NaN);
    if (data.length === 0) {
      break;
    }

    if (Number.isFinite(total) && rows.length >= total) {
      break;
    }

    if (data.length < perPage) {
      break;
    }
  }

  return rows;
};

export const fetchAdminDashboardStats =
  async (): Promise<AdminDashboardStats> => {
    const response = await apiRequest<{
      data?: Record<string, unknown>;
    }>(resolvedAdminApiConfig.dashboardSummaryPath, {
      method: "GET",
    });

    const summary =
      response.data && typeof response.data === "object"
        ? response.data
        : ((response as Record<string, unknown>) ?? {});

    const transactionsThisMonth = toObjectArray(
      summary.transactions_this_month,
    ).map((item) => ({
      type: toStringOrEmpty(item.type || "-").toUpperCase(),
      totalTransactions: toNumber(item.total_trx, 0),
      totalQuantity: toNumber(item.total_qty, 0),
    }));

    const lowStockItems = toObjectArray(summary.low_stock_items).map(
      (item) => ({
        id: toStringOrEmpty(item.id),
        name: toStringOrEmpty(item.name || "-"),
        sku: toStringOrEmpty(item.sku || "-"),
        minStock: toNumber(item.min_stock, 0),
        currentStock: toNumber(item.current_stock, 0),
      }),
    );

    const exchangeStats = toObjectArray(summary.exchange_stats).map((item) => ({
      status: toStringOrEmpty(item.status || "UNKNOWN").toUpperCase(),
      total: toNumber(item.total, 0),
    }));

    const recentActivities = toObjectArray(summary.recent_activities).map(
      (item) => ({
        type: toStringOrEmpty(item.type || "-").toUpperCase(),
        quantity: toNumber(item.quantity, 0),
        itemName: toStringOrEmpty(item.item_name || "-"),
        createdAt: toDisplayDate(item.created_at ?? item.createdAt),
      }),
    );

    const unitStatus = toObjectArray(summary.unit_status).map((item) => ({
      status: toStringOrEmpty(item.status || "UNKNOWN").toUpperCase(),
      total: toNumber(item.total, 0),
    }));

    const stockConditions = toObjectArray(summary.stock_conditions).map(
      (item) => ({
        conditionName: toStringOrEmpty(
          item.condition_name || "-",
        ).toUpperCase(),
        totalQty: toNumber(item.total_qty, 0),
      }),
    );

    const pendingExchange = exchangeStats.find(
      (item) => item.status === "PENDING",
    )?.total;

    return {
      totalItems: toNumber(summary.total_items, 0),
      totalStock: toNumber(summary.total_stock, 0),
      inboundThisMonth: toNumber(summary.inbound_this_month, 0),
      activeOpnames: toNumber(summary.active_opnames, 0),
      pendingExchange: toNumber(pendingExchange, 0),
      lowStockCount: lowStockItems.length,
      transactionsThisMonth,
      lowStockItems,
      exchangeStats,
      recentActivities,
      unitStatus,
      stockConditions,
    };
  };

export const fetchAdminDashboardItemFlows = async (): Promise<
  AdminDashboardItemFlow[]
> => {
  const itemConditionFilteredPath =
    (
      Constants.expoConfig?.extra?.itemConditionApi as
        | { filteredPath?: string }
        | undefined
    )?.filteredPath ?? "/item-condition/filtered";

  const [items, itemUnits, inventories, conditionResponse] = await Promise.all([
    fetchAllFilteredRows(resolvedAdminApiConfig.itemFilteredPath, {
      id: null,
      category_id: null,
      sku: null,
      internal_barcode: null,
      name: null,
      brand: null,
      is_serialized: null,
    }),
    fetchAllFilteredRows(resolvedAdminApiConfig.itemUnitFilteredPath, {
      id: null,
      item_id: null,
      unique_qr_code: null,
      status: null,
      condition_id: null,
      current_location_id: null,
    }),
    fetchAllFilteredRows(resolvedAdminApiConfig.inventoryFilteredPath, {
      id: null,
      item_id: null,
      location_id: null,
      condition_id: null,
    }),
    postFiltered<{ data?: unknown }>(itemConditionFilteredPath, {
      id: null,
      name: null,
      page: 1,
      perPage: 100,
    }).catch(() => ({ data: [] })),
  ]);

  const conditionMapById = new Map<number, string>();
  toObjectArray(conditionResponse.data).forEach((condition) => {
    const conditionId = toNumber(condition.id, 0);
    if (conditionId > 0) {
      conditionMapById.set(conditionId, toStringOrEmpty(condition.name));
    }
  });

  const itemMapById = new Map<string, Record<string, unknown>>();
  items.forEach((item) => {
    const itemId = toStringOrEmpty(item.id ?? item.item_id).trim();
    if (itemId) {
      itemMapById.set(itemId, item);
    }
  });

  const flowMap = new Map<string, AdminDashboardItemFlow>();

  const getOrCreateFlow = (params: {
    itemId: string;
    itemName: string;
    sku: string;
    itemType: string;
    itemRecord?: Record<string, unknown>;
    fallbackPhotoUrl?: string | null;
    fallbackSerialized?: boolean;
    fallbackMinStock?: number;
  }) => {
    const key = buildFlowKey(params.itemId, params.itemName);
    const existing = flowMap.get(key);
    if (existing) {
      if (!existing.imageUrl && params.fallbackPhotoUrl) {
        existing.imageUrl = params.fallbackPhotoUrl;
      }
      if (
        params.itemType &&
        params.itemType !== "UNKNOWN" &&
        (existing.itemType === "UNKNOWN" || !existing.itemType)
      ) {
        existing.itemType = params.itemType;
      }
      if (!existing.itemName || existing.itemName === "-") {
        existing.itemName = params.itemName || "-";
      }
      if (!existing.sku || existing.sku === "-") {
        existing.sku = params.sku || "-";
      }
      return existing;
    }

    const itemRecord = params.itemRecord;
    const parsedIsSerialized =
      toStringOrEmpty(
        itemRecord?.is_serialized ?? itemRecord?.isSerialized,
      ).toLowerCase() === "true" ||
      toNumber(itemRecord?.is_serialized ?? itemRecord?.isSerialized, 0) === 1;

    const created: AdminDashboardItemFlow = {
      key,
      itemId: params.itemId,
      itemName: params.itemName || "-",
      sku: params.sku || "-",
      itemType: params.itemType,
      imageUrl: params.fallbackPhotoUrl ?? pickItemPhotoUrl(itemRecord ?? {}),
      minStock: Number.isFinite(
        Number(itemRecord?.min_stock ?? itemRecord?.minStock),
      )
        ? toNumber(itemRecord?.min_stock ?? itemRecord?.minStock, 0)
        : toNumber(params.fallbackMinStock, 0),
      is_serialized:
        params.fallbackSerialized !== undefined
          ? params.fallbackSerialized
          : parsedIsSerialized,
      totalIn: 0,
      totalOut: 0,
      totalOverall: 0,
      unitStatusSummary: [],
      inventorySummary: [],
    };

    flowMap.set(key, created);
    return created;
  };

  // Seed dari tabel items agar 1 item master = 1 row pada dashboard.
  items.forEach((item) => {
    const itemId = toStringOrEmpty(item.id ?? item.item_id).trim();
    const itemName = toStringOrEmpty(item.name ?? item.item_name).trim();
    if (!itemId && !itemName) {
      return;
    }

    const itemType = resolveItemConditionName(
      item.condition_name ?? item.condition,
      conditionMapById,
      item.condition_id,
    );

    void getOrCreateFlow({
      itemId,
      itemName: itemName || "-",
      sku: toStringOrEmpty(item.sku) || "-",
      itemType,
      itemRecord: item,
      fallbackMinStock: toNumber(item.min_stock ?? item.minStock, 0),
    });
  });

  inventories.forEach((inventory) => {
    const itemId = toStringOrEmpty(
      inventory.item_id ?? inventory.itemId,
    ).trim();
    const itemName = toStringOrEmpty(
      inventory.item_name ?? inventory.itemName ?? inventory.name,
    ).trim();
    if (!itemId && !itemName) {
      return;
    }

    const itemType = resolveItemConditionName(
      inventory.condition_name ?? inventory.condition,
      conditionMapById,
      inventory.condition_id,
    );

    const itemRecord = itemMapById.get(itemId);
    const conditionName = toStringOrEmpty(
      inventory.condition_name ??
        conditionMapById.get(toNumber(inventory.condition_id, 0)) ??
        "-",
    );
    const rackCode = toStringOrEmpty(
      inventory.rack_code ?? inventory.rackCode ?? "-",
    );

    const flow = getOrCreateFlow({
      itemId,
      itemName:
        itemName ||
        toStringOrEmpty(itemRecord?.name ?? itemRecord?.item_name) ||
        "-",
      sku:
        toStringOrEmpty(inventory.sku) ||
        toStringOrEmpty(itemRecord?.sku) ||
        "-",
      itemType,
      itemRecord,
      fallbackMinStock: toNumber(inventory.min_stock ?? inventory.minStock, 0),
    });

    flow.totalOverall += toNumber(inventory.quantity, 0);

    const existingInventory = flow.inventorySummary.find(
      (entry) =>
        entry.rackCode === (rackCode || "-") &&
        entry.conditionName === (conditionName || "-"),
    );
    if (existingInventory) {
      existingInventory.quantity += toNumber(inventory.quantity, 0);
    } else {
      flow.inventorySummary.push({
        rackCode: rackCode || "-",
        conditionName: (conditionName || "-").toUpperCase(),
        quantity: toNumber(inventory.quantity, 0),
      });
    }
  });

  const unitStatusPerFlow = new Map<string, Map<string, number>>();

  itemUnits.forEach((unit) => {
    const itemId = toStringOrEmpty(unit.item_id ?? unit.itemId).trim();
    const itemName = toStringOrEmpty(
      unit.item_name ?? unit.itemName ?? unit.name,
    ).trim();
    if (!itemId && !itemName) {
      return;
    }

    const itemType = resolveItemConditionName(
      unit.condition_name ?? unit.condition,
      conditionMapById,
      unit.condition_id,
    );

    const itemRecord = itemMapById.get(itemId);
    const unitPhotoUrl = pickItemPhotoUrl(unit);

    const flow = getOrCreateFlow({
      itemId,
      itemName:
        itemName ||
        toStringOrEmpty(itemRecord?.name ?? itemRecord?.item_name) ||
        "-",
      sku: toStringOrEmpty(unit.sku) || toStringOrEmpty(itemRecord?.sku) || "-",
      itemType,
      itemRecord,
      fallbackPhotoUrl: unitPhotoUrl,
      fallbackSerialized: true,
      fallbackMinStock: toNumber(unit.min_stock ?? unit.minStock, 0),
    });

    const rawStatus = toStringOrEmpty(unit.status).toUpperCase();
    const status = rawStatus || "UNKNOWN";

    if (status === "AVAILABLE") {
      flow.totalIn += 1;
    } else {
      flow.totalOut += 1;
    }

    const statusMap =
      unitStatusPerFlow.get(flow.key) ?? new Map<string, number>();
    statusMap.set(status, (statusMap.get(status) ?? 0) + 1);
    unitStatusPerFlow.set(flow.key, statusMap);

    if (!flow.imageUrl && unitPhotoUrl) {
      flow.imageUrl = unitPhotoUrl;
    }

    if (toNumber(unit.min_stock ?? unit.minStock, 0) > flow.minStock) {
      flow.minStock = toNumber(unit.min_stock ?? unit.minStock, 0);
    }
  });

  const results = Array.from(flowMap.values()).map((flow) => {
    const statusMap =
      unitStatusPerFlow.get(flow.key) ?? new Map<string, number>();
    const unitStatusSummary = Array.from(statusMap.entries())
      .map(([status, total]) => ({ status, total }))
      .sort((a, b) => b.total - a.total);

    // Jika item tidak punya item_units (bulk), asumsi stok inventory sebagai masuk.
    const hasUnitBasedCount = flow.totalIn + flow.totalOut > 0;
    if (!hasUnitBasedCount) {
      flow.totalIn = flow.totalOverall;
      flow.totalOut = 0;
    }

    const inferredOut = Math.max(flow.totalIn - flow.totalOverall, 0);
    if (flow.totalOut === 0 && inferredOut > 0) {
      flow.totalOut = inferredOut;
    }

    const normalizedInventorySummary = [...flow.inventorySummary].sort(
      (a, b) => b.quantity - a.quantity,
    );

    const fallbackTotal = Math.max(flow.totalIn - flow.totalOut, 0);
    return {
      ...flow,
      totalOverall:
        flow.totalOverall > 0 ? flow.totalOverall : Math.max(fallbackTotal, 0),
      unitStatusSummary,
      inventorySummary: normalizedInventorySummary,
    };
  });

  return results.sort((a, b) => {
    if (b.totalOverall !== a.totalOverall) {
      return b.totalOverall - a.totalOverall;
    }
    if (b.totalIn !== a.totalIn) {
      return b.totalIn - a.totalIn;
    }
    return a.itemName.localeCompare(b.itemName, "id-ID");
  });
};

export const fetchAdminItemUnitTransactionsByItem = async (
  itemId: string,
): Promise<AdminItemUnitTransaction[]> => {
  const resolvedItemId = toStringOrEmpty(itemId).trim();
  if (!resolvedItemId) {
    return [];
  }

  const itemUnits = await fetchAllFilteredRows(
    resolvedAdminApiConfig.itemUnitFilteredPath,
    {
      id: null,
      item_id: resolvedItemId,
      unique_qr_code: null,
      status: null,
      condition_id: null,
      current_location_id: null,
    },
  );

  if (itemUnits.length === 0) {
    return [];
  }

  const stockTransactions = await fetchAllFilteredRows(
    resolvedAdminApiConfig.stockTransactionFilteredPath,
    {
      id: null,
      item_id: resolvedItemId,
      unit_id: null,
      location_id: null,
      type: null,
      request_id: null,
      batch_id: null,
      user_id: null,
    },
    { perPage: 100, maxPages: 12 },
  ).catch(() => []);

  const transactionMapByUnitId = new Map<string, Record<string, unknown>[]>();
  stockTransactions.forEach((row) => {
    const unitId = toStringOrEmpty(row.unit_id ?? row.unitId).trim();
    if (!unitId) {
      return;
    }

    const existing = transactionMapByUnitId.get(unitId) ?? [];
    existing.push(row);
    transactionMapByUnitId.set(unitId, existing);
  });

  const getTimestamp = (row: Record<string, unknown>) => {
    const raw =
      row.created_at ?? row.createdAt ?? row.saved_at ?? row.savedAt ?? null;
    const parsed = new Date(toStringOrEmpty(raw)).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const pickLatestTransaction = (rows: Record<string, unknown>[]) => {
    if (rows.length === 0) {
      return null;
    }

    const sorted = [...rows].sort((a, b) => getTimestamp(b) - getTimestamp(a));
    const withPhoto = sorted.find((row) => Boolean(pickPhotoUrl(row)));
    return withPhoto ?? sorted[0];
  };

  const results = itemUnits
    .map((unit) => {
      const unitId = toStringOrEmpty(unit.id ?? unit.unit_id).trim();
      if (!unitId) {
        return null;
      }

      const relatedTransactions = transactionMapByUnitId.get(unitId) ?? [];
      const selectedTransaction = pickLatestTransaction(relatedTransactions);

      return {
        unitId,
        uniqueQrCode:
          toStringOrEmpty(unit.unique_qr_code ?? unit.uniqueQrCode) || "-",
        status: toStringOrEmpty(unit.status).toUpperCase() || "UNKNOWN",
        itemName: toStringOrEmpty(unit.item_name ?? unit.itemName) || "-",
        latestTransactionType: selectedTransaction
          ? toStringOrEmpty(selectedTransaction.type).toUpperCase() || "-"
          : "-",
        latestTransactionAt: selectedTransaction
          ? toDisplayDate(
              selectedTransaction.created_at ?? selectedTransaction.createdAt,
            )
          : "-",
        photoEvidenceUrl: selectedTransaction
          ? pickPhotoUrl(selectedTransaction)
          : null,
      } satisfies AdminItemUnitTransaction;
    })
    .filter((entry): entry is AdminItemUnitTransaction => entry !== null);

  return results.sort((a, b) => {
    if (a.uniqueQrCode !== b.uniqueQrCode) {
      return a.uniqueQrCode.localeCompare(b.uniqueQrCode, "id-ID");
    }

    return a.unitId.localeCompare(b.unitId, "id-ID");
  });
};

export const fetchExchangeRequestsForAdmin = async (filters?: {
  status?: string;
}): Promise<AdminExchangeRequest[]> => {
  const result = await postFiltered<{ data?: Record<string, unknown>[] }>(
    resolvedAdminApiConfig.exchangeRequestFilteredPath,
    {
      id: null,
      req_number: null,
      vehicle_id: null,
      requester_name: null,
      status: filters?.status ?? null,
      page: 1,
      perPage: 100,
    },
  );

  return (result.data ?? []).map(normalizeExchangeRequest);
};

export const fetchExchangeEvidenceByRequest = async (
  requestId: string,
): Promise<ExchangePhotoEvidence[]> => {
  const result = await postFiltered<{ data?: Record<string, unknown>[] }>(
    resolvedAdminApiConfig.stockTransactionFilteredPath,
    {
      id: null,
      item_id: null,
      unit_id: null,
      location_id: null,
      type: null,
      request_id: requestId,
      batch_id: null,
      user_id: null,
      page: 1,
      perPage: 50,
    },
  );

  return (result.data ?? []).map((item) => {
    const type = toStringOrEmpty(item.type ?? item.transaction_type ?? "-");
    return {
      id: toStringOrEmpty(item.id ?? item.transaction_id),
      type,
      photoUrl: pickPhotoUrl(item),
      sourceLabel: /RETURN|USED|BEKAS/i.test(type)
        ? "Barang Bekas"
        : "Barang Baru",
      createdAt: toDisplayDate(item.created_at ?? item.createdAt),
    };
  });
};

const updateExchangeRequest = async (params: {
  requestId: string;
  reqNumber: string;
  vehicleId: string;
  requesterName: string;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED";
  imageUri?: string;
}) => {
  const formData = new FormData();
  formData.append("req_number", params.reqNumber);
  formData.append("vehicle_id", params.vehicleId);
  formData.append("requester_name", params.requesterName);
  formData.append("status", params.status);

  if (params.imageUri?.trim()) {
    appendImageToFormData(
      formData,
      "image",
      params.imageUri,
      "exchange-request-admin",
    );
  }

  await apiRequest(
    replacePathParams(resolvedAdminApiConfig.exchangeRequestUpdatePath, {
      id: params.requestId,
    }),
    {
      method: "PUT",
      body: formData,
    },
  );
};

export const approveExchangeRequest = async (params: {
  requestId: string;
  reqNumber: string;
  vehicleId: string;
  requesterName: string;
  imageUri?: string;
}) => {
  await updateExchangeRequest({
    ...params,
    status: "COMPLETED",
  });
};

export const rejectExchangeRequest = async (params: {
  requestId: string;
  reqNumber: string;
  vehicleId: string;
  requesterName: string;
  imageUri?: string;
}) => {
  // Backend enum saat ini tidak punya REJECTED,
  // jadi aksi reject dikembalikan ke status PENDING.
  await updateExchangeRequest({
    ...params,
    status: "PENDING",
  });
};

export const fetchInboundBatchesForAdmin = async (): Promise<
  AdminInboundBatch[]
> => {
  const result = await postFiltered<{ data?: Record<string, unknown>[] }>(
    resolvedAdminApiConfig.inboundBatchFilteredPath,
    {
      id: null,
      batch_number: null,
      supplier_name: null,
      created_by: null,
      page: 1,
      perPage: 100,
    },
  );

  return (result.data ?? []).map(normalizeInboundBatch);
};

export const fetchInboundDetailsByBatch = async (
  batchId: string,
): Promise<AdminInboundTransactionDetail[]> => {
  const batchNumeric = Number(batchId);
  const basePayload = {
    id: null,
    item_id: null,
    unit_id: null,
    location_id: null,
    request_id: null,
    user_id: null,
    batch_id:
      Number.isFinite(batchNumeric) && batchNumeric > 0
        ? batchNumeric
        : batchId,
    page: 1,
    perPage: 100,
  };

  const result = await postFiltered<{ data?: Record<string, unknown>[] }>(
    resolvedAdminApiConfig.stockTransactionFilteredPath,
    {
      ...basePayload,
      type: "IN",
    },
  );

  if ((result.data?.length ?? 0) > 0) {
    return (result.data ?? []).map(normalizeInboundTransaction);
  }

  const fallbackResult = await postFiltered<{
    data?: Record<string, unknown>[];
  }>(resolvedAdminApiConfig.stockTransactionFilteredPath, {
    ...basePayload,
    type: "IN",
  });

  return (fallbackResult.data ?? []).map(normalizeInboundTransaction);
};

export const fetchOpnameSessionsForAdmin = async (): Promise<
  AdminOpnameSession[]
> => {
  const result = await postFiltered<{ data?: Record<string, unknown>[] }>(
    resolvedAdminApiConfig.opnameSessionFilteredPath,
    {
      id: null,
      title: null,
      status: null,
      page: 1,
      perPage: 100,
    },
  );

  return (result.data ?? []).map(normalizeOpnameSession);
};

export const fetchOpnameDiscrepanciesBySession = async (
  sessionId: number,
): Promise<AdminOpnameDiscrepancyDetail[]> => {
  const result = await postFiltered<{ data?: Record<string, unknown>[] }>(
    resolvedAdminApiConfig.opnameDetailFilteredPath,
    {
      id: null,
      session_id: sessionId,
      item_id: null,
      unit_id: null,
      location_id: null,
      page: 1,
      perPage: 200,
    },
  );

  return (result.data ?? [])
    .map(normalizeOpnameDetail)
    .filter((detail) => detail.discrepancy !== 0);
};

export const approveOpnameAdjustment = async (params: {
  detailId: number;
  systemQty: number;
  physicalQty: number;
  discrepancy: number;
  imageUri?: string;
}) => {
  const formData = new FormData();
  formData.append("system_qty", String(params.systemQty));
  formData.append("physical_qty", String(params.physicalQty));
  formData.append("discrepancy", String(params.discrepancy));

  if (params.imageUri?.trim()) {
    appendImageToFormData(
      formData,
      "image",
      params.imageUri,
      "opname-detail-admin",
    );
  }

  await apiRequest(
    replacePathParams(resolvedAdminApiConfig.opnameDetailUpdatePath, {
      id: String(params.detailId),
    }),
    {
      method: "PUT",
      body: formData,
    },
  );
};
