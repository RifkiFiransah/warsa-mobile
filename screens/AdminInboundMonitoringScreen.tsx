import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  fetchInboundBatchesForAdmin,
  fetchInboundDetailsByBatch,
  type AdminInboundBatch,
  type AdminInboundTransactionDetail,
} from "../services/adminService";

const C = {
  bg: "#F7F8FC",
  card: "#FFFFFF",
  border: "#E5E7EB",
  text: "#111827",
  sub: "#6B7280",
  blue: "#2563EB",
} as const;

export default function AdminInboundMonitoringScreen() {
  const [batches, setBatches] = useState<AdminInboundBatch[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [details, setDetails] = useState<AdminInboundTransactionDetail[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  const loadBatches = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await fetchInboundBatchesForAdmin();
      setBatches(result);
      setSelectedBatchId((prev) => {
        const candidate = prev || result[0]?.id || "";
        return result.some((batch) => batch.id === candidate)
          ? candidate
          : result[0]?.id || "";
      });
    } catch (error) {
      Alert.alert(
        "Gagal memuat inbound",
        error instanceof Error ? error.message : "Terjadi kesalahan.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (batchId: string) => {
    if (!batchId) {
      setDetails([]);
      return;
    }

    setIsLoadingDetail(true);
    try {
      const result = await fetchInboundDetailsByBatch(batchId);
      setDetails(result);
    } catch {
      setDetails([]);
    } finally {
      setIsLoadingDetail(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadBatches();
    }, [loadBatches]),
  );

  React.useEffect(() => {
    const timeoutId = setTimeout(() => {
      void loadDetail(selectedBatchId);
    }, 0);

    return () => clearTimeout(timeoutId);
  }, [loadDetail, selectedBatchId]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Monitoring Inbound</Text>
      <Text style={styles.subtitle}>
        Lihat batch masuk dan detail barang per batch
      </Text>

      {isLoading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={C.blue} />
          <Text style={styles.loadingText}>Memuat batch inbound...</Text>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Batch Masuk</Text>
        {batches.length === 0 ? (
          <Text style={styles.emptyText}>Belum ada data inbound batch.</Text>
        ) : (
          batches.map((batch) => {
            const active = batch.id === selectedBatchId;
            return (
              <Pressable
                key={batch.id}
                style={[styles.batchRow, active && styles.batchRowActive]}
                onPress={() => setSelectedBatchId(batch.id)}
              >
                <View style={styles.batchLeft}>
                  <Text style={styles.batchCode}>
                    {batch.batchCode || batch.id}
                  </Text>
                  <Text style={styles.batchMeta}>
                    Supplier: {batch.supplierName}
                  </Text>
                  <Text style={styles.batchMeta}>
                    Dibuat: {batch.createdAt}
                  </Text>
                </View>
                <Text style={styles.batchStatus}>{batch.status}</Text>
              </Pressable>
            );
          })
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Detail Barang</Text>
        {isLoadingDetail ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={C.blue} />
            <Text style={styles.loadingText}>Memuat detail transaksi...</Text>
          </View>
        ) : null}

        {!isLoadingDetail && details.length === 0 ? (
          <Text style={styles.emptyText}>
            Tidak ada transaksi inbound untuk batch ini.
          </Text>
        ) : null}

        {details.map((detail) => (
          <View key={detail.id} style={styles.detailCard}>
            <View style={styles.detailTop}>
              <Text style={styles.detailName}>{detail.itemName}</Text>
              <Text style={styles.detailQty}>Qty: {detail.qty}</Text>
            </View>
            <Text style={styles.detailMeta}>Type: {detail.type}</Text>
            <Text style={styles.detailMeta}>Waktu: {detail.createdAt}</Text>
            <View style={styles.photoWrap}>
              {detail.photoEvidenceUrl ? (
                <Image
                  source={{ uri: detail.photoEvidenceUrl }}
                  style={styles.photo}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.photoPlaceholder}>
                  <Ionicons name="image-outline" size={18} color="#9CA3AF" />
                  <Text style={styles.photoPlaceholderText}>
                    No photo evidence
                  </Text>
                </View>
              )}
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.bg,
  },
  content: {
    padding: 16,
    gap: 12,
    paddingBottom: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: C.text,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 12,
    color: C.sub,
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  loadingText: {
    fontSize: 12,
    color: C.sub,
  },
  card: {
    backgroundColor: C.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    padding: 12,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: C.text,
  },
  emptyText: {
    color: C.sub,
    fontSize: 12,
  },
  batchRow: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    padding: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  batchRowActive: {
    borderColor: "#93C5FD",
    backgroundColor: "#EFF6FF",
  },
  batchLeft: {
    flex: 1,
    gap: 2,
  },
  batchCode: {
    fontSize: 13,
    fontWeight: "700",
    color: C.text,
  },
  batchMeta: {
    fontSize: 12,
    color: C.sub,
  },
  batchStatus: {
    fontSize: 11,
    fontWeight: "700",
    color: C.blue,
  },
  detailCard: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    padding: 10,
    gap: 4,
  },
  detailTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  detailName: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    color: C.text,
  },
  detailQty: {
    fontSize: 12,
    fontWeight: "700",
    color: C.blue,
  },
  detailMeta: {
    fontSize: 12,
    color: C.sub,
  },
  photoWrap: {
    marginTop: 4,
    width: "100%",
    height: 120,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#F3F4F6",
  },
  photo: {
    width: "100%",
    height: "100%",
  },
  photoPlaceholder: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
  },
  photoPlaceholderText: {
    fontSize: 11,
    color: "#9CA3AF",
  },
});
