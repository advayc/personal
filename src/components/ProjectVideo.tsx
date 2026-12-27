import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { FiPause, FiPlay, FiX } from "react-icons/fi";
import type { Project, ProjectDemo } from "@/lib/projects";
import styles from "./ProjectVideo.module.css";

type PlayerProps = ProjectDemo & {
  id?: string;
  title: string;
  src: string;
  previewSrc?: string;
  poster: string;
  thumbnail?: string;
  priority?: boolean;
};

function timeLabel(seconds: number) {
  const time = Math.round(seconds);
  return Math.floor(time / 60) + ":" + String(time % 60).padStart(2, "0");
}

function releasePreview(video: HTMLVideoElement) {
  // Pausing alone lets the browser keep downloading the clip.
  video.removeAttribute("src");
  video.load();
}

export function DemoPlayer({
  id, title, src, previewSrc = src, poster, duration, caption, chapters, thumbnail, priority,
}: PlayerProps) {
  const opener = useRef<HTMLButtonElement>(null);
  const preview = useRef<HTMLVideoElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const description = useId();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hold, setHold] = useState<"paused" | "ended" | null>(null);
  const [hasFrame, setHasFrame] = useState(false);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [chapter, setChapter] = useState(0);
  const compact = Boolean(thumbnail);
  const requested = !compact || hovered || focused;
  const previewAction = hold === "ended" ? "Replay" : hold ? "Resume" : "Pause";

  useEffect(() => {
    const video = preview.current;
    if (!video || hold || open) return;
    if (!requested) {
      // Let a quick pointer/focus handoff reuse the request. Keep played clips resumable.
      if (!video.hasAttribute("src") || video.played.length) return;
      const release = window.setTimeout(() => releasePreview(video), 45);
      return () => window.clearTimeout(release);
    }

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    let visible = false;
    let timer: number | undefined;

    const sync = () => {
      window.clearTimeout(timer);
      if (motion.matches || connection?.saveData) {
        video.pause();
        setHasFrame(false);
        return;
      }
      if (!visible || document.hidden || document.querySelector("dialog[open]")) {
        video.pause();
        return;
      }
      // Skip fly-by hovers on the project list.
      timer = window.setTimeout(() => {
        video.muted = true;
        if (video.getAttribute("src") !== previewSrc || (compact && video.error)) video.src = previewSrc;
        void video.play().catch(() => {});
      }, compact ? 160 : 0);
    };

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.35;
      sync();
    }, { threshold: 0.35 });
    observer.observe(video);
    document.addEventListener("visibilitychange", sync);
    document.addEventListener("toggle", sync, true);
    motion.addEventListener("change", sync);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      document.removeEventListener("toggle", sync, true);
      motion.removeEventListener("change", sync);
      video.pause();
    };
  }, [previewSrc, requested, hold, open, compact]);

  useEffect(() => {
    const video = preview.current;
    return () => {
      if (video && !video.isConnected && video.hasAttribute("src")) releasePreview(video);
    };
  }, []);

  const play = () => {
    if (!dialog.current || dialog.current.open) return;
    preview.current?.pause();
    setFailed(false);
    setChapter(0);
    // Mount only the requested film, keeping play() within the gesture on iOS.
    flushSync(() => setOpen(true));
    dialog.current.showModal();
    void player.current?.play().catch(() => {
      // Native controls remain available if the browser requires a second tap.
    });
  };

  const onClose = () => {
    player.current?.pause();
    setOpen(false);
    setHovered(false);
    opener.current?.focus({ preventScroll: true });
  };

  const jump = (time: number) => {
    const video = player.current;
    if (!video) return;
    video.currentTime = time;
    void video.play().catch(() => {});
  };

  const view = (
    <>
      <div className={styles.frame}>
        <button
          className={styles.opener}
          ref={opener}
          type="button"
          aria-haspopup="dialog"
          aria-label={"Play " + title + " demo with sound, " + Math.round(duration) + " seconds"}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") setHovered(true);
          }}
          onPointerLeave={() => setHovered(false)}
          onFocus={(event) => setFocused(event.currentTarget.matches(":focus-visible"))}
          onBlur={() => setFocused(false)}
          onClick={play}
        >
          <span className={styles.cue} aria-hidden="true">
            <FiPlay fill="currentColor" />
            {!thumbnail && <span>play with sound</span>}
            <span className={styles.duration}>{timeLabel(duration)}</span>
          </span>
          <span className={styles.picture}>
            <Image
              className={styles.still}
              src={thumbnail ?? poster}
              width={thumbnail ? 768 : 1920}
              height={thumbnail ? 432 : 1080}
              alt=""
              unoptimized
              priority={priority}
            />
            <video
              className={styles.preview}
              ref={preview}
              muted
              loop={compact}
              playsInline
              preload="none"
              aria-hidden="true"
              data-visible={hasFrame}
              onPlaying={() => setHasFrame(true)}
              onPause={() => { if (compact) setHasFrame(false); }}
              onEnded={() => setHold("ended")}
            />
          </span>
        </button>
        {!thumbnail && hasFrame && (
          <button
            type="button"
            className={styles.pause}
            aria-label={previewAction + " preview (muted)"}
            onClick={() => setHold(hold ? null : "paused")}
          >
            {hold ? <FiPlay /> : <FiPause />}
            <span>{previewAction.toLowerCase()} preview</span>
          </button>
        )}
      </div>
      <dialog
        className={styles.dialog}
        ref={dialog}
        aria-label={title + " demo"}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
        onClose={onClose}
      >
        <div className={styles.panel}>
          <div className={styles.bar}>
            <span>{title}</span>
            <button type="button" aria-label="Close demo" onClick={() => dialog.current?.close()}>
              <FiX aria-hidden="true" />
            </button>
          </div>
          {open && (
            <video
              ref={player}
              src={src}
              poster={poster}
              aria-label={title + " walkthrough"}
              aria-describedby={description}
              controls
              playsInline
              onError={() => setFailed(true)}
              onTimeUpdate={chapters && ((event) => {
                const time = event.currentTarget.currentTime;
                const next = chapters.findIndex((part) => part.time > time);
                setChapter((next === -1 ? chapters.length : next) - 1);
              })}
            />
          )}
          <div className={styles.description}>
            <span id={description} hidden={Boolean(chapters) || failed}>{caption}</span>
            {failed ? <a href={src}>Open the MP4 directly</a> : chapters && (
              <div className={styles.chapters} role="group" aria-label="Video chapters">
                {chapters.map(({ time, label }, index) => (
                  <button
                    key={time}
                    type="button"
                    aria-current={index === chapter ? "time" : undefined}
                    onClick={() => jump(time)}
                  >
                    <span>{timeLabel(time)}</span> {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </dialog>
    </>
  );

  if (thumbnail) return view;
  return (
    <figure className="project-demo" id={id}>
      {view}
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

export default function ProjectVideo({
  project, thumbnail = false, priority = false,
}: {
  project: Project;
  thumbnail?: boolean;
  priority?: boolean;
}) {
  if (!project.demo) return null;
  const base = "/projects/" + project.slug;
  const revision = project.demo.revision;
  const version = "?v=" + (revision ?? 2);
  const previewVersion = revision ? version : "";
  return (
    <DemoPlayer
      {...project.demo}
      id="demo"
      title={project.title}
      src={base + "-demo.mp4" + version}
      previewSrc={base + "-preview.mp4" + previewVersion}
      poster={base + "-poster.webp" + version}
      priority={priority}
      thumbnail={thumbnail ? base + "-thumb.webp" + previewVersion : undefined}
    />
  );
}
