import Image from "next/image";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { FiArrowLeft, FiArrowRight, FiPause, FiPlay, FiWifi } from "react-icons/fi";
import { useVisibleInstrument } from "@/components/systems/useLive";
import styles from "./PhoneShowcase.module.css";

export type PhoneScreen = {
  title: string;
  detail: string;
  src: string;
  tap?: { label: string; left: number; top: number; width: number; height: number };
};

export type PhoneFlow = { title: string; screens: readonly PhoneScreen[] };

const STEP_MS = 900;
const PRELOAD_RADIUS = 1;

export default function PhoneShowcase({
  flows, width, height, source, browserCapture = false, children,
}: {
  flows: readonly PhoneFlow[];
  width: number;
  height: number;
  source: string;
  browserCapture?: boolean;
  children: ReactNode;
}) {
  const display = useId();
  const back = useRef<HTMLButtonElement>(null);
  const hotspot = useRef<HTMLButtonElement>(null);
  // On narrow screens the step copy and controls can be visible without the phone.
  const { ref: stageRef, visible: inView } = useVisibleInstrument();
  const [flowIndex, setFlowIndex] = useState(0);
  const [screenIndex, setScreenIndex] = useState(0);
  const [manualBrowse, setManualBrowse] = useState(false);
  const [replay, setReplay] = useState<"hover" | "manual" | null>(null);
  const flow = flows[flowIndex];
  const screen = flow.screens[screenIndex];
  const next = flow.screens[screenIndex + 1];

  const visible = useMemo(() => {
    const frames = flows.flatMap((item, group) =>
      item.screens.map((frame, index) => ({ frame, group, index, key: `${group}-${frame.src}` })),
    );
    const currentFlat = frames.findIndex((item) => item.group === flowIndex && item.index === screenIndex);
    return frames.filter((_, flat) => Math.abs(flat - currentFlat) <= PRELOAD_RADIUS);
  }, [flows, flowIndex, screenIndex]);

  useEffect(() => {
    if (!replay || !inView) return;
    const timeout = window.setTimeout(() => {
      if (next) setScreenIndex(screenIndex + 1);
      else if (flowIndex < flows.length - 1) {
        setFlowIndex(flowIndex + 1);
        setScreenIndex(0);
      } else setReplay(null);
    }, STEP_MS);
    return () => window.clearTimeout(timeout);
  }, [replay, inView, flowIndex, flows.length, next, screenIndex]);

  useEffect(() => {
    for (const item of visible) {
      if (item.frame === screen) continue;
      const preload = new window.Image();
      preload.decoding = "async";
      preload.src = item.frame.src;
    }
  }, [screen, visible]);

  function selectScreen(flowNumber: number, screenNumber: number) {
    setReplay(null);
    setManualBrowse(true);
    setFlowIndex(flowNumber);
    setScreenIndex(screenNumber);
  }

  function startReplay(kind: "hover" | "manual") {
    setFlowIndex(0);
    setScreenIndex(0);
    setReplay(kind);
    setManualBrowse(false);
  }

  return (
    <div ref={stageRef} className={styles.stage}>
      <div className={styles.intro}>{children}</div>
      <div className={styles.flows} role="group" aria-label="App walkthroughs">
        {flows.map((item, index) => (
          <button key={item.title} type="button" aria-pressed={flowIndex === index}
            onClick={() => selectScreen(index, 0)}>{item.title}</button>
        ))}
      </div>
      <div className={styles.controls} aria-label="App walkthrough">
        <div className={styles.stepCopy} aria-live={replay ? "off" : "polite"} aria-atomic="true">
          <h2>{screen.title}</h2>
          <p>{screen.detail}</p>
        </div>
        <div className={styles.actions}>
          <button ref={back} type="button" aria-label="Previous screen" aria-controls={display}
            disabled={screenIndex === 0} onClick={() => selectScreen(flowIndex, screenIndex - 1)}><FiArrowLeft aria-hidden="true" /></button>
          <button type="button" aria-label="Next screen" aria-controls={display}
            disabled={!next} onClick={() => selectScreen(flowIndex, screenIndex + 1)}><FiArrowRight aria-hidden="true" /></button>
          <button type="button" aria-controls={display} onClick={() => {
            if (replay) setReplay(null);
            else startReplay("manual");
          }}>
            {replay ? <FiPause aria-hidden="true" /> : <FiPlay aria-hidden="true" />}
            {replay ? "Pause" : "Replay all screens"}
          </button>
        </div>
        <div className={styles.progress} role="group" aria-label={`${flow.title} screens`}>
          {flow.screens.map((item, index) => (
            <button key={item.src} type="button" aria-label={`Show ${item.title}`}
              aria-current={index === screenIndex ? "step" : undefined}
              onClick={() => selectScreen(flowIndex, index)} />
          ))}
          <span>{screenIndex + 1} / {flow.screens.length}</span>
        </div>
      </div>
      <figure className={styles.figure}>
        <div className={styles.device} id={display}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse" && !replay && !manualBrowse && !matchMedia("(prefers-reduced-motion: reduce)").matches) startReplay("hover");
          }}
          onPointerLeave={() => {
            if (replay === "hover") setReplay(null);
          }}>
          <div className={`${styles.glass} ${browserCapture ? styles.webGlass : styles.nativeGlass}`}>
            {browserCapture ? (
              <div className={styles.status} aria-hidden="true">
                <span>9:41</span>
                <span className={styles.island} />
                <span className={styles.indicators}>
                  <span className={styles.signal}><i /><i /><i /><i /></span>
                  <FiWifi />
                  <span className={styles.battery} />
                </span>
              </div>
            ) : <span className={styles.island} aria-hidden="true" />}
            <div className={styles.screen} style={{ aspectRatio: `${width} / ${height}` }}>
              {visible.map(({ frame, key }) => (
                <Image key={key} src={frame.src} alt={frame === screen ? frame.title : ""}
                  aria-hidden={frame !== screen} data-current={frame === screen}
                  width={width} height={height}
                  sizes="(max-width: 660px) 72vw, 720px"
                  quality={100}
                  unoptimized
                  priority={frame === flows[0].screens[0] || frame === screen}
                  loading={frame === screen ? "eager" : "lazy"}
                />
              ))}
              {next && screen.tap && (
                <button key={screen.src} ref={hotspot} type="button" className={styles.hotspot} aria-label={screen.tap.label}
                  onClick={(event) => {
                    selectScreen(flowIndex, screenIndex + 1);
                    if (event.detail === 0) requestAnimationFrame(() => (hotspot.current ?? back.current)?.focus());
                  }}
                  style={{ left: `${screen.tap.left}%`, top: `${screen.tap.top}%`,
                    width: `${screen.tap.width}%`, height: `${screen.tap.height}%` }} />
              )}
            </div>
            {browserCapture && <div className={styles.home} aria-hidden="true"><span /></div>}
          </div>
        </div>
        <figcaption className={styles.caption}>{!manualBrowse && <span className={styles.hoverHint}>Hover to replay · </span>}{source}</figcaption>
      </figure>
    </div>
  );
}
