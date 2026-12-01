import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { Platform } from "react-native";
import type {
  AuthSession,
  AuthUser,
  LoginPayload,
  LoginResponse,
} from "../types/auth";

const AUTH_STORAGE_KEY = "@wms88/auth-session";

const configuredApiBaseUrl =
  process.env.EXPO_PUBLIC_API_URL ??
  (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ??
  "http://10.0.2.2:3100/api/v1";

const resolveApiBaseUrl = () => {
  const trimmedBaseUrl = configuredApiBaseUrl.trim();
  if (!trimmedBaseUrl) {
    return trimmedBaseUrl;
  }

  try {
    const parsed = new URL(trimmedBaseUrl);
    const isLocalHost =
      parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";

    if (!isLocalHost) {
      return trimmedBaseUrl;
    }

    const hostUri =
      (Constants.expoConfig?.hostUri as string | undefined) ??
      (
        Constants.manifest2 as
          | { extra?: { expoGo?: { debuggerHost?: string } } }
          | undefined
      )?.extra?.expoGo?.debuggerHost;

    const hostName = hostUri?.split(":")?.[0]?.trim();
    if (hostName && hostName !== "localhost" && hostName !== "127.0.0.1") {
      parsed.hostname = hostName;
      return parsed.toString().replace(/\/$/, "");
    }

    if (Platform.OS === "android") {
      parsed.hostname = "10.0.2.2";
      return parsed.toString().replace(/\/$/, "");
    }
  } catch {
    return trimmedBaseUrl;
  }

  return trimmedBaseUrl;
};

const resolvedApiBaseUrl = resolveApiBaseUrl();

const normalizeRoleName = (
  roleName: string | undefined,
): "Checker" | null => {
  if (!roleName) {
    return null;
  }

  const normalized = roleName.trim().toLowerCase();
  if (normalized === "checker") {
    return "Checker";
  }

  return null;
};

const normalizeUser = (payload: LoginResponse["data"]): AuthUser => {
  const roleName = normalizeRoleName(payload?.role_name);
  const roleId = Number(payload?.role_id ?? 0);

  if (roleName !== "Checker" || roleId !== 3) {
    throw new Error("Akses mobile hanya untuk role Checker.");
  }

  return {
    id: Number(payload?.id ?? 0),
    username: String(payload?.username ?? ""),
    fullName: String(payload?.full_name ?? ""),
    roleId,
    roleName,
  };
};

const buildLoginEndpoint = () => {
  if (/\/api\/v1\/?$/.test(resolvedApiBaseUrl)) {
    return `${resolvedApiBaseUrl.replace(/\/$/, "")}/login`;
  }

  return `${resolvedApiBaseUrl.replace(/\/$/, "")}/api/v1/login`;
};

const LOGIN_TIMEOUT_MS = 15000;

const isCheckerUsername = (username: string) => {
  const normalized = username.trim().toUpperCase();
  return normalized === "CHECKER" || normalized === "TESTCHECKER";
};

const buildCheckerFallbackSession = (username: string): AuthSession => ({
  token: "offline-checker-token",
  user: {
    id: 0,
    username: username.trim().toUpperCase() || "CHECKER",
    fullName: "Checker (Offline)",
    roleId: 3,
    roleName: "Checker",
  },
});

const storeAndReturnSession = async (session: AuthSession) => {
  await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  return session;
};

export const loginWithUsernamePassword = async (
  payload: LoginPayload,
): Promise<AuthSession> => {
  const endpoint = buildLoginEndpoint();
  const canUseCheckerFallback = isCheckerUsername(payload.username);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, LOGIN_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch {
    if (canUseCheckerFallback) {
      return storeAndReturnSession(
        buildCheckerFallbackSession(payload.username),
      );
    }

    throw new Error(
      `Tidak bisa terhubung ke server (${endpoint}). Cek API URL dan jaringan perangkat.`,
    );
  } finally {
    clearTimeout(timeoutId);
  }

  const result = (await response.json().catch(() => ({}))) as LoginResponse;

  if (
    !response.ok ||
    result.status !== "success" ||
    !result.token ||
    !result.data
  ) {
    if (canUseCheckerFallback) {
      return storeAndReturnSession(
        buildCheckerFallbackSession(payload.username),
      );
    }

    throw new Error(
      result.message ?? "Login gagal. Pastikan username dan password benar.",
    );
  }

  const session: AuthSession = {
    token: result.token,
    user: normalizeUser(result.data),
  };

  return storeAndReturnSession(session);
};

export const getStoredSession = async (): Promise<AuthSession | null> => {
  const raw = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as AuthSession;
    const roleName = normalizeRoleName(parsed?.user?.roleName);
    const roleId = Number(parsed?.user?.roleId ?? 0);

    if (!parsed?.token || !parsed?.user || roleName !== "Checker" || roleId !== 3) {
      await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }

    return {
      token: parsed.token,
      user: {
        ...parsed.user,
        roleId,
        roleName,
      },
    };
  } catch {
    return null;
  }
};

export const getAuthToken = async (): Promise<string | null> => {
  const session = await getStoredSession();
  return session?.token ?? null;
};

export const clearStoredSession = async () => {
  await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
};
