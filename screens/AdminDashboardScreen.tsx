import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  fetchAdminDashboardItemFlows,
  fetchAdminDashboardStats,
  fetchAdminItemUnitTransactionsByItem,
  type AdminDashboardItemFlow,
  type AdminDashboardStats,
  type AdminItemUnitTransaction,
} from "../services/adminService";

const C = {
  bg: "#F2F4F8",
  tintBg: "#E9EEF7",
  card: "#FFFFFF",
  border: "#E5E7EB",
  text: "#111827",
  sub: "#6B7280",
  muted: "#9CA3AF",
  blue: "#2563EB",
  blueSoft: "#EFF6FF",
  green: "#16A34A",
  greenSoft: "#ECFDF3",
  amber: "#D97706",
  amberSoft: "#FFF7ED",
  red: "#DC2626",
  redSoft: "#FEF2F2",
} as const;

const DEFAULT_STATS: AdminDashboardStats = {
  totalItems: 0,
  totalStock: 0,
  inboundThisMonth: 0,
  activeOpnames: 0,
  pendingExchange: 0,
  lowStockCount: 0,
  transactionsThisMonth: [],
  lowStockItems: [],
  exchangeStats: [],
  recentActivities: [],
  unitStatus: [],
  stockConditions: [],
};

function SummaryCard({
  icon,
  color,
  title,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  title: string;
  value: string;
}) {
  return (
    <View style={styles.summaryCard}>
      <View style={[styles.iconWrap, { backgroundColor: `${color}15` }]}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <Text style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryTitle}>{title}</Text>
    </View>
  );
}

const numberFormat = new Intl.NumberFormat("id-ID");

const toDisplayCount = (value: number) => numberFormat.format(value);

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const statusAccent = (status: string) => {
  if (status === "PENDING") {
    return { color: C.amber, backgroundColor: C.amberSoft };
  }
  if (status === "COMPLETED") {
    return { color: C.green, backgroundColor: C.greenSoft };
  }
  if (status === "REJECTED") {
    return { color: C.red, backgroundColor: C.redSoft };
  }
  return { color: C.blue, backgroundColor: C.blueSoft };
};

const activityIcon = (type: string): keyof typeof Ionicons.glyphMap => {
  if (type === "IN") {
    return "arrow-down-circle-outline";
  }
  if (type === "OUT") {
    return "arrow-up-circle-outline";
  }
  return "swap-horizontal-outline";
};

const isBekasCondition = (itemType: string) => {
  const normalized = itemType.trim().toUpperCase();
  return (
    normalized.includes("BEKAS") ||
    normalized.includes("USED") ||
    normalized.includes("FAIR")
  );
};

const isBaruCondition = (itemType: string) => {
  const normalized = itemType.trim().toUpperCase();
  return normalized.includes("BARU") || normalized.includes("NEW");
};

export default function AdminDashboardScreen() {
  const [stats, setStats] = useState<AdminDashboardStats>(DEFAULT_STATS);
  const [itemFlows, setItemFlows] = useState<AdminDashboardItemFlow[]>([]);
  const [selectedFlow, setSelectedFlow] =
    useState<AdminDashboardItemFlow | null>(null);
  const [itemUnitTransactions, setItemUnitTransactions] = useState<
    AdminItemUnitTransaction[]
  >([]);
  const [isItemUnitLoading, setIsItemUnitLoading] = useState(false);
  const [itemUnitError, setItemUnitError] = useState("");
  const [selectedPhotoUrl, setSelectedPhotoUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  // const inMonth =
  //   stats.transactionsThisMonth.find((item) => item.type === "IN") ?? null;
  // const outMonth =
  //   stats.transactionsThisMonth.find((item) => item.type === "OUT") ?? null;

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");

    try {
      const [statsResult, flowResult] = await Promise.all([
        fetchAdminDashboardStats(),
        fetchAdminDashboardItemFlows(),
      ]);
      setStats(statsResult);
      setItemFlows(flowResult);
    } catch (err) {
      setStats(DEFAULT_STATS);
      setItemFlows([]);
      setError(err instanceof Error ? err.message : "Gagal memuat dashboard.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useEffect(() => {
    const itemId = selectedFlow?.itemId?.trim();
    let isMounted = true;

    const timeoutId = setTimeout(() => {
      if (!isMounted) {
        return;
      }

      if (!itemId) {
        setItemUnitTransactions([]);
        setIsItemUnitLoading(false);
        setItemUnitError("");
        return;
      }

      setIsItemUnitLoading(true);
      setItemUnitError("");
      setItemUnitTransactions([]);

      void fetchAdminItemUnitTransactionsByItem(itemId)
        .then((rows) => {
          if (!isMounted) {
            return;
          }
          setItemUnitTransactions(rows);
        })
        .catch((err) => {
          if (!isMounted) {
            return;
          }
          setItemUnitError(
            err instanceof Error ? err.message : "Gagal memuat daftar item unit.",
          );
        })
        .finally(() => {
          if (isMounted) {
            setIsItemUnitLoading(false);
          }
        });
    }, 0);

    return () => {
      isMounted = false;
      clearTimeout(timeoutId);
    };
  }, [selectedFlow?.itemId]);

  const closeDetailModal = () => {
    setSelectedFlow(null);
    setSelectedPhotoUrl(null);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerCard}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.title}>Admin Dashboard</Text>
              <Text style={styles.subtitle}>
                Ringkasan operasional gudang terkini
              </Text>
            </View>
            <Pressable style={styles.refreshBtn} onPress={() => void load()}>
              <Ionicons name="refresh" size={16} color={C.blue} />
              <Text style={styles.refreshText}>Refresh</Text>
            </Pressable>
          </View>

          {/* <View style={styles.topSummaryRow}>
            <View style={styles.topSummaryItem}>
              <Text style={styles.topSummaryLabel}>Pending Exchange</Text>
              <Text style={styles.topSummaryValue}>
                {toDisplayCount(stats.pendingExchange)}
              </Text>
            </View>
            <View style={styles.topSummaryDivider} />
            <View style={styles.topSummaryItem}>
              <Text style={styles.topSummaryLabel}>Low Stock</Text>
              <Text style={styles.topSummaryValueDanger}>
                {toDisplayCount(stats.lowStockCount)}
              </Text>
            </View>
          </View> */}
        </View>

        {isLoading ? (
          <View style={styles.stateRow}>
            <ActivityIndicator size="small" color={C.blue} />
            <Text style={styles.stateText}>Memuat statistik dashboard...</Text>
          </View>
        ) : null}

        {!isLoading && error ? (
          <Text style={styles.errorText}>{error}</Text>
        ) : null}

        <View style={styles.grid}>
          <SummaryCard
            icon="cube-outline"
            color={C.blue}
            title="Total Master Item"
            value={toDisplayCount(stats.totalItems)}
          />
          <SummaryCard
            icon="archive-outline"
            color={C.green}
            title="Total Qty Stok"
            value={toDisplayCount(stats.totalStock)}
          />
          <SummaryCard
            icon="download-outline"
            color={C.amber}
            title="Inbound Bulan Ini"
            value={toDisplayCount(stats.inboundThisMonth)}
          />
          <SummaryCard
            icon="clipboard-outline"
            color={C.blue}
            title="Opname Aktif"
            value={toDisplayCount(stats.activeOpnames)}
          />
        </View>

        {/* <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Transaksi Bulan Ini</Text>
          <View style={styles.transactionRow}>
            <View
              style={[
                styles.transactionBadge,
                { backgroundColor: C.greenSoft },
              ]}
            >
              <Text style={[styles.transactionLabel, { color: C.green }]}>
                IN
              </Text>
              <Text style={styles.transactionValue}>
                {toDisplayCount(inMonth?.totalTransactions ?? 0)} trx
              </Text>
              <Text style={styles.transactionQty}>
                Qty {toDisplayCount(inMonth?.totalQuantity ?? 0)}
              </Text>
            </View>

            <View
              style={[
                styles.transactionBadge,
                { backgroundColor: C.amberSoft },
              ]}
            >
              <Text style={[styles.transactionLabel, { color: C.amber }]}>
                OUT
              </Text>
              <Text style={styles.transactionValue}>
                {toDisplayCount(outMonth?.totalTransactions ?? 0)} trx
              </Text>
              <Text style={styles.transactionQty}>
                Qty {toDisplayCount(outMonth?.totalQuantity ?? 0)}
              </Text>
            </View>
          </View>
        </View> */}

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>List Barang Baru/Bekas</Text>
          {itemFlows.length === 0 ? (
            <Text style={styles.emptyText}>
              Belum ada data item untuk ditampilkan.
            </Text>
          ) : (
            <FlatList
              scrollEnabled={false}
              data={itemFlows}
              keyExtractor={(item) => item.key}
              ItemSeparatorComponent={() => <View style={styles.separator} />}
              renderItem={({ item }) => (
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.flowRow}
                  onPress={() => setSelectedFlow(item)}
                >
                  <View style={styles.flowMain}>
                    <View style={styles.flowTitleRow}>
                      <Text style={styles.flowTitle}>{item.itemName}</Text>
                      <View
                        style={[
                          styles.flowTypeBadge,
                          isBekasCondition(item.itemType)
                            ? styles.flowTypeBekas
                            : isBaruCondition(item.itemType)
                              ? styles.flowTypeBaru
                              : styles.flowTypeDefault,
                        ]}
                      >
                        <Text
                          style={[
                            styles.flowTypeText,
                            isBekasCondition(item.itemType)
                              ? styles.flowTypeTextBekas
                              : isBaruCondition(item.itemType)
                                ? styles.flowTypeTextBaru
                                : styles.flowTypeTextDefault,
                          ]}
                        >
                          {item.itemType}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.flowSku}>SKU: {item.sku || "-"}</Text>
                    <View style={styles.flowMetrics}>
                      <Text style={styles.flowMetricText}>
                        Masuk: {toDisplayCount(item.totalIn)}
                      </Text>
                      <Text style={styles.flowMetricText}>
                        Keluar: {toDisplayCount(item.totalOut)}
                      </Text>
                      <Text style={styles.flowMetricTextStrong}>
                        Total: {toDisplayCount(item.totalOverall)}
                      </Text>
                    </View>
                    <Text style={styles.flowHintText}>
                      Tap untuk lihat detail
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={C.muted} />
                </TouchableOpacity>
              )}
            />
          )}
        </View>

        {/* <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Status Exchange Request</Text>
          {stats.exchangeStats.length === 0 ? (
            <Text style={styles.emptyText}>
              Belum ada data status exchange.
            </Text>
          ) : (
            <View style={styles.chipWrap}>
              {stats.exchangeStats.map((item) => {
                const accent = statusAccent(item.status);
                return (
                  <View
                    key={item.status}
                    style={[
                      styles.statusChip,
                      { backgroundColor: accent.backgroundColor },
                    ]}
                  >
                    <Text
                      style={[styles.statusChipText, { color: accent.color }]}
                    >
                      {item.status}: {toDisplayCount(item.total)}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Stok Menipis (Top 5)</Text>
          {stats.lowStockItems.length === 0 ? (
            <Text style={styles.emptyText}>
              Semua item masih di atas batas minimum.
            </Text>
          ) : (
            <FlatList
              scrollEnabled={false}
              data={stats.lowStockItems}
              keyExtractor={(item) => item.id || `${item.name}-${item.sku}`}
              ItemSeparatorComponent={() => <View style={styles.separator} />}
              renderItem={({ item }) => (
                <View style={styles.listRow}>
                  <View style={styles.listMain}>
                    <Text style={styles.listTitle}>{item.name}</Text>
                    <Text style={styles.listSub}>SKU: {item.sku}</Text>
                  </View>
                  <View style={styles.stockPill}>
                    <Text style={styles.stockPillText}>
                      {toDisplayCount(item.currentStock)} / min{" "}
                      {toDisplayCount(item.minStock)}
                    </Text>
                  </View>
                </View>
              )}
            />
          )}
        </View> */}

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Aktivitas Terbaru</Text>
          {stats.recentActivities.length === 0 ? (
            <Text style={styles.emptyText}>
              Belum ada aktivitas transaksi terbaru.
            </Text>
          ) : (
            <FlatList
              scrollEnabled={false}
              data={stats.recentActivities}
              keyExtractor={(item, index) =>
                `${item.type}-${item.itemName}-${index}`
              }
              ItemSeparatorComponent={() => <View style={styles.separator} />}
              renderItem={({ item }) => (
                <View style={styles.listRow}>
                  <View style={styles.activityIconWrap}>
                    <Ionicons
                      name={activityIcon(item.type)}
                      size={18}
                      color={item.type === "OUT" ? C.amber : C.blue}
                    />
                  </View>
                  <View style={styles.listMain}>
                    <Text style={styles.listTitle}>
                      {item.type} · {toDisplayCount(item.quantity)} pcs
                    </Text>
                    <Text style={styles.listSub}>{item.itemName}</Text>
                  </View>
                  <Text style={styles.activityDate}>{item.createdAt}</Text>
                </View>
              )}
            />
          )}
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Kondisi & Unit Status</Text>
          <View style={styles.dualColumn}>
            <View style={styles.metaBlock}>
              <Text style={styles.metaTitle}>Kondisi Stok</Text>
              {stats.stockConditions.length === 0 ? (
                <Text style={styles.emptyTextInline}>Belum ada data.</Text>
              ) : (
                stats.stockConditions.map((item) => (
                  <Text key={item.conditionName} style={styles.metaValue}>
                    {item.conditionName}: {toDisplayCount(item.totalQty)}
                  </Text>
                ))
              )}
            </View>
            <View style={styles.metaBlock}>
              <Text style={styles.metaTitle}>Status Unit</Text>
              {stats.unitStatus.length === 0 ? (
                <Text style={styles.emptyTextInline}>Belum ada data.</Text>
              ) : (
                stats.unitStatus.map((item) => (
                  <Text key={item.status} style={styles.metaValue}>
                    {item.status}: {toDisplayCount(item.total)}
                  </Text>
                ))
              )}
            </View>
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={Boolean(selectedFlow)}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={closeDetailModal}
      >
        <View style={styles.detailModalBackdrop}>
          <View style={styles.detailModalCard}>
            <View style={styles.detailModalHeader}>
              <Text style={styles.detailModalTitle}>Detail Barang</Text>
              <Pressable
                hitSlop={8}
                onPress={closeDetailModal}
                style={styles.detailCloseBtn}
              >
                <Ionicons name="close" size={18} color={C.text} />
              </Pressable>
            </View>

            {selectedFlow ? (
              <ScrollView
                style={styles.detailBodyScroll}
                contentContainerStyle={styles.detailBodyContent}
                showsVerticalScrollIndicator={false}
                bounces={false}
              >
                <View style={styles.detailTopRow}>
                  <View style={styles.detailImageWrap}>
                    {selectedFlow.imageUrl ? (
                      <Image
                        source={{ uri: selectedFlow.imageUrl }}
                        style={styles.detailImage}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={styles.detailImageFallback}>
                        <Ionicons
                          name="image-outline"
                          size={28}
                          color={C.muted}
                        />
                        <Text style={styles.detailImageFallbackText}>
                          No Image
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.detailTopInfo}>
                    <Text style={styles.detailItemName}>
                      {selectedFlow.itemName}
                    </Text>
                    <Text style={styles.detailItemMeta}>
                      SKU: {selectedFlow.sku || "-"}
                    </Text>
                    <View
                      style={[
                        styles.flowTypeBadge,
                        isBekasCondition(selectedFlow.itemType)
                          ? styles.flowTypeBekas
                          : isBaruCondition(selectedFlow.itemType)
                            ? styles.flowTypeBaru
                            : styles.flowTypeDefault,
                      ]}
                    >
                      <Text
                        style={[
                          styles.flowTypeText,
                          isBekasCondition(selectedFlow.itemType)
                            ? styles.flowTypeTextBekas
                            : isBaruCondition(selectedFlow.itemType)
                              ? styles.flowTypeTextBaru
                              : styles.flowTypeTextDefault,
                        ]}
                      >
                        {selectedFlow.itemType}
                      </Text>
                    </View>
                  </View>
                </View>

                <Text style={styles.detailItemName}>Informasi Item</Text>
                <Text style={styles.detailItemMeta}>
                  Min Stock: {toDisplayCount(selectedFlow.minStock)} ·{" "}
                  {selectedFlow.is_serialized ? "Serialized" : "Bulk"}
                </Text>

                <View style={styles.detailMetricsGrid}>
                  <View style={styles.detailMetricBox}>
                    <Text style={styles.detailMetricLabel}>Total Masuk</Text>
                    <Text style={styles.detailMetricValue}>
                      {toDisplayCount(selectedFlow.totalIn)}
                    </Text>
                  </View>
                  <View style={styles.detailMetricBox}>
                    <Text style={styles.detailMetricLabel}>Total Keluar</Text>
                    <Text style={styles.detailMetricValue}>
                      {toDisplayCount(selectedFlow.totalOut)}
                    </Text>
                  </View>
                  <View style={styles.detailMetricBoxWide}>
                    <Text style={styles.detailMetricLabel}>
                      Total Keseluruhan
                    </Text>
                    <Text style={styles.detailMetricValueStrong}>
                      {toDisplayCount(selectedFlow.totalOverall)}
                    </Text>
                  </View>
                </View>

                <Text style={styles.detailListTitle}>Status Unit</Text>
                {selectedFlow.unitStatusSummary.length === 0 ? (
                  <Text style={styles.emptyText}>
                    Belum ada data status unit.
                  </Text>
                ) : (
                  <View style={styles.detailChipWrap}>
                    {selectedFlow.unitStatusSummary.map((entry) => (
                      <View key={entry.status} style={styles.detailStatusChip}>
                        <Text style={styles.detailStatusChipText}>
                          {entry.status}: {toDisplayCount(entry.total)}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}

                <Text style={styles.detailListTitle}>List Item Unit</Text>
                {isItemUnitLoading ? (
                  <View style={styles.stateRow}>
                    <ActivityIndicator size="small" color={C.blue} />
                    <Text style={styles.stateText}>Memuat item unit...</Text>
                  </View>
                ) : null}
                {!isItemUnitLoading && itemUnitError ? (
                  <Text style={styles.errorText}>{itemUnitError}</Text>
                ) : null}
                {!isItemUnitLoading && !itemUnitError ? (
                  itemUnitTransactions.length === 0 ? (
                    <Text style={styles.emptyText}>
                      Belum ada data item unit untuk barang ini.
                    </Text>
                  ) : (
                    <View style={styles.unitListContainer}>
                      {itemUnitTransactions.map((item, index) => (
                        <View
                          key={`${item.unitId}-${item.uniqueQrCode}`}
                          style={[
                            styles.unitRow,
                            index < itemUnitTransactions.length - 1 &&
                              styles.unitRowBorder,
                          ]}
                        >
                          <View style={styles.unitMain}>
                            <Text style={styles.unitTitle}>
                              QR: {item.uniqueQrCode}
                            </Text>
                            <Text style={styles.unitMeta}>
                              Status: {item.status} · Tx:{" "}
                              {item.latestTransactionType}
                            </Text>
                            <Text style={styles.unitMeta}>
                              Waktu: {item.latestTransactionAt}
                            </Text>
                          </View>
                          <TouchableOpacity
                            activeOpacity={0.85}
                            style={[
                              styles.viewPhotoBtn,
                              !item.photoEvidenceUrl &&
                                styles.viewPhotoBtnDisabled,
                            ]}
                            disabled={!item.photoEvidenceUrl}
                            onPress={() => {
                              if (item.photoEvidenceUrl) {
                                setSelectedPhotoUrl(item.photoEvidenceUrl);
                              }
                            }}
                          >
                            <Text
                              style={[
                                styles.viewPhotoBtnText,
                                !item.photoEvidenceUrl &&
                                  styles.viewPhotoBtnTextDisabled,
                              ]}
                            >
                              {item.photoEvidenceUrl ? "Lihat Foto" : "No Foto"}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  )
                ) : null}

                <Text style={styles.detailListTitle}>Stok per Lokasi</Text>
                {selectedFlow.inventorySummary.length === 0 ? (
                  <Text style={styles.emptyText}>
                    Belum ada data inventory.
                  </Text>
                ) : (
                  <View style={styles.detailTxListContainer}>
                    {selectedFlow.inventorySummary.map((item, index) => (
                      <View
                        key={`${item.rackCode}-${item.conditionName}-${index}`}
                        style={[
                          styles.detailTxRow,
                          index < selectedFlow.inventorySummary.length - 1 &&
                            styles.detailTxRowBorder,
                        ]}
                      >
                        <Text style={styles.detailTxType}>{item.rackCode}</Text>
                        <Text style={styles.detailTxQty}>
                          {item.conditionName}
                        </Text>
                        <Text style={styles.detailTxDate}>
                          Qty {toDisplayCount(item.quantity)}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      <Modal
        visible={Boolean(selectedPhotoUrl)}
        animationType="fade"
        transparent
        onRequestClose={() => setSelectedPhotoUrl(null)}
      >
        <View style={styles.photoModalBackdrop}>
          <View style={styles.photoModalCard}>
            <View style={styles.detailModalHeader}>
              <Text style={styles.detailModalTitle}>Foto Transaksi</Text>
              <Pressable
                hitSlop={8}
                onPress={() => setSelectedPhotoUrl(null)}
                style={styles.detailCloseBtn}
              >
                <Ionicons name="close" size={18} color={C.text} />
              </Pressable>
            </View>
            {selectedPhotoUrl ? (
              <Image
                source={{ uri: selectedPhotoUrl }}
                style={styles.photoModalImage}
                resizeMode="contain"
              />
            ) : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: C.bg,
  },
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  headerCard: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: C.text,
  },
  subtitle: {
    marginTop: 3,
    fontSize: 12,
    color: C.sub,
  },
  topSummaryRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.tintBg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  topSummaryItem: {
    flex: 1,
    gap: 4,
  },
  topSummaryLabel: {
    fontSize: 11,
    color: C.sub,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  topSummaryValue: {
    fontSize: 20,
    fontWeight: "700",
    color: C.text,
  },
  topSummaryValueDanger: {
    fontSize: 20,
    fontWeight: "700",
    color: C.red,
  },
  topSummaryDivider: {
    width: 1,
    alignSelf: "stretch",
    backgroundColor: "#CBD5E1",
    marginHorizontal: 12,
  },
  refreshBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  refreshText: {
    color: C.blue,
    fontWeight: "600",
    fontSize: 12,
  },
  stateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stateText: {
    color: C.sub,
    fontSize: 12,
  },
  errorText: {
    color: C.red,
    fontSize: 12,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
  },
  summaryCard: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 14,
    padding: 14,
    gap: 8,
    flexBasis: "48%",
    maxWidth: "48%",
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryValue: {
    fontSize: 24,
    fontWeight: "700",
    color: C.text,
  },
  summaryTitle: {
    fontSize: 12,
    color: C.sub,
  },
  sectionCard: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: C.text,
  },
  transactionRow: {
    flexDirection: "row",
    gap: 10,
  },
  transactionBadge: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 2,
  },
  transactionLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  transactionValue: {
    fontSize: 16,
    fontWeight: "700",
    color: C.text,
  },
  transactionQty: {
    fontSize: 11,
    color: C.sub,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  statusChip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusChipText: {
    fontSize: 11,
    fontWeight: "700",
  },
  flowRow: {
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  flowMain: {
    flex: 1,
    gap: 4,
  },
  flowTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  flowTitle: {
    flex: 1,
    fontSize: 13,
    color: C.text,
    fontWeight: "700",
  },
  flowSku: {
    fontSize: 11,
    color: C.sub,
  },
  flowTypeBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  flowTypeBaru: {
    backgroundColor: C.greenSoft,
  },
  flowTypeBekas: {
    backgroundColor: C.amberSoft,
  },
  flowTypeDefault: {
    backgroundColor: C.blueSoft,
  },
  flowTypeText: {
    fontSize: 10,
    fontWeight: "700",
  },
  flowTypeTextBaru: {
    color: C.green,
  },
  flowTypeTextBekas: {
    color: C.amber,
  },
  flowTypeTextDefault: {
    color: C.blue,
  },
  flowMetrics: {
    marginTop: 2,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  flowMetricText: {
    fontSize: 11,
    color: C.sub,
  },
  flowMetricTextStrong: {
    fontSize: 11,
    color: C.text,
    fontWeight: "700",
  },
  flowHintText: {
    fontSize: 10,
    color: C.muted,
  },
  emptyText: {
    fontSize: 12,
    color: C.sub,
  },
  emptyTextInline: {
    fontSize: 12,
    color: C.muted,
  },
  separator: {
    height: 1,
    backgroundColor: C.border,
  },
  listRow: {
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  listMain: {
    flex: 1,
  },
  listTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: C.text,
  },
  listSub: {
    marginTop: 2,
    fontSize: 11,
    color: C.sub,
  },
  stockPill: {
    borderRadius: 999,
    backgroundColor: C.redSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  stockPillText: {
    color: C.red,
    fontSize: 11,
    fontWeight: "600",
  },
  activityIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.tintBg,
  },
  activityDate: {
    fontSize: 10,
    color: C.muted,
  },
  dualColumn: {
    flexDirection: "row",
    gap: 10,
  },
  metaBlock: {
    flex: 1,
    backgroundColor: C.tintBg,
    borderRadius: 12,
    padding: 10,
    gap: 4,
  },
  metaTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: C.text,
  },
  metaValue: {
    fontSize: 12,
    color: C.sub,
  },
  detailModalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.25)",
    justifyContent: "flex-end",
    paddingTop: 40,
  },
  detailModalCard: {
    backgroundColor: C.card,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 16,
    minHeight: 360,
    height: "84%",
    maxHeight: "84%",
    gap: 10,
    overflow: "hidden",
  },
  detailBodyScroll: {
    flex: 1,
    minHeight: 0,
    marginVertical: 20,
  },
  detailBodyContent: {
    gap: 10,
    paddingBottom: 20,
  },
  detailModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  detailModalTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: C.text,
  },
  detailCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.tintBg,
  },
  detailItemName: {
    fontSize: 14,
    color: C.text,
    fontWeight: "700",
  },
  detailTopRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  detailTopInfo: {
    flex: 1,
    gap: 4,
  },
  detailImageWrap: {
    width: 92,
    height: 92,
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.tintBg,
  },
  detailImage: {
    width: "100%",
    height: "100%",
  },
  detailImageFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  detailImageFallbackText: {
    fontSize: 10,
    color: C.muted,
  },
  detailItemMeta: {
    fontSize: 11,
    color: C.sub,
  },
  detailMetricsGrid: {
    marginTop: 4,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  detailMetricBox: {
    flex: 1,
    minWidth: 120,
    borderRadius: 10,
    backgroundColor: C.tintBg,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  detailMetricBoxWide: {
    width: "100%",
    borderRadius: 10,
    backgroundColor: C.blueSoft,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  detailMetricLabel: {
    fontSize: 11,
    color: C.sub,
  },
  detailMetricValue: {
    fontSize: 15,
    fontWeight: "700",
    color: C.text,
  },
  detailMetricValueStrong: {
    fontSize: 18,
    fontWeight: "700",
    color: C.blue,
  },
  detailListTitle: {
    marginTop: 4,
    fontSize: 12,
    color: C.text,
    fontWeight: "700",
  },
  detailChipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  detailStatusChip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: C.tintBg,
  },
  detailStatusChipText: {
    fontSize: 11,
    color: C.text,
    fontWeight: "600",
  },
  detailTxListContainer: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 10,
    backgroundColor: C.card,
  },
  detailTxRow: {
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  detailTxRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  detailTxType: {
    minWidth: 32,
    fontSize: 11,
    fontWeight: "700",
    color: C.blue,
  },
  detailTxQty: {
    minWidth: 80,
    fontSize: 11,
    color: C.text,
  },
  detailTxDate: {
    flex: 1,
    fontSize: 11,
    color: C.sub,
    textAlign: "right",
  },
  unitListContainer: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 10,
    backgroundColor: C.card,
  },
  unitRow: {
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  unitRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  unitMain: {
    flex: 1,
    gap: 2,
  },
  unitTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: C.text,
  },
  unitMeta: {
    fontSize: 11,
    color: C.sub,
  },
  viewPhotoBtn: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: C.blueSoft,
  },
  viewPhotoBtnDisabled: {
    backgroundColor: C.tintBg,
  },
  viewPhotoBtnText: {
    fontSize: 11,
    color: C.blue,
    fontWeight: "700",
  },
  viewPhotoBtnTextDisabled: {
    color: C.muted,
  },
  photoModalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  photoModalCard: {
    width: "100%",
    maxWidth: 460,
    borderRadius: 16,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    padding: 14,
    gap: 10,
  },
  photoModalImage: {
    width: "100%",
    height: 360,
    borderRadius: 12,
    backgroundColor: C.tintBg,
  },
});
