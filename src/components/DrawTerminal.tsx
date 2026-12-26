import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, useDragControls } from 'framer-motion';
import Draw, { snapshot, type Tool } from './Draw';
import WindowTitleBar, { type ArchiveWindowProps } from './WindowTitleBar';

const COLOR_PALETTE = ['#ffffff', '#000000', '#ff4757', '#ffa502', '#ffdd59', '#2ed573', '#1e90ff', '#3742fa', '#a55eea', '#ff6b81', '#70a1ff', '#2f3542'];
const BG_PRESETS = ['#111111', '#151515', '#1e1e1e', '#222831', '#2d3436', '#000000', '#fafafa'];

const TOOLS: Record<'draw' | 'whiteboard', Tool[]> = {
  draw: ['brush', 'fill', 'eraser'],
  whiteboard: ['brush', 'highlight', 'text', 'eraser'],
};

function accentColor() {
  return getComputedStyle(document.documentElement).getPropertyValue('--accent-color').trim() || '#ffffff';
}

export default function DrawTerminal({ active, onClose, onActivate }: ArchiveWindowProps) {
  const [isMaximized, setIsMaximized] = useState(false);
  const [activeTool, setActiveTool] = useState<Tool>('brush');
  const [mode, setMode] = useState<'draw' | 'whiteboard'>('draw');
  const [activeColor, setActiveColor] = useState(accentColor);
  const [backgroundColor, setBackgroundColor] = useState('#151515');
  const [brushSize, setBrushSize] = useState(2);
  const [textEntries, setTextEntries] = useState<Array<{ x: number; y: number; id: string }>>([]);
  const undoStack = useRef<ImageData[]>([]);
  const redoStack = useRef<ImageData[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragControls = useDragControls();
  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  const isMobile = viewport.width < 700;
  const width = isMobile ? Math.floor(viewport.width * 0.72) : isMaximized ? 900 : 760;
  const left = isMobile ? (viewport.width - width - 40) / 2 : Math.max(0, Math.min(96, viewport.width - width - 40));
  const top = isMobile ? Math.max(24, viewport.height * 0.32) : 40;
  // Resizing the canvas element itself would erase the bitmap and invalidate undo frames.
  const [bitmap] = useState(() => ({
    width: isMobile ? width : 760,
    height: isMobile ? Math.floor(Math.min(viewport.height * 0.22, 240)) : 360,
  }));

  useEffect(() => {
    const resize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  function pushHistory(frame: ImageData) {
    undoStack.current.push(frame);
    if (undoStack.current.length > 25) undoStack.current.shift();
    redoStack.current.length = 0;
  }

  const restore = useCallback((redo: boolean) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const frame = (redo ? redoStack : undoStack).current.pop();
    if (!frame) return;
    (redo ? undoStack : redoStack).current.push(snapshot(ctx));
    ctx.putImageData(frame, 0, 0);
  }, []);

  function clearCanvas() {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    pushHistory(snapshot(ctx));
    ctx.clearRect(0, 0, bitmap.width, bitmap.height);
  }

  function saveImage() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `drawing-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  function cycleBackground() {
    setBackgroundColor(prev => BG_PRESETS[(BG_PRESETS.indexOf(prev) + 1) % BG_PRESETS.length]);
  }

  const toggleMode = useCallback(() => {
    const next = mode === 'draw' ? 'whiteboard' : 'draw';
    setMode(next);
    setBackgroundColor(next === 'whiteboard' ? '#ffffff' : '#151515');
    setActiveColor(next === 'whiteboard' ? '#111111' : accentColor());
    setActiveTool(tool => TOOLS[next].includes(tool) ? tool : 'brush');
  }, [mode]);

  useEffect(() => {
    if (!active) return;
    const handleKeys = (event: KeyboardEvent) => {
      if (event.defaultPrevented || (event.target instanceof Element && event.target.closest('input, textarea, select, dialog'))) return;
      const key = event.key.toLowerCase();
      if (key === 'escape') return onClose();
      if ((event.metaKey || event.ctrlKey) && key === 'z') restore(event.shiftKey);
      else if (event.shiftKey && key === 's') saveImage();
      else if (event.shiftKey && key === 'b') cycleBackground();
      else if (event.shiftKey && key === 'f' && mode === 'draw') setActiveTool('fill');
      else if (event.shiftKey && key === 'e') setActiveTool('eraser');
      else if (event.shiftKey && key === 'w') toggleMode();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', handleKeys);
    return () => window.removeEventListener('keydown', handleKeys);
  }, [active, mode, onClose, restore, toggleMode]);

  return (
    <motion.div
      className="terminal-container transition-all duration-300 ease-out fixed z-50 font-mono text-sm border border-gray-800/50 bg-[#151515]/95 rounded-lg shadow-lg shadow-black/40"
      onPointerDownCapture={onActivate}
      onFocusCapture={onActivate}
      style={{ zIndex: active ? 51 : 50, width: width + 40, maxWidth: '100vw', top, left, touchAction: 'none' }}
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      data-draw-instance
      drag
      dragControls={dragControls}
      dragListener={false}
      dragMomentum={false}
      dragElastic={0}
      dragConstraints={{
        left: -left, top: -top,
        right: Math.max(0, viewport.width - width - 40 - left),
        bottom: Math.max(0, viewport.height - top - 140 - width * bitmap.height / bitmap.width),
      }}
    >
      <WindowTitleBar
        onClose={onClose}
        onMinimize={() => setIsMaximized(false)}
        onToggleMaximize={() => setIsMaximized(m => !m)}
        onPointerDown={e => dragControls.start(e)}
        compact={isMobile}
      >
        advaychandorkar@personalsite: ~/personal/{mode} mode
      </WindowTitleBar>
      <div className="flex flex-col bg-[#0e0e0e]">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-white/5 bg-[#141414] select-none">
          <button onClick={toggleMode} className={`px-2 py-1 rounded text-xs font-semibold transition ${mode==='whiteboard'? 'bg-white text-black':'bg-[var(--accent-color)] text-black'}`} title="Shift+W toggle mode">{mode==='whiteboard'?'Whiteboard':'Draw'}</button>
          <div className="flex items-center gap-1">
            {TOOLS[mode].map(tool => (
              <button
                key={tool}
                onClick={() => setActiveTool(tool)}
                className={`px-2 py-1 rounded text-xs font-semibold transition ${activeTool===tool? 'bg-[var(--accent-color)] text-black':'bg-zinc-800/80 text-[rgba(var(--text-rgb),0.8)] hover:bg-zinc-700'}`}
              >{tool}</button>
            ))}
          </div>
          <div className="flex items-center gap-1 ml-2">
            {COLOR_PALETTE.map(c => (
              <button key={c} aria-label={`Brush color ${c}`} onClick={() => setActiveColor(c)}
                style={{ background: c }}
                className={`w-5 h-5 rounded border ${activeColor===c? 'border-white shadow':'border-black/40'}`}
              />
            ))}
            <label className="w-6 h-6 rounded overflow-hidden border border-white/20 flex items-center justify-center bg-zinc-800 cursor-pointer" title="Custom color">
              <input
                type="color"
                aria-label="Custom brush color"
                value={activeColor}
                onChange={e => setActiveColor(e.target.value)}
                className="opacity-0 absolute w-0 h-0"
              />
              <span className="w-4 h-4 rounded" style={{ background: activeColor }} />
            </label>
          </div>
          <div className="flex items-center ml-4 gap-2">
            <label className="text-xs text-[rgba(var(--text-rgb),0.6)]">size</label>
            <input
              type="range"
              min={1}
              max={48}
              value={brushSize}
              onChange={e => setBrushSize(Number(e.target.value))}
              className="cursor-pointer"
              aria-label="Brush size"
              title="Brush size"
            />
            <span className="text-xs text-[rgba(var(--text-rgb),0.7)] w-6">{brushSize}</span>
          </div>
          {mode==='draw' && (
            <div className="flex items-center ml-4 gap-2">
              <label className="text-xs text-[rgba(var(--text-rgb),0.6)]">bg</label>
              <select
                value={backgroundColor}
                onChange={e => setBackgroundColor(e.target.value)}
                className="bg-zinc-800 text-[rgba(var(--text-rgb))] text-xs rounded px-1 py-1"
                aria-label="Background color"
                title="Background color"
              >
                {BG_PRESETS.map(bg => <option key={bg} value={bg}>{bg}</option>)}
              </select>
              <button onClick={cycleBackground} className="text-[10px] px-2 py-1 rounded bg-zinc-700 hover:bg-zinc-600 text-[rgba(var(--text-rgb),0.8)]">cycle</button>
              <label className="w-6 h-6 rounded overflow-hidden border border-white/20 flex items-center justify-center bg-zinc-800 cursor-pointer" title="Custom background color">
                <input
                  type="color"
                  aria-label="Custom background color"
                  value={backgroundColor}
                  onChange={e => setBackgroundColor(e.target.value)}
                  className="opacity-0 absolute w-0 h-0"
                />
                <span className="w-4 h-4 rounded" style={{ background: backgroundColor }} />
              </label>
            </div>
          )}
          <div className="flex items-center ml-auto gap-2">
            <button onClick={() => restore(false)} className="px-2 py-1 text-xs rounded bg-zinc-800 hover:bg-zinc-700">undo</button>
            <button onClick={() => restore(true)} className="px-2 py-1 text-xs rounded bg-zinc-800 hover:bg-zinc-700">redo</button>
            <button onClick={clearCanvas} className="px-2 py-1 text-xs rounded bg-zinc-800 hover:bg-zinc-700">clear</button>
            <button onClick={saveImage} className="px-3 py-1 text-xs rounded bg-[var(--accent-color)] text-black font-semibold shadow hover:brightness-110">save</button>
          </div>
        </div>
        <div className="p-3 md:p-5 select-none">
          <div className="relative">
            <Draw
              {...bitmap}
              canvasRef={canvasRef}
              backgroundColor={backgroundColor}
              activeTool={activeTool}
              activeColor={activeColor}
              brushSize={brushSize}
              pushHistory={pushHistory}
              onText={point => {
                const entry = { ...point, id: crypto.randomUUID() };
                setTextEntries(prev => [...prev, entry]);
              }}
            />
            {textEntries.map(({ id, x, y }) => (
              <input
                key={id}
                autoFocus
                aria-label="Drawing text entry"
                title="Type text and press Enter to place"
                onKeyDown={event => {
                  if (event.key !== 'Enter' && event.key !== 'Escape') return;
                  event.preventDefault();
                  event.stopPropagation();
                  const value = event.currentTarget.value;
                  const ctx = canvasRef.current?.getContext('2d');
                  if (event.key === 'Enter' && ctx && value.trim()) {
                    pushHistory(snapshot(ctx));
                    ctx.save();
                    ctx.font = `${Math.max(12, brushSize * 4)}px monospace`;
                    ctx.fillStyle = activeColor;
                    ctx.textBaseline = 'top';
                    ctx.fillText(value, x, y);
                    ctx.restore();
                  }
                  setTextEntries(prev => prev.filter(entry => entry.id !== id));
                }}
                className="absolute min-w-10 bg-black/60 font-mono border border-white/20 px-1 py-0.5 outline-none rounded"
                style={{
                  left: `${x / bitmap.width * 100}%`,
                  top: `${y / bitmap.height * 100}%`,
                  color: activeColor,
                  fontSize: Math.max(12, brushSize * 4),
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
