export const normalizeScanValue = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }

  const fromJson = (() => {
    if (!(trimmed.startsWith("{") && trimmed.endsWith("}"))) {
      return null;
    }

    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const candidate =
        parsed.code ??
        parsed.qr ??
        parsed.qrCode ??
        parsed.barcode ??
        parsed.value ??
        null;

      return candidate ? String(candidate) : null;
    } catch {
      return null;
    }
  })();

  const baseValue = (fromJson ?? trimmed).trim();

  if (!/^https?:\/\//i.test(baseValue)) {
    return baseValue.toUpperCase();
  }

  try {
    const parsedUrl = new URL(baseValue);
    const queryValue =
      parsedUrl.searchParams.get("code") ??
      parsedUrl.searchParams.get("qr") ??
      parsedUrl.searchParams.get("barcode") ??
      parsedUrl.searchParams.get("id");

    if (queryValue?.trim()) {
      return queryValue.trim().toUpperCase();
    }

    const pathParts = parsedUrl.pathname.split("/").filter(Boolean);
    const lastPart = pathParts[pathParts.length - 1] ?? "";
    return lastPart.trim().toUpperCase();
  } catch {
    return baseValue.toUpperCase();
  }
};
