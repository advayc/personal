import { useRef, useState } from "react";

export default function HoverVideo({ src, poster }: { src: string; poster: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const play = () => { void video.current?.play().then(() => setPlaying(true)).catch(() => {}); };
  const pause = () => { video.current?.pause(); setPlaying(false); };
  return (
    <button type="button" className="chess-hover-video" aria-label={playing ? "Pause comparison video" : "Play comparison video"} onMouseEnter={play} onMouseLeave={pause} onFocus={play} onBlur={pause} onClick={() => playing ? pause() : play()}>
      <video ref={video} src={src} poster={poster} muted loop playsInline preload="none" />
    </button>
  );
}
