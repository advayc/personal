import { useId } from "react";
import { backgrounds, type Background } from "@/lib/theme";

export default function ThemeSlider({
  value,
  onChange,
}: {
  value: Background;
  onChange: (value: Background) => void;
}) {
  const id = useId();
  const index = backgrounds.findIndex(({ name }) => name === value);
  const max = backgrounds.length - 1;
  return (
    <div className="theme-slider">
      <div className="theme-slider-label">
        <label htmlFor={id}>appearance</label>
        <span aria-hidden="true">{value}</span>
      </div>
      <div className="theme-slider-track">
        <span className="theme-slider-dots" aria-hidden="true">
          {backgrounds.map(({ name }) => (
            <i key={name} className={`theme-dot theme-dot-${name}`} />
          ))}
        </span>
        <span className="theme-slider-rail" aria-hidden="true">
          <span
            className="theme-slider-thumb"
            style={{ left: `${(index * 100) / max}%` }}
          />
        </span>
        <input
          id={id}
          aria-label="Background appearance"
          aria-valuetext={value}
          type="range"
          min={0}
          max={max}
          step={1}
          value={index}
          onChange={(event) => onChange(backgrounds[event.target.valueAsNumber].name)}
        />
      </div>
    </div>
  );
}
