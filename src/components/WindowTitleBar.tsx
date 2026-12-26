import type { PointerEventHandler, ReactNode } from 'react';
import styles from './WindowTitleBar.module.css';

export interface ArchiveWindowProps {
  active: boolean;
  onActivate?: () => void;
  onClose: () => void;
}

interface WindowTitleBarProps {
  onClose: () => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onPointerDown: PointerEventHandler<HTMLDivElement>;
  compact?: boolean;
  children: ReactNode;
}

export default function WindowTitleBar({
  onClose, onMinimize, onToggleMaximize, onPointerDown, compact, children,
}: WindowTitleBarProps) {
  return (
    <div className={styles.bar} onPointerDown={onPointerDown}>
      <div className="flex items-center gap-[6px]" onPointerDown={e => e.stopPropagation()}>
        <button type="button" aria-label="Close" className={styles.close} onClick={onClose} />
        {!compact && (
          <>
            <button type="button" aria-label="Minimize" title="Minimize to window" className={styles.minimize} onClick={onMinimize} />
            <button type="button" aria-label="Maximize" title="Maximize" className={styles.maximize} onClick={onToggleMaximize} />
          </>
        )}
      </div>
      <div className="text-[13px] font-medium text-[#333] flex-1 min-w-0 text-center truncate">{children}</div>
      <div className="w-16 shrink-0" />
    </div>
  );
}
