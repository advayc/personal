import { useEffect, useRef } from 'react';

export default function SelectionBox() {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const overlay = box.current!;
    const terminals = document.getElementsByClassName('terminal-container');
    let drag: AbortController | undefined;

    function stop() {
      drag?.abort();
      overlay.hidden = true;
    }

    function start(event: MouseEvent) {
      if (event.button !== 0 || terminals.length) return;
      if (event.target instanceof Element && event.target.closest('a, button, input, textarea, select, dialog')) return;
      stop();
      drag = new AbortController();
      const { signal } = drag;
      const { clientX: x, clientY: y } = event;
      window.addEventListener('mousemove', ({ clientX, clientY }) => {
        overlay.style.left = Math.min(x, clientX) + 'px';
        overlay.style.top = Math.min(y, clientY) + 'px';
        overlay.style.width = Math.abs(x - clientX) + 'px';
        overlay.style.height = Math.abs(y - clientY) + 'px';
        overlay.hidden = false;
      }, { signal });
      window.addEventListener('mouseup', stop, { signal });
      window.addEventListener('blur', stop, { signal });
      window.addEventListener('keydown', e => { if (e.key === 'Escape') stop(); }, { signal });
    }

    window.addEventListener('mousedown', start);
    return () => {
      window.removeEventListener('mousedown', start);
      stop();
    };
  }, []);

  return <div ref={box} className="selection-box" hidden aria-hidden />;
}
