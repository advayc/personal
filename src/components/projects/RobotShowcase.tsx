import { useState } from "react";
import { FiArrowUpRight } from "react-icons/fi";
import styles from "./RobotShowcase.module.css";

const clips = [
  { id: "demo", label: "Demo", caption: "From the first attempts to a full rally and 3-on-3.", speed: "40 s", path: "/arena" },
  { id: "basketball", label: "Basketball", caption: "Two passes set up a three. Then watch a rebound, a bank layup and a dunk.", speed: "½× replays", path: "/arena" },
  { id: "badminton", label: "Badminton", caption: "A low backhand serve, ten shots and two jump smashes.", speed: "¼× and ½× replays", path: "/arena/badminton-return" },
  { id: "biped", label: "Biped", caption: "“Walk forward three steps while waving with your left hand, then give me a high five.”", speed: "1×" },
  { id: "quad", label: "Quadruped", caption: "“Walk a square with 10 cm sides, then bow.”", speed: "1.25×" },
  { id: "spot", label: "Spot", caption: "“Inspect the nearest marker, then offer your right paw.”", speed: "1×" },
  { id: "arms", label: "Twin arms", caption: "“Swap the red and blue cubes, then park both arms.”", speed: "1.5×" },
];

export default function RobotShowcase() {
  const [clip, setClip] = useState(clips[0]);
  const [play, setPlay] = useState(false);
  const media = `/projects/robot/${clip.id}`;

  return (
    <figure id="demo" className={styles.showcase}>
      <video
        key={clip.id}
        aria-label={`${clip.label} simulation, ${clip.speed}`}
        src={`${media}.mp4`}
        poster={`${media}.webp`}
        controls
        muted={clip.id !== "demo"}
        preload="none"
        playsInline
        autoPlay={play}
        width={1920}
        height={1080}
      />
      <figcaption>
        <span aria-live="polite">{clip.caption} <small>{clip.speed}</small></span>
        <a href={`https://robots.advay.ca${clip.path ?? "/?robot=" + clip.id}`}>
          {clip.id === "demo" ? "open arena" : `try ${clip.label}`} <FiArrowUpRight aria-hidden="true" />
        </a>
      </figcaption>
      <div role="group" aria-label="Choose a recording" className={styles.picker}>
        {clips.map((item) => (
          <button
            type="button"
            key={item.id}
            aria-pressed={item === clip}
            onClick={() => {
              if (item === clip) return;
              setPlay(item.id !== "demo" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
              setClip(item);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
    </figure>
  );
}
