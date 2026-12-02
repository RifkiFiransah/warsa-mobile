import { MaterialIcons } from "@expo/vector-icons";
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from "expo-camera";
import React from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import LogoutButton from "../components/LogoutButton";
import { normalizeScanValue } from "../constants/scanNormalizer";
import {
  colors,
  radius,
  statusTone,
  toneStyles,
  typography,
} from "../constants/theme";
import {
  createOpnameDetail,
  fetchItemUnitByQrCode,
  fetchLocationByRackCode,
  fetchOpnameDetailsBySession,
  fetchOpnameSessions,
  resolveUnitIdByItem,
  type OpnameDetail,
  type OpnameSession,
  type ResolvedItemScan,
  type ResolvedRackScan,
} from "../services/opnameService";

const formatDateTime = (value: string) => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

type ScanMode = "rack" | "item";

export default function StockScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [isScannerOpen, setIsScannerOpen] = React.useState(false);
  const [isPhotoCameraOpen, setIsPhotoCameraOpen] = React.useState(false);
  const [scanMode, setScanMode] = React.useState<ScanMode | null>(null);

  const [openSessions, setOpenSessions] = React.useState<OpnameSession[]>([]);
  const [selectedSession, setSelectedSession] =
    React.useState<OpnameSession | null>(null);
  const [isLoadingSessions, setIsLoadingSessions] = React.useState(true);
  const [sessionsError, setSessionsError] = React.useState<string | null>(null);

  const [rackCode, setRackCode] = React.useState("");
  const [itemQrCode, setItemQrCode] = React.useState("");
  const [resolvedRack, setResolvedRack] =
    React.useState<ResolvedRackScan | null>(null);
  const [resolvedItem, setResolvedItem] =
    React.useState<ResolvedItemScan | null>(null);
  const [physicalQtyInput, setPhysicalQtyInput] = React.useState("");
  const [evidencePhotoUri, setEvidencePhotoUri] = React.useState("");

  const [history, setHistory] = React.useState<OpnameDetail[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = React.useState(false);
  const [historyError, setHistoryError] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);
  const lastScannedRef = React.useRef<{ key: string; time: number } | null>(
    null,
  );
  const photoCameraRef = React.useRef<CameraView | null>(null);

  const loadOpenSessions = React.useCallback(async () => {
    setIsLoadingSessions(true);
    setSessionsError(null);
    try {
      const sessions = await fetchOpnameSessions({ status: "OPEN" });
      setOpenSessions(sessions);
    } catch (error) {
      setSessionsError(
        error instanceof Error
          ? error.message
          : "Gagal memuat session opname.",
      );
    } finally {
      setIsLoadingSessions(false);
    }
  }, []);

  React.useEffect(() => {
    const timeoutId = setTimeout(() => {
      void loadOpenSessions();
    }, 0);

    return () => clearTimeout(timeoutId);
  }, [loadOpenSessions]);

  const loadHistory = React.useCallback(async (sessionId: number) => {
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const result = await fetchOpnameDetailsBySession(sessionId, {
        page: 1,
        perPage: 100,
      });
      setHistory(result.data || []);
    } catch (error) {
      setHistoryError(
        error instanceof Error
          ? error.message
          : "Gagal memuat history opname.",
      );
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  React.useEffect(() => {
    if (!selectedSession) {
      return;
    }

    const timeoutId = setTimeout(() => {
      void loadHistory(selectedSession.id);
    }, 0);

    return () => clearTimeout(timeoutId);
  }, [loadHistory, selectedSession]);

  const ensureCameraPermission = async () => {
    if (permission?.granted) {
      return true;
    }

    const nextPermission = await requestPermission();
    return nextPermission.granted;
  };

  const openScannerForMode = async (mode: ScanMode) => {
    const granted = await ensureCameraPermission();
    if (!granted) {
      Alert.alert(
        "Akses kamera ditolak",
        "Izinkan akses kamera untuk scan QR.",
      );
      return;
    }

    setScanMode(mode);
    setIsScannerOpen(true);
  };

  const handleResolveRack = async (rawValue: string) => {
    const normalized = normalizeScanValue(rawValue);
    setRackCode(normalized);
    setResolvedRack(null);

    if (!normalized) {
      return;
    }

    const rack = await fetchLocationByRackCode(normalized);
    if (!rack) {
      Alert.alert("Rak tidak ditemukan", "QR rak belum terdaftar di lokasi.");
      return;
    }

    setResolvedRack(rack);
  };

  const handleResolveItem = async (rawValue: string) => {
    const normalized = normalizeScanValue(rawValue);
    setItemQrCode(normalized);
    setResolvedItem(null);

    if (!normalized) {
      return;
    }

    const item = await fetchItemUnitByQrCode(normalized);
    if (!item) {
      Alert.alert(
        "Barang tidak ditemukan",
        "QR barang tidak ditemukan di item unit maupun item master.",
      );
      return;
    }

    setResolvedItem(item);
  };

  const handleBarcodeScanned = (result: BarcodeScanningResult) => {
    const value = normalizeScanValue(result.data ?? "");
    if (!value || !scanMode) {
      return;
    }

    const dedupeKey = `${scanMode}-${value}`;
    const now = Date.now();

    if (
      lastScannedRef.current?.key === dedupeKey &&
      now - lastScannedRef.current.time < 1000
    ) {
      return;
    }

    lastScannedRef.current = { key: dedupeKey, time: now };
    setIsScannerOpen(false);

    if (scanMode === "rack") {
      void handleResolveRack(value);
    } else {
      void handleResolveItem(value);
    }
  };

  const resetDetailForm = () => {
    setItemQrCode("");
    setResolvedItem(null);
    setPhysicalQtyInput("");
    setEvidencePhotoUri("");
  };

  const handleOpenPhotoCamera = async () => {
    const granted = await ensureCameraPermission();
    if (!granted) {
      Alert.alert(
        "Akses kamera ditolak",
        "Izinkan akses kamera untuk ambil foto bukti.",
      );
      return;
    }

    setIsScannerOpen(false);
    setIsPhotoCameraOpen(true);
  };

  const handleTakeEvidencePhoto = async () => {
    const photo = await photoCameraRef.current?.takePictureAsync({
      quality: 0.6,
      skipProcessing: true,
    });

    if (!photo?.uri) {
      Alert.alert("Foto gagal", "Coba ambil foto bukti sekali lagi.");
      return;
    }

    setEvidencePhotoUri(photo.uri);
    setIsPhotoCameraOpen(false);
  };

  const handleSaveOpnameDetail = async () => {
    if (!selectedSession) {
      Alert.alert(
        "Session belum dipilih",
        "Pilih opname session OPEN terlebih dahulu.",
      );
      return;
    }

    if (!resolvedRack) {
      Alert.alert("Rak belum valid", "Scan QR rak dahulu.");
      return;
    }

    if (!resolvedItem) {
      Alert.alert("Barang belum valid", "Scan QR barang dahulu.");
      return;
    }

    const physicalQty = Number(physicalQtyInput);
    if (!Number.isFinite(physicalQty) || physicalQty <= 0) {
      Alert.alert("Stok tidak valid", "Masukkan stok fisik lebih dari 0.");
      return;
    }

    setIsSaving(true);

    try {
      const resolvedUnitId =
        resolvedItem.unitId ??
        (await resolveUnitIdByItem({
          itemId: resolvedItem.itemId,
          locationId: resolvedRack.locationId,
        }));

      const created = await createOpnameDetail({
        session_id: selectedSession.id,
        item_id: resolvedItem.itemId,
        unit_id: resolvedUnitId ?? null,
        location_id: resolvedRack.locationId,
        system_qty: 0,
        physical_qty: physicalQty,
        discrepancy: 0,
        imageUri: evidencePhotoUri.trim() || undefined,
      });

      if (!created) {
        Alert.alert("Gagal", "Gagal menyimpan opname detail.");
        return;
      }

      Alert.alert("Berhasil", "Opname detail checker berhasil disimpan.");
      resetDetailForm();
      await loadHistory(selectedSession.id);
    } catch (error) {
      Alert.alert(
        "Gagal menyimpan",
        error instanceof Error ? error.message : "Terjadi kesalahan",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const renderHistoryCard = (detail: OpnameDetail) => (
    <View key={detail.id} style={styles.historyCard}>
      <View style={styles.historyHeader}>
        <Text style={styles.historyTitle}>Detail #{detail.id}</Text>
        <Text style={styles.historyBadge}>CHECKER</Text>
      </View>
      {/* <Text style={styles.historyMeta}>
        Waktu: {formatDateTime(detail.updated_at || detail.created_at || "-")}
      </Text> */}
      <Text style={styles.historyMeta}>
        Rak: {detail.rack_code || `LOC-${detail.location_id}`}
      </Text>
      <Text style={styles.historyMeta}>Barang: {detail.item_name || "-"}</Text>
      {/* <Text style={styles.historyMeta}>QR: {detail.unique_qr_code || "-"}</Text> */}
      <Text style={styles.historyQty}>Stok Fisik: {detail.physical_qty}</Text>
    </View>
  );

  if (!selectedSession) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={styles.contentContainer}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.screenHeader}>
            <View style={styles.screenHeaderText}>
              <Text style={styles.headerTitle}>Stock Opname</Text>
              <Text style={styles.headerSubtitle}>
                Pilih session OPEN sebelum input opname detail.
              </Text>
            </View>
            <View style={styles.headerActions}>
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>
                  {openSessions.length}
                </Text>
              </View>
              <LogoutButton />
            </View>
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.sectionTitleRow}>
              <Text style={styles.sectionTitle}>Opname Session OPEN</Text>
              <TouchableOpacity
                style={styles.refreshChip}
                onPress={() => void loadOpenSessions()}
                accessibilityRole="button"
                accessibilityLabel="Muat ulang session opname"
              >
                <MaterialIcons name="refresh" size={16} color={colors.primary} />
                <Text style={styles.refreshChipText}>Refresh</Text>
              </TouchableOpacity>
            </View>

            {isLoadingSessions ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.loadingText}>Memuat session opname...</Text>
              </View>
            ) : null}

            {!isLoadingSessions && sessionsError ? (
              <View style={styles.errorBanner}>
                <MaterialIcons
                  name="error-outline"
                  size={20}
                  color={colors.danger}
                />
                <Text style={styles.errorBannerText}>{sessionsError}</Text>
                <TouchableOpacity
                  style={styles.errorBannerAction}
                  onPress={() => void loadOpenSessions()}
                  accessibilityRole="button"
                  accessibilityLabel="Coba muat ulang session opname"
                >
                  <Text style={styles.errorBannerActionText}>Coba lagi</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {!isLoadingSessions && !sessionsError && openSessions.length === 0 ? (
              <View style={styles.emptyState}>
                <MaterialIcons
                  name="inventory"
                  size={30}
                  color={colors.textMuted}
                />
                <Text style={styles.emptyTitle}>Belum ada session OPEN</Text>
                <Text style={styles.emptyText}>
                  Session opname yang dibuka admin akan muncul di sini.
                </Text>
                <TouchableOpacity
                  style={styles.emptyAction}
                  onPress={() => void loadOpenSessions()}
                  accessibilityRole="button"
                  accessibilityLabel="Muat ulang session opname"
                >
                  <Text style={styles.emptyActionText}>Muat ulang</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {!isLoadingSessions && !sessionsError
              ? openSessions.map((session) => {
                const palette = toneStyles[statusTone(session.status)];

                return (
                  <TouchableOpacity
                    key={session.id}
                    style={styles.sessionCard}
                    onPress={() => {
                      setSelectedSession(session);
                      setHistory([]);
                      setHistoryError(null);
                      setRackCode("");
                      setResolvedRack(null);
                      resetDetailForm();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Session ${session.title}, status ${session.status}`}
                  >
                    <View style={styles.sessionCardContent}>
                      <Text style={styles.sessionCardTitle}>
                        {session.title}
                      </Text>
                      <View style={styles.sessionMetaRow}>
                        <View
                          style={[
                            styles.statusPill,
                            {
                              backgroundColor: palette.bg,
                              borderColor: palette.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusPillText,
                              { color: palette.fg },
                            ]}
                          >
                            {session.status}
                          </Text>
                        </View>
                        {session.created_at ? (
                          <Text style={styles.sessionCardMeta}>
                            {formatDateTime(session.created_at)}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                    <MaterialIcons
                      name="chevron-right"
                      size={24}
                      color={colors.textMuted}
                    />
                  </TouchableOpacity>
                );
              })
              : null}
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <>
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={styles.contentContainer}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.sessionBar}>
          <View style={styles.sessionInfo}>
            <Text style={styles.sessionLabel}>Session Aktif</Text>
            <Text style={styles.sessionTitle}>{selectedSession.title}</Text>
            <Text style={styles.sessionStatus}>
              Status: {selectedSession.status}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.changeSessionButton}
            onPress={() => {
              setSelectedSession(null);
              setHistory([]);
              setHistoryError(null);
            }}
          >
            <MaterialIcons name="arrow-back" size={18} color="#2563EB" />
            <Text style={styles.changeSessionButtonText}>Kembali</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Opname Detail Checker</Text>
          <Text style={styles.helperText}>
            Gunakan 2 menu scan untuk QR rak dan QR barang, lalu input stok
            fisik.
          </Text>

          <View style={styles.scanButtonsRow}>
            <TouchableOpacity
              style={styles.scanButton}
              onPress={() => void openScannerForMode("rack")}
            >
              <MaterialIcons name="qr-code-scanner" size={18} color="#FFFFFF" />
              <Text style={styles.scanButtonText}>Scan QR Rak</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.scanButtonSecondary}
              onPress={() => void openScannerForMode("item")}
            >
              <MaterialIcons name="qr-code-scanner" size={18} color="#2563EB" />
              <Text style={styles.scanButtonSecondaryText}>Scan QR Barang</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.inputRow}>
            <TextInput
              style={styles.textInput}
              placeholder="QR Rak"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="characters"
              readOnly={true}
              value={rackCode}
              onChangeText={setRackCode}
            />
            {/* <TouchableOpacity
              style={styles.resolveButton}
              onPress={() => void handleResolveRack(rackCode)}
            >
              <MaterialIcons name="check" size={18} color="#FFFFFF" />
            </TouchableOpacity> */}
          </View>

          {resolvedRack ? (
            <View style={styles.resolvedCard}>
              <Text style={styles.resolvedLabel}>Rak valid</Text>
              <Text style={styles.resolvedText}>
                Kode: {resolvedRack.rackCode}
              </Text>
              <Text style={styles.resolvedText}>
                Location ID: {resolvedRack.locationId}
              </Text>
            </View>
          ) : null}

          <View style={styles.inputRow}>
            <TextInput
              style={styles.textInput}
              placeholder="QR Barang"
              placeholderTextColor={colors.textMuted}
              readOnly={true}
              autoCapitalize="characters"
              value={itemQrCode}
              onChangeText={setItemQrCode}
            />
            {/* <TouchableOpacity
              style={styles.resolveButton}
              onPress={() => void handleResolveItem(itemQrCode)}
            >
              <MaterialIcons name="check" size={18} color="#FFFFFF" />
            </TouchableOpacity> */}
          </View>

          {resolvedItem ? (
            <View style={styles.resolvedCard}>
              <Text style={styles.resolvedLabel}>Barang valid</Text>
              <Text style={styles.resolvedText}>
                QR: {resolvedItem.uniqueQrCode}
              </Text>
              <Text style={styles.resolvedText}>
                Item ID: {resolvedItem.itemId}
              </Text>
              <Text style={styles.resolvedText}>
                Unit ID: {resolvedItem.unitId ?? "-"}
              </Text>
              {resolvedItem.itemName ? (
                <Text style={styles.resolvedText}>
                  Nama: {resolvedItem.itemName}
                </Text>
              ) : null}
            </View>
          ) : null}

          <Text style={styles.sectionTitle}>Foto Bukti</Text>
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.scanButton}
              onPress={() => void handleOpenPhotoCamera()}
            >
              <MaterialIcons name="photo-camera" size={18} color="#FFFFFF" />
              <Text style={styles.scanButtonText}>Ambil Foto</Text>
            </TouchableOpacity>
            {evidencePhotoUri ? (
              <TouchableOpacity
                style={styles.scanButtonSecondary}
                onPress={() => setEvidencePhotoUri("")}
              >
                <MaterialIcons
                  name="delete-outline"
                  size={18}
                  color="#2563EB"
                />
                <Text style={styles.scanButtonSecondaryText}>Hapus Foto</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {evidencePhotoUri ? (
            <Image
              source={{ uri: evidencePhotoUri }}
              style={styles.photoPreview}
            />
          ) : (
            <Text style={styles.emptyText}>Belum ada foto bukti.</Text>
          )}

          <TextInput
            style={styles.textInput}
            placeholder="Input stok fisik"
            placeholderTextColor={colors.textMuted}
            keyboardType="numeric"
            value={physicalQtyInput}
            onChangeText={setPhysicalQtyInput}
          />

          <TouchableOpacity
            style={styles.saveButton}
            onPress={() => void handleSaveOpnameDetail()}
            disabled={isSaving}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <MaterialIcons name="save" size={18} color="#FFFFFF" />
            )}
            <Text style={styles.saveButtonText}>Simpan Opname Detail</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionTitleRow}>
            <Text style={styles.sectionTitle}>History Opname Detail</Text>
            <TouchableOpacity
              style={styles.refreshChip}
              onPress={() => void loadHistory(selectedSession.id)}
            >
              {isLoadingHistory ? (
                <ActivityIndicator size="small" color="#2563EB" />
              ) : (
                <MaterialIcons name="refresh" size={18} color="#2563EB" />
              )}
              {!isLoadingHistory ? (
                <Text style={styles.refreshChipText}>Refresh</Text>
              ) : null}
            </TouchableOpacity>
          </View>

          {isLoadingHistory ? (
            <ActivityIndicator size="small" color="#2563EB" />
          ) : historyError ? (
            <View style={styles.errorBanner}>
              <MaterialIcons
                name="error-outline"
                size={20}
                color={colors.danger}
              />
              <Text style={styles.errorBannerText}>{historyError}</Text>
              <TouchableOpacity
                style={styles.errorBannerAction}
                onPress={() => void loadHistory(selectedSession.id)}
                accessibilityRole="button"
                accessibilityLabel="Coba muat ulang history opname"
              >
                <Text style={styles.errorBannerActionText}>Coba lagi</Text>
              </TouchableOpacity>
            </View>
          ) : history.length === 0 ? (
            <Text style={styles.emptyText}>
              Belum ada history opname detail.
            </Text>
          ) : (
            history.map(renderHistoryCard)
          )}
        </View>
        </ScrollView>
      </SafeAreaView>

      <Modal
        visible={isScannerOpen}
        animationType="slide"
        onRequestClose={() => setIsScannerOpen(false)}
      >
        <View style={styles.cameraScreen}>
          <CameraView
            style={styles.cameraView}
            facing="back"
            barcodeScannerSettings={{
              barcodeTypes: ["qr", "code128", "code39", "ean13", "upc_a"],
            }}
            onBarcodeScanned={handleBarcodeScanned}
          />
          <View style={styles.cameraOverlay}>
            <View style={styles.scanFrame} />
            <Text style={styles.cameraOverlayText}>
              {scanMode === "rack" ? "Scan QR Rak" : "Scan QR Barang"}
            </Text>
            <TouchableOpacity
              style={styles.cameraCloseButton}
              onPress={() => setIsScannerOpen(false)}
            >
              <MaterialIcons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={isPhotoCameraOpen}
        animationType="slide"
        onRequestClose={() => setIsPhotoCameraOpen(false)}
      >
        <View style={styles.cameraScreen}>
          <CameraView
            style={styles.cameraView}
            facing="back"
            ref={photoCameraRef}
          />
          <View style={styles.cameraOverlay}>
            <View style={styles.scanFrame} />
            <Text style={styles.cameraOverlayText}>
              Posisikan barang dalam frame
            </Text>
            <View style={styles.photoActionRow}>
              <TouchableOpacity
                style={styles.cameraCloseButtonInline}
                onPress={() => setIsPhotoCameraOpen(false)}
              >
                <MaterialIcons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.capturePhotoButton}
                onPress={() => void handleTakeEvidencePhoto()}
              >
                <MaterialIcons name="camera" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 28,
    gap: 14,
  },
  screenHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  screenHeaderText: {
    flex: 1,
    gap: 2,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  countBadge: {
    minWidth: 34,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryBg,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  countBadgeText: {
    fontSize: typography.label,
    fontWeight: "700",
    color: colors.primaryDark,
  },
  headerTitle: {
    fontSize: typography.h1,
    fontWeight: "700",
    color: colors.text,
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: typography.caption,
    color: colors.textSub,
  },
  sectionCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xl,
    padding: 14,
    gap: 12,
  },
  sectionTitle: {
    fontSize: typography.title,
    fontWeight: "700",
    color: colors.text,
  },
  sectionTitleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  refreshChip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primaryBg,
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  refreshChipText: {
    color: "#2563EB",
    fontSize: 12,
    fontWeight: "700",
  },
  helperText: {
    fontSize: 12,
    color: "#6B7280",
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    padding: 10,
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  loadingText: {
    fontSize: typography.caption,
    color: colors.textSub,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: "#FEF2F2",
  },
  errorBannerText: {
    flex: 1,
    fontSize: typography.caption,
    color: colors.danger,
  },
  errorBannerAction: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.danger,
    alignItems: "center",
    justifyContent: "center",
  },
  errorBannerActionText: {
    fontSize: typography.caption,
    fontWeight: "700",
    color: colors.danger,
  },
  sessionCard: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: 12,
    backgroundColor: colors.surface,
    gap: 10,
  },
  sessionCardContent: {
    flex: 1,
    gap: 6,
  },
  sessionCardTitle: {
    fontSize: typography.body,
    fontWeight: "700",
    color: colors.text,
  },
  sessionMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  sessionCardMeta: {
    fontSize: typography.caption,
    color: colors.textSub,
  },
  statusPill: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  statusPillText: {
    fontSize: typography.tiny,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  emptyState: {
    alignItems: "center",
    gap: 6,
    paddingVertical: 20,
    paddingHorizontal: 12,
  },
  emptyTitle: {
    fontSize: typography.body,
    fontWeight: "700",
    color: colors.text,
  },
  emptyText: {
    fontSize: typography.caption,
    color: colors.textSub,
    textAlign: "center",
    lineHeight: 18,
  },
  emptyAction: {
    marginTop: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    backgroundColor: colors.primaryBg,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyActionText: {
    fontSize: typography.caption,
    fontWeight: "700",
    color: colors.primaryDark,
  },
  sessionBar: {
    flexDirection: "row",
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: 12,
    padding: 12,
    gap: 12,
    alignItems: "center",
    justifyContent: "space-between",
  },
  sessionInfo: {
    flex: 1,
    gap: 2,
  },
  sessionLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#6B7280",
    textTransform: "uppercase",
  },
  sessionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  sessionStatus: {
    fontSize: 12,
    color: "#0B6B50",
  },
  changeSessionButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.surface,
  },
  changeSessionButtonText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#2563EB",
  },
  scanButtonsRow: {
    flexDirection: "row",
    gap: 8,
  },
  scanButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 44,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 12,
  },
  scanButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  scanButtonSecondary: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primaryBg,
    borderRadius: radius.md,
    paddingVertical: 12,
  },
  scanButtonSecondaryText: {
    color: "#2563EB",
    fontSize: 13,
    fontWeight: "700",
  },
  actionRow: {
    flexDirection: "row",
    gap: 8,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  photoPreview: {
    width: "100%",
    height: 180,
    borderRadius: 10,
  },
  textInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E4E7ED",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: "#111827",
    backgroundColor: "#FFFFFF",
  },
  resolveButton: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#16A34A",
  },
  resolvedCard: {
    borderWidth: 1,
    borderColor: "#D1FAE5",
    borderRadius: 10,
    backgroundColor: "#ECFDF5",
    padding: 10,
    gap: 2,
  },
  resolvedLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#065F46",
  },
  resolvedText: {
    fontSize: 12,
    color: "#065F46",
  },
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 44,
    borderRadius: radius.md,
    backgroundColor: colors.success,
    paddingVertical: 12,
  },
  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  historyCard: {
    borderWidth: 1,
    borderColor: "#E4E7ED",
    borderRadius: 12,
    padding: 12,
    gap: 4,
    backgroundColor: "#F8FAFC",
  },
  historyHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  historyTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
  },
  historyBadge: {
    fontSize: 10,
    fontWeight: "700",
    color: "#2563EB",
    backgroundColor: "#DBEAFE",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  historyMeta: {
    fontSize: 12,
    color: "#6B7280",
  },
  historyQty: {
    fontSize: 12,
    color: "#111827",
    fontWeight: "700",
  },
  cameraScreen: {
    flex: 1,
    backgroundColor: "#000000",
  },
  cameraView: {
    flex: 1,
  },
  cameraOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  scanFrame: {
    width: 220,
    height: 220,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: "#22C55E",
    backgroundColor: "transparent",
  },
  cameraOverlayText: {
    marginTop: 20,
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  cameraCloseButton: {
    position: "absolute",
    top: 60,
    right: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  photoActionRow: {
    marginTop: 20,
    flexDirection: "row",
    gap: 14,
    alignItems: "center",
  },
  cameraCloseButtonInline: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  capturePhotoButton: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "#16A34A",
    alignItems: "center",
    justifyContent: "center",
  },
});
