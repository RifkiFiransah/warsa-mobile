import { MaterialIcons } from "@expo/vector-icons";
import { Camera, CameraView, type BarcodeScanningResult } from "expo-camera";
import React, { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  ScrollView,
  StyleSheet,
  Text,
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
  completeExchangeRequest,
  fetchExchangeRequestTransactions,
  fetchExchangeRequests,
  getStatusLabel,
  saveExchangeOut,
  saveExchangeReturn,
  type ExchangeRequest,
  type ExchangeRequestStatus,
  type ExchangeRequestTransaction,
} from "../services/exchangeService";

type ScreenView = "list" | "detail" | "transaction-detail";
type ScanTarget = "item" | "rack" | null;
const IN_PROGRESS_STATUS: ExchangeRequestStatus = "IN_PROGRESS";
const RETURN_CONDITION_OPTIONS = ["BEKAS", "SCRAP"] as const;

export default function ExchangeScreen() {
  const [view, setView] = useState<ScreenView>("list");
  const [requests, setRequests] = useState<ExchangeRequest[]>([]);
  const [selectedRequest, setSelectedRequest] =
    useState<ExchangeRequest | null>(null);
  const [transactions, setTransactions] = useState<
    ExchangeRequestTransaction[]
  >([]);
  const [selectedTransaction, setSelectedTransaction] =
    useState<ExchangeRequestTransaction | null>(null);
  const [isLoadingRequests, setIsLoadingRequests] = useState(true);
  const [requestsError, setRequestsError] = useState<string | null>(null);
  const [isLoadingTransactions, setIsLoadingTransactions] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isPhotoCameraOpen, setIsPhotoCameraOpen] = useState(false);
  const [scanTarget, setScanTarget] = useState<ScanTarget>(null);
  const [scannedItemCode, setScannedItemCode] = useState("");
  const [isScanValid, setIsScanValid] = useState(false);
  const [isOutSaved, setIsOutSaved] = useState(false);
  const [scannedScrapRack, setScannedScrapRack] = useState("");
  const [returnConditionName, setReturnConditionName] =
    useState<(typeof RETURN_CONDITION_OPTIONS)[number]>("BEKAS");
  const [outEvidencePhotoUri, setOutEvidencePhotoUri] = useState("");
  const [returnEvidencePhotoUri, setReturnEvidencePhotoUri] = useState("");
  const [isReturnFlowEnabled, setIsReturnFlowEnabled] = useState(false);
  const [isSubmittingOut, setIsSubmittingOut] = useState(false);
  const [isSubmittingReturn, setIsSubmittingReturn] = useState(false);
  const [isSyncingAfterReturn, setIsSyncingAfterReturn] = useState(false);
  const [isCompletingProcess, setIsCompletingProcess] = useState(false);
  const [processedReturnTransactionIds, setProcessedReturnTransactionIds] =
    useState<string[]>([]);
  const [photoCaptureTarget, setPhotoCaptureTarget] = useState<
    "out" | "return" | null
  >(null);
  const cameraRef = useRef<CameraView | null>(null);

  const isOutTransaction = (type: string | undefined) => {
    const normalizedType = String(type ?? "")
      .trim()
      .toUpperCase();
    return normalizedType === "OUT";
  };

  const returnableTransactions = transactions.filter(
    (tx) =>
      isOutTransaction(tx.type) &&
      !processedReturnTransactionIds.includes(tx.id),
  );

  const nonReturnTransactions = transactions.filter(
    (tx) =>
      !isOutTransaction(tx.type) ||
      processedReturnTransactionIds.includes(tx.id),
  );

  const loadRequests = useCallback(async (): Promise<ExchangeRequest[]> => {
    setIsLoadingRequests(true);
    setRequestsError(null);

    try {
      const nextRequests = await fetchExchangeRequests({
        status: IN_PROGRESS_STATUS,
      });
      setRequests(nextRequests);
      return nextRequests;
    } catch (error) {
      setRequestsError(
        error instanceof Error
          ? error.message
          : "Gagal memuat request exchange.",
      );
      return [];
    } finally {
      setIsLoadingRequests(false);
    }
  }, []);

  React.useEffect(() => {
    const timeoutId = setTimeout(() => {
      void loadRequests();
    }, 0);

    return () => clearTimeout(timeoutId);
  }, [loadRequests]);

  const loadRequestTransactions = useCallback(async (requestId: string) => {
    setIsLoadingTransactions(true);
    try {
      const rows = await fetchExchangeRequestTransactions(requestId);
      setTransactions(rows);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Gagal memuat transaksi exchange.";
      Alert.alert("Muat detail gagal", message);
      setTransactions([]);
    } finally {
      setIsLoadingTransactions(false);
    }
  }, []);

  const handleOpenDetail = (request: ExchangeRequest) => {
    setSelectedRequest(request);
    setProcessedReturnTransactionIds([]);
    setView("detail");
    void loadRequestTransactions(request.id);
  };

  const handleBackToList = () => {
    setView("list");
    setSelectedRequest(null);
    setTransactions([]);
    setSelectedTransaction(null);
    setIsScannerOpen(false);
    setIsPhotoCameraOpen(false);
    setScannedItemCode("");
    setIsScanValid(false);
    setIsOutSaved(false);
    setScannedScrapRack("");
    setReturnConditionName("BEKAS");
    setOutEvidencePhotoUri("");
    setReturnEvidencePhotoUri("");
    setIsReturnFlowEnabled(false);
    setPhotoCaptureTarget(null);
  };

  const handleBackToTransactions = () => {
    setView("detail");
    setSelectedTransaction(null);
    setIsScannerOpen(false);
    setIsPhotoCameraOpen(false);
    setScannedItemCode("");
    setIsScanValid(false);
    setIsOutSaved(false);
    setScannedScrapRack("");
    setReturnConditionName("BEKAS");
    setOutEvidencePhotoUri("");
    setReturnEvidencePhotoUri("");
    setIsReturnFlowEnabled(false);
    setPhotoCaptureTarget(null);
  };

  const ensureCameraPermission = async () => {
    const nextPermission = await Camera.requestCameraPermissionsAsync();
    return nextPermission.granted === true;
  };

  const handleOpenScanner = async () => {
    const granted = await ensureCameraPermission();
    if (!granted) {
      Alert.alert("Akses kamera ditolak", "Izinkan kamera untuk scan barang.");
      return;
    }

    setIsPhotoCameraOpen(false);
    setScanTarget("item");
    setIsScannerOpen(true);
  };

  const handleOpenPhotoCamera = async () => {
    const granted = await ensureCameraPermission();
    if (!granted) {
      Alert.alert(
        "Akses kamera ditolak",
        "Izinkan kamera untuk mengambil foto barang.",
      );
      return;
    }

    setIsScannerOpen(false);
    setScanTarget(null);
    setIsPhotoCameraOpen(true);
  };

  const handleOpenOutPhotoCamera = async () => {
    setPhotoCaptureTarget("out");
    await handleOpenPhotoCamera();
  };

  const handleOpenReturnPhotoCamera = async () => {
    setPhotoCaptureTarget("return");
    await handleOpenPhotoCamera();
  };

  const handleOpenRackScanner = async () => {
    const granted = await ensureCameraPermission();
    if (!granted) {
      Alert.alert(
        "Akses kamera ditolak",
        "Izinkan kamera untuk scan rak scrap.",
      );
      return;
    }

    setIsPhotoCameraOpen(false);
    setScanTarget("rack");
    setIsScannerOpen(true);
  };

  const handleBarcodeScanned = (result: BarcodeScanningResult) => {
    if (!isScannerOpen || !scanTarget || !selectedTransaction) {
      return;
    }

    const value = normalizeScanValue(result.data ?? "");
    if (!value) {
      return;
    }

    if (scanTarget === "rack") {
      setScannedScrapRack(value.toUpperCase());
      setIsScannerOpen(false);
      setScanTarget(null);
      Alert.alert("Scan rak berhasil", `Rak scrap: ${value.toUpperCase()}`);
      return;
    }

    const expectedInternalBarcode =
      selectedTransaction.internalBarcode?.trim().toUpperCase() ?? "";
    const isValid =
      Boolean(expectedInternalBarcode) &&
      value.toUpperCase() === expectedInternalBarcode;

    setScannedItemCode(value);
    setIsScanValid(isValid);
    setIsScannerOpen(false);
    setScanTarget(null);
    setIsOutSaved(false);

    if (!isValid) {
      if (!expectedInternalBarcode) {
        Alert.alert(
          "Barcode referensi belum tersedia",
          "Data internal barcode item belum ada di master item.",
        );
        return;
      }

      Alert.alert(
        "Scan tidak valid",
        `Kode yang discan (${value}) tidak sesuai internal_barcode item (${expectedInternalBarcode}).`,
      );
      return;
    }

    Alert.alert("Scan valid", "Kode barang sesuai internal barcode item.");
  };

  const handleTakePhoto = async () => {
    const photo = await cameraRef.current?.takePictureAsync({
      quality: 0.6,
      skipProcessing: true,
    });

    if (!photo?.uri) {
      Alert.alert("Foto gagal", "Coba ambil foto sekali lagi.");
      return;
    }

    if (photoCaptureTarget === "return") {
      setReturnEvidencePhotoUri(photo.uri);
    } else {
      setOutEvidencePhotoUri(photo.uri);
    }

    setIsPhotoCameraOpen(false);
    setPhotoCaptureTarget(null);
  };

  const handleOpenTransactionDetail = (tx: ExchangeRequestTransaction) => {
    setSelectedTransaction(tx);
    setView("transaction-detail");
    setIsScannerOpen(false);
    setIsPhotoCameraOpen(false);
    setScannedItemCode("");
    setIsScanValid(false);
    setIsOutSaved(false);
    setScannedScrapRack("");
    setReturnConditionName("BEKAS");
    setOutEvidencePhotoUri("");
    setReturnEvidencePhotoUri("");
    setIsReturnFlowEnabled(false);
    setPhotoCaptureTarget(null);
  };

  const handleSubmitOut = async () => {
    if (!selectedTransaction) {
      Alert.alert(
        "Transaksi belum dipilih",
        "Pilih transaksi terlebih dahulu.",
      );
      return;
    }

    if (!isScanValid) {
      Alert.alert("Scan belum valid", "Lakukan scan barang yang valid dulu.");
      return;
    }

    if (!outEvidencePhotoUri.trim()) {
      Alert.alert("Foto OUT belum ada", "Ambil foto bukti pengeluaran barang.");
      return;
    }

    setIsSubmittingOut(true);
    try {
      const outItemUnitCode =
        selectedTransaction.uniqueQrCode?.trim() || scannedItemCode.trim();

      await saveExchangeOut({
        requestId: selectedTransaction.requestId,
        stockTransactionId: selectedTransaction.id,
        itemUnitId: outItemUnitCode,
        photoUri: outEvidencePhotoUri,
        itemName: selectedTransaction.itemName,
      });

      setIsOutSaved(true);

      if (!isReturnFlowEnabled) {
        Alert.alert("OUT berhasil", "Barang berhasil disimpan sebagai OUT.");
        setSelectedTransaction(null);
        setView("detail");
        return;
      }

      Alert.alert(
        "OUT berhasil",
        "Lanjutkan proses pengembalian: scan rak scrap, foto return, lalu simpan return.",
      );
    } catch (error) {
      Alert.alert(
        "Simpan OUT gagal",
        error instanceof Error ? error.message : "Gagal menyimpan OUT.",
      );
    } finally {
      setIsSubmittingOut(false);
    }
  };

  const handleSubmitReturn = async () => {
    if (!selectedTransaction) {
      Alert.alert(
        "Transaksi belum dipilih",
        "Pilih transaksi terlebih dahulu.",
      );
      return;
    }

    if (!isOutTransaction(selectedTransaction.type)) {
      Alert.alert(
        "Transaksi tidak valid",
        "Hanya transaksi tipe OUT yang bisa diproses return.",
      );
      return;
    }

    if (!isScanValid) {
      Alert.alert("Scan belum valid", "Lakukan scan barang yang valid dulu.");
      return;
    }

    if (!isOutSaved) {
      Alert.alert("OUT belum disimpan", "Simpan OUT terlebih dahulu.");
      return;
    }

    if (!isReturnFlowEnabled) {
      Alert.alert(
        "Pengembalian tidak aktif",
        "Ceklis opsi pengembalian/pertukaran untuk simpan return.",
      );
      return;
    }

    if (!returnEvidencePhotoUri.trim()) {
      Alert.alert("Foto return belum ada", "Ambil foto barang pengembalian.");
      return;
    }

    if (!scannedScrapRack.trim()) {
      Alert.alert(
        "Rak scrap belum discan",
        "Scan QR rak scrap sebelum simpan return.",
      );
      return;
    }

    setIsSubmittingReturn(true);
    try {
      const result = await saveExchangeReturn({
        requestId: selectedTransaction.requestId,
        sourcePhotoUri: returnEvidencePhotoUri,
        conditionName: returnConditionName,
        scrapRackCode: scannedScrapRack,
        unitId: selectedTransaction.unitId,
        itemUnitId: selectedTransaction.uniqueQrCode || scannedItemCode,
        itemName: selectedTransaction.itemName,
      });

      if (selectedRequest?.id) {
        await loadRequestTransactions(selectedRequest.id);
      }

      setIsSyncingAfterReturn(true);
      let requestRemovedFromInProgress = false;

      for (let attempt = 0; attempt < 3; attempt += 1) {
        const refreshedRequests = await loadRequests();
        requestRemovedFromInProgress = !refreshedRequests.some(
          (request) => request.id === selectedTransaction.requestId,
        );

        if (requestRemovedFromInProgress) {
          break;
        }

        if (attempt < 2) {
          await new Promise((resolve) => {
            setTimeout(resolve, 800);
          });
        }
      }

      setProcessedReturnTransactionIds((prev) => {
        if (prev.includes(selectedTransaction.id)) {
          return prev;
        }
        return [...prev, selectedTransaction.id];
      });

      setScannedItemCode("");
      setIsScanValid(false);
      setIsOutSaved(false);
      setScannedScrapRack("");
      setReturnConditionName("BEKAS");
      setOutEvidencePhotoUri("");
      setReturnEvidencePhotoUri("");
      setIsReturnFlowEnabled(false);
      setSelectedTransaction(null);
      setView("detail");

      Alert.alert(
        "Return berhasil",
        requestRemovedFromInProgress
          ? `Item unit ${result.scrapItemUnitId} kembali ke status AVAILABLE, kondisi ${result.condition}, rak ${result.location}. Request sudah keluar dari daftar IN_PROGRESS.`
          : `Item unit ${result.scrapItemUnitId} kembali ke status AVAILABLE, kondisi ${result.condition}, rak ${result.location}. Request masih tampil di IN_PROGRESS sampai update DB selesai sinkron.`,
      );
    } catch (error) {
      Alert.alert(
        "Return gagal",
        error instanceof Error ? error.message : "Gagal memproses return.",
      );
    } finally {
      setIsSyncingAfterReturn(false);
      setIsSubmittingReturn(false);
    }
  };

  const handleCompleteProcess = async () => {
    if (!selectedRequest?.id) {
      Alert.alert("Request tidak valid", "Request belum dipilih.");
      return;
    }

    setIsCompletingProcess(true);
    try {
      await completeExchangeRequest(selectedRequest.id);
      await loadRequests();

      Alert.alert(
        "Proses selesai",
        `Request ${selectedRequest.reqNumber || selectedRequest.id} sudah diubah ke COMPLETED.`,
      );

      handleBackToList();
    } catch (error) {
      Alert.alert(
        "Gagal selesaikan proses",
        error instanceof Error
          ? error.message
          : "Gagal mengubah status request ke COMPLETED.",
      );
    } finally {
      setIsCompletingProcess(false);
    }
  };

  const renderRequestCard = ({ item }: { item: ExchangeRequest }) => {
    const statusLabel = getStatusLabel(item.status as ExchangeRequestStatus);
    const palette = toneStyles[statusTone(item.status)];

    return (
      <TouchableOpacity
        style={styles.batchCard}
        activeOpacity={0.85}
        onPress={() => handleOpenDetail(item)}
        accessibilityRole="button"
        accessibilityLabel={`Request ${item.reqNumber || item.id}, status ${statusLabel}`}
      >
        <View style={styles.batchTopRow}>
          <Text style={styles.batchId} numberOfLines={1}>
            {item.reqNumber || `ID ${item.id}`}
          </Text>
          <View
            style={[
              styles.statusPill,
              { backgroundColor: palette.bg, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.statusPillText, { color: palette.fg }]}>
              {statusLabel}
            </Text>
          </View>
        </View>
        <View style={styles.batchMetaRow}>
          <MaterialIcons name="person-outline" size={15} color={colors.textMuted} />
          <Text style={styles.batchMeta} numberOfLines={1}>
            Requester: {item.requesterName || "-"}
          </Text>
        </View>
        <View style={styles.batchMetaRow}>
          <MaterialIcons name="directions-car" size={15} color={colors.textMuted} />
          <Text style={styles.batchMeta} numberOfLines={1}>
            Vehicle: {item.vehicleId || "-"}
          </Text>
        </View>
        <View style={styles.batchMetaRow}>
          <MaterialIcons name="schedule" size={15} color={colors.textMuted} />
          <Text style={styles.batchMeta}>
            {new Date(item.requestedAt).toLocaleString("id-ID")}
          </Text>
        </View>
        <View style={styles.batchOpenRow}>
          <Text style={styles.batchOpenText}>Buka request</Text>
          <MaterialIcons name="chevron-right" size={20} color={colors.primary} />
        </View>
      </TouchableOpacity>
    );
  };

  const renderTransactionCard = ({
    item,
  }: {
    item: ExchangeRequestTransaction;
  }) => (
    <TouchableOpacity
      style={styles.txCard}
      activeOpacity={0.85}
      onPress={() => handleOpenTransactionDetail(item)}
    >
      {item.photoEvidenceUrl ? (
        <Image source={{ uri: item.photoEvidenceUrl }} style={styles.txPhoto} />
      ) : null}
      <Text style={styles.txTitle}>{item.itemName}</Text>
      <Text style={styles.txMeta}>Rak: {item.rackCode}</Text>
      <Text style={styles.txMeta}>Qty: {item.quantity}</Text>
      <Text style={styles.txMeta}>Type: {item.type}</Text>
      <Text style={styles.txMeta}>
        Internal Barcode: {item.internalBarcode || "-"}
      </Text>
      <Text style={styles.txMeta}>
        {new Date(item.createdAt).toLocaleString("id-ID")}
      </Text>
    </TouchableOpacity>
  );

  if (view === "transaction-detail") {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={styles.contentContainer}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.headerRow}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={handleBackToTransactions}
              accessibilityRole="button"
              accessibilityLabel="Kembali ke daftar transaksi"
            >
              <MaterialIcons name="arrow-back" size={20} color={colors.text} />
              <Text style={styles.backButtonText}>Kembali</Text>
            </TouchableOpacity>
          </View>

        <Text style={styles.headerTitle}>Detail Stock Transaction</Text>
        <Text style={styles.headerSubtitle}>
          Simpan OUT langsung, atau ceklis untuk lanjut proses pengembalian
        </Text>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Informasi Transaksi</Text>
          <Text style={styles.batchMeta}>
            Request ID: {selectedTransaction?.requestId || "-"}
          </Text>
          <Text style={styles.batchMeta}>
            Item: {selectedTransaction?.itemName || "-"}
          </Text>
          <Text style={styles.batchMeta}>
            Rak: {selectedTransaction?.rackCode || "-"}
          </Text>
          <Text style={styles.batchMeta}>
            Qty: {selectedTransaction?.quantity ?? 0}
          </Text>
          <Text style={styles.batchMeta}>
            Type: {selectedTransaction?.type || "-"}
          </Text>
          <Text style={styles.batchMeta}>
            Internal Barcode Referensi:{" "}
            {selectedTransaction?.internalBarcode || "-"}
          </Text>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Scan Barang</Text>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => void handleOpenScanner()}
          >
            <MaterialIcons name="qr-code-scanner" size={18} color="#FFFFFF" />
            <Text style={styles.primaryButtonText}>Scan Barang</Text>
          </TouchableOpacity>

          <Text style={styles.batchMeta}>
            Hasil scan: {scannedItemCode || "-"}
          </Text>
          <Text
            style={[
              styles.batchMeta,
              isScanValid ? styles.validText : styles.invalidText,
            ]}
          >
            Status scan: {isScanValid ? "VALID" : "BELUM VALID"}
          </Text>

          {isScannerOpen ? (
            <View style={styles.scannerBox}>
              <CameraView
                style={styles.scannerCamera}
                facing="back"
                barcodeScannerSettings={{
                  barcodeTypes: ["qr", "code128", "code39", "ean13", "upc_a"],
                }}
                onBarcodeScanned={handleBarcodeScanned}
              />
              <View style={styles.scannerOverlay}>
                <View style={styles.scannerFrame} />
                <Text style={styles.scannerOverlayText}>
                  {scanTarget === "rack"
                    ? "Arahkan kamera ke QR rak scrap"
                    : "Arahkan kamera ke QR barang"}
                </Text>
                <TouchableOpacity
                  style={styles.closeScanButton}
                  onPress={() => {
                    setIsScannerOpen(false);
                    setScanTarget(null);
                  }}
                >
                  <MaterialIcons name="close" size={18} color="#111827" />
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
        </View>

        {isScanValid ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Step 1 - Proses OUT</Text>
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={() => void handleOpenOutPhotoCamera()}
            >
              <MaterialIcons name="photo-camera" size={18} color="#FFFFFF" />
              <Text style={styles.primaryButtonText}>Ambil Foto OUT</Text>
            </TouchableOpacity>

            {outEvidencePhotoUri ? (
              <Image
                source={{ uri: outEvidencePhotoUri }}
                style={styles.evidencePhoto}
              />
            ) : (
              <Text style={styles.emptyText}>Belum ada foto bukti OUT.</Text>
            )}

            {isPhotoCameraOpen && photoCaptureTarget === "out" ? (
              <View style={styles.scannerBox}>
                <CameraView
                  style={styles.scannerCamera}
                  facing="back"
                  ref={cameraRef}
                />
                <View style={styles.scannerOverlay}>
                  <View style={styles.scannerFrame} />
                  <Text style={styles.scannerOverlayText}>
                    Posisikan barang di dalam frame
                  </Text>
                  <View style={styles.photoActionRow}>
                    <TouchableOpacity
                      style={styles.closeScanButton}
                      onPress={() => {
                        setIsPhotoCameraOpen(false);
                        setPhotoCaptureTarget(null);
                      }}
                    >
                      <MaterialIcons name="close" size={18} color="#111827" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.capturePhotoButton}
                      onPress={() => void handleTakePhoto()}
                    >
                      <MaterialIcons name="camera" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ) : null}

            <TouchableOpacity
              style={[
                styles.confirmRow,
                !outEvidencePhotoUri && styles.disabledRow,
              ]}
              onPress={() => setIsReturnFlowEnabled((prev) => !prev)}
              disabled={!outEvidencePhotoUri}
            >
              <MaterialIcons
                name={
                  isReturnFlowEnabled ? "check-box" : "check-box-outline-blank"
                }
                size={20}
                color={
                  !outEvidencePhotoUri
                    ? "#9CA3AF"
                    : isReturnFlowEnabled
                      ? "#16A34A"
                      : "#6B7280"
                }
              />
              <Text style={styles.confirmText}>
                Lanjutkan proses pertukaran/pengembalian
              </Text>
            </TouchableOpacity>

            {!outEvidencePhotoUri ? (
              <Text style={styles.batchMeta}>
                Upload foto OUT dulu, baru ceklis pengembalian bisa dipilih.
              </Text>
            ) : null}

            {isReturnFlowEnabled ? (
              <Text style={styles.batchMeta}>
                Mode pengembalian aktif. Lanjutkan ke Step 2 setelah OUT
                tersimpan.
              </Text>
            ) : null}

            <TouchableOpacity
              style={[
                styles.saveButton,
                (isSubmittingOut || isSyncingAfterReturn) &&
                  styles.primaryButtonDisabled,
              ]}
              onPress={() => void handleSubmitOut()}
              disabled={
                !outEvidencePhotoUri || isSubmittingOut || isSyncingAfterReturn
              }
            >
              {isSubmittingOut ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <MaterialIcons name="save" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryButtonText}>Simpan OUT</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        ) : null}

        {isReturnFlowEnabled ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>
              Step 2 - Proses Pengembalian
            </Text>
            <Text style={styles.batchMeta}>
              Scan barang: {scannedItemCode || "-"}
            </Text>

            {!isOutSaved ? (
              <Text style={[styles.batchMeta, styles.invalidText]}>
                Simpan OUT terlebih dahulu untuk melanjutkan pengembalian.
              </Text>
            ) : null}

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={() => void handleOpenRackScanner()}
              disabled={!isOutSaved}
            >
              <MaterialIcons name="qr-code-scanner" size={18} color="#FFFFFF" />
              <Text style={styles.primaryButtonText}>Scan Rak Scrap</Text>
            </TouchableOpacity>

            <Text style={styles.batchMeta}>
              Rak Scrap: {scannedScrapRack || "-"}
            </Text>
            <Text style={styles.rackHelperText}>
              Rak terisi otomatis dari hasil scan QR, tidak perlu pilih manual.
            </Text>

            <Text style={styles.batchMeta}>Pilih Kondisi Return</Text>
            <View style={styles.conditionRow}>
              {RETURN_CONDITION_OPTIONS.map((condition) => {
                const active = returnConditionName === condition;
                return (
                  <TouchableOpacity
                    key={condition}
                    style={[
                      styles.conditionChip,
                      active && styles.conditionChipActive,
                    ]}
                    onPress={() => setReturnConditionName(condition)}
                    disabled={!isOutSaved}
                  >
                    <Text
                      style={[
                        styles.conditionChipText,
                        active && styles.conditionChipTextActive,
                      ]}
                    >
                      {condition}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={() => void handleOpenReturnPhotoCamera()}
              disabled={!isOutSaved}
            >
              <MaterialIcons name="photo-camera" size={18} color="#FFFFFF" />
              <Text style={styles.primaryButtonText}>Ambil Foto Return</Text>
            </TouchableOpacity>

            {returnEvidencePhotoUri ? (
              <Image
                source={{ uri: returnEvidencePhotoUri }}
                style={styles.evidencePhoto}
              />
            ) : null}

            {isPhotoCameraOpen && photoCaptureTarget === "return" ? (
              <View style={styles.scannerBox}>
                <CameraView
                  style={styles.scannerCamera}
                  facing="back"
                  ref={cameraRef}
                />
                <View style={styles.scannerOverlay}>
                  <View style={styles.scannerFrame} />
                  <Text style={styles.scannerOverlayText}>
                    Posisikan barang return di dalam frame
                  </Text>
                  <View style={styles.photoActionRow}>
                    <TouchableOpacity
                      style={styles.closeScanButton}
                      onPress={() => {
                        setIsPhotoCameraOpen(false);
                        setPhotoCaptureTarget(null);
                      }}
                    >
                      <MaterialIcons name="close" size={18} color="#111827" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.capturePhotoButton}
                      onPress={() => void handleTakePhoto()}
                    >
                      <MaterialIcons name="camera" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ) : null}

            {isSyncingAfterReturn ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator color="#2563EB" />
                <Text style={styles.loadingText}>
                  Sinkronisasi status request dengan database...
                </Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={[
                styles.saveButton,
                isSubmittingReturn && styles.primaryButtonDisabled,
              ]}
              onPress={() => void handleSubmitReturn()}
              disabled={
                !isOutSaved || isSubmittingReturn || isSyncingAfterReturn
              }
            >
              {isSubmittingReturn ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <MaterialIcons name="save" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryButtonText}>Simpan Return</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        ) : null}
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (view === "detail") {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={styles.contentContainer}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.headerRow}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={handleBackToList}
              accessibilityRole="button"
              accessibilityLabel="Kembali ke daftar request"
            >
              <MaterialIcons name="arrow-back" size={20} color={colors.text} />
              <Text style={styles.backButtonText}>Kembali</Text>
            </TouchableOpacity>
          </View>

        <Text style={styles.headerTitle}>Detail Exchange Request</Text>
        <Text style={styles.headerSubtitle}>
          Proses return dari transaksi OUT berdasarkan request ID
        </Text>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Informasi Request</Text>
          <Text style={styles.batchMeta}>
            Request: {selectedRequest?.reqNumber || selectedRequest?.id || "-"}
          </Text>
          <Text style={styles.batchMeta}>
            Requester: {selectedRequest?.requesterName || "-"}
          </Text>
          <Text style={styles.batchMeta}>
            Vehicle ID: {selectedRequest?.vehicleId || "-"}
          </Text>
          <Text style={styles.batchMeta}>
            Status:{" "}
            {selectedRequest
              ? getStatusLabel(selectedRequest.status as ExchangeRequestStatus)
              : "-"}
          </Text>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            List Transaksi OUT (Siap Return)
          </Text>
          {isLoadingTransactions ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator color="#2563EB" />
              <Text style={styles.loadingText}>Memuat transaksi...</Text>
            </View>
          ) : null}

          {!isLoadingTransactions && returnableTransactions.length === 0 ? (
            <Text style={styles.emptyText}>
              Tidak ada transaksi OUT yang bisa diproses return.
            </Text>
          ) : null}

          <FlatList
            data={returnableTransactions}
            keyExtractor={(item) => item.id}
            renderItem={renderTransactionCard}
            scrollEnabled={false}
            contentContainerStyle={styles.batchList}
          />
        </View>

        {!isLoadingTransactions && nonReturnTransactions.length > 0 ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Riwayat Transaksi Lain</Text>
            <FlatList
              data={nonReturnTransactions}
              keyExtractor={(item) => `history-${item.id}`}
              renderItem={renderTransactionCard}
              scrollEnabled={false}
              contentContainerStyle={styles.batchList}
            />
          </View>
        ) : null}

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Finalisasi Proses</Text>
          <Text style={styles.batchMeta}>
            Tekan tombol ini setelah semua proses pergantian selesai.
          </Text>
          <TouchableOpacity
            style={[
              styles.completeButton,
              isCompletingProcess && styles.primaryButtonDisabled,
            ]}
            onPress={() => void handleCompleteProcess()}
            disabled={isCompletingProcess}
          >
            {isCompletingProcess ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <MaterialIcons name="task-alt" size={18} color="#FFFFFF" />
                <Text style={styles.primaryButtonText}>
                  Konfirmasi Selesaikan Proses
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.screenHeader}>
          <View style={styles.screenHeaderText}>
            <Text style={styles.headerTitle}>Exchange</Text>
            <Text style={styles.headerSubtitle}>
              Request exchange dengan status IN_PROGRESS
            </Text>
          </View>
          <View style={styles.headerActions}>
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{requests.length}</Text>
            </View>
            <LogoutButton />
          </View>
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionTitleRow}>
            <Text style={styles.sectionTitle}>List Exchange Request</Text>
            <TouchableOpacity
              style={styles.refreshChip}
              onPress={() => void loadRequests()}
              accessibilityRole="button"
              accessibilityLabel="Muat ulang daftar request exchange"
            >
              <MaterialIcons name="refresh" size={16} color={colors.primary} />
              <Text style={styles.refreshChipText}>Refresh</Text>
            </TouchableOpacity>
          </View>

          {isLoadingRequests ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.loadingText}>
                Memuat request exchange...
              </Text>
            </View>
          ) : null}

          {!isLoadingRequests && requestsError ? (
            <View style={styles.errorBanner}>
              <MaterialIcons
                name="error-outline"
                size={20}
                color={colors.danger}
              />
              <Text style={styles.errorBannerText}>{requestsError}</Text>
              <TouchableOpacity
                style={styles.errorBannerAction}
                onPress={() => void loadRequests()}
                accessibilityRole="button"
                accessibilityLabel="Coba muat ulang request exchange"
              >
                <Text style={styles.errorBannerActionText}>Coba lagi</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {!isLoadingRequests && !requestsError && requests.length === 0 ? (
            <View style={styles.emptyState}>
              <MaterialIcons
                name="swap-horiz"
                size={30}
                color={colors.textMuted}
              />
              <Text style={styles.emptyTitle}>Belum ada request exchange</Text>
              <Text style={styles.emptyText}>
                Request berstatus IN_PROGRESS akan muncul di sini.
              </Text>
              <TouchableOpacity
                style={styles.emptyAction}
                onPress={() => void loadRequests()}
                accessibilityRole="button"
                accessibilityLabel="Muat ulang daftar request exchange"
              >
                <Text style={styles.emptyActionText}>Muat ulang</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          <FlatList
            data={requests}
            keyExtractor={(item) => item.id}
            renderItem={renderRequestCard}
            scrollEnabled={false}
            contentContainerStyle={styles.batchList}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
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
    padding: 18,
    gap: 14,
    paddingBottom: 28,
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
  headerRow: {
    flexDirection: "row",
    justifyContent: "flex-start",
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  backButtonText: {
    fontSize: typography.caption,
    color: colors.text,
    fontWeight: "600",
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
    marginTop: 2,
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
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  loadingText: {
    fontSize: 12,
    color: "#6B7280",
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
  batchList: {
    gap: 10,
  },
  batchCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: 12,
    gap: 8,
    backgroundColor: colors.surface,
  },
  batchTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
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
  batchId: {
    flex: 1,
    fontSize: typography.body,
    fontWeight: "700",
    color: colors.text,
  },
  batchMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  batchMeta: {
    flex: 1,
    fontSize: typography.caption,
    color: colors.textSub,
  },
  batchOpenRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 2,
    marginTop: 2,
  },
  batchOpenText: {
    fontSize: typography.caption,
    fontWeight: "700",
    color: colors.primary,
  },
  txCard: {
    borderWidth: 1,
    borderColor: "#E4E7ED",
    borderRadius: 10,
    padding: 10,
    gap: 3,
    backgroundColor: "#F8FAFC",
  },
  txPhoto: {
    width: "100%",
    height: 120,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E4E7ED",
    backgroundColor: "#E5E7EB",
    marginBottom: 6,
  },
  txTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
  },
  txMeta: {
    fontSize: 12,
    color: "#4B5563",
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    backgroundColor: colors.success,
    borderRadius: radius.md,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  completeButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    backgroundColor: colors.success,
    borderRadius: radius.md,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  primaryButtonDisabled: {
    opacity: 0.7,
  },
  scannerBox: {
    height: 220,
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E4E7ED",
    backgroundColor: "#000000",
  },
  scannerCamera: {
    flex: 1,
  },
  scannerOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  scannerFrame: {
    width: 150,
    height: 150,
    borderWidth: 2,
    borderColor: "#22C55E",
    borderRadius: 10,
    backgroundColor: "transparent",
  },
  scannerOverlayText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 12,
    backgroundColor: "rgba(0,0,0,0.5)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  closeScanButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  validText: {
    color: colors.success,
    fontWeight: "700",
  },
  invalidText: {
    color: "#B91C1C",
    fontWeight: "700",
  },
  evidencePhoto: {
    width: "100%",
    height: 160,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E4E7ED",
    backgroundColor: "#F3F4F6",
  },
  photoActionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  capturePhotoButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  confirmRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
  },
  disabledRow: {
    opacity: 0.55,
  },
  confirmText: {
    fontSize: 13,
    color: "#111827",
    fontWeight: "600",
  },
  rackHelperText: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: -4,
  },
  conditionRow: {
    flexDirection: "row",
    gap: 8,
    flexWrap: "wrap",
  },
  conditionChip: {
    borderWidth: 1,
    borderColor: "#E4E7ED",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: "#FFFFFF",
  },
  conditionChipActive: {
    borderColor: "#2563EB",
    backgroundColor: "#EFF6FF",
  },
  conditionChipText: {
    fontSize: 12,
    color: "#6B7280",
    fontWeight: "600",
  },
  conditionChipTextActive: {
    color: "#2563EB",
  },
});
