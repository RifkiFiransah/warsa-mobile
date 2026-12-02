import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  approveOpnameAdjustment,
  fetchOpnameDiscrepanciesBySession,
  fetchOpnameSessionsForAdmin,
  type AdminOpnameDiscrepancyDetail,
  type AdminOpnameSession,
} from "../services/adminService";

const C = {
  bg: "#F6F8FC",
  card: "#FFFFFF",
  border: "#E5E7EB",
  text: "#111827",
  sub: "#6B7280",
  blue: "#2563EB",
  green: "#15803D",
  amber: "#B45309",
} as const;

const isApproved = (status: string) => /APPROVED/i.test(status);

export default function AdminStockOpnameScreen() {
  const [sessions, setSessions] = useState<AdminOpnameSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<number>(0);
  const [details, setDetails] = useState<AdminOpnameDiscrepancyDetail[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [approvingId, setApprovingId] = useState<number | null>(null);

  const loadSessions = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await fetchOpnameSessionsForAdmin();
      setSessions(result);
      setSelectedSessionId((prev) => {
        const candidate = prev || result[0]?.id || 0;
        return result.some((session) => session.id === candidate)
          ? candidate
          : result[0]?.id || 0;
      });
    } catch (error) {
      Alert.alert(
        "Gagal memuat opname",
        error instanceof Error ? error.message : "Terjadi kesalahan.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadDetails = useCallback(async (sessionId: number) => {
    if (!sessionId) {
      setDetails([]);
      return;
    }

    setIsLoadingDetail(true);
    try {
      const result = await fetchOpnameDiscrepanciesBySession(sessionId);
      setDetails(result);
    } catch {
      setDetails([]);
    } finally {
      setIsLoadingDetail(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadSessions();
    }, [loadSessions]),
  );

  React.useEffect(() => {
    const timeoutId = setTimeout(() => {
      void loadDetails(selectedSessionId);
    }, 0);

    return () => clearTimeout(timeoutId);
  }, [loadDetails, selectedSessionId]);

  const handleApprove = async (detail: AdminOpnameDiscrepancyDetail) => {
    setApprovingId(detail.id);
    try {
      await approveOpnameAdjustment({
        detailId: detail.id,
        systemQty: detail.systemQty,
        physicalQty: detail.physicalQty,
        discrepancy: detail.discrepancy,
      });
      await loadDetails(selectedSessionId);
      Alert.alert("Sukses", "Adjustment berhasil di-approve.");
    } catch (error) {
      Alert.alert(
        "Approve gagal",
        error instanceof Error ? error.message : "Terjadi kesalahan.",
      );
    } finally {
      setApprovingId(null);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Stock Opname</Text>
      <Text style={styles.subtitle}>Lihat selisih dan approve adjustment</Text>

      {isLoading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={C.blue} />
          <Text style={styles.loadingText}>Memuat session opname...</Text>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Session Opname</Text>
        {sessions.length === 0 ? (
          <Text style={styles.emptyText}>Belum ada session opname.</Text>
        ) : (
          sessions.map((session) => {
            const active = session.id === selectedSessionId;
            return (
              <Pressable
                key={session.id}
                onPress={() => setSelectedSessionId(session.id)}
                style={[styles.sessionRow, active && styles.sessionRowActive]}
              >
                <View style={styles.sessionLeft}>
                  <Text style={styles.sessionTitle}>{session.title}</Text>
                  <Text style={styles.sessionMeta}>
                    Dibuat: {session.createdAt}
                  </Text>
                </View>
                <Text style={styles.sessionStatus}>{session.status}</Text>
              </Pressable>
            );
          })
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Detail Selisih</Text>

        {isLoadingDetail ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={C.blue} />
            <Text style={styles.loadingText}>Memuat selisih opname...</Text>
          </View>
        ) : null}

        {!isLoadingDetail && details.length === 0 ? (
          <Text style={styles.emptyText}>
            Tidak ada selisih pada session ini.
          </Text>
        ) : null}

        {details.map((detail) => {
          const approved = isApproved(detail.approvalStatus);
          const isPositive = detail.discrepancy > 0;

          return (
            <View key={detail.id} style={styles.detailCard}>
              <View style={styles.detailTop}>
                <Text style={styles.itemName}>{detail.itemName}</Text>
                <View
                  style={[
                    styles.badge,
                    approved
                      ? styles.badgeApproved
                      : isPositive
                        ? styles.badgePlus
                        : styles.badgeMinus,
                  ]}
                >
                  <Text style={styles.badgeText}>
                    {approved
                      ? "APPROVED"
                      : `${isPositive ? "+" : ""}${detail.discrepancy}`}
                  </Text>
                </View>
              </View>

              <Text style={styles.metaText}>Rak: {detail.rackCode}</Text>
              <Text style={styles.metaText}>
                Sistem: {detail.systemQty} | Fisik: {detail.physicalQty}
              </Text>
              <Text style={styles.metaText}>Waktu: {detail.createdAt}</Text>

              <Pressable
                style={[
                  styles.approveBtn,
                  (approved || approvingId === detail.id) && styles.btnDisabled,
                ]}
                onPress={() => void handleApprove(detail)}
                disabled={approved || approvingId === detail.id}
              >
                <Ionicons name="checkmark" size={16} color="#fff" />
                <Text style={styles.approveText}>
                  {approved ? "Sudah Approved" : "Approve Adjustment"}
                </Text>
              </Pressable>
            </View>
          );
        })}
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
    fontSize: 12,
    color: C.sub,
  },
  sessionRow: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    padding: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  sessionRowActive: {
    borderColor: "#93C5FD",
    backgroundColor: "#EFF6FF",
  },
  sessionLeft: {
    flex: 1,
    gap: 2,
  },
  sessionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: C.text,
  },
  sessionMeta: {
    fontSize: 12,
    color: C.sub,
  },
  sessionStatus: {
    fontSize: 11,
    fontWeight: "700",
    color: C.blue,
  },
  detailCard: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    padding: 10,
    gap: 5,
  },
  detailTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  itemName: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    color: C.text,
  },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  badgeApproved: {
    backgroundColor: "#DCFCE7",
  },
  badgePlus: {
    backgroundColor: "#DBEAFE",
  },
  badgeMinus: {
    backgroundColor: "#FEF3C7",
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: C.text,
  },
  metaText: {
    fontSize: 12,
    color: C.sub,
  },
  approveBtn: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: C.green,
    borderRadius: 8,
    paddingVertical: 9,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  approveText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
  },
});
