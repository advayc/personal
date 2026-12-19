import Image from "next/image";
import { useEffect, useState } from "react";
import { streetTiles, type Size, type View } from "./mapGeometry";
import styles from "@/styles/visitMap.module.css";

// Wait for the viewport to settle before requesting just its visible tiles.
// The browser handles caching. Only the site's origin accompanies each request.
export function useStreetLayer(view: View, size: Size, enabled: boolean) {
  const tiles = enabled && view.scale >= 32768 ? streetTiles(view, size) : [];
  const key = tiles.map((tile) => tile.src).join(",");
  const [batch, setBatch] = useState("");
  const [loaded, setLoaded] = useState(new Set<string>());
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!key) {
      setBatch("");
      setFailed(false);
      return;
    }
    if (key === batch || failed) return;
    const timer = setTimeout(() => {
      setLoaded(new Set());
      setBatch(key);
    }, 175);
    return () => clearTimeout(timer);
  }, [key, batch, failed]);
  const active = !!key && key === batch && !failed;
  const ready = active && tiles.every((tile) => loaded.has(tile.src));
  useEffect(() => {
    if (!active || ready) return;
    const timeout = setTimeout(() => setFailed(true), 10_000);
    return () => clearTimeout(timeout);
  }, [active, ready, batch]);
  const layer = active && (
    <div className={styles.streets} style={{ visibility: ready ? "visible" : "hidden" }} aria-hidden>
      {tiles.map(({ src, x, y, side }) => (
        <Image key={src} src={src} alt="" unoptimized width={256} height={256} loading="eager" referrerPolicy="origin"
          onLoad={() => setLoaded((previous) => new Set(previous).add(src))}
          onError={() => setFailed(true)}
          style={{ left: x, top: y, width: side + .5, height: side + .5 }} />
      ))}
    </div>
  );
  return { layer, ready, failed, loading: !!key && !failed && !ready };
}
