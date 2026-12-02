import { MaterialIcons } from "@expo/vector-icons";
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from "expo-camera";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Image,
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
  fetchInboundEntriesByBatch,
  fetchInboundReferenceData,
  saveBulkInboundEntry,
  submitInboundBatch,
  type InboundBatch,
  type InboundBatchEntry,
  type InboundConditionOption,
  type InboundItemOption,
  type InboundLocationOption,
} from "../services/inboundService";

type ScreenView = "list" | "detail";
type ScanTarget = "rack" | null;

const INBOUND_REFRESH_INTERVAL_MS = 5 * 60 * 1000;

export default function InboundScreen() {
  const [view, setView] = useState<ScreenView>("list");
  const [isLoadingReference, setIsLoadingReference] = useState(true);
  const [referenceError, setReferenceError] = useState<string | null>(null);

  const [batches, setBatches] = useState<InboundBatch[]>([]);
  const [serializedItemOptions, setSerializedItemOptions] = useState<
    InboundItemOption[]
  >([]);
  const [bulkItemOptions, setBulkItemOptions] = useState<InboundItemOption[]>(
    [],
  );
  const [locations, setLocations] = useState<InboundLocationOption[]>([]);
  const [conditions, setConditions] = useState<InboundConditionOption[]>([]);

  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [selectedSerializedItemId, setSelectedSerializedItemId] = useState<
    number | null
  >(null);
  const [selectedRack, setSelectedRack] = useState("");
  const [selectedConditionId, setSelectedConditionId] = useState<number | null>(
    null,
  );

  const [scannedRack, setScannedRack] = useState("");
  const [evidencePhotoUri, setEvidencePhotoUri] = useState("");
  const [quantityInput, setQuantityInput] = useState("1");
  const [lastSavedInfo, setLastSavedInfo] = useState("");
  const [savedEntriesForBatch, setSavedEntriesForBatch] = useState<
    InboundBatchEntry[]
  >([]);
  const [isLoadingSavedEntries, setIsLoadingSavedEntries] = useState(false);

  const [isSaving, setIsSaving] = useState(false);

  const [permission, requestPermission] = useCameraPermissions();
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isPhotoCameraOpen, setIsPhotoCameraOpen] = useState(false);
  const [scanTarget, setScanTarget] = useState<ScanTarget>(null);
  const photoCameraRef = useRef<CameraView | null>(null);

  const selectedBatch = useMemo(
    () => batches.find((batch) => batch.id === selectedBatchId),
    [batches, selectedBatchId],
  );

  const allItemOptions = useMemo(() => {
    const merged = [...serializedItemOptions, ...bulkItemOptions];
    const deduped = new Map<number, InboundItemOption>();

    merged.forEach((item) => {
      if (!deduped.has(item.id)) {
        deduped.set(item.id, item);
      }
    });

    return Array.from(deduped.values());
  }, [serializedItemOptions, bulkItemOptions]);

  const selectedSerializedItem = useMemo(
    () =>
      allItemOptions.find((item) => item.id === selectedSerializedItemId) ??
      null,
    [allItemOptions, selectedSerializedItemId],
  );

  const selectedItemMode = useMemo<"serialized" | "bulk">(() => {
    if (!selectedSerializedItemId) {
      return "serialized";
    }

    const selectedOption = allItemOptions.find(
      (item) => item.id === selectedSerializedItemId,
    );

    if (selectedOption?.isSerialized === true) {
      return "serialized";
    }

    if (selectedOption?.isSerialized === false) {
      return "bulk";
    }

    const existsInSerialized = serializedItemOptions.some(
      (item) => item.id === selectedSerializedItemId,
    );
    const existsInBulk = bulkItemOptions.some(
      (item) => item.id === selectedSerializedItemId,
    );

    if (existsInSerialized && !existsInBulk) {
      return "serialized";
    }

    if (existsInBulk && !existsInSerialized) {
      return "bulk";
    }

    return "serialized";
  }, [
    allItemOptions,
    bulkItemOptions,
    selectedSerializedItemId,
    serializedItemOptions,
  ]);

  const selectedCondition = useMemo(
    () =>
      conditions.find((condition) => condition.id === selectedConditionId) ??
      null,
    [conditions, selectedConditionId],
  );

  const isQuantityReadonly = selectedItemMode === "serialized";

  const loadInboundEntries = useCallback(async (batchId: string) => {
    if (!batchId.trim()) {
      setSavedEntriesForBatch([]);
      return;
    }

    console.log(
      "[InboundScreen] loadInboundEntries called with batchId:",
      batchId,
    );
    setIsLoadingSavedEntries(true);
    try {
      const startTime = Date.now();
      const entries = await fetchInboundEntriesByBatch(batchId);
      const duration = Date.now() - startTime;
      console.log(
        `[InboundScreen] fetchInboundEntriesByBatch completed in ${duration}ms, entries:`,
        entries.length,
      );
      setSavedEntriesForBatch(entries);
    } catch (err) {
      console.error("[InboundScreen] loadInboundEntries error:", err);
      setSavedEntriesForBatch([]);
    } finally {
      setIsLoadingSavedEntries(false);
    }
  }, []);

  const loadReferenceData = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = options?.silent ?? false;

      if (!silent) {
        setIsLoadingReference(true);
        setReferenceError(null);
      }

      try {
        const referenceData = await fetchInboundReferenceData();
        setBatches(referenceData.batches);
        setSerializedItemOptions(referenceData.serializedItems);
        setBulkItemOptions(referenceData.bulkItems);
        setLocations(referenceData.locations);
        setConditions(referenceData.conditions);

        const mergedItems = [
          ...referenceData.serializedItems,
          ...referenceData.bulkItems,
        ];
        const uniqueItems = Array.from(
          new Map(mergedItems.map((item) => [item.id, item])).values(),
        );

        setSelectedSerializedItemId((prev) => {
          if (prev && uniqueItems.some((item) => item.id === prev)) {
            return prev;
          }

          return null;
        });

        setSelectedRack((prev) => {
          if (
            prev &&
            referenceData.locations.some(
              (location) => location.rackCode === prev,
            )
          ) {
            return prev;
          }

          return "";
        });

        setSelectedBatchId((prev) => {
          if (
            prev &&
            referenceData.batches.some((batch) => batch.id === prev)
          ) {
            return prev;
          }

          return referenceData.batches[0]?.id ?? "";
        });

        setSelectedConditionId((prev) => {
          if (
            prev &&
            referenceData.conditions.some((condition) => condition.id === prev)
          ) {
            return prev;
          }

          return referenceData.conditions[0]?.id ?? null;
        });
      } catch (error) {
        if (!silent) {
          setReferenceError(
            error instanceof Error
              ? error.message
              : "Gagal memuat data inbound.",
          );
        }
      } finally {
        if (!silent) {
          setIsLoadingReference(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      void loadReferenceData();
    }, 0);

    return () => clearTimeout(timeoutId);
  }, [loadReferenceData]);

  useEffect(() => {
    const intervalId = setInterval(() => {
      void loadReferenceData({ silent: true });
    }, INBOUND_REFRESH_INTERVAL_MS);

    const appStateSubscription = AppState.addEventListener(
      "change",
      (state) => {
        if (state === "active") {
          void loadReferenceData({ silent: true });
        }
      },
    );

    return () => {
      clearInterval(intervalId);
      appStateSubscription.remove();
    };
  }, [loadReferenceData]);

  useEffect(() => {
    if (selectedItemMode === "serialized" && quantityInput !== "1") {
      const timeoutId = setTimeout(() => {
        setQuantityInput("1");
      }, 0);

      return () => clearTimeout(timeoutId);
    }
  }, [quantityInput, selectedItemMode]);

  useEffect(() => {
    if (view === "detail" && selectedBatchId) {
      const timeoutId = setTimeout(() => {
        void loadInboundEntries(selectedBatchId);
      }, 0);

      return () => clearTimeout(timeoutId);
    }
  }, [loadInboundEntries, selectedBatchId, view]);

  const handleOpenBatchDetail = (batch: InboundBatch) => {
    setSelectedBatchId(batch.id);
    setSelectedSerializedItemId(null);
    setSelectedRack("");
    setScannedRack("");
    setEvidencePhotoUri("");
    setQuantityInput("1");
    setLastSavedInfo("");
    setIsPhotoCameraOpen(false);
    setIsScannerOpen(false);
    setScanTarget(null);
    setView("detail");
  };

  const handleBackToList = () => {
    setIsPhotoCameraOpen(false);
    setIsScannerOpen(false);
    setScanTarget(null);
    setView("list");
  };

  const requestCameraAccess = async () => {
    if (permission?.granted) {
      return true;
    }

    const nextPermission = await requestPermission();
    return nextPermission.granted;
  };

  const handleOpenScanner = async () => {
    const granted = await requestCameraAccess();
    if (!granted) {
      Alert.alert("Akses kamera ditolak", "Izinkan kamera untuk proses scan.");
      return;
    }

    setScanTarget("rack");
    setIsScannerOpen(true);
  };

  const handleOpenPhotoCamera = async () => {
    const granted = await requestCameraAccess();
    if (!granted) {
      Alert.alert(
        "Akses kamera ditolak",
        "Izinkan kamera untuk ambil foto barang.",
      );
      return;
    }

    setIsScannerOpen(false);
    setScanTarget(null);
    setIsPhotoCameraOpen(true);
  };

  const handleTakeEvidencePhoto = async () => {
    const photo = await photoCameraRef.current?.takePictureAsync({
      quality: 0.6,
      skipProcessing: true,
    });

    if (!photo?.uri) {
      Alert.alert("Foto gagal", "Coba ambil foto barang sekali lagi.");
      return;
    }

    setEvidencePhotoUri(photo.uri);
    setIsPhotoCameraOpen(false);
  };

  const handleBarcodeScanned = (result: BarcodeScanningResult) => {
    if (!isScannerOpen || !scanTarget) {
      return;
    }

    const value = normalizeScanValue(result.data ?? "");
    if (!value) {
      return;
    }

    if (scanTarget === "rack") {
      setScannedRack(value);
      const matchedRack = locations.find(
        (location) => location.rackCode.toUpperCase() === value.toUpperCase(),
      );

      setSelectedRack(matchedRack?.rackCode ?? value);
      if (!matchedRack) {
        Alert.alert(
          "Rak belum terdaftar",
          `Kode ${value} tidak ada di referensi lokasi, tapi tetap dipakai untuk proses ini.`,
        );
      }
    }

    setIsScannerOpen(false);
    setScanTarget(null);
  };

  const handleSubmitInbound = async () => {
    if (!selectedBatch) {
      Alert.alert(
        "Batch belum dipilih",
        "Pilih batch inbound terlebih dahulu.",
      );
      return;
    }

    if (!selectedSerializedItem) {
      Alert.alert("Item belum dipilih", "Pilih item inbound terlebih dahulu.");
      return;
    }

    if (!selectedRack.trim()) {
      Alert.alert("Rak belum discan", "Scan QR rak terlebih dahulu.");
      return;
    }

    if (!selectedConditionId) {
      Alert.alert(
        "Kondisi belum dipilih",
        "Pilih kondisi item sebelum simpan.",
      );
      return;
    }

    if (!evidencePhotoUri.trim()) {
      Alert.alert(
        "Foto belum diambil",
        "Ambil foto barang terlebih dahulu untuk bukti inbound.",
      );
      return;
    }

    const inboundQty = isQuantityReadonly ? 1 : Number(quantityInput);
    if (
      (!isQuantityReadonly && !Number.isFinite(inboundQty)) ||
      inboundQty <= 0
    ) {
      Alert.alert(
        "Jumlah belum valid",
        "Masukkan jumlah inbound lebih dari 0.",
      );
      return;
    }

    setIsSaving(true);
    try {
      if (selectedItemMode === "bulk") {
        const bulkEntry = await saveBulkInboundEntry({
          batchId: selectedBatch.id,
          itemId: selectedSerializedItem.id,
          itemName: selectedSerializedItem.name,
          qty: inboundQty,
          unit: "PCS",
          location: selectedRack,
        });

        const submitResult = await submitInboundBatch({
          batchId: selectedBatch.id,
          mode: "bulk",
          bulkEntry,
          conditionId: selectedConditionId,
          imageUri: evidencePhotoUri,
        });

        if (!submitResult.success) {
          Alert.alert(
            "Submit inbound gagal",
            submitResult.error || submitResult.message,
          );
          return;
        }

        setLastSavedInfo(
          `Inbound grosir tersimpan: ${selectedSerializedItem.name} qty ${inboundQty} ke ${selectedRack}.`,
        );
        setQuantityInput("1");
        await loadInboundEntries(selectedBatch.id);
        Alert.alert(
          "Inbound berhasil",
          "Data inbound grosir berhasil disimpan.",
        );
        return;
      }
      const submitResult = await submitInboundBatch({
        batchId: selectedBatch.id,
        mode: "serialized",
        serializedUnits: [
          {
            batchId: selectedBatch.id,
            itemId: selectedSerializedItem.id,
            itemName: selectedSerializedItem.name,
            qrCode: "",
            location: selectedRack,
            scannedAt: new Date().toISOString(),
            itemUnitId: "",
          },
        ],
        quantity: inboundQty,
        conditionId: selectedConditionId,
        generatedQrSeed:
          selectedSerializedItem.internalBarcode ??
          selectedSerializedItem.sku ??
          selectedSerializedItem.name,
        imageUri: evidencePhotoUri,
      });

      if (!submitResult.success) {
        Alert.alert(
          "Submit inbound gagal",
          submitResult.error || submitResult.message,
        );
        return;
      }

      setLastSavedInfo(
        `Inbound serialized tersimpan: ${selectedSerializedItem.name} qty ${inboundQty} ke ${selectedRack}.`,
      );
      setQuantityInput("1");
      await loadInboundEntries(selectedBatch.id);
      Alert.alert(
        "Inbound berhasil",
        "Data inbound serialized berhasil disimpan.",
      );
    } catch (error) {
      Alert.alert(
        "Inbound gagal",
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setIsSaving(false);
    }
  };

  const renderBatchCard = ({ item }: { item: InboundBatch }) => {
    const palette = toneStyles[statusTone(item.status)];

    return (
      <TouchableOpacity
        onPress={() => handleOpenBatchDetail(item)}
        style={styles.batchCard}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={`Batch ${item.batchNumber || item.id}, status ${item.status || "tidak diketahui"}`}
      >
        <View style={styles.batchTopRow}>
          <Text style={styles.batchId} numberOfLines={1}>
            {item.batchNumber || item.id}
          </Text>
          <View
            style={[
              styles.statusPill,
              { backgroundColor: palette.bg, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.statusPillText, { color: palette.fg }]}>
              {item.status || "TANPA STATUS"}
            </Text>
          </View>
        </View>
        <View style={styles.batchMetaRow}>
          <MaterialIcons name="business" size={15} color={colors.textMuted} />
          <Text style={styles.batchMeta} numberOfLines={1}>
            Supplier: {item.supplier || "-"}
          </Text>
        </View>
        <View style={styles.batchMetaRow}>
          <MaterialIcons name="event" size={15} color={colors.textMuted} />
          <Text style={styles.batchMeta}>ETA: {item.eta || "-"}</Text>
        </View>
        <View style={styles.batchOpenRow}>
          <Text style={styles.batchOpenText}>Buka batch</Text>
          <MaterialIcons
            name="chevron-right"
            size={20}
            color={colors.primary}
          />
        </View>
      </TouchableOpacity>
    );
  };

  if (view === "list") {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={styles.contentContainer}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.screenHeader}>
            <View style={styles.screenHeaderText}>
              <Text style={styles.headerTitle}>Inbound</Text>
              <Text style={styles.headerSubtitle}>
                Pilih batch inbound yang ingin diproses
              </Text>
            </View>
            <View style={styles.headerActions}>
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>{batches.length}</Text>
              </View>
              <LogoutButton />
            </View>
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.sectionTitleRow}>
              <Text style={styles.sectionTitle}>Daftar Batch Inbound</Text>
              <TouchableOpacity
                style={styles.refreshChip}
                onPress={() => void loadReferenceData()}
                accessibilityRole="button"
                accessibilityLabel="Muat ulang daftar batch inbound"
              >
                <MaterialIcons name="refresh" size={16} color={colors.primary} />
                <Text style={styles.refreshChipText}>Refresh</Text>
              </TouchableOpacity>
            </View>

            {isLoadingReference ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.loadingText}>Memuat batch inbound...</Text>
              </View>
            ) : null}

            {!isLoadingReference && referenceError ? (
              <View style={styles.errorBanner}>
                <MaterialIcons
                  name="error-outline"
                  size={20}
                  color={colors.danger}
                />
                <Text style={styles.errorBannerText}>{referenceError}</Text>
                <TouchableOpacity
                  style={styles.errorBannerAction}
                  onPress={() => void loadReferenceData()}
                  accessibilityRole="button"
                  accessibilityLabel="Coba muat ulang batch inbound"
                >
                  <Text style={styles.errorBannerActionText}>Coba lagi</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {!isLoadingReference && !referenceError && batches.length === 0 ? (
              <View style={styles.emptyState}>
                <MaterialIcons
                  name="inbox"
                  size={30}
                  color={colors.textMuted}
                />
                <Text style={styles.emptyTitle}>Belum ada batch inbound</Text>
                <Text style={styles.emptyText}>
                  Batch baru akan muncul di sini saat siap diproses.
                </Text>
                <TouchableOpacity
                  style={styles.emptyAction}
                  onPress={() => void loadReferenceData()}
                  accessibilityRole="button"
                  accessibilityLabel="Muat ulang daftar batch"
                >
                  <Text style={styles.emptyActionText}>Muat ulang</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            <FlatList
              data={batches}
              keyExtractor={(item) => item.id}
              renderItem={renderBatchCard}
              scrollEnabled={false}
              contentContainerStyle={styles.batchList}
            />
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
        <View style={styles.headerRow}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={handleBackToList}
            accessibilityRole="button"
            accessibilityLabel="Kembali ke daftar batch"
          >
            <MaterialIcons name="arrow-back" size={20} color={colors.text} />
            <Text style={styles.backButtonText}>Kembali</Text>
          </TouchableOpacity>
        </View>

      <Text style={styles.headerTitle}>Detail Inbound</Text>
      <Text style={styles.headerSubtitle}>
        Scan QR rak, pilih barang, cek detail hasil scan, lalu simpan
      </Text>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Informasi Batch</Text>
        <Text style={styles.infoLine}>
          Batch: {selectedBatch?.batchNumber || selectedBatch?.id || "-"}
        </Text>
        <Text style={styles.infoLine}>
          Supplier: {selectedBatch?.supplier || "-"}
        </Text>
        <Text style={styles.infoLine}>ETA: {selectedBatch?.eta || "-"}</Text>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Pilih Barang Inbound</Text>
        <View style={styles.chipRow}>
          {allItemOptions.map((item) => {
            const active = item.id === selectedSerializedItemId;
            return (
              <TouchableOpacity
                key={String(item.id)}
                onPress={() => setSelectedSerializedItemId(item.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                >
                  {item.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Scan Rak</Text>
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => void handleOpenScanner()}
          >
            <MaterialIcons name="qr-code-scanner" size={18} color="#FFFFFF" />
            <Text style={styles.primaryButtonText}>Scan Rak</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.inputLabel}>Pilih Kondisi</Text>
        <View style={styles.chipRow}>
          {conditions.map((condition) => {
            const active = condition.id === selectedConditionId;
            return (
              <TouchableOpacity
                key={String(condition.id)}
                onPress={() => setSelectedConditionId(condition.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                >
                  {condition.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.inputLabel}>Jumlah Inbound</Text>
        <View style={styles.bulkInputWrapper}>
          <TextInput
            value={quantityInput}
            onChangeText={(text) => {
              if (!isQuantityReadonly) {
                setQuantityInput(text);
              }
            }}
            keyboardType="numeric"
            placeholder={
              isQuantityReadonly ? "Qty serialized selalu 1" : "Contoh: 10"
            }
            placeholderTextColor={colors.textMuted}
            editable={!isQuantityReadonly}
            selectTextOnFocus={!isQuantityReadonly}
            style={[
              styles.bulkInput,
              isQuantityReadonly && styles.bulkInputReadonly,
            ]}
          />
        </View>
        {isQuantityReadonly ? (
          <Text style={styles.inputHelperText}>
            Item serialized wajib qty 1 per QR scan.
          </Text>
        ) : null}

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
                Arahkan kamera ke kode rak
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

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Foto Barang</Text>
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => void handleOpenPhotoCamera()}
          >
            <MaterialIcons name="photo-camera" size={18} color="#FFFFFF" />
            <Text style={styles.primaryButtonText}>Ambil Foto</Text>
          </TouchableOpacity>
          {evidencePhotoUri ? (
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => setEvidencePhotoUri("")}
            >
              <MaterialIcons name="delete-outline" size={18} color="#2563EB" />
              <Text style={styles.secondaryButtonText}>Hapus Foto</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {evidencePhotoUri ? (
          <Image
            source={{ uri: evidencePhotoUri }}
            style={styles.evidencePreview}
          />
        ) : (
          <Text style={styles.emptyText}>Belum ada foto barang.</Text>
        )}

        {isPhotoCameraOpen ? (
          <View style={styles.scannerBox}>
            <CameraView
              style={styles.scannerCamera}
              facing="back"
              ref={photoCameraRef}
            />
            <View style={styles.scannerOverlay}>
              <View style={styles.scannerFrame} />
              <Text style={styles.scannerOverlayText}>
                Posisikan barang di dalam frame
              </Text>
              <View style={styles.photoActionRow}>
                <TouchableOpacity
                  style={styles.closeScanButton}
                  onPress={() => setIsPhotoCameraOpen(false)}
                >
                  <MaterialIcons name="close" size={18} color="#111827" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.capturePhotoButton}
                  onPress={() => void handleTakeEvidencePhoto()}
                >
                  <MaterialIcons name="camera" size={18} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ) : null}
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Detail Hasil Scan</Text>
        <Text style={styles.infoLine}>
          Rak hasil scan: {scannedRack || "-"}
        </Text>
        <Text style={styles.infoLine}>
          Barang dipilih: {selectedSerializedItem?.name || "-"}
        </Text>
        <Text style={styles.infoLine}>
          Jumlah inbound:{" "}
          {isQuantityReadonly ? "1" : quantityInput.trim() || "-"}
        </Text>
        <Text style={styles.infoLine}>Rak dipakai: {selectedRack || "-"}</Text>
        <Text style={styles.infoLine}>
          Item inbound: {selectedSerializedItem?.name || "-"}
        </Text>
        <Text style={styles.infoLine}>
          Kondisi item: {selectedCondition?.name || "-"}
        </Text>
        <Text style={styles.infoLine}>
          Foto barang: {evidencePhotoUri ? "Sudah diambil" : "Belum diambil"}
        </Text>
        <Text style={styles.infoLine}>
          Jenis item:{" "}
          {selectedItemMode === "serialized" ? "Serialized" : "Grosir"}
        </Text>

        {lastSavedInfo ? (
          <Text style={styles.savedInfoText}>{lastSavedInfo}</Text>
        ) : null}

        <TouchableOpacity
          style={[styles.saveButton, isSaving && styles.saveButtonDisabled]}
          onPress={() => void handleSubmitInbound()}
          disabled={isSaving}
        >
          {isSaving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <MaterialIcons name="save" size={18} color="#FFFFFF" />
          )}
          <Text style={styles.saveButtonText}>
            {isSaving ? "Menyimpan..." : "Simpan Inbound"}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.sectionCard}>
        <View style={styles.sectionTitleRow}>
          <Text style={styles.sectionTitle}>
            List Barang dan Rak Inbound Batch
          </Text>
          <TouchableOpacity
            style={styles.refreshChip}
            onPress={() => {
              if (selectedBatchId) {
                void loadInboundEntries(selectedBatchId);
              }
            }}
          >
            <MaterialIcons name="refresh" size={16} color="#2563EB" />
            <Text style={styles.refreshChipText}>Refresh</Text>
          </TouchableOpacity>
        </View>
        {isLoadingSavedEntries ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color="#2563EB" />
            <Text style={styles.loadingText}>Memuat list inbound batch...</Text>
          </View>
        ) : null}
        {savedEntriesForBatch.length === 0 ? (
          <Text style={styles.emptyText}>
            Belum ada data tersimpan untuk batch ini.
          </Text>
        ) : (
          <View style={styles.savedListColumn}>
            {savedEntriesForBatch.map((entry) => (
              <View key={entry.id} style={styles.savedListCard}>
                {entry.photoEvidenceUrl ? (
                  <Image
                    source={{ uri: entry.photoEvidenceUrl }}
                    style={styles.savedListPhoto}
                  />
                ) : null}
                <Text style={styles.savedListTitle}>{entry.itemName}</Text>
                <Text style={styles.savedListMeta}>Rak: {entry.rackCode}</Text>
                <Text style={styles.savedListMeta}>
                  Kondisi:{" "}
                  {conditions.find(
                    (condition) => condition.id === entry.conditionId,
                  )?.name || entry.conditionName}
                </Text>
                <Text style={styles.savedListMeta}>
                  Jumlah: {entry.quantity}
                </Text>
                <Text style={styles.savedListMeta}>
                  Tipe: {entry.mode.toUpperCase()} |{" "}
                  {new Date(entry.savedAt).toLocaleString("id-ID")}
                </Text>
              </View>
            ))}
          </View>
        )}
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
    fontSize: 13,
    color: "#111827",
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
  batchId: {
    flex: 1,
    fontSize: typography.body,
    fontWeight: "700",
    color: colors.text,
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
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderColor: "#E4E7ED",
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 12,
    backgroundColor: "#FFFFFF",
  },
  chipActive: {
    borderColor: "#2563EB",
    backgroundColor: "#EFF6FF",
  },
  chipText: {
    color: "#6B7280",
    fontSize: 12,
    fontWeight: "600",
  },
  chipTextActive: {
    color: "#2563EB",
  },
  actionRow: {
    flexDirection: "row",
    gap: 8,
  },
  primaryButton: {
    flex: 1,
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
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  secondaryButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primaryBg,
    borderRadius: radius.md,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  secondaryButtonText: {
    color: "#2563EB",
    fontSize: 13,
    fontWeight: "700",
  },
  bulkInputWrapper: {
    flex: 1,
    gap: 6,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E4E7ED",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  bulkInput: {
    fontSize: 14,
    color: "#111827",
    fontWeight: "700",
    paddingVertical: 2,
  },
  bulkInputReadonly: {
    color: "#6B7280",
  },
  inputHelperText: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: -4,
  },
  inputLabel: {
    fontSize: 13,
    color: "#111827",
    fontWeight: "700",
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
  infoLine: {
    fontSize: 13,
    color: "#374151",
  },
  savedInfoText: {
    fontSize: 12,
    color: "#065F46",
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    borderRadius: 8,
    padding: 10,
  },
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 44,
    backgroundColor: colors.success,
    borderRadius: radius.md,
    paddingVertical: 13,
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  savedListColumn: {
    gap: 8,
  },
  savedListCard: {
    borderWidth: 1,
    borderColor: "#E4E7ED",
    borderRadius: 10,
    padding: 10,
    gap: 3,
    backgroundColor: "#F8FAFC",
  },
  savedListTitle: {
    fontSize: 13,
    color: "#111827",
    fontWeight: "700",
  },
  savedListMeta: {
    fontSize: 12,
    color: "#4B5563",
  },
  savedListPhoto: {
    width: "100%",
    height: 130,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E4E7ED",
    backgroundColor: "#F8FAFC",
    marginBottom: 6,
  },
  evidencePreview: {
    width: "100%",
    height: 180,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E4E7ED",
    backgroundColor: "#F8FAFC",
  },
  photoActionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  capturePhotoButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#2563EB",
  },
});
