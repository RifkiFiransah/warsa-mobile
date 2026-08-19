import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../hooks/useAuth";

export default function LoginScreen() {
  const { login } = useAuth();
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const canSubmit = username.trim().length > 0 && password.length > 0;

  const handleLogin = async () => {
    if (!canSubmit || isSubmitting) {
      return;
    }

    setErrorMessage("");
    setIsSubmitting(true);

    try {
      await login({
        username: username.trim(),
        password,
      });
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Login gagal. Coba lagi beberapa saat.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 24}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.screen}>
            <View style={styles.formCard}>
              <View style={{ alignItems: "center" }}>
                <Image
                  source={require("../assets/logos/user2.png")}
                  style={{ width: 75, height: 75, marginVertical: 12 }}
                />
                {/* <View style={styles.logoWrap}>
                  <Ionicons name="shield-checkmark" size={28} color="#FFFFFF" />
                </View> */}
                <Text style={styles.formTitle}>WMS88LOG</Text>
                <Text style={styles.formSubtitle}>Masuk ke Sistem</Text>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Username</Text>
                <View style={styles.inputShell}>
                  <Ionicons name="person-outline" size={18} color="#64748B" />
                  <TextInput
                    style={styles.input}
                    placeholder="Masukkan username"
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={username}
                    editable={!isSubmitting}
                    onChangeText={setUsername}
                    returnKeyType="next"
                  />
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Password</Text>
                <View style={styles.inputShell}>
                  <Ionicons
                    name="lock-closed-outline"
                    size={18}
                    color="#64748B"
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Masukkan password"
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    value={password}
                    editable={!isSubmitting}
                    onChangeText={setPassword}
                    onSubmitEditing={handleLogin}
                    returnKeyType="done"
                  />
                  <Pressable
                    hitSlop={8}
                    onPress={() => setShowPassword((prev) => !prev)}
                  >
                    <Ionicons
                      name={showPassword ? "eye-off-outline" : "eye-outline"}
                      size={18}
                      color="#64748B"
                    />
                  </Pressable>
                </View>
              </View>

              {errorMessage ? (
                <Text style={styles.errorText}>{errorMessage}</Text>
              ) : null}

              <Pressable
                style={({ pressed }) => [
                  styles.loginButton,
                  (!canSubmit || isSubmitting) && styles.loginButtonDisabled,
                  pressed && canSubmit && !isSubmitting
                    ? styles.loginButtonPressed
                    : null,
                ]}
                disabled={!canSubmit || isSubmitting}
                onPress={handleLogin}
              >
                {isSubmitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="log-in-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.loginButtonText}>Login</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#E2E8F0",
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  screen: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 20,
    gap: 16,
  },
  heroCard: {
    borderRadius: 22,
    padding: 20,
    backgroundColor: "#0F172A",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 10,
    elevation: 8,
  },
  logoWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    // backgroundColor: "#1D4ED8",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  appTitle: {
    color: "#FFFFFF",
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  appSubtitle: {
    color: "#BFDBFE",
    marginTop: 6,
    fontSize: 13,
  },
  formCard: {
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
    padding: 20,
    gap: 12,
    shadowColor: "#1E293B",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  formTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
  },
  formSubtitle: {
    fontSize: 13,
    color: "#475569",
    marginBottom: 4,
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155",
  },
  inputShell: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: "#0F172A",
  },
  errorText: {
    color: "#DC2626",
    fontSize: 12,
    marginTop: -2,
  },
  loginButton: {
    marginTop: 4,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: "#1D4ED8",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  loginButtonPressed: {
    opacity: 0.85,
  },
  loginButtonDisabled: {
    backgroundColor: "#93C5FD",
  },
  loginButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  checkerQuickButton: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
  },
  checkerQuickButtonPressed: {
    opacity: 0.75,
  },
  checkerQuickButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
});
