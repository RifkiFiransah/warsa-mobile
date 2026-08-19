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
import { normalizeScanValue } from "../constants/scanNormalizer";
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
          Alert.alert(
            "Gagal memuat data inbound",
            error instanceof Error ? error.message : String(error),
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
    void loadReferenceData();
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
      setQuantityInput("1");
    }
  }, [quantityInput, selectedItemMode]);

  useEffect(() => {
    if (view === "detail" && selectedBatchId) {
      void loadInboundEntries(selectedBatchId);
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

  const renderBatchCard = ({ item }: { item: InboundBatch }) => (
    <TouchableOpacity
      onPress={() => handleOpenBatchDetail(item)}
      style={styles.batchCard}
      activeOpacity={0.85}
    >
      <View style={styles.batchTopRow}>
        <Text style={styles.batchId}>{item.batchNumber || item.id}</Text>
        <MaterialIcons name="chevron-right" size={22} color="#6B7280" />
      </View>
      <Text style={styles.batchMeta}>Supplier: {item.supplier}</Text>
      <Text style={styles.batchMeta}>ETA: {item.eta}</Text>
      <Text style={styles.batchMeta}>Status: {item.status || "-"}</Text>
    </TouchableOpacity>
  );

  if (view === "list") {
    return (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.contentContainer}
      >
        <Text style={styles.headerTitle}>Inbound</Text>
        <Text style={styles.headerSubtitle}>
          Pilih batch inbound yang ingin diproses
        </Text>

        <View style={styles.sectionCard}>
          <View style={styles.sectionTitleRow}>
            <Text style={styles.sectionTitle}>Daftar Batch Inbound</Text>
            <TouchableOpacity
              style={styles.refreshChip}
              onPress={() => void loadReferenceData()}
            >
              <MaterialIcons name="refresh" size={16} color="#2563EB" />
              <Text style={styles.refreshChipText}>Refresh</Text>
            </TouchableOpacity>
          </View>

          {isLoadingReference ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator color="#2563EB" />
              <Text style={styles.loadingText}>Memuat batch inbound...</Text>
            </View>
          ) : null}

          {!isLoadingReference && batches.length === 0 ? (
            <Text style={styles.emptyText}>Belum ada data batch inbound.</Text>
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
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.contentContainer}
    >
      <View style={styles.headerRow}>
        <TouchableOpacity style={styles.backButton} onPress={handleBackToList}>
          <MaterialIcons name="arrow-back" size={20} color="#111827" />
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
            placeholderTextColor="#9CA3AF"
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
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F1F3F6",
  },
  contentContainer: {
    padding: 18,
    gap: 14,
    paddingBottom: 28,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "flex-start",
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#E4E7ED",
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
  },
  backButtonText: {
    fontSize: 13,
    color: "#111827",
    fontWeight: "600",
  },
  headerTitle: {
    fontSize: 21,
    fontWeight: "700",
    color: "#111827",
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 13,
    color: "#6B7280",
    marginTop: 2,
  },
  sectionCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E4E7ED",
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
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
    gap: 4,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 10,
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
  batchList: {
    gap: 10,
  },
  batchCard: {
    borderWidth: 1,
    borderColor: "#E4E7ED",
    borderRadius: 12,
    padding: 12,
    gap: 4,
    backgroundColor: "#FFFFFF",
  },
  batchTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  batchId: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  batchMeta: {
    fontSize: 12,
    color: "#6B7280",
  },
  emptyText: {
    fontSize: 12,
    color: "#9CA3AF",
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
    backgroundColor: "#2563EB",
    borderRadius: 10,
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
    borderWidth: 1,
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
    borderRadius: 10,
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
    ...StyleSheet.absoluteFillObject,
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
    width: 36,
    height: 36,
    borderRadius: 18,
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
    backgroundColor: "#16A34A",
    borderRadius: 10,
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
