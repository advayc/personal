// Each stack entry seeds one horizontal run, even on a completely empty canvas.
export function floodFill(pixels: Uint32Array, width: number, x: number, y: number, color: number) {
  if (x < 0 || x >= width || y < 0 || y * width >= pixels.length) return;
  const start = y * width + x;
  const target = pixels[start];
  if (target === color) return;

  const pending = [start];
  while (pending.length) {
    let i = pending.pop()!;
    if (pixels[i] !== target) continue;
    const left = i - i % width;
    const right = left + width;
    while (i > left && pixels[i - 1] === target) i--;

    let above = false;
    let below = false;
    for (; i < right && pixels[i] === target; i++) {
      pixels[i] = color;
      const up = pixels[i - width] === target;
      const down = pixels[i + width] === target;
      if (up && !above) pending.push(i - width);
      if (down && !below) pending.push(i + width);
      above = up;
      below = down;
    }
  }
}

export function brushPixel(hex: string) {
  const value = parseInt(hex.slice(1).replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3'), 16);
  // Use the canvas's native byte order for RGBA, including opaque alpha.
  return new Uint32Array(Uint8Array.of(value >> 16, value >> 8, value, 255).buffer)[0];
}
