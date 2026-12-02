import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { Camera, CameraView, type BarcodeScanningResult } from "expo-camera";
import { setStatusBarStyle } from "expo-status-bar";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ItemDetailCard from "../components/ItemDetailCard";
import { normalizeScanValue } from "../constants/scanNormalizer";
import { colors, radius } from "../constants/theme";
import { fetchItemByBarcode, updateItemStatus } from "../services/itemService";
import type { Item } from "../types/item";

const CAMERA_SCAN_COOLDOWN_MS = 1800;

export default function ScanQRScreen() {
  const insets = useSafeAreaInsets();
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState("");
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(true);
  const [scanInfoMessage, setScanInfoMessage] = useState("");
  const cameraRef = useRef<CameraView>(null);
  const lastHandledScanRef = useRef({ value: "", at: 0 });
  const canSeeQuantity = false;

  useEffect(() => {
    const requestCameraPermission = async () => {
      const { status } = await Camera.requestCameraPermissionsAsync();
      setHasPermission(status === "granted");
    };

    requestCameraPermission();
  }, []);

  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle(hasPermission === true ? "light" : "dark");
      return () => setStatusBarStyle("dark");
    }, [hasPermission]),
  );

  const processLookup = async (
    rawValue: string,
    options?: { keepCameraActive?: boolean; showNotFoundAlert?: boolean },
  ) => {
    const normalizedBarcode = normalizeScanValue(rawValue);

    if (!normalizedBarcode) {
      Alert.alert("Error", "Masukkan barcode atau QR code");
      return;
    }

    setScanInfoMessage("");
    setIsLoading(true);
    setIsCameraActive(options?.keepCameraActive ? true : false);
    setBarcodeInput(normalizedBarcode);

    try {
      const item = await fetchItemByBarcode(normalizedBarcode);
      if (item) {
        setSelectedItem(item);
        setShowDetails(true);
        setBarcodeInput("");
        setScanInfoMessage("");
        return;
      }

      if (options?.showNotFoundAlert ?? true) {
        Alert.alert(
          "Item tidak ditemukan",
          `Kode ${normalizedBarcode} belum terdaftar. Coba cek lagi atau cari manual.`,
        );
      }

      setScanInfoMessage(
        `Kode ${normalizedBarcode} berhasil terbaca, tetapi belum ada di database.`,
      );
      setIsCameraActive(false);
    } catch (error) {
      Alert.alert(
        "Gagal mengambil data",
        error instanceof Error ? error.message : String(error),
      );
      setIsCameraActive(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleScan = async () => {
    if (!barcodeInput.trim()) {
      Alert.alert("Error", "Masukkan barcode atau QR code");
      return;
    }

    await processLookup(barcodeInput, { showNotFoundAlert: true });
  };

  const handleCameraScanned = async (result: BarcodeScanningResult) => {
    const value = normalizeScanValue(result.data ?? "");
    const now = Date.now();

    if (!value || isLoading || !isCameraActive) {
      return;
    }

    if (
      lastHandledScanRef.current.value === value &&
      now - lastHandledScanRef.current.at < CAMERA_SCAN_COOLDOWN_MS
    ) {
      return;
    }

    lastHandledScanRef.current = { value, at: now };
    await processLookup(value, {
      keepCameraActive: true,
      showNotFoundAlert: false,
    });
  };

  const handleCloseDetails = () => {
    setShowDetails(false);
    setSelectedItem(null);
    setBarcodeInput("");
    setScanInfoMessage("");
    setIsCameraActive(true);
  };

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const handleUpdateStatus = async (nextStatus: Item["status"]) => {
    if (!selectedItem) {
      return;
    }

    setIsLoading(true);
    try {
      await updateItemStatus(selectedItem.id, nextStatus);

      const refreshed = await fetchItemByBarcode(selectedItem.barcode);
      setSelectedItem(
        refreshed ?? {
          ...selectedItem,
          status: nextStatus,
          lastUpdated: new Date().toISOString(),
        },
      );

      Alert.alert("Sukses", "Status barang berhasil diperbarui.");
    } catch (error) {
      Alert.alert(
        "Gagal update status",
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setIsLoading(false);
    }
  };

  // const handleOpenUpdateStatus = () => {
  //   if (!selectedItem) {
  //     return;
  //   }

  //   Alert.alert("Perbarui Status", "Pilih status terbaru untuk item ini.", [
  //     { text: "Tersedia", onPress: () => void handleUpdateStatus("available") },
  //     { text: "Dipesan", onPress: () => void handleUpdateStatus("reserved") },
  //     { text: "Rusak", onPress: () => void handleUpdateStatus("damaged") },
  //     { text: "Hilang", onPress: () => void handleUpdateStatus("missing") },
  //     { text: "Batal", style: "cancel" },
  //   ]);
  // };

  if (hasPermission === null) {
    return (
      <View style={styles.container}>
        <View style={styles.centerContent}>
          <ActivityIndicator size="large" color="#2563EB" />
          <Text style={styles.permissionText}>
            Meminta izin akses kamera...
          </Text>
        </View>
      </View>
    );
  }

  if (hasPermission === false) {
    return (
      <View style={styles.container}>
        <View style={styles.centerContent}>
          <MaterialIcons name="do-not-disturb" size={80} color="#F44336" />
          <Text style={styles.permissionTitle}>Akses Kamera Ditolak</Text>
          <Text style={styles.permissionText}>
            Berikan izin akses kamera di pengaturan aplikasi untuk menggunakan
            fitur scan
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {isCameraActive ? (
        <>
          <CameraView
            style={styles.camera}
            ref={cameraRef}
            ratio="16:9"
            enableTorch={isTorchOn}
            barcodeScannerSettings={{
              barcodeTypes: [
                "qr",
                "code128",
                "code39",
                "ean13",
                "ean8",
                "upc_a",
                "upc_e",
              ],
            }}
            onBarcodeScanned={isLoading ? undefined : handleCameraScanned}
          />
          <View style={styles.cameraOverlay}>
            <View style={styles.topDim} />
            <View style={styles.middleContainer}>
              <View style={styles.sideDim} />
              <View style={styles.scanArea}>
                <View style={styles.scanFrame} />
              </View>
              <View style={styles.sideDim} />
            </View>
            <View style={styles.bottomContainer}>
              <TouchableOpacity
                style={[styles.flashButton, { top: insets.top + 12 }]}
                onPress={() => setIsTorchOn((prev) => !prev)}
                accessibilityRole="button"
                accessibilityLabel={
                  isTorchOn ? "Matikan lampu kamera" : "Nyalakan lampu kamera"
                }
                accessibilityState={{ selected: isTorchOn }}
              >
                <MaterialIcons
                  name={isTorchOn ? "flash-on" : "flash-off"}
                  size={28}
                  color="#fff"
                />
              </TouchableOpacity>
              <Text style={styles.instructionText}>
                Arahkan kamera ke QR Code atau Barcode
              </Text>
              <TouchableOpacity
                style={styles.galleryButton}
                onPress={() => setIsCameraActive(false)}
                accessibilityRole="button"
                accessibilityLabel="Masukkan kode secara manual"
              >
                <MaterialIcons name="keyboard" size={28} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>
        </>
      ) : (
        <ScrollView
          style={styles.inputPanel}
          contentContainerStyle={styles.inputPanelContent}
        >
          <View style={styles.inputHeader}>
            <TouchableOpacity onPress={() => setIsCameraActive(true)}>
              <MaterialIcons name="arrow-back" size={24} color="#333" />
            </TouchableOpacity>
            <Text style={styles.inputHeaderTitle}>Masukkan Barcode</Text>
            <View style={{ width: 24 }} />
          </View>

          <View style={styles.inputSection}>
            <Text style={styles.label}>Barcode / QR Code</Text>
            <View style={styles.inputContainer}>
              <MaterialIcons
                name="qr-code"
                size={24}
                color="#999"
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder="Masukkan barcode..."
                placeholderTextColor="#999"
                value={barcodeInput}
                onChangeText={setBarcodeInput}
                onSubmitEditing={handleScan}
                editable={!isLoading}
                selectTextOnFocus
                autoFocus
              />
              {barcodeInput ? (
                <TouchableOpacity
                  onPress={() => setBarcodeInput("")}
                  style={styles.clearButton}
                >
                  <MaterialIcons name="close" size={20} color="#999" />
                </TouchableOpacity>
              ) : null}
            </View>

            <TouchableOpacity
              style={[
                styles.scanButton,
                isLoading && styles.scanButtonDisabled,
              ]}
              onPress={handleScan}
              disabled={isLoading}
            >
              {isLoading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <MaterialIcons name="search" size={20} color="#fff" />
                  <Text style={styles.scanButtonText}>Cari Barang</Text>
                </>
              )}
            </TouchableOpacity>

            {scanInfoMessage ? (
              <View style={styles.infoBox}>
                <MaterialIcons name="info-outline" size={18} color="#1D4ED8" />
                <Text style={styles.infoText}>{scanInfoMessage}</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.exampleSection}>
            <Text style={styles.exampleTitle}>Lookup Database Langsung</Text>
            <Text style={styles.exampleName}>
              Hasil scan dan input manual sekarang mengambil data item real-time
              dari backend.
            </Text>
          </View>
        </ScrollView>
      )}

      <Modal
        visible={showDetails}
        transparent={true}
        animationType="slide"
        onRequestClose={handleCloseDetails}
      >
        <View style={styles.modalContainer}>
          <ScrollView
            style={styles.modalContent}
            contentContainerStyle={styles.modalContentScroll}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Detail Barang</Text>
              <TouchableOpacity
                onPress={handleCloseDetails}
                style={styles.closeButton}
              >
                <MaterialIcons name="close" size={24} color="#333" />
              </TouchableOpacity>
            </View>

            {selectedItem ? (
              <ItemDetailCard
                item={selectedItem}
                showQuantity={canSeeQuantity}
              />
            ) : null}

            <View style={styles.modalActions}>
              {/* <TouchableOpacity
                style={[styles.actionButton, styles.secondaryButton]}
                onPress={handleOpenUpdateStatus}
                disabled={isLoading || !selectedItem}
              >
                <MaterialIcons name="edit" size={20} color="#4A90D9" />
                <Text style={styles.secondaryButtonText}>Perbarui Status</Text>
              </TouchableOpacity> */}

              <TouchableOpacity
                style={[styles.actionButton, styles.primaryButton]}
                onPress={handleCloseDetails}
              >
                <MaterialIcons name="check-circle" size={20} color="#fff" />
                <Text style={styles.primaryButtonText}>Selesai</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },
  centerContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
    backgroundColor: "#F1F3F6",
  },
  permissionTitle: {
    fontSize: 21,
    fontWeight: "700",
    color: "#111827",
    marginTop: 20,
    marginBottom: 8,
    textAlign: "center",
    letterSpacing: -0.3,
  },
  permissionText: {
    fontSize: 13,
    color: "#4B5563",
    textAlign: "center",
    lineHeight: 20,
  },
  // Camera Styles
  camera: {
    flex: 1,
  },
  cameraOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "space-between",
  },
  topDim: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
  },
  middleContainer: {
    flexDirection: "row",
    height: 280,
  },
  sideDim: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
  },
  scanArea: {
    width: 280,
    height: 280,
    justifyContent: "center",
    alignItems: "center",
  },
  scanFrame: {
    width: "100%",
    height: "100%",
    borderWidth: 2,
    borderColor: "#22C55E",
    borderRadius: 14,
    backgroundColor: "transparent",
  },
  bottomContainer: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    gap: 16,
    paddingBottom: 40,
  },
  instructionText: {
    color: "#fff",
    fontSize: 14,
    textAlign: "center",
    fontWeight: "600",
  },
  flashButton: {
    position: "absolute",
    top: 16,
    right: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "center",
    alignItems: "center",
  },
  galleryButton: {
    position: "absolute",
    bottom: 16,
    right: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#2563EB",
    justifyContent: "center",
    alignItems: "center",
  },
  // Input Panel Styles
  inputPanel: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    maxHeight: "80%",
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  inputPanelContent: {
    paddingBottom: 20,
  },
  inputHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E4E7ED",
  },
  inputHeaderTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
  },
  inputSection: {
    padding: 16,
    gap: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E4E7ED",
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: "#FFFFFF",
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 14,
    color: "#111827",
  },
  clearButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  scanButton: {
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    paddingVertical: 13,
    borderRadius: radius.md,
    gap: 8,
  },
  scanButtonDisabled: {
    opacity: 0.7,
  },
  scanButtonText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 13,
  },
  infoBox: {
    marginTop: 4,
    backgroundColor: "#EFF6FF",
    borderColor: "#BFDBFE",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  infoText: {
    flex: 1,
    color: "#1E3A8A",
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "500",
  },
  exampleSection: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  exampleTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 10,
  },
  exampleList: {
    gap: 8,
  },
  exampleItem: {
    backgroundColor: "#F8FAFC",
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E4E7ED",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  exampleLeft: {
    flex: 1,
  },
  exampleBarcode: {
    fontSize: 13,
    fontWeight: "700",
    color: "#2563EB",
    marginBottom: 2,
  },
  exampleName: {
    fontSize: 12,
    color: "#6B7280",
  },
  // Modal Styles
  modalContainer: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: "90%",
  },
  modalContentScroll: {
    paddingBottom: 24,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E4E7ED",
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
  },
  closeButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 16,
    marginTop: 8,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    minHeight: 44,
    paddingVertical: 12,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryButton: {
    backgroundColor: colors.primary,
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: "#E4E7ED",
    backgroundColor: "#F8FAFC",
  },
  primaryButtonText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 13,
  },
  secondaryButtonText: {
    color: "#2563EB",
    fontWeight: "700",
    fontSize: 13,
  },
  scrollView: {
    flex: 1,
  },
  contentWrapper: {
    paddingBottom: 20,
  },
  headerSection: {
    alignItems: "center",
    paddingVertical: 32,
    paddingHorizontal: 16,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#E4E7ED",
  },
  title: {
    fontSize: 21,
    fontWeight: "700",
    color: "#111827",
    marginTop: 16,
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    color: "#6B7280",
    textAlign: "center",
  },
});
