import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Constants from "expo-constants";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import LogoutButton from "../components/LogoutButton";
import {
  colors,
  layout,
  radius,
  spacing,
  toneStyles,
  type Tone,
  typography,
} from "../constants/theme";
import { useAuth } from "../hooks/useAuth";
import { postFiltered } from "../services/apiClient";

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

function formatUpdatedAt(date: Date | null) {
  if (!date) {
    return "";
  }

  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface MetricRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  tone: Tone;
  label: string;
  hint: string;
  value: number;
  onPress: () => void;
}

function MetricRow({ icon, tone, label, hint, value, onPress }: MetricRowProps) {
  const palette = toneStyles[tone];

  return (
    <Pressable
      style={({ pressed }) => [
        styles.metricRow,
        pressed && styles.metricRowPressed,
      ]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}. ${hint}`}
    >
      <View style={[styles.metricIcon, { backgroundColor: palette.bg }]}>
        <Ionicons name={icon} size={20} color={palette.fg} />
      </View>
      <View style={styles.metricText}>
        <Text style={styles.metricLabel}>{label}</Text>
        <Text style={styles.metricHint}>{hint}</Text>
      </View>
      <Text style={[styles.metricValue, { color: palette.fg }]}>{value}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

function SectionLabel({ title, meta }: { title: string; meta?: string }) {
  return (
    <View style={styles.sectionLabelRow}>
      <Text style={styles.sectionLabel}>{title}</Text>
      {meta ? <Text style={styles.sectionMeta}>{meta}</Text> : null}
    </View>
  );
}

export default function DashboardScreen() {
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats>(DEFAULT_STATS);
  const [isLoadingStats, setIsLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadStats = useCallback(async () => {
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
          { page: 1, perPage: 1 },
        ),
        postFiltered<{ total?: number; data?: unknown[] }>(
          exchangeFilteredPath,
          { status: "PENDING", page: 1, perPage: 1 },
        ),
        postFiltered<{ total?: number; data?: unknown[] }>(
          inboundBatchFilteredPath,
          { page: 1, perPage: 1 },
        ),
        postFiltered<{ total?: number; data?: unknown[] }>(
          stockTransactionFilteredPath,
          { type: "IN", page: 1, perPage: 1 },
        ),
      ]);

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
        barangMasuk: Math.max(inboundFromBatch, inboundFromTransactions),
      });
      setLastUpdated(new Date());
    } catch (error) {
      setStatsError(
        error instanceof Error
          ? error.message
          : "Gagal memuat statistik dashboard.",
      );
    } finally {
      setIsLoadingStats(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadStats();
    }, [loadStats]),
  );

  const showInitialLoading = isLoadingStats && lastUpdated === null;
  const showErrorState = !isLoadingStats && statsError && lastUpdated === null;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isLoadingStats}
            onRefresh={() => void loadStats()}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={styles.greeting}>Selamat Datang</Text>
            {user?.fullName ? (
              <Text style={styles.userName}>{user.fullName}</Text>
            ) : null}
            <View style={styles.headerMetaRow}>
              <Text style={styles.roleBadge}>
                {(user?.roleName ?? "checker").toUpperCase()}
              </Text>
              <Text style={styles.date} numberOfLines={1}>
                {today}
              </Text>
            </View>
          </View>
          <LogoutButton />
        </View>

        <SectionLabel
          title="Ringkasan Hari Ini"
          meta={
            lastUpdated
              ? `Diperbarui ${formatUpdatedAt(lastUpdated)}`
              : undefined
          }
        />

        {showInitialLoading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.stateText}>Memuat ringkasan...</Text>
          </View>
        ) : null}

        {showErrorState ? (
          <View style={styles.stateCard}>
            <Ionicons
              name="cloud-offline-outline"
              size={22}
              color={colors.danger}
            />
            <View style={styles.stateTextWrap}>
              <Text style={styles.stateTitle}>Ringkasan gagal dimuat</Text>
              <Text style={styles.stateText}>{statsError}</Text>
            </View>
            <Pressable
              onPress={() => void loadStats()}
              style={({ pressed }) => [
                styles.retryButton,
                pressed && styles.retryButtonPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Coba muat ulang ringkasan"
            >
              <Text style={styles.retryButtonText}>Coba lagi</Text>
            </Pressable>
          </View>
        ) : null}

        {!showInitialLoading && !showErrorState ? (
          <View style={styles.metricsCard}>
            {statsError ? (
              <Text style={styles.inlineError}>{statsError}</Text>
            ) : null}
            <MetricRow
              icon="repeat"
              tone="primary"
              label="Exchange Request"
              hint="Total request masuk"
              value={stats.totalExchange}
              onPress={() => navigation.navigate("Exchange")}
            />
            <View style={styles.metricDivider} />
            <MetricRow
              icon="download-outline"
              tone="success"
              label="Barang Masuk"
              hint="Batch inbound diterima"
              value={stats.barangMasuk}
              onPress={() => navigation.navigate("Inbound")}
            />
            <View style={styles.metricDivider} />
            <MetricRow
              icon="time-outline"
              tone="warning"
              label="Request Pending"
              hint="Menunggu diproses"
              value={stats.requestPending}
              onPress={() => navigation.navigate("Exchange")}
            />
          </View>
        ) : null}

        <ScanBanner onPress={() => navigation.navigate("ScanQR")} />
      </ScrollView>
    </SafeAreaView>
  );
}

function ScanBanner({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.scanBanner,
        pressed && styles.scanBannerPressed,
      ]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Scan QR untuk inbound, exchange, dan cek stok"
    >
      <View style={styles.scanBannerIcon}>
        <Ionicons name="qr-code-outline" size={26} color="#FFFFFF" />
      </View>
      <View style={styles.scanBannerText}>
        <Text style={styles.scanBannerTitle}>Scan QR Code</Text>
        <Text style={styles.scanBannerSub}>
          Inbound, exchange, dan cek stok
        </Text>
      </View>
      <Ionicons
        name="chevron-forward"
        size={18}
        color="rgba(255,255,255,0.8)"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  container: {
    flex: 1,
  },
  content: {
    padding: layout.contentPadding,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },

  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  headerLeft: {
    flex: 1,
    gap: 4,
  },
  greeting: {
    fontSize: typography.h1,
    fontWeight: "700",
    color: colors.text,
    letterSpacing: -0.3,
  },
  userName: {
    fontSize: typography.body,
    color: colors.textSub,
  },
  headerMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: 4,
  },
  roleBadge: {
    fontSize: typography.tiny,
    fontWeight: "700",
    color: colors.primaryDark,
    backgroundColor: colors.primaryBg,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  date: {
    flexShrink: 1,
    fontSize: typography.caption,
    color: colors.textSub,
  },
  sectionLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginTop: 2,
  },
  sectionLabel: {
    fontSize: typography.tiny,
    fontWeight: "700",
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  sectionMeta: {
    fontSize: typography.tiny,
    color: colors.textSub,
  },

  stateCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xl,
    padding: spacing.lg,
  },
  stateTextWrap: {
    flex: 1,
    gap: 2,
  },
  stateTitle: {
    fontSize: typography.label,
    fontWeight: "700",
    color: colors.text,
  },
  stateText: {
    flex: 1,
    fontSize: typography.caption,
    color: colors.textSub,
    lineHeight: 18,
  },
  retryButton: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  retryButtonPressed: {
    backgroundColor: colors.primaryDark,
  },
  retryButtonText: {
    color: "#FFFFFF",
    fontSize: typography.caption,
    fontWeight: "700",
  },

  metricsCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  inlineError: {
    fontSize: typography.tiny,
    color: colors.danger,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  metricRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 64,
  },
  metricRowPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  metricIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  metricText: {
    flex: 1,
    gap: 2,
  },
  metricLabel: {
    fontSize: typography.body,
    fontWeight: "700",
    color: colors.text,
  },
  metricHint: {
    fontSize: typography.caption,
    color: colors.textSub,
  },
  metricValue: {
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  metricDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginLeft: spacing.lg + 40 + spacing.md,
  },

  scanBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
  },
  scanBannerPressed: {
    backgroundColor: colors.primaryDark,
  },
  scanBannerIcon: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  scanBannerText: {
    flex: 1,
    gap: 2,
  },
  scanBannerTitle: {
    fontSize: typography.title,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  scanBannerSub: {
    fontSize: typography.caption,
    color: "#F0F5FF",
  },
});
