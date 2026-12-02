import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useMemo, useState } from "react";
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
  approveExchangeRequest,
  fetchExchangeEvidenceByRequest,
  fetchExchangeRequestsForAdmin,
  rejectExchangeRequest,
  type AdminExchangeRequest,
  type ExchangePhotoEvidence,
} from "../services/adminService";

const C = {
  bg: "#F6F7FB",
  card: "#FFFFFF",
  border: "#E5E7EB",
  text: "#111827",
  sub: "#6B7280",
  green: "#15803D",
  red: "#B91C1C",
  blue: "#2563EB",
} as const;

function PhotoCard({
  title,
  photoUrl,
  subtitle,
}: {
  title: string;
  photoUrl: string | null;
  subtitle: string;
}) {
  return (
    <View style={styles.photoCard}>
      <Text style={styles.photoTitle}>{title}</Text>
      <View style={styles.photoFrame}>
        {photoUrl ? (
          <Image
            source={{ uri: photoUrl }}
            style={styles.photo}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.photoEmpty}>
            <Ionicons name="image-outline" size={20} color="#9CA3AF" />
            <Text style={styles.photoEmptyText}>Foto belum tersedia</Text>
          </View>
        )}
      </View>
      <Text style={styles.photoSub}>{subtitle}</Text>
    </View>
  );
}

export default function AdminExchangeMonitoringScreen() {
  const [requests, setRequests] = useState<AdminExchangeRequest[]>([]);
  const [selectedRequestId, setSelectedRequestId] = useState("");
  const [evidences, setEvidences] = useState<ExchangePhotoEvidence[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const selectedRequest = useMemo(
    () => requests.find((request) => request.id === selectedRequestId) ?? null,
    [requests, selectedRequestId],
  );

  const newEvidence = useMemo(
    () =>
      evidences.find((ev) => /BARANG BARU/i.test(ev.sourceLabel)) ??
      evidences.find((ev) => /OUT|NEW/i.test(ev.type)) ??
      null,
    [evidences],
  );

  const usedEvidence = useMemo(
    () =>
      evidences.find((ev) => /BARANG BEKAS/i.test(ev.sourceLabel)) ??
      evidences.find((ev) => /RETURN|USED|BEKAS/i.test(ev.type)) ??
      null,
    [evidences],
  );

  const loadRequests = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await fetchExchangeRequestsForAdmin();
      setRequests(result);
      setSelectedRequestId((prev) => {
        const candidate = prev || result[0]?.id || "";
        return result.some((request) => request.id === candidate)
          ? candidate
          : result[0]?.id || "";
      });
    } catch (error) {
      Alert.alert(
        "Gagal memuat exchange",
        error instanceof Error ? error.message : "Terjadi kesalahan.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadEvidence = useCallback(async (requestId: string) => {
    if (!requestId) {
      setEvidences([]);
      return;
    }

    try {
      const result = await fetchExchangeEvidenceByRequest(requestId);
      setEvidences(result);
    } catch {
      setEvidences([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadRequests();
    }, [loadRequests]),
  );

  React.useEffect(() => {
    const timeoutId = setTimeout(() => {
      void loadEvidence(selectedRequestId);
    }, 0);

    return () => clearTimeout(timeoutId);
  }, [loadEvidence, selectedRequestId]);

  const handleApproval = async (action: "approve" | "reject") => {
    if (!selectedRequest) {
      return;
    }

    setIsSaving(true);
    try {
      if (action === "approve") {
        await approveExchangeRequest({
          requestId: selectedRequest.id,
          reqNumber: selectedRequest.reqNumber,
          vehicleId: selectedRequest.vehicleId,
          requesterName: selectedRequest.requesterName,
        });
      } else {
        await rejectExchangeRequest({
          requestId: selectedRequest.id,
          reqNumber: selectedRequest.reqNumber,
          vehicleId: selectedRequest.vehicleId,
          requesterName: selectedRequest.requesterName,
        });
      }

      await loadRequests();
      await loadEvidence(selectedRequest.id);
      Alert.alert(
        "Sukses",
        action === "approve"
          ? "Request berhasil di-approve."
          : "Request dikembalikan ke status pending.",
      );
    } catch (error) {
      Alert.alert(
        "Update gagal",
        error instanceof Error ? error.message : "Terjadi kesalahan.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Monitoring Exchange</Text>
      <Text style={styles.subtitle}>
        Request, foto barang baru vs bekas, approve/reject
      </Text>

      {isLoading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={C.blue} />
          <Text style={styles.loadingText}>Memuat request exchange...</Text>
        </View>
      ) : null}

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Daftar Request</Text>
        {requests.length === 0 ? (
          <Text style={styles.emptyText}>Belum ada request exchange.</Text>
        ) : (
          requests.map((request) => {
            const active = request.id === selectedRequestId;
            return (
              <Pressable
                key={request.id}
                onPress={() => setSelectedRequestId(request.id)}
                style={[styles.requestCard, active && styles.requestCardActive]}
              >
                <View style={styles.requestTopRow}>
                  <Text style={styles.reqNumber}>
                    {request.reqNumber || request.id}
                  </Text>
                  <Text style={styles.reqStatus}>{request.status}</Text>
                </View>
                <Text style={styles.reqMeta}>
                  Requester: {request.requesterName || "-"}
                </Text>
                <Text style={styles.reqMeta}>
                  Vehicle: {request.vehicleId || "-"}
                </Text>
                <Text style={styles.reqMeta}>Waktu: {request.requestedAt}</Text>
              </Pressable>
            );
          })
        )}
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Foto Barang Baru vs Bekas</Text>
        <View style={styles.photoGrid}>
          <PhotoCard
            title="Barang Baru"
            photoUrl={
              newEvidence?.photoUrl ?? selectedRequest?.reqDocUrl ?? null
            }
            subtitle={newEvidence?.createdAt ?? "Sumber: exchange_requests"}
          />
          <PhotoCard
            title="Barang Bekas"
            photoUrl={usedEvidence?.photoUrl ?? null}
            subtitle={
              usedEvidence?.createdAt ??
              "Sumber: stock_transactions.photo_evidence_url"
            }
          />
        </View>
      </View>

      <View style={styles.actionRow}>
        <Pressable
          style={[
            styles.actionBtn,
            styles.approveBtn,
            isSaving && styles.btnDisabled,
          ]}
          onPress={() => void handleApproval("approve")}
          disabled={isSaving || !selectedRequest}
        >
          <Ionicons name="checkmark-circle" size={16} color="#fff" />
          <Text style={styles.actionText}>Approve</Text>
        </Pressable>
        <Pressable
          style={[
            styles.actionBtn,
            styles.rejectBtn,
            isSaving && styles.btnDisabled,
          ]}
          onPress={() => void handleApproval("reject")}
          disabled={isSaving || !selectedRequest}
        >
          <Ionicons name="close-circle" size={16} color="#fff" />
          <Text style={styles.actionText}>Reject</Text>
        </Pressable>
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
    color: C.sub,
    fontSize: 12,
  },
  sectionCard: {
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
  requestCard: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    padding: 10,
    gap: 4,
  },
  requestCardActive: {
    borderColor: "#93C5FD",
    backgroundColor: "#EFF6FF",
  },
  requestTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  reqNumber: {
    fontSize: 13,
    fontWeight: "700",
    color: C.text,
  },
  reqStatus: {
    fontSize: 11,
    fontWeight: "700",
    color: C.blue,
  },
  reqMeta: {
    fontSize: 12,
    color: C.sub,
  },
  photoGrid: {
    gap: 10,
  },
  photoCard: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    padding: 10,
    gap: 6,
  },
  photoTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: C.text,
  },
  photoFrame: {
    width: "100%",
    height: 160,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "#F3F4F6",
  },
  photo: {
    width: "100%",
    height: "100%",
  },
  photoEmpty: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
  },
  photoEmptyText: {
    fontSize: 12,
    color: "#9CA3AF",
  },
  photoSub: {
    fontSize: 11,
    color: C.sub,
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 24,
  },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    borderRadius: 10,
    paddingVertical: 12,
  },
  approveBtn: {
    backgroundColor: C.green,
  },
  rejectBtn: {
    backgroundColor: C.red,
  },
  btnDisabled: {
    opacity: 0.65,
  },
  actionText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 13,
  },
});
