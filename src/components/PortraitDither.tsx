import Image from "next/image";
import { useEffect, useRef } from "react";

const BAYER = [
  0, 32, 8, 40, 2, 34, 10, 42,
  48, 16, 56, 24, 50, 18, 58, 26,
  12, 44, 4, 36, 14, 46, 6, 38,
  60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41,
  51, 19, 59, 27, 49, 17, 57, 25,
  15, 47, 7, 39, 13, 45, 5, 37,
  63, 31, 55, 23, 61, 29, 53, 21,
];

const ENTER_MS = 620;
const EXIT_MS = 240;
// Cells within this slice of the rising front are solid accent squares.
const BAND = 0.05;

type Accent = [number, number, number];

type Field = {
  width: number;
  height: number;
  cell: number;
  cols: number;
  rows: number;
  photo: Uint8ClampedArray;
  ascii: Uint8ClampedArray;
  order: Float32Array;
  live: Uint8Array;
  image?: ImageData;
  lastProgress?: number;
};

function parseAccent(raw: string): Accent {
  const hex = raw.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgb = raw.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return [255, 106, 66];
}

function raster(img: HTMLImageElement, width: number, height: number, smooth: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new Uint8ClampedArray(width * height * 4);
  ctx.clearRect(0, 0, width, height);
  const scale = Math.min(width / img.naturalWidth, height / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.imageSmoothingEnabled = smooth;
  ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
  return ctx.getImageData(0, 0, width, height).data;
}

function buildField(photo: HTMLImageElement, ascii: HTMLImageElement, cssWidth: number, cssHeight: number, dpr: number): Field {
  const width = Math.max(1, Math.round(cssWidth * dpr));
  const height = Math.max(1, Math.round(cssHeight * dpr));
  const cell = Math.max(3, Math.round(cssWidth / 34)) * dpr;
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const photoData = raster(photo, width, height, true);
  const asciiData = raster(ascii, width, height, false);
  const order = new Float32Array(cols * rows);
  const live = new Uint8Array(cols * rows);

  for (let cy = 0; cy < rows; cy += 1) {
    const ny = (cy + 0.5) / rows;
    for (let cx = 0; cx < cols; cx += 1) {
      const index = cy * cols + cx;
      const bayer = BAYER[(cy % 8) * 8 + (cx % 8)] / 63;
      // Bottom resolves first. Bayer only roughens the front.
      order[index] = Math.min(0.999, 0.03 + (1 - ny) * 0.86 + bayer * 0.11);
      const x0 = cx * cell;
      const y0 = cy * cell;
      let ink = 0;
      for (let y = y0; y < Math.min(height, y0 + cell) && !ink; y += 1) {
        let p = (y * width + x0) * 4 + 3;
        for (let x = x0; x < Math.min(width, x0 + cell); x += 1) {
          if (photoData[p] > 16 || asciiData[p] > 16) {
            ink = 1;
            break;
          }
          p += 4;
        }
      }
      live[index] = ink;
    }
  }

  return {
    width,
    height,
    cell,
    cols,
    rows,
    photo: photoData,
    ascii: asciiData,
    order,
    live,
  };
}

function cellMode(progress: number, threshold: number) {
  return progress >= threshold ? "ascii" : progress > 0 && progress > threshold - BAND ? "accent" : "photo";
}

function paint(ctx: CanvasRenderingContext2D, field: Field, progress: number, accent: Accent) {
  const { width, height, cell, cols, rows, photo, ascii, order, live } = field;
  const image = (field.image ??= ctx.createImageData(width, height));
  const out = image.data;
  // Fractional cells can write overlapping bytes. Replay those in the original order.
  const aligned = Number.isInteger(cell);
  if (!aligned) out.fill(0);
  const previous = aligned ? field.lastProgress : undefined;
  let top = height;
  let bottom = 0;
  const [ar, ag, ab] = accent;
  for (let cy = 0; cy < rows; cy += 1) {
    for (let cx = 0; cx < cols; cx += 1) {
      const index = cy * cols + cx;
      if (!live[index]) continue;
      const threshold = order[index];
      const mode = cellMode(progress, threshold);
      // The accent can change mid-animation, even when the cell stays in the band.
      if (previous !== undefined && mode !== "accent" && mode === cellMode(previous, threshold)) continue;
      const src = mode === "ascii" ? ascii : photo;
      const x0 = cx * cell;
      const y0 = cy * cell;
      const x1 = Math.min(width, x0 + cell);
      const y1 = Math.min(height, y0 + cell);
      top = Math.min(top, y0);
      bottom = y1;
      for (let y = y0; y < y1; y += 1) {
        let p = (y * width + x0) * 4;
        for (let x = x0; x < x1; x += 1) {
          if (mode === "accent") {
            if (photo[p + 3] > 16 || ascii[p + 3] > 16) {
              out[p] = ar;
              out[p + 1] = ag;
              out[p + 2] = ab;
              out[p + 3] = 255;
            } else if (aligned) {
              out.fill(0, p, p + 4);
            }
          } else {
            out[p] = src[p];
            out[p + 1] = src[p + 1];
            out[p + 2] = src[p + 2];
            out[p + 3] = src[p + 3];
          }
          p += 4;
        }
      }
    }
  }
  field.lastProgress = progress;
  if (previous === undefined) ctx.putImageData(image, 0, 0);
  else if (top < bottom) ctx.putImageData(image, 0, 0, 0, top, width, bottom - top);
}

export default function PortraitDither() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLImageElement>(null);
  const asciiRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const photo = photoRef.current;
    const ascii = asciiRef.current;
    const canvas = canvasRef.current;
    const button = wrap?.closest("button");
    if (!wrap || !photo || !ascii || !canvas || !button) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let field: Field | null = null;
    let fieldKey = "";
    let progress = 0;
    let target = 0;
    let frame = 0;
    let alive = true;
    let accent: { raw: string; rgb: Accent } | undefined;

    const draw = (current: Field) => {
      const raw = getComputedStyle(button).getPropertyValue("--accent").trim();
      if (raw !== accent?.raw) accent = { raw, rgb: parseAccent(raw) };
      paint(ctx, current, progress, accent.rgb);
    };

    const settle = (value: number) => {
      progress = value;
      target = value;
      if (value >= 1) {
        button.classList.add("is-ascii");
        button.classList.remove("is-running");
      } else {
        button.classList.remove("is-ascii", "is-running");
      }
    };

    const go = (next: number) => {
      if (!field) return;
      if (next === target && (frame || Math.abs(progress - next) < 0.001)) return;
      target = next;
      cancelAnimationFrame(frame);
      const from = progress;
      if (Math.abs(next - from) < 0.001) {
        frame = 0;
        settle(next);
        return;
      }
      draw(field);
      button.classList.add("is-running");
      button.classList.remove("is-ascii");
      const duration = Math.max(90, (next > from ? ENTER_MS : EXIT_MS) * Math.abs(next - from));
      const started = performance.now();
      const tick = (now: number) => {
        if (!alive || !field) return;
        const t = Math.min(1, (now - started) / duration);
        const eased = 1 - (1 - t) ** 3;
        progress = from + (next - from) * eased;
        draw(field);
        if (t < 1) frame = requestAnimationFrame(tick);
        else {
          frame = 0;
          settle(next);
        }
      };
      frame = requestAnimationFrame(tick);
    };

    const sync = () => {
      if (!field || motion.matches) return;
      const hot = button.matches(":hover") || button.matches(":focus-visible");
      go(hot ? 1 : 0);
    };

    const rebuild = () => {
      if (motion.matches || !photo.complete || !ascii.complete || !photo.naturalWidth || !ascii.naturalWidth) return;
      const rect = wrap.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;
      // Image loads and the first ResizeObserver delivery can describe the same pair.
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const key = JSON.stringify([
        rect.width, rect.height, dpr,
        photo.currentSrc, photo.naturalWidth, photo.naturalHeight,
        ascii.currentSrc, ascii.naturalWidth, ascii.naturalHeight,
      ]);
      if (field && key === fieldKey) return;
      field = buildField(photo, ascii, rect.width, rect.height, dpr);
      fieldKey = key;
      canvas.width = field.width;
      canvas.height = field.height;
      button.classList.add("is-dither");
      if (button.matches(":hover") || button.matches(":focus-visible")) {
        cancelAnimationFrame(frame);
        frame = 0;
        target = 1;
        settle(1);
      } else if (!frame) {
        settle(progress > 0.5 ? 1 : 0);
      } else {
        draw(field);
      }
    };

    const onMotion = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      progress = 0;
      target = 0;
      field = null;
      button.classList.remove("is-dither", "is-running", "is-ascii");
      if (!motion.matches) rebuild();
    };

    const onRestore = () => {
      if (field?.image) ctx.putImageData(field.image, 0, 0);
    };
    canvas.addEventListener("contextrestored", onRestore);
    photo.addEventListener("load", rebuild);
    ascii.addEventListener("load", rebuild);
    button.addEventListener("pointerenter", sync);
    button.addEventListener("pointerleave", sync);
    button.addEventListener("focus", sync);
    button.addEventListener("blur", sync);
    motion.addEventListener("change", onMotion);
    const observer = new ResizeObserver(rebuild);
    observer.observe(wrap);
    rebuild();

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      canvas.removeEventListener("contextrestored", onRestore);
      photo.removeEventListener("load", rebuild);
      ascii.removeEventListener("load", rebuild);
      button.removeEventListener("pointerenter", sync);
      button.removeEventListener("pointerleave", sync);
      button.removeEventListener("focus", sync);
      button.removeEventListener("blur", sync);
      motion.removeEventListener("change", onMotion);
      observer.disconnect();
      button.classList.remove("is-dither", "is-running", "is-ascii");
    };
  }, []);

  return (
    <div className="portrait-wrapper" ref={wrapRef}>
      <Image
        ref={photoRef}
        src="/icons/me.png"
        sizes="(max-width: 540px) 88px, 136px"
        alt="Advay overlooking the mountains"
        width={136}
        height={181}
        priority
        className="portrait-photo"
      />
      <Image
        ref={asciiRef}
        src="/icons/me-asci.png"
        sizes="(max-width: 540px) 88px, 136px"
        alt=""
        width={136}
        height={169}
        loading="eager"
        className="portrait-ascii"
      />
      <canvas ref={canvasRef} className="portrait-dither" aria-hidden="true" />
    </div>
  );
}
