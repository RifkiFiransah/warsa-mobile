export const colors = {
  bg: "#F1F3F6",
  surface: "#FFFFFF",
  surfaceMuted: "#F8FAFC",
  border: "#E4E7ED",
  text: "#111827",
  textSub: "#4B5563",
  textMuted: "#6B7280",
  primary: "#2563EB",
  primaryDark: "#1D4ED8",
  primaryBg: "#EFF6FF",
  primaryBorder: "#BFDBFE",
  success: "#15803D",
  successBg: "#F0FDF4",
  successBorder: "#BBF7D0",
  warning: "#B45309",
  warningBg: "#FFFBEB",
  warningBorder: "#FDE68A",
  danger: "#B91C1C",
  dangerBg: "#FEF2F2",
  dangerBorder: "#FECACA",
  info: "#4338CA",
  infoBg: "#EEF2FF",
  infoBorder: "#C7D2FE",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const radius = {
  sm: 8,
  md: 10,
  lg: 12,
  xl: 14,
  xxl: 16,
  pill: 999,
} as const;

export const typography = {
  h1: 22,
  h2: 18,
  title: 15,
  body: 14,
  label: 13,
  caption: 12,
  tiny: 11,
} as const;

export const layout = {
  tabBarHeight: 58,
  contentPadding: 18,
} as const;

export type Tone = "primary" | "success" | "warning" | "danger" | "info" | "neutral";

export const toneStyles: Record<Tone, { fg: string; bg: string; border: string }> = {
  primary: { fg: colors.primaryDark, bg: colors.primaryBg, border: colors.primaryBorder },
  success: { fg: colors.success, bg: colors.successBg, border: colors.successBorder },
  warning: { fg: colors.warning, bg: colors.warningBg, border: colors.warningBorder },
  danger: { fg: colors.danger, bg: colors.dangerBg, border: colors.dangerBorder },
  info: { fg: colors.info, bg: colors.infoBg, border: colors.infoBorder },
  neutral: { fg: colors.textSub, bg: colors.surfaceMuted, border: colors.border },
};

export function statusTone(status?: string | null): Tone {
  const value = (status ?? "").toUpperCase();

  if (
    value.includes("COMPLET") ||
    value.includes("DONE") ||
    value.includes("CLOSE") ||
    value.includes("SELESAI") ||
    value.includes("APPROVED") ||
    value.includes("AVAILABLE") ||
    value.includes("SUCCESS")
  ) {
    return "success";
  }

  if (
    value.includes("PENDING") ||
    value.includes("WAIT") ||
    value.includes("MENUNGGU") ||
    value.includes("PROGRESS") ||
    value.includes("PROCESS") ||
    value.includes("OPEN") ||
    value.includes("DRAFT")
  ) {
    return "warning";
  }

  if (
    value.includes("REJECT") ||
    value.includes("FAIL") ||
    value.includes("CANCEL") ||
    value.includes("DAMAGED") ||
    value.includes("LOST") ||
    value.includes("ERROR")
  ) {
    return "danger";
  }

  return "neutral";
}
