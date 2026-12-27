type Frame = { x: number; y: number; image: ImageData };
type Stroke = {
  frame: Frame;
  padding: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
};

export function snapshot(ctx: CanvasRenderingContext2D) {
  return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
}

function copyRegion(full: ImageData, { image, x, y }: Frame, direction: 'crop' | 'expand') {
  const stride = image.width * 4;
  for (let row = 0; row < image.height; row++) {
    const offset = ((y + row) * full.width + x) * 4;
    const fullRow = full.data.subarray(offset, offset + stride);
    const patchRow = image.data.subarray(row * stride, (row + 1) * stride);
    if (direction === 'crop') patchRow.set(fullRow);
    else fullRow.set(patchRow);
  }
}

export class DrawHistory {
  private undo: Frame[] = [];
  private redo: Frame[] = [];
  private stroke: Stroke | null = null;

  push(image: ImageData) {
    const frame = { x: 0, y: 0, image };
    this.undo.push(frame);
    if (this.undo.length > 25) this.undo.shift();
    this.redo.length = 0;
    return frame;
  }

  startStroke(ctx: CanvasRenderingContext2D, x: number, y: number) {
    const frame = this.push(snapshot(ctx));
    // Include round caps and antialiasing, even for a single dot.
    const padding = Math.ceil(ctx.lineWidth / 2) + 2;
    this.stroke = { frame, padding, left: x, right: x, top: y, bottom: y };
  }

  extendStroke(x: number, y: number) {
    const stroke = this.stroke;
    if (!stroke) return;
    stroke.left = Math.min(stroke.left, x);
    stroke.right = Math.max(stroke.right, x);
    stroke.top = Math.min(stroke.top, y);
    stroke.bottom = Math.max(stroke.bottom, y);
  }

  endStroke() {
    const stroke = this.stroke;
    this.stroke = null;
    if (!stroke || this.undo.at(-1) !== stroke.frame) return;
    const { padding, left, right, top, bottom } = stroke;
    const { image } = stroke.frame;
    const x = Math.max(0, left - padding);
    const y = Math.max(0, top - padding);
    const width = Math.min(image.width, right + padding + 1) - x;
    const height = Math.min(image.height, bottom + padding + 1) - y;
    // Keep the original snapshot when copying would save little space.
    if (width <= 0 || height <= 0 || width * height > image.width * image.height * 0.8) return;
    const patch = { x, y, image: new ImageData(width, height) };
    copyRegion(image, patch, 'crop');
    this.undo[this.undo.length - 1] = patch;
  }

  restore(ctx: CanvasRenderingContext2D, redo: boolean) {
    const from = redo ? this.redo : this.undo;
    const to = redo ? this.undo : this.redo;
    const frame = from.pop();
    if (!frame) return;
    const { x, y, image } = frame;
    to.push({ x, y, image: ctx.getImageData(x, y, image.width, image.height) });
    ctx.putImageData(image, x, y);

    // The pointer can keep painting anywhere after a mid-stroke undo or redo.
    // Reuse the full frame we just restored to protect the next step too.
    const next = from.at(-1);
    if (this.stroke && next && (next.image.width < image.width || next.image.height < image.height)) {
      copyRegion(image, next, 'expand');
      from[from.length - 1] = { x: 0, y: 0, image };
    }
  }
}
