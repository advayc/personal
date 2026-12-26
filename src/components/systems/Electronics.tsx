import { useEffect, useRef, useState } from "react";
import { chipArt } from "./geometry";

const chip = { __html: chipArt() };

export function Microcontroller() {
  const [value, setValue] = useState(1);
  const boardRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    boardRef.current?.querySelectorAll("[data-output-pin] > g").forEach((pin, bit) => {
      pin.toggleAttribute("data-lit", Boolean(value & (1 << bit)));
    });
  }, [value]);
  return (
    <div className="system-instrument">
      <svg
        viewBox="0 0 600 380"
        role="img"
        aria-label={`ATmega128 board with 64 pins and PORTB output ${value}`}
        className="iso-svg"
        ref={boardRef}
        dangerouslySetInnerHTML={chip}
      />
      <div className="instrument-controls">
        <button onClick={() => setValue((v) => (v + 1) % 256)}>clock +1</button>
        <div className="bit-switches">
          {Array.from({ length: 8 }, (_, i) => 7 - i).map((i) => (
            <button
              key={i}
              aria-label={`Toggle bit ${i}`}
              aria-pressed={Boolean(value & (1 << i))}
              onClick={() => setValue((v) => v ^ (1 << i))}
            >
              {(value >> i) & 1}
            </button>
          ))}
        </div>
        <button onClick={() => setValue(0)}>reset</button>
      </div>
      <output>PORTB {value} · 8-bit AVR · 128 KB flash</output>
    </div>
  );
}
