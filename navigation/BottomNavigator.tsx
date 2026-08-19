import { Ionicons } from "@expo/vector-icons";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import React from "react";
import { Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useAuth } from "../hooks/useAuth";

import InboundScreen from "@/screens/InboundScreen";
import AdminDashboardScreen from "../screens/AdminDashboardScreen";
import DashboardScreen from "../screens/DashboardScreen";
import ExchangeScreen from "../screens/ExchangeScreen";
import ScanQRScreen from "../screens/ScanQRScreen";
import StockScreen from "../screens/StockScreen";

const Tab = createBottomTabNavigator();

function ScanQRButton({ onPress }: { onPress?: () => void }) {
  return (
    <TouchableOpacity
      style={styles.scanButton}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <View style={styles.scanButtonInner}>
        <Ionicons name="qr-code-outline" size={30} color="#fff" />
      </View>
    </TouchableOpacity>
  );
}

export default function BottomNavigator() {
  const { logout, user } = useAuth();

  const handleLogout = () => {
    Alert.alert("Keluar", "Apakah Anda yakin ingin logout?", [
      { text: "Batal", style: "cancel" },
      {
        text: "Logout",
        style: "destructive",
        onPress: () => {
          void logout();
        },
      },
    ]);
  };

  const isAdmin = user?.roleName === "Administrator";

  return (
    <Tab.Navigator
      screenOptions={{
        headerRight: () => (
          <TouchableOpacity
            onPress={handleLogout}
            style={styles.logoutButton}
            activeOpacity={0.8}
          >
            <Ionicons name="log-out-outline" size={16} color="#DC2626" />
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        ),
        tabBarStyle: {
          height: 120,
          paddingBottom: 20,
          paddingTop: 12,
        },
        headerStyle: {
          height: 100,
        },
      }}
    >
      {isAdmin ? (
        <>
          <Tab.Screen
            name="AdminDashboard"
            component={AdminDashboardScreen}
            options={{
              title: "Dashboard",
              tabBarIcon: ({ color, size }) => (
                <Ionicons name="grid" size={size} color={color} />
              ),
            }}
          />

          {/* <Tab.Screen
            name="MonitoringExchange"
            component={AdminExchangeMonitoringScreen}
            options={{
              title: "Exchange",
              tabBarIcon: ({ color, size }) => (
                <Ionicons name="repeat" size={size} color={color} />
              ),
            }}
          /> */}

          <Tab.Screen
            name="ScanTracking"
            component={ScanQRScreen}
            options={{
              title: "Scan Tracking",
              tabBarIcon: ({ color, size }) => (
                <Ionicons name="qr-code-outline" size={size} color={color} />
              ),
            }}
          />

          {/* <Tab.Screen
            name="ScanTracking"
            component={ScanQRScreen}
            options={{
              tabBarLabel: "Scan",
              title: "Scan Tracking",
              tabBarIcon: () => null,
              tabBarButton: (props) => (
                <ScanQRButton onPress={props.onPress as () => void} />
              ),
            }}
          /> */}

          {/* <Tab.Screen
            name="MonitoringInbound"
            component={AdminInboundMonitoringScreen}
            options={{
              title: "Inbound",
              tabBarIcon: ({ color, size }) => (
                <Ionicons name="download" size={size} color={color} />
              ),
            }}
          />

          <Tab.Screen
            name="StockOpnameAdmin"
            component={AdminStockOpnameScreen}
            options={{
              title: "Opname",
              tabBarIcon: ({ color, size }) => (
                <Ionicons name="layers" size={size} color={color} />
              ),
            }}
          /> */}
        </>
      ) : (
        <>
          <Tab.Screen
            name="Dashboard"
            component={DashboardScreen}
            options={{
              tabBarIcon: ({ color, size }) => (
                <Ionicons name="grid" size={size} color={color} />
              ),
            }}
          />

          <Tab.Screen
            name="Inbound"
            component={InboundScreen}
            options={{
              tabBarIcon: ({ color, size }) => (
                <Ionicons name="download" size={size} color={color} />
              ),
            }}
          />

          <Tab.Screen
            name="ScanQR"
            component={ScanQRScreen}
            options={{
              tabBarLabel: "Scan QR",
              tabBarIcon: () => null,
              tabBarButton: (props) => (
                <ScanQRButton onPress={props.onPress as () => void} />
              ),
            }}
          />

          <Tab.Screen
            name="Exchange"
            component={ExchangeScreen}
            options={{
              tabBarIcon: ({ color, size }) => (
                <Ionicons name="repeat" size={size} color={color} />
              ),
            }}
          />

          <Tab.Screen
            name="Stock"
            component={StockScreen}
            options={{
              tabBarIcon: ({ color, size }) => (
                <Ionicons name="layers" size={size} color={color} />
              ),
            }}
          />
        </>
      )}
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  logoutButton: {
    marginRight: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 999,
    backgroundColor: "#FEF2F2",
  },
  logoutText: {
    color: "#DC2626",
    fontSize: 12,
    fontWeight: "700",
  },
  scanButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scanButtonInner: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 35,
    shadowColor: "#2563EB",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 8,
  },
});
