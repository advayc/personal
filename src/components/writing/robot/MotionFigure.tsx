import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { FiMaximize2, FiMinimize2, FiCrosshair, FiPause, FiPlay, FiRotateCcw } from "react-icons/fi";
import type { Overlays } from "./scene";
import { clips, type Clip } from "./clips";
import s from "./robot.module.css";

type Player = Awaited<ReturnType<typeof import("./scene").createReplay>>;

function Floor({ overlay, clip }: { overlay: Overlays; clip: Clip }) {
  const { grid, court, floor } = overlay;
  const { height } = clips[clip];
  return (
    <svg aria-hidden="true" viewBox={`0 0 660 ${height}`}>
      <defs>
        <radialGradient id={clip + "-grid"}>
          <stop offset="0.4" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id={clip + "-floor"}>
          <ellipse
            cx="330"
            cy={Math.min(height - 46, floor[1])}
            rx="365"
            ry="96"
            fill={`url(#${clip}-grid)`}
          />
        </mask>
      </defs>
      <g mask={`url(#${clip}-floor)`} fill="none">
        <path d={grid} stroke="var(--grid)" strokeWidth="1" />
        <path d={court} stroke="var(--stroke)" strokeWidth="1.6" />
      </g>
    </svg>
  );
}

function Linework({ overlay, clip }: { overlay: Overlays; clip: Clip }) {
  const { flight, contact, peak, rim, floor, trails, score, grip } = overlay;
  const { height, event } = clips[clip];
  const shot = clip === "shot";
  const [x, y] = flight[contact];
  const [px, py] = flight[peak];
  const [dx, dy, measure, mx, my] = {
    shot: [-46, -48, "4.06 m", px, py - 28],
    strike: [-62, -56, "15.07 m/s", 433, 285],
    "table-tennis": [53, -83, "7.25 m/s", 475, 148],
    volleyball: [65, -76, "15.66 m/s", 425, 224],
    penalties: [43, -72, "22.40 m/s", 150, 281],
    dodgeball: [53, -74, "15.1 m/s", 441, 147],
    baseball: [58, 68, `${overlay.exit?.toFixed(2)} m/s`, 496, 86],
  }[clip] as [number, number, string, number, number];
  const incoming = clip === "penalties" || clip === "dodgeball";
  return (
    <svg className={s.underlay} aria-hidden="true" viewBox={`0 0 660 ${height}`}>
      {shot && (
        <>
          <path d={`M${px} ${py} v-19`} stroke="var(--muted)" />
          <path
            d={`M${rim[0] - 47} ${rim[1]} h-22 m11 0 V${floor[1]} m-11 0 h22`}
            stroke="var(--stroke)"
            fill="none"
          />
          <text x={rim[0] - 72} y={(rim[1] + floor[1]) / 2 + 5} textAnchor="end">
            3.05 m
          </text>
          <circle cx={px} cy={py} r="4" fill="var(--orange)" />
        </>
      )}
      <path d={`M${x} ${y} l${dx} ${dy} h${Math.sign(dx) * 54}`} stroke="var(--muted)" fill="none" />
      <text x={x + dx + Math.sign(dx) * 27} y={y + dy - 10} textAnchor="middle">
        {event}
      </text>
      <text x={mx} y={my} textAnchor="middle">
        {measure}
      </text>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {trails.map((points, i) => (
          <polyline key={i} points={points.join(" ")} stroke="var(--blue)" strokeWidth="2.9" />
        ))}
        {!shot && (
          <polyline
            points={flight.slice(0, contact + 1).join(" ")}
            stroke={incoming ? "var(--orange)" : "var(--muted)"}
            strokeWidth="2.2"
            strokeDasharray="5 7"
          />
        )}
        {clip !== "dodgeball" && (
          <polyline
            points={flight.slice(contact, shot ? score + 1 : undefined).join(" ")}
            stroke="var(--orange)"
            strokeWidth="2.3"
            strokeDasharray="5 7"
          />
        )}
      </g>
      <circle cx={x} cy={y} r="4.4" fill="var(--orange)" />
      {clip === "table-tennis" &&
        [24, 59].map((i) => (
          <ellipse
            key={i}
            cx={flight[i][0]}
            cy={flight[i][1] + 2}
            rx="8"
            ry="3.7"
            strokeWidth="1.9"
            stroke="#fff"
            fill="none"
          />
        ))}
      {grip && (
        <g>
          <path d={`M${x + 9} ${y + 12} L316 273 H353`} fill="none" stroke="var(--stroke)" />
          <g transform="translate(433 273)">
            <circle r="80" fill="var(--paper)" stroke="var(--stroke)" strokeWidth="1.5" />
            <path d="M76 0H37" stroke="var(--orange)" strokeDasharray="4 6" strokeWidth="2" />
            <circle cx={grip[2].at(-1)![0]} r="17.78" fill="var(--orange)" />
            {grip.slice(0, 2).map((path, i) => {
              const [a, b] = path[path.length - 1];
              return (
                <g key={i} stroke="var(--blue)" fill="none" strokeLinecap="round">
                  <polyline points={path.join(" ")} strokeWidth="2.7" />
                  <circle cx={path[0][0]} cy={path[0][1]} r="4" fill="var(--paper)" strokeWidth="2" />
                  <path d={`M${a - 9} ${b} h18`} strokeWidth="8" />
                </g>
              );
            })}
          </g>
          <text x="530" y="268">
            Palms at
          </text>
          <text x="530" y="292">
            contact
          </text>
        </g>
      )}
    </svg>
  );
}

function render(
  player: Player,
  value: number,
  meter: HTMLInputElement | null,
  trace: SVGPolylineElement | null,
) {
  // An animation frame can run between DOM removal and passive effect cleanup.
  if (!meter || !trace) return;
  const frame = player.draw(value);
  meter.value = String(value);
  meter.style.setProperty("--progress", value * 100 + "%");
  const { flight, start, stop } = player.overlay;
  const index = Math.floor(frame);
  const points = flight.slice(start, Math.min(stop, index) + 1);
  if (frame >= start && index < stop) {
    const [x, y] = flight[index];
    const [nx, ny] = flight[index + 1];
    points.push([x + (nx - x) * (frame - index), y + (ny - y) * (frame - index)]);
  }
  trace.setAttribute("points", points.join(" "));
}

export default function MotionFigure({ clip }: { clip: Clip }) {
  const { title, sport, height, description, event, figure } = clips[clip];
  const fullMotion = clip === "shot" || clip === "strike";
  const canvas = useRef<HTMLCanvasElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(false);
  const progress = useRef<HTMLInputElement>(null);
  const trace = useRef<SVGPolylineElement>(null);
  const position = useRef(-1);
  const [player, setPlayer] = useState<Player>();
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(fullMotion ? 0.25 : 0.125);
  const [visible, setVisible] = useState(false);
  const [requested, setRequested] = useState(false);

  useEffect(() => {
    if (failed) return;
    const view = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    const near = new IntersectionObserver(([entry]) => setRequested(entry.isIntersecting), {
      rootMargin: "480px 0px",
    });
    view.observe(canvas.current!);
    near.observe(canvas.current!);
    return () => {
      view.disconnect();
      near.disconnect();
    };
  }, [failed, expanded]);

  useEffect(() => {
    if (!requested) return;
    const controller = new AbortController();
    let instance: Player | undefined;
    const el = canvas.current!;
    import("./scene")
      .then(({ createReplay }) => createReplay(el, clip, controller.signal))
      .then((p) => {
        if (controller.signal.aborted) {
          p.dispose();
          return;
        }
        instance = p;
        if (position.current < 0) {
          const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          position.current = !reduce && (fullMotion || clip === "baseball") ? 0 : p.contact;
          setPlaying(!reduce);
        }
        setPlayer(p);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          console.error("Replay could not start", err);
          setFailed(true);
        }
      });
    return () => {
      controller.abort();
      instance?.dispose();
      setPlayer(undefined);
    };
  }, [clip, fullMotion, requested, expanded]);

  useEffect(() => {
    if (!player || !requested) return;
    const resize = new ResizeObserver(() => {
      if (!canvas.current) return;
      player.resize();
      render(player, position.current, progress.current, trace.current);
    });
    resize.observe(canvas.current!);
    return () => resize.disconnect();
  }, [player, requested]);

  useEffect(() => {
    if (!playing || !player || !visible || !requested) return;
    let prev = performance.now();
    let id = 0;
    const step = (now: number) => {
      if (!canvas.current) return;
      const elapsed = now - prev;
      if (elapsed >= 1000 / 60 - 1) {
        prev = now;
        const next = position.current + (Math.min(elapsed, 80) * speed) / (1000 * player.duration);
        position.current = next > 1 ? 0 : next;
        render(player, position.current, progress.current, trace.current);
      }
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [playing, player, visible, speed, requested]);

  function seek(value: number, play = false) {
    if (!player) return;
    setPlaying(play);
    position.current = value;
    render(player, value, progress.current, trace.current);
  }

  if (failed) {
    return (
      <figure className={s.other}>
        <Image
          src={`/projects/robot/${sport}.webp`}
          alt={`G1 robots playing ${sport}`}
          width={720}
          height={405}
          unoptimized
        />
        <figcaption>
          Fig. {figure} · {title}. Still from the simulator. The 3D replay needs WebGL 2.
        </figcaption>
      </figure>
    );
  }

  const rates = [0.125, 0.25, 0.5, 1];
  const inspect = "Pause at " + event.toLowerCase();
  const content = (
    <figure className={s.motion}>
      <div
        className={s.stage}
        style={{
          aspectRatio: `660 / ${height}`,
          maxWidth: expanded ? `calc((100dvh - 84px) * ${660 / height})` : undefined,
        }}
        role="img"
        aria-label={description}
      >
        {player && <Floor overlay={player.overlay} clip={clip} />}
        <canvas ref={canvas} className={clip === "table-tennis" ? undefined : s.above} />
        {player && (
          <>
            <Linework overlay={player.overlay} clip={clip} />
            <svg viewBox={`0 0 660 ${height}`} aria-hidden="true">
              <polyline
                ref={trace}
                fill="none"
                stroke="var(--orange)"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
            </svg>
          </>
        )}
        {!player && <span className={s.wait}>Loading replay…</span>}
      </div>
      <figcaption className={s.controls}>
        <span className={s.caption}>
          <i>Fig. {figure}</i> {title}
        </span>
        <button
          disabled={!player}
          type="button"
          aria-label={(playing ? "Pause " : "Play ") + title}
          onClick={() => setPlaying(!playing)}
        >
          {playing ? <FiPause fill="currentColor" /> : <FiPlay fill="currentColor" />}
        </button>
        <input
          disabled={!player}
          ref={progress}
          type="range"
          min={0}
          max={1}
          step="0.001"
          defaultValue={0}
          aria-label={title + " replay"}
          onChange={(e) => seek(e.currentTarget.valueAsNumber)}
        />
        <button
          disabled={!player}
          type="button"
          title={inspect}
          aria-label={inspect}
          onClick={() => seek(player!.contact)}
        >
          <FiCrosshair />
        </button>
        <button
          disabled={!player}
          type="button"
          title="Replay"
          aria-label={"Restart " + title}
          onClick={() => seek(0, true)}
        >
          <FiRotateCcw />
        </button>
        <button
          disabled={!player}
          type="button"
          className={s.speed}
          aria-label={`Playback speed ${speed}×, click to change`}
          onClick={() => setSpeed(rates[(rates.indexOf(speed) + 1) % rates.length])}
        >
          {["⅛", "¼", "½", "1"][rates.indexOf(speed)]}×
        </button>
        <button
          type="button"
          title={expanded ? "Close" : "Enlarge"}
          aria-label={(expanded ? "Close enlarged " : "Enlarge ") + title}
          disabled={!player && !expanded}
          onClick={() => {
            if (expanded) dialog.current?.close();
            else {
              dialog.current?.showModal();
              setExpanded(true);
            }
          }}
        >
          {expanded ? <FiMinimize2 /> : <FiMaximize2 />}
        </button>
      </figcaption>
    </figure>
  );
  return (
    <>
      {expanded ? (
        <figure aria-hidden="true">
          <div style={{ aspectRatio: `660 / ${height}` }} />
          <div className={s.placeholder} />
        </figure>
      ) : (
        content
      )}
      <dialog
        ref={dialog}
        className={s.dialog}
        aria-label={title}
        onClose={() => setExpanded(false)}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        {expanded && content}
      </dialog>
    </>
  );
}
