import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Constants from "expo-constants";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../hooks/useAuth";
import { postFiltered } from "../services/apiClient";

// ─── Design tokens ────────────────────────────────────────────────────────────
const C = {
  bg: "#F1F3F6",
  surface: "#FFFFFF",
  border: "#E4E7ED",
  text: "#111827",
  textSub: "#6B7280",
  textMuted: "#9CA3AF",
  blue: "#2563EB",
  blueBg: "#EFF6FF",
  green: "#16A34A",
  greenBg: "#F0FDF4",
  orange: "#D97706",
  orangeBg: "#FFFBEB",
  shadow: "#9BA3AF",
} as const;

const today = new Date().toLocaleDateString("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

type DashboardStats = {
  totalExchange: number;
  barangMasuk: number;
  requestPending: number;
};

const DEFAULT_STATS: DashboardStats = {
  totalExchange: 0,
  barangMasuk: 0,
  requestPending: 0,
};

const exchangeFilteredPath =
  (
    Constants.expoConfig?.extra?.exchangeRequestApi as
      | { filteredPath?: string }
      | undefined
  )?.filteredPath ?? "/exchange-request/filtered";

const stockTransactionFilteredPath =
  (
    Constants.expoConfig?.extra?.stockTransactionApi as
      | { filteredPath?: string }
      | undefined
  )?.filteredPath ?? "/stock-transaction/filtered";

const inboundBatchFilteredPath =
  (
    Constants.expoConfig?.extra?.inboundApi as
      | { inboundBatchFilteredPath?: string }
      | undefined
  )?.inboundBatchFilteredPath ?? "/inbound-batch/filtered";

const toTotal = (value: unknown, fallbackLength = 0) => {
  const total = Number(value);
  if (Number.isFinite(total)) {
    return total;
  }
  return fallbackLength;
};

// ─── Stat card ─────────────────────────────────────────────────────────────
interface StatCardProps {
  icon: keyof typeof Ionicons.glyphMap;
  accentColor: string;
  accentBg: string;
  label: string;
  value: number;
  onPress: () => void;
}

function StatCard({
  icon,
  accentColor,
  accentBg,
  label,
  value,
  onPress,
}: StatCardProps) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      style={[styles.card, pressed && styles.cardPressed]}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
    >
      <View style={[styles.iconWrap, { backgroundColor: accentBg }]}>
        <Ionicons name={icon} size={20} color={accentColor} />
      </View>
      <Text style={[styles.cardValue, { color: accentColor }]}>{value}</Text>
      <Text style={styles.cardLabel}>{label}</Text>
    </Pressable>
  );
}

// ─── Section label ─────────────────────────────────────────────────────────
function SectionLabel({ title }: { title: string }) {
  return <Text style={styles.sectionLabel}>{title}</Text>;
}

// ─── Screen ────────────────────────────────────────────────────────────────
export default function DashboardScreen() {
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats>(DEFAULT_STATS);
  const [isLoadingStats, setIsLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;

      const loadStats = async () => {
        setIsLoadingStats(true);
        setStatsError(null);

        try {
          const [
            allExchange,
            pendingExchange,
            inboundBatches,
            inboundTransactions,
          ] = await Promise.all([
            postFiltered<{ total?: number; data?: unknown[] }>(
              exchangeFilteredPath,
              {
                page: 1,
                perPage: 1,
              },
            ),
            postFiltered<{ total?: number; data?: unknown[] }>(
              exchangeFilteredPath,
              {
                status: "PENDING",
                page: 1,
                perPage: 1,
              },
            ),
            postFiltered<{ total?: number; data?: unknown[] }>(
              inboundBatchFilteredPath,
              {
                page: 1,
                perPage: 1,
              },
            ),
            postFiltered<{ total?: number; data?: unknown[] }>(
              stockTransactionFilteredPath,
              {
                type: "IN",
                page: 1,
                perPage: 1,
              },
            ),
          ]);

          if (!isMounted) {
            return;
          }

          const inboundFromBatch = toTotal(
            inboundBatches.total,
            inboundBatches.data?.length ?? 0,
          );
          const inboundFromTransactions = toTotal(
            inboundTransactions.total,
            inboundTransactions.data?.length ?? 0,
          );

          setStats({
            totalExchange: toTotal(
              allExchange.total,
              allExchange.data?.length ?? 0,
            ),
            requestPending: toTotal(
              pendingExchange.total,
              pendingExchange.data?.length ?? 0,
            ),
            // Prioritaskan inbound_batches agar angka inbound tetap tampil
            // walau type di stock_transactions berbeda dari ekspektasi dashboard.
            barangMasuk: Math.max(inboundFromBatch, inboundFromTransactions),
          });
        } catch (error) {
          if (!isMounted) {
            return;
          }

          setStats(DEFAULT_STATS);
          setStatsError(
            error instanceof Error
              ? error.message
              : "Gagal memuat statistik dashboard.",
          );
        } finally {
          if (isMounted) {
            setIsLoadingStats(false);
          }
        }
      };

      void loadStats();

      return () => {
        isMounted = false;
      };
    }, []),
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ───────────────────────────────────────────── */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={styles.greeting}>Selamat Datang 👋</Text>
            {user?.fullName ? (
              <Text style={styles.userName}>{user.fullName}</Text>
            ) : null}
            <Text style={styles.roleBadge}>
              {(user?.roleName ?? "checker").toUpperCase()}
            </Text>
            <Text style={styles.date}>{today}</Text>
          </View>
          <View style={styles.avatarWrap}>
            <Ionicons name="person" size={20} color={C.blue} />
          </View>
        </View>

        {/* ── Stat cards ───────────────────────────────────────── */}
        <SectionLabel title="Ringkasan Hari Ini" />
        {isLoadingStats ? (
          <View style={styles.statsStateRow}>
            <ActivityIndicator size="small" color={C.blue} />
            <Text style={styles.statsStateText}>Memuat data statistik...</Text>
          </View>
        ) : null}
        {!isLoadingStats && statsError ? (
          <Text style={styles.statsErrorText}>
            Statistik gagal dimuat: {statsError}
          </Text>
        ) : null}
        <View style={styles.grid}>
          <StatCard
            icon="repeat"
            accentColor={C.blue}
            accentBg={C.blueBg}
            label="Exchange Request"
            value={stats.totalExchange}
            onPress={() => navigation.navigate("Exchange")}
          />
          <StatCard
            icon="download-outline"
            accentColor={C.green}
            accentBg={C.greenBg}
            label="Barang Masuk"
            value={stats.barangMasuk}
            onPress={() => navigation.navigate("Inbound")}
          />
          <StatCard
            icon="time-outline"
            accentColor={C.orange}
            accentBg={C.orangeBg}
            label="Aktivitas Terbaru"
            value={stats.requestPending}
            onPress={() => navigation.navigate("Exchange")}
          />
        </View>

        {/* ── Scan banner ──────────────────────────────────────── */}
        <ScanBanner onPress={() => navigation.navigate("ScanQR")} />
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Scan banner (extracted for clarity) ──────────────────────────────────
function ScanBanner({ onPress }: { onPress: () => void }) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      style={[styles.scanBanner, pressed && styles.scanBannerPressed]}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
    >
      <View style={styles.scanBannerIcon}>
        <Ionicons name="qr-code-outline" size={28} color="#fff" />
      </View>
      <View style={styles.scanBannerText}>
        <Text style={styles.scanBannerTitle}>Scan QR Code</Text>
        <Text style={styles.scanBannerSub}>Inbound · Exchange · Cek Stok</Text>
      </View>
      <Ionicons
        name="chevron-forward"
        size={18}
        color="rgba(255,255,255,0.7)"
      />
    </Pressable>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: C.bg,
  },
  container: {
    flex: 1,
  },
  content: {
    padding: 18,
    paddingBottom: 40,
    gap: 14,
  },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 4,
    backgroundColor: "white",
    padding: 20,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
  },
  headerLeft: {
    flex: 1,
  },
  greeting: {
    fontSize: 21,
    fontWeight: "700",
    color: C.text,
    letterSpacing: -0.3,
  },
  userName: {
    fontSize: 14,
    color: C.textSub,
    marginTop: 10,
  },
  roleBadge: {
    alignSelf: "flex-start",
    marginTop: 10,
    fontSize: 10,
    fontWeight: "700",
    color: "#1D4ED8",
    backgroundColor: "#DBEAFE",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  date: {
    fontSize: 13,
    color: C.textSub,
    marginTop: 10,
  },
  avatarWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.blueBg,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: C.border,
  },

  // Section label
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: C.textMuted,
    textTransform: "uppercase",
    letterSpacing: 1,
  },

  // Stat cards
  grid: {
    flexDirection: "row",
    gap: 10,
  },
  statsStateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 2,
  },
  statsStateText: {
    fontSize: 12,
    color: C.textSub,
  },
  statsErrorText: {
    fontSize: 11,
    color: "#B91C1C",
    marginBottom: 2,
  },
  card: {
    flex: 1,
    backgroundColor: C.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    padding: 12,
    gap: 6,
  },
  cardPressed: {
    opacity: 0.75,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  cardValue: {
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.5,
    marginTop: 2,
  },
  cardLabel: {
    fontSize: 11,
    color: C.textSub,
    lineHeight: 15,
  },

  // Scan banner
  scanBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.blue,
    borderRadius: 16,
    padding: 16,
    gap: 14,
  },
  scanBannerPressed: {
    opacity: 0.85,
  },
  scanBannerIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  scanBannerText: {
    flex: 1,
  },
  scanBannerTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  scanBannerSub: {
    fontSize: 12,
    color: "rgba(255,255,255,0.75)",
    marginTop: 2,
  },

  // Quick actions
  quickRow: {
    flexDirection: "row",
    gap: 10,
  },
  quickAction: {
    flex: 1,
    backgroundColor: C.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    paddingVertical: 14,
    alignItems: "center",
    gap: 8,
  },
  quickActionPressed: {
    backgroundColor: C.blueBg,
    borderColor: C.blue,
  },
  quickActionIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: C.blueBg,
    alignItems: "center",
    justifyContent: "center",
  },
  quickActionLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: C.text,
  },

  // Info strip
  infoStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 4,
  },
  infoText: {
    fontSize: 12,
    color: C.textMuted,
  },
});
