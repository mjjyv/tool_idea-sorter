export interface ColorPreset {
  name: string;
  hex: string;
}

/**
 * Curated minimalist color palette legible in both Gemini Dark Mode and Light Mode.
 */
export const COLOR_PRESETS: readonly ColorPreset[] = [
  { name: 'Xanh dương', hex: '#4285f4' },
  { name: 'Xanh ngọc', hex: '#00acc1' },
  { name: 'Xanh lá', hex: '#34a853' },
  { name: 'Vàng hổ phách', hex: '#fbbc04' },
  { name: 'Cam', hex: '#fa7b17' },
  { name: 'Đỏ', hex: '#ea4335' },
  { name: 'Hồng', hex: '#e91e63' },
  { name: 'Tím', hex: '#a142f4' },
  { name: 'Chàm', hex: '#5c6bc0' },
  { name: 'Xám trung tính', hex: '#9aa0a6' },
] as const;

const HEX_COLOR_REGEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function normalizeHexColor(
  color: string | null | undefined,
): string | null {
  if (!color) return null;
  const trimmed = color.trim().toLowerCase();
  if (!HEX_COLOR_REGEX.test(trimmed)) return null;

  if (trimmed.length === 4) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return trimmed;
}
