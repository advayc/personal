import Link from "next/link";
import { useRef, useState } from "react";
import { FiArrowRight, FiArrowUpRight } from "react-icons/fi";
import styles from "./RobotShowcase.module.css";

type Recording = {
  id: string;
  label: string;
  duration: string;
  caption: string;
  arena?: string;
  chapter?: string;
};

const sports: Recording[] = [
  {
    id: "basketball",
    label: "Basketball",
    duration: "0:25",
    caption: "Two passes set up a three. Watch the blocked layup, the bank shot and a putback dunk.",
    arena: "/arena",
    chapter: "1-basketball",
  },
  {
    id: "badminton",
    label: "Badminton",
    duration: "0:23",
    caption: "A ten-shot rally from a low backhand serve to a winning drop. Slow motion shows the jump smash and the block.",
    arena: "/arena/badminton-return",
    chapter: "2-badminton",
  },
  {
    id: "table-tennis",
    label: "Table tennis",
    duration: "0:11",
    caption: "A 17-stroke rally with a slow-motion look at the forehand drive.",
    arena: "/arena/table-tennis",
    chapter: "3-table-tennis",
  },
  {
    id: "volleyball",
    label: "Volleyball",
    duration: "0:14",
    caption: "Three attacks after the jump serve. Blue closes the point with a block.",
    arena: "/arena/volleyball",
    chapter: "4-volleyball",
  },
  {
    id: "penalties",
    label: "Penalties",
    duration: "0:08",
    caption: "The keeper parries the first kick. The second shot finds the bottom corner.",
    arena: "/arena/penalties",
    chapter: "5-penalties",
  },
  {
    id: "dodgeball",
    label: "Dodgeball",
    duration: "0:12",
    caption: "Coral dodges an overhand throw. Blue catches the return and sends a low shot under the guard.",
    arena: "/arena/dodgeball",
    chapter: "6-dodgeball",
  },
  {
    id: "baseball",
    label: "Baseball",
    duration: "0:11",
    caption: "Watch the pitcher throw two fastballs and a changeup. The first hit leaves the bat at 92 mph.",
    arena: "/arena/baseball",
    chapter: "7-baseball",
  },
];

const robots: Recording[] = [
  {
    id: "biped",
    label: "Biped",
    duration: "0:07",
    caption: "“Walk forward three steps while waving with your left hand, then give me a high five.”",
  },
  {
    id: "quad",
    label: "Quadruped",
    duration: "0:13",
    caption: "“Walk a square with 10 cm sides, then bow.”",
  },
  {
    id: "spot",
    label: "Spot",
    duration: "0:13",
    caption: "“Inspect the nearest marker, then offer your right paw.”",
  },
  {
    id: "arms",
    label: "Twin arms",
    duration: "0:17",
    caption: "“Swap the red and blue cubes, then park both arms.”",
  },
];

const overview: Recording = {
  id: "tour",
  label: "Full demo",
  duration: "0:46",
  caption: "All seven sports, followed by one instruction for each of the four workbench robots.",
  arena: "/arena",
};
const training: Recording = {
  id: "demo",
  label: "Training film",
  duration: "0:40",
  caption: "From the first attempts to a full rally and 3-on-3.",
  arena: "/arena",
};
const recordings = [...sports, ...robots, overview, training];

export default function RobotShowcase() {
  const video = useRef<HTMLVideoElement>(null);
  const [clip, setClip] = useState(sports[0]);
  const [play, setPlay] = useState(false);
  const media = `/projects/robot/${clip.id}`;
  const chapter = clip.chapter ?? "8-following-instructions";
  const isFilm = clip === overview || clip === training;
  function select(next: Recording) {
    if (next === clip) {
      const current = video.current;
      if (current?.paused) void current.play().catch(() => {});
      else current?.pause();
      return;
    }
    setPlay(next !== training && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    setClip(next);
  }

  return (
    <div id="demo" className={styles.showcase}>
      <div role="group" aria-label="Choose a recording" className={styles.picker}>
        {recordings.map((item) => (
          <button
            key={item.id}
            data-group-start={item === robots[0] || item === overview || undefined}
            type="button"
            aria-pressed={item === clip}
            onClick={() => select(item)}
          >
            {item.label}
            <span>{item.duration}</span>
          </button>
        ))}
      </div>
      <label className={styles.mobilePicker}>
        Recording
        <select
          value={clip.id}
          onChange={(e) => select(recordings.find((item) => item.id === e.target.value)!)}
        >
          {recordings.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label} · {item.duration}
            </option>
          ))}
        </select>
      </label>
      <figure>
        <video
          ref={video}
          key={clip.id}
          aria-label={clip.label + " simulation"}
          src={media + ".mp4"}
          poster={media + ".webp"}
          controls
          muted={clip !== training}
          preload="none"
          playsInline
          autoPlay={play}
          width={1920}
          height={1080}
        />
        <figcaption aria-live="polite">
          <p>{clip.caption}</p>
          <div>
            <Link href={isFilm ? "/writing/robot" : "/writing/robot#" + chapter}>
              {clip.chapter
                ? "motion breakdown"
                : isFilm
                  ? "read the article"
                  : "how it works"}{" "}
              <FiArrowRight aria-hidden />
            </Link>
            <a href={`https://robots.advay.ca${clip.arena ?? "/?robot=" + clip.id}`}>
              {isFilm ? "open arena" : "try " + clip.label} <FiArrowUpRight aria-hidden />
            </a>
          </div>
        </figcaption>
      </figure>
    </div>
  );
}
