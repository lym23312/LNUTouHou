export const fonts = {
  sans: ['Inter Tight Medium', 'var(--font-sans)'],
  book: ['Inter Tight Regular', 'var(--font-sans-book)'],
  display: ['Tenor Sans', 'var(--font-display)'],
  japanese: ['Noto Sans JP', 'var(--font-japanese)'],
  mincho: ['明朝体 · 日本語', 'var(--font-mincho)'],
  reading: ['思源宋体 · 中文', 'var(--font-reading)'],
  yahei: ['微软雅黑', '"Microsoft YaHei", var(--font-cjk)'],
  simsun: ['宋体', 'SimSun, var(--font-reading)'],
  kaiti: ['楷体', 'KaiTi, "Kaiti SC", var(--font-reading)'],
  heiti: ['黑体', 'SimHei, "Heiti SC", var(--font-cjk)'],
  serif: ['Times New Roman', '"Times New Roman", "Tinos", var(--font-reading)'],
  mono: ['等宽字体', 'Consolas, "Cousine", var(--font-cjk)'],
} as const;

export interface LocalFont {
  family: string;
  weight: number;
  label: string;
  aliases: string[];
  group: 'zh' | 'ja' | 'both' | 'extended';
}

type LocalFontId = `local:${number}:${string}`;

export function localFontId(face: Pick<LocalFont, 'family' | 'weight'>): LocalFontId {
  return `local:${face.weight}:${face.family}`;
}

export function localFace(id: string) {
  const match = /^local:([1-9]\d{0,2}|1000):(.+)$/u.exec(id);
  return match ? { weight: Number(match[1]), family: match[2] } : undefined;
}

export function webFamily({ family, weight }: Pick<LocalFont, 'family' | 'weight'>) {
  if (family === 'Noto Sans SC' || family === 'Noto Serif SC') return family + ' Variable';
  if (family === 'Source Han Sans CN' && [100, 300, 500, 900].includes(weight)) return 'LNU-Face-Sans-' + weight;
  if (family === 'Source Han Serif SC' && weight === 900) return 'LNU-Face-Serif-900';
  if (family === 'Chenyuluoyan' && weight === 100) return 'LNU-Face-Hand-100';
}

export interface TextEdit {
  text?: string;
  font?: keyof typeof fonts | LocalFontId;
  scale?: number;
  color?: string;
}

export interface Edits {
  fields: Record<string, TextEdit>;
  pictures: Record<number, string>;
  restoredArt?: string[];
}

export function fieldStyle(value?: TextEdit) {
  if (!value) return;
  const local = value.font && localFace(value.font);
  const web = local && webFamily(local);
  const fallback = local && local.family === 'Kozuka Mincho Pro' ? fonts.mincho[1] : 'var(--font-ui)';
  const family = local ? [...[web, local.family].filter(Boolean).map(name => JSON.stringify(name)), fallback].join(', ')
    : value.font && fonts[value.font as keyof typeof fonts]?.[1];
  return [
    family && `font-family:${family}`,
    local && `font-weight:${local.weight}`,
    value.scale && `font-size:${value.scale}%`,
    value.color && `color:${value.color}`,
    value.text?.includes('\n') && 'white-space:pre-wrap',
  ].filter(Boolean).join(';') || undefined;
}
