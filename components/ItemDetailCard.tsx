import { MaterialIcons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { Item } from "../types/item";

interface ItemDetailCardProps {
  item: Item;
  showQuantity?: boolean;
}

const ItemDetailCard: React.FC<ItemDetailCardProps> = ({
  item,
  showQuantity = true,
}) => {
  const getStatusColor = (status: string) => {
    switch (status) {
      case "available":
        return "#4CAF50";
      case "reserved":
        return "#FF9800";
      case "damaged":
        return "#F44336";
      case "missing":
        return "#9C27B0";
      default:
        return "#999";
    }
  };

  const getConditionColor = (condition: string) => {
    switch (condition) {
      case "excellent":
        return "#4CAF50";
      case "good":
        return "#8BC34A";
      case "fair":
        return "#FFC107";
      case "poor":
        return "#F44336";
      default:
        return "#999";
    }
  };

  const getStatusLabel = (status: string) => {
    const labels: { [key: string]: string } = {
      available: "Tersedia",
      reserved: "Dipesan",
      damaged: "Rusak",
      missing: "Hilang",
    };
    return labels[status] || status;
  };

  const getConditionLabel = (condition: string) => {
    const labels: { [key: string]: string } = {
      excellent: "Sempurna",
      good: "Baik",
      fair: "Cukup",
      poor: "Buruk",
    };
    return labels[condition] || condition;
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.itemName}>{item.name}</Text>
        <Text style={styles.sku}>SKU: {item.sku}</Text>
      </View>

      <View style={styles.detailsGrid}>
        <View style={styles.detailRow}>
          {showQuantity ? (
            <View style={styles.detailItem}>
              <MaterialIcons name="inventory-2" size={20} color="#666" />
              <Text style={styles.detailLabel}>Kuantitas</Text>
              <Text style={styles.detailValue}>{item.quantity}</Text>
            </View>
          ) : null}

          <View style={styles.detailItem}>
            <MaterialIcons name="location-on" size={20} color="#666" />
            <Text style={styles.detailLabel}>Lokasi Rak</Text>
            <Text style={styles.detailValue}>{item.location.rack}</Text>
          </View>
        </View>

        <View style={styles.detailRow}>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Status</Text>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: getStatusColor(item.status) },
              ]}
            >
              <Text style={styles.badgeText}>
                {getStatusLabel(item.status)}
              </Text>
            </View>
          </View>

          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Kondisi</Text>
            <View
              style={[
                styles.conditionBadge,
                { backgroundColor: getConditionColor(item.condition) },
              ]}
            >
              <Text style={styles.badgeText}>
                {getConditionLabel(item.condition)}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.locationDetails}>
          <Text style={styles.locationTitle}>Detail Lokasi</Text>
          <View style={styles.locationRow}>
            <Text style={styles.locationLabel}>Rak:</Text>
            <Text style={styles.locationValue}>{item.location.rack}</Text>
          </View>
          <View style={styles.locationRow}>
            <Text style={styles.locationLabel}>Rak Bagian:</Text>
            <Text style={styles.locationValue}>{item.location.shelf}</Text>
          </View>
          <View style={styles.locationRow}>
            <Text style={styles.locationLabel}>Posisi:</Text>
            <Text style={styles.locationValue}>{item.location.position}</Text>
          </View>
        </View>

        <View style={styles.timestampContainer}>
          <MaterialIcons name="schedule" size={16} color="#999" />
          <Text style={styles.timestamp}>
            Update terakhir:{" "}
            {new Date(item.lastUpdated).toLocaleString("id-ID")}
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginVertical: 8,
    marginHorizontal: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  header: {
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
    paddingBottom: 12,
  },
  itemName: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 4,
  },
  sku: {
    fontSize: 12,
    color: "#999",
  },
  detailsGrid: {
    gap: 12,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  detailItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  detailLabel: {
    fontSize: 11,
    color: "#666",
    textAlign: "center",
  },
  detailValue: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    textAlign: "center",
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  conditionBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "600",
  },
  locationDetails: {
    backgroundColor: "#f9f9f9",
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
    borderLeftWidth: 4,
    borderLeftColor: "#4A90D9",
  },
  locationTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "#333",
    marginBottom: 8,
  },
  locationRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  locationLabel: {
    fontSize: 11,
    color: "#666",
    fontWeight: "500",
  },
  locationValue: {
    fontSize: 11,
    color: "#333",
    fontWeight: "600",
  },
  timestampContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#f0f0f0",
  },
  timestamp: {
    fontSize: 10,
    color: "#999",
  },
});

export default ItemDetailCard;
