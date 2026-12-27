import { useState } from "react";
import { FiArrowUpRight } from "react-icons/fi";
import styles from "./RobotShowcase.module.css";

const clips = [
  { id: "basketball", label: "Basketball", caption: "A second chance, a bank shot, a dunk and a game-winning three.", speed: "½× replays", path: "/arena" },
  { id: "badminton", label: "Badminton", caption: "Watch the full rally, then follow the return from each side of the net.", speed: "½× replays", path: "/arena/badminton-return" },
  { id: "biped", label: "Biped", caption: "“Walk forward three steps while waving with your left hand, then give me a high five.”", speed: "1×" },
  { id: "quad", label: "Quadruped", caption: "“Walk a square with 10 cm sides, then bow.”", speed: "1.5×" },
  { id: "spot", label: "Spot", caption: "“Inspect the nearest marker, then offer your right paw.”", speed: "1.25×" },
  { id: "arms", label: "Twin arms", caption: "“Swap the red and blue cubes, then park both arms.”", speed: "2×" },
];

export default function RobotShowcase() {
  const [clip, setClip] = useState(clips[0]);
  const [play, setPlay] = useState(false);
  const media = `/projects/robot/${clip.id}`;

  return (
    <figure className={styles.showcase}>
      <div role="group" aria-label="Choose a recording" className={styles.picker}>
        {clips.map((item) => (
          <button
            type="button"
            key={item.id}
            aria-pressed={item === clip}
            onClick={() => {
              if (item === clip) return;
              setPlay(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
              setClip(item);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      <video
        key={clip.id}
        aria-label={`${clip.label} simulation, ${clip.speed}`}
        src={`${media}.mp4`}
        poster={`${media}.webp`}
        controls
        muted
        preload="none"
        playsInline
        autoPlay={play}
        width={960}
        height={540}
      />
      <figcaption>
        <span aria-live="polite">{clip.caption} <small>{clip.speed}</small></span>
        <a href={`https://robots.advay.ca${clip.path ?? "/?robot=" + clip.id}`}>
          try {clip.label} <FiArrowUpRight aria-hidden="true" />
        </a>
      </figcaption>
    </figure>
  );
}
