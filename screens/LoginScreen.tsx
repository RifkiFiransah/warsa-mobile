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
import {
  colors,
  layout,
  radius,
  spacing,
  typography,
} from "../constants/theme";
import { useAuth } from "../hooks/useAuth";

type FocusedField = "username" | "password" | null;

export default function LoginScreen() {
  const { login } = useAuth();
  const passwordRef = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [focusedField, setFocusedField] = React.useState<FocusedField>(null);
  const [errorMessage, setErrorMessage] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const canSubmit = username.trim().length > 0 && password.length > 0;
  const isButtonDisabled = !canSubmit || isSubmitting;

  const handleLogin = async () => {
    if (isButtonDisabled) {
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
          <View style={styles.brand}>
            <Image
              source={require("../assets/logos/user2.png")}
              style={styles.logo}
            />
            <Text style={styles.brandTitle}>WMS88LOG</Text>
            <Text style={styles.brandSubtitle}>
              Masuk ke akun checker gudang
            </Text>
          </View>

          <View style={styles.formCard}>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Username</Text>
              <View
                style={[
                  styles.inputShell,
                  focusedField === "username" && styles.inputShellFocused,
                ]}
              >
                <Ionicons
                  name="person-outline"
                  size={18}
                  color={colors.textMuted}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Masukkan username"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="username"
                  textContentType="username"
                  accessibilityLabel="Username"
                  value={username}
                  editable={!isSubmitting}
                  onChangeText={setUsername}
                  onFocus={() => setFocusedField("username")}
                  onBlur={() => setFocusedField(null)}
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  returnKeyType="next"
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Password</Text>
              <View
                style={[
                  styles.inputShell,
                  focusedField === "password" && styles.inputShellFocused,
                ]}
              >
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={colors.textMuted}
                />
                <TextInput
                  ref={passwordRef}
                  style={styles.input}
                  placeholder="Masukkan password"
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoComplete="current-password"
                  textContentType="password"
                  accessibilityLabel="Password"
                  value={password}
                  editable={!isSubmitting}
                  onChangeText={setPassword}
                  onFocus={() => setFocusedField("password")}
                  onBlur={() => setFocusedField(null)}
                  onSubmitEditing={handleLogin}
                  returnKeyType="done"
                />
                <Pressable
                  style={styles.iconButton}
                  hitSlop={4}
                  onPress={() => setShowPassword((prev) => !prev)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    showPassword
                      ? "Sembunyikan password"
                      : "Tampilkan password"
                  }
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={20}
                    color={colors.textMuted}
                  />
                </Pressable>
              </View>
            </View>

            {errorMessage ? (
              <View
                style={styles.errorBanner}
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
              >
                <Ionicons
                  name="alert-circle-outline"
                  size={18}
                  color={colors.danger}
                />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            ) : null}

            <Pressable
              style={({ pressed }) => [
                styles.loginButton,
                isButtonDisabled && styles.loginButtonDisabled,
                pressed && !isButtonDisabled && styles.loginButtonPressed,
              ]}
              disabled={isButtonDisabled}
              onPress={handleLogin}
              accessibilityRole="button"
              accessibilityLabel="Masuk"
              accessibilityState={{
                disabled: isButtonDisabled,
                busy: isSubmitting,
              }}
            >
              {isSubmitting ? (
                <ActivityIndicator
                  color={isButtonDisabled ? colors.textSub : "#FFFFFF"}
                />
              ) : (
                <>
                  <Ionicons
                    name="log-in-outline"
                    size={18}
                    color={isButtonDisabled ? colors.textSub : "#FFFFFF"}
                  />
                  <Text
                    style={[
                      styles.loginButtonText,
                      isButtonDisabled && styles.loginButtonTextDisabled,
                    ]}
                  >
                    Login
                  </Text>
                </>
              )}
            </Pressable>
          </View>

          <Text style={styles.footerNote}>
            Akses terbatas untuk checker gudang.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: layout.contentPadding,
    paddingVertical: spacing.xxl,
    gap: spacing.xl,
  },
  brand: {
    alignItems: "center",
    gap: spacing.sm,
  },
  logo: {
    width: 76,
    height: 76,
    borderRadius: radius.xxl,
  },
  brandTitle: {
    fontSize: typography.h1,
    fontWeight: "800",
    color: colors.text,
    letterSpacing: 0.3,
  },
  brandSubtitle: {
    fontSize: typography.label,
    color: colors.textSub,
    textAlign: "center",
  },
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    gap: spacing.lg,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: typography.caption,
    fontWeight: "700",
    color: colors.textSub,
  },
  inputShell: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.lg,
    minHeight: 48,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  inputShellFocused: {
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    fontSize: typography.body,
    color: colors.text,
    paddingVertical: spacing.sm,
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm + 2,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    backgroundColor: colors.dangerBg,
  },
  errorText: {
    flex: 1,
    fontSize: typography.caption,
    color: colors.danger,
    lineHeight: 17,
  },
  loginButton: {
    marginTop: spacing.xs,
    minHeight: 48,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: spacing.sm,
  },
  loginButtonPressed: {
    backgroundColor: colors.primaryDark,
  },
  loginButtonDisabled: {
    backgroundColor: "#E2E8F0",
  },
  loginButtonText: {
    color: "#FFFFFF",
    fontSize: typography.title,
    fontWeight: "700",
  },
  loginButtonTextDisabled: {
    color: colors.textSub,
  },
  footerNote: {
    textAlign: "center",
    fontSize: typography.caption,
    color: colors.textSub,
  },
});
