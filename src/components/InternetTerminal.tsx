import type { ArchiveWindowProps } from './WindowTitleBar';
import { Internet } from './Internet';
import { motion, useDragControls } from 'framer-motion';
import { useState } from 'react';

export default function InternetTerminal({ active, onClose, onActivate }: ArchiveWindowProps) {
  const dragControls = useDragControls();
  const [isMaximized, setIsMaximized] = useState(false);

  return (
    <motion.div
      className="terminal-container fixed z-50 font-mono text-sm border border-gray-800/50 bg-[#151515]/90 overflow-hidden rounded-lg"
      onPointerDownCapture={onActivate}
      onFocusCapture={onActivate}
      style={{
        zIndex: active ? 51 : 50,
        width: isMaximized ? 'calc(100vw - 24px)' : 'min(820px, calc(100vw - 24px))',
        height: isMaximized ? 'calc(100vh - 24px)' : 'min(600px, calc(100vh - 24px))',
        top: 48,
        left: 'max(12px, min(64px, calc(100vw - 844px)))',
        touchAction: 'none',
      }}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      drag
      dragControls={dragControls}
      dragListener={false}
      dragMomentum={false}
      dragElastic={0}
      dragConstraints={{
        left: 0,
        top: 0,
        right: Math.max(0, window.innerWidth - (isMaximized ? 862 : 820)),
        bottom: Math.max(0, window.innerHeight - (isMaximized ? 700 : 600)),
      }}
    >
      <div className="w-full h-full bg-transparent">
        <Internet
          focused={active}
          onClose={onClose}
          onMinimize={() => setIsMaximized(false)}
          onToggleMaximize={() => setIsMaximized(!isMaximized)}
          onPointerDown={(e) => dragControls.start(e)}
        />
      </div>
    </motion.div>
  );
}
