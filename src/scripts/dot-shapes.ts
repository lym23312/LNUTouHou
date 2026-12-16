export type Dot = { x: number; y: number; z: number; depth?: number; sway?: number };

export function sampleDots(ctx: CanvasRenderingContext2D, scale: number): Dot[] {
  const { width, height } = ctx.canvas;
  const columns = Math.floor(width / scale);
  const rows = Math.floor(height / scale);
  const dots: Dot[] = [];
  if (!columns || !rows) return dots;
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const full = 255 * scale * scale;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const first = (y * width + x) * scale;
      let sum = 0;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          sum += pixels[(first + dy * width + dx) * 4 + 3];
        }
      }
      if (sum) dots.push({ x, y, z: sum / full });
    }
  }
  return dots;
}

export function matchDots(shapes: Dot[][], columns: number, rows: number): Dot[][] {
  const count = Math.max(0, ...shapes.map(shape => shape.length));
  return shapes.map(shape => {
    if (!shape.length) return Array.from({ length: count }, () => ({ x: columns / 2, y: rows / 2, z: 0 }));

    const targets: Dot[] = [];
    const dense = [...shape].sort((a, b) => b.z - a.z);
    dense.forEach((dot, i) => {
      const copies = Math.ceil((count - i) / dense.length);
      const coverage = (1 - (1 - .52 * dot.z) ** (1 / copies)) / .52;
      for (let j = 0; j < copies; j++) targets.push({ ...dot, z: coverage });
    });

    targets.sort((a, b) => a.x - b.x || a.y - b.y);
    const strip = Math.ceil(count / 16);
    for (let i = 0; i < count; i += strip) {
      const band = targets.slice(i, i + strip).sort((a, b) => a.y - b.y || a.x - b.x);
      targets.splice(i, band.length, ...band);
    }
    return targets;
  });
}
