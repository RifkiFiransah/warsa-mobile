import { Ionicons } from "@expo/vector-icons";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, layout, radius, typography } from "../constants/theme";

import InboundScreen from "@/screens/InboundScreen";
import DashboardScreen from "../screens/DashboardScreen";
import ExchangeScreen from "../screens/ExchangeScreen";
import ScanQRScreen from "../screens/ScanQRScreen";
import StockScreen from "../screens/StockScreen";

const Tab = createBottomTabNavigator();

interface ScanTabButtonProps {
  onPress?: () => void;
  focused?: boolean;
}

function ScanTabButton({ onPress, focused }: ScanTabButtonProps) {
  return (
    <TouchableOpacity
      style={styles.scanTab}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel="Scan QR"
      accessibilityState={{ selected: focused }}
    >
      <View style={[styles.scanCircle, focused && styles.scanCircleActive]}>
        <Ionicons name="qr-code" size={26} color="#FFFFFF" />
      </View>
      <Text style={[styles.scanLabel, focused && styles.scanLabelActive]}>
        Scan
      </Text>
    </TouchableOpacity>
  );
}

export default function BottomNavigator() {
  const insets = useSafeAreaInsets();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: styles.tabLabel,
        tabBarStyle: {
          height: layout.tabBarHeight + insets.bottom,
          paddingTop: 6,
          paddingBottom: insets.bottom,
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          elevation: 0,
        },
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          tabBarLabel: "Beranda",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "grid" : "grid-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />

      <Tab.Screen
        name="Inbound"
        component={InboundScreen}
        options={{
          tabBarLabel: "Inbound",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "download" : "download-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />

      <Tab.Screen
        name="ScanQR"
        component={ScanQRScreen}
        options={{
          tabBarLabel: () => null,
          tabBarIcon: () => null,
          tabBarButton: (props) => (
            <ScanTabButton
              onPress={props.onPress as (() => void) | undefined}
              focused={props.accessibilityState?.selected ?? false}
            />
          ),
        }}
      />

      <Tab.Screen
        name="Exchange"
        component={ExchangeScreen}
        options={{
          tabBarLabel: "Exchange",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "repeat" : "repeat-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />

      <Tab.Screen
        name="Stock"
        component={StockScreen}
        options={{
          tabBarLabel: "Stok",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "layers" : "layers-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabLabel: {
    fontSize: typography.tiny,
    fontWeight: "600",
    marginTop: 2,
  },
  scanTab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-start",
    marginTop: -18,
  },
  scanCircle: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.surface,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 5,
  },
  scanCircleActive: {
    backgroundColor: colors.primaryDark,
  },
  scanLabel: {
    marginTop: 2,
    fontSize: typography.tiny,
    fontWeight: "600",
    color: colors.textMuted,
  },
  scanLabelActive: {
    color: colors.primary,
  },
});
