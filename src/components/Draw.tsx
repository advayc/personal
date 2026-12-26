import { useRef, type MouseEvent, type PointerEvent, type RefObject } from 'react';
import { brushPixel, floodFill } from '@/lib/floodFill';

export type Tool = 'brush' | 'fill' | 'eraser' | 'highlight' | 'text';

interface DrawProps {
  canvasRef: RefObject<HTMLCanvasElement>;
  width: number;
  height: number;
  backgroundColor: string;
  activeTool: Tool;
  activeColor: string;
  brushSize: number;
  pushHistory: (frame: ImageData) => void;
  onText: (position: { x: number; y: number }) => void;
}

export function snapshot(ctx: CanvasRenderingContext2D) {
  return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
}

function point(event: MouseEvent<HTMLCanvasElement>) {
  const canvas = event.currentTarget;
  const rect = canvas.getBoundingClientRect();
  return {
    x: Math.floor((event.clientX - rect.left) * canvas.width / rect.width),
    y: Math.floor((event.clientY - rect.top) * canvas.height / rect.height),
  };
}

export default function Draw({ canvasRef, width, height, backgroundColor, activeTool, activeColor, brushSize, pushHistory, onText }: DrawProps) {
  const stroke = useRef<number | null>(null);

  function start(event: PointerEvent<HTMLCanvasElement>) {
    if (activeTool === 'text' || event.button !== 0 || stroke.current !== null) return;
    const canvas = event.currentTarget;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = point(event);
    if (activeTool === 'fill') {
      const image = snapshot(ctx);
      const pixels = new Uint32Array(image.data.buffer);
      const color = brushPixel(activeColor);
      if (pixels[y * width + x] === color) return;
      pushHistory(new ImageData(image.data.slice(), width, height));
      floodFill(pixels, width, x, y, color);
      ctx.putImageData(image, 0, 0);
      return;
    }

    pushHistory(snapshot(ctx));
    canvas.setPointerCapture(event.pointerId);
    stroke.current = event.pointerId;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = activeTool === 'highlight' ? brushSize * 3 : brushSize;
    ctx.globalAlpha = activeTool === 'highlight' ? 0.3 : 1;
    ctx.globalCompositeOperation = activeTool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = ctx.fillStyle = activeColor;
    ctx.beginPath();
    ctx.arc(x, y, ctx.lineWidth / 2, 0, 2 * Math.PI);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function draw(event: PointerEvent<HTMLCanvasElement>) {
    if (stroke.current !== event.pointerId) return;
    const ctx = event.currentTarget.getContext('2d')!;
    const { x, y } = point(event);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function end(event: PointerEvent<HTMLCanvasElement>) {
    if (stroke.current !== event.pointerId) return;
    stroke.current = null;
    event.currentTarget.getContext('2d')!.restore();
  }

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="w-full h-auto touch-none cursor-crosshair rounded-md shadow-inner"
      style={{ background: backgroundColor }}
      onPointerDown={start}
      onPointerMove={draw}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onDoubleClick={e => { if (activeTool === 'text') onText(point(e)); }}
    />
  );
}
