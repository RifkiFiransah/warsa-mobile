import Constants from "expo-constants";
import { Platform } from "react-native";
import { getAuthToken } from "./authService";

const configuredApiBaseUrl =
  process.env.EXPO_PUBLIC_API_URL ??
  (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ??
  "http://10.0.2.2:3100/api/v1";

const configuredApiTimeoutMs =
  Number(process.env.EXPO_PUBLIC_API_TIMEOUT_MS) ||
  Number(Constants.expoConfig?.extra?.apiTimeoutMs) ||
  7000;

const resolvedApiTimeoutMs =
  Number.isFinite(configuredApiTimeoutMs) && configuredApiTimeoutMs > 0
    ? configuredApiTimeoutMs
    : 7000;

type ApiBaseResolution = {
  baseUrl: string;
  hasUnresolvedLocalhost: boolean;
};

export const resolveApiBaseUrl = (): ApiBaseResolution => {
  const trimmedBaseUrl = configuredApiBaseUrl.trim();
  if (!trimmedBaseUrl) {
    return {
      baseUrl: trimmedBaseUrl,
      hasUnresolvedLocalhost: false,
    };
  }

  try {
    const parsed = new URL(trimmedBaseUrl);
    const isLocalHost =
      parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";

    if (!isLocalHost) {
      return {
        baseUrl: trimmedBaseUrl,
        hasUnresolvedLocalhost: false,
      };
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
      return {
        baseUrl: parsed.toString().replace(/\/$/, ""),
        hasUnresolvedLocalhost: false,
      };
    }

    if (Platform.OS === "android") {
      return {
        baseUrl: trimmedBaseUrl,
        hasUnresolvedLocalhost: true,
      };
    }
  } catch {
    return {
      baseUrl: trimmedBaseUrl,
      hasUnresolvedLocalhost: false,
    };
  }

  return {
    baseUrl: trimmedBaseUrl,
    hasUnresolvedLocalhost: false,
  };
};

const resolvedApiBaseResolution = resolveApiBaseUrl();
const resolvedApiBaseUrl = resolvedApiBaseResolution.baseUrl;

export const buildApiUrl = (path: string) => {
  const trimmedBaseUrl = resolvedApiBaseUrl.trim().replace(/\/$/, "");
  if (!trimmedBaseUrl) {
    return null;
  }

  return `${trimmedBaseUrl}${path}`;
};

export const buildAssetUrl = (path: string) => {
  const trimmedPath = path.trim();
  if (!trimmedPath) {
    return null;
  }

  if (/^https?:\/\//i.test(trimmedPath)) {
    return trimmedPath;
  }

  try {
    const parsedBase = new URL(resolvedApiBaseUrl);
    return `${parsedBase.origin}${trimmedPath.startsWith("/") ? trimmedPath : `/${trimmedPath}`}`;
  } catch {
    return buildApiUrl(trimmedPath);
  }
};

export const replacePathParams = (
  path: string,
  params: Record<string, string>,
) => {
  return Object.entries(params).reduce(
    (resolvedPath, [key, value]) =>
      resolvedPath.replace(`:${key}`, encodeURIComponent(value)),
    path,
  );
};

export const parseJsonSafely = async <T>(response: Response): Promise<T> => {
  const text = await response.text();
  if (!text) {
    return {} as T;
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    return {} as T;
  }
};

export const apiRequest = async <T>(
  path: string,
  init?: RequestInit,
): Promise<T> => {
  const normalizedPath = typeof path === "string" ? path.trim() : "";

  if (!normalizedPath) {
    throw new Error(
      "API path tidak valid (kosong/undefined). Cek konfigurasi endpoint di expo.extra.",
    );
  }

  if (resolvedApiBaseResolution.hasUnresolvedLocalhost) {
    throw new Error(
      "API base URL masih localhost untuk Android device. Ganti expo.extra.apiBaseUrl ke IP LAN backend (contoh http://192.168.1.10:3100/api/v1).",
    );
  }

  const url = buildApiUrl(normalizedPath);
  if (!url) {
    throw new Error("API base URL belum dikonfigurasi.");
  }

  const token = await getAuthToken();
  const isMultipart =
    typeof FormData !== "undefined" && init?.body instanceof FormData;

  const timeoutController = init?.signal ? null : new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  if (timeoutController) {
    timeoutId = setTimeout(
      () => timeoutController.abort(),
      resolvedApiTimeoutMs,
    );
  }

  let response: Response;
  const method = (init?.method ?? "GET").toUpperCase();
  const requestBodyPreview =
    typeof init?.body === "string"
      ? init.body
      : init?.body instanceof FormData
        ? "[FormData]"
        : undefined;

  try {
    response = await fetch(url, {
      headers: {
        Accept: "application/json",
        ...(isMultipart ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `${token}` } : {}),
        ...(init?.headers ?? {}),
      },
      ...init,
      signal: init?.signal ?? timeoutController?.signal,
    });
  } catch (error) {
    console.error("[apiRequest] Network/timeout error", {
      method,
      url,
      path: normalizedPath,
      timeoutMs: resolvedApiTimeoutMs,
      requestBodyPreview,
      errorMessage: error instanceof Error ? error.message : String(error),
      errorName: error instanceof Error ? error.name : undefined,
    });

    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(
        `Request timeout setelah ${resolvedApiTimeoutMs}ms. Cek koneksi API/backend.`,
      );
    }

    if (error instanceof TypeError) {
      throw new Error(
        [
          `Network request failed ke ${url}.`,
          "Pastikan HP dan backend satu jaringan.",
          "Pastikan backend listen di 0.0.0.0 (bukan localhost-only).",
          "Coba akses URL API dari browser HP untuk verifikasi.",
        ].join(" "),
      );
    }

    throw error;
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }

  if (!response.ok) {
    const rawErrorText = await response.text();
    let errorMessage: string | undefined;

    if (rawErrorText) {
      try {
        const parsed = JSON.parse(rawErrorText) as { message?: string };
        errorMessage = parsed.message;
      } catch {
        errorMessage = rawErrorText;
      }
    }

    console.error("[apiRequest] Non-OK response", {
      method,
      url,
      path: normalizedPath,
      status: response.status,
      statusText: response.statusText,
      requestBodyPreview,
      responseBody: rawErrorText || "<empty>",
    });

    throw new Error(
      errorMessage ?? `API request gagal dengan status ${response.status}`,
    );
  }

  return parseJsonSafely<T>(response);
};

export const postFiltered = async <T>(
  path: string,
  payload: Record<string, unknown>,
): Promise<T> => {
  return apiRequest<T>(path, {
    method: "POST",
    body: JSON.stringify(payload),
  });
};

export const appendImageToFormData = (
  formData: FormData,
  fieldName: string,
  uri: string,
  fileNamePrefix: string,
) => {
  formData.append(fieldName, {
    uri,
    name: `${fileNamePrefix}-${Date.now()}.jpg`,
    type: "image/jpeg",
  } as unknown as Blob);
};
