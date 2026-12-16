export function canvasSans(text: string) {
  return /[^\x00-\x7f]/.test(text)
    ? '"Arimo", "Noto Sans SC Variable", "Noto Sans JP", sans-serif'
    : '"Arimo", sans-serif';
}

interface Lettering {
  text: string;
  family: string;
  weight: string;
}

export function afterCanvasFonts(lines: Lettering[], signal: AbortSignal, redraw: () => void) {
  const samples = new Map<string, string>();
  for (const { text, family, weight } of lines) {
    if (!text) continue;
    const font = `${weight} 16px ${family}`;
    samples.set(font, (samples.get(font) ?? '') + text);
  }
  const pending = [];
  for (const [font, text] of samples) {
    if (!document.fonts.check(font, text)) pending.push(document.fonts.load(font, text));
  }
  if (!pending.length) return;
  Promise.allSettled(pending).then(results => {
    if (signal.aborted) return;
    for (const result of results) {
      if (result.status === 'rejected') console.warn('画布字体加载失败。', result.reason);
    }
    redraw();
  });
}
