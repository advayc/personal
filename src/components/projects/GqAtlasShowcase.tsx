import { useState } from "react";
import ProjectImage from "@/components/ProjectImage";
import styles from "./GqAtlas.module.css";

const screens = [
  {
    key: "globe",
    label: "Globe",
    title: "Explore the globe",
    description: "Spin the globe, choose a climate layer, and drag the timeline. This view shows 2025 surface temperature anomalies, the difference from each grid cell’s 1951–1980 average.",
    alt: "GQ Atlas globe showing 2025 surface temperature anomalies over North America",
    width: 1920,
    height: 1859,
  },
  {
    key: "compare",
    label: "Compare places",
    title: "Canadian Arctic and Toronto",
    description: "On the same map in 2025, the Canadian Arctic grid cell was 3.45 °C above its historical average and Toronto was 1.01 °C above its own. The Arctic anomaly was 2.44 °C larger.",
    alt: "The GQ Atlas flat map and side panel comparing Canadian Arctic and Toronto temperatures",
    width: 1326,
    height: 986,
  },
  {
    key: "comparison-chart",
    label: "Local history",
    title: "Follow two records over time",
    description: "Put two locations on a shared chart, inspect individual years, or zoom in to a period. Atlas reports the fitted 30-year trend for each location when both records have enough data.",
    alt: "GQ Atlas time series chart showing the historic surface temperature anomalies for two regions",
    width: 1920,
    height: 809,
  },
  {
    key: "scatter",
    label: "Scatter plot",
    title: "Compare two variables",
    description: "Each dot pairs two measured values from the same year and location. You can remove each variable’s long-term trend to examine how they vary together from year to year.",
    alt: "GQ Atlas scatter plot comparing rainfall and temperature in the same region",
    width: 1920,
    height: 1720,
  },
  {
    key: "hydrology",
    label: "Hydrology",
    title: "Inspect NASA hydrology data",
    description: "Choose a GLDAS variable such as soil moisture and request a series for the selected location. Atlas can open the resulting NASA CSV and plot it in the browser.",
    alt: "GQ Atlas controls for selecting a NASA hydrology variable and downloading and opening its CSV",
    width: 1920,
    height: 431,
  },
] as const;

export default function GqAtlasShowcase() {
  const [activeScreen, setActiveScreen] = useState(0);
  const screen = screens[activeScreen];

  return (
    <section className={styles.showcase} aria-label="GQ Atlas screenshots">
      <div className={styles.screenControls} role="group" aria-label="Choose an Atlas screen">
        {screens.map((item, index) => (
          <button key={item.key} type="button" aria-pressed={activeScreen === index} onClick={() => setActiveScreen(index)}>
            {item.label}
          </button>
        ))}
      </div>
      <figure className={styles.viewer}>
        <div className={styles.screenImage}>
          <ProjectImage
            src={`/projects/gq-atlas/${screen.key}.webp`}
            alt={screen.alt}
            width={screen.width}
            height={screen.height}
            sizes="(max-width: 680px) calc(100vw - 48px), (max-width: 1088px) 64vw, 650px"
            priority={activeScreen === 0}
          />
        </div>
        <figcaption className={styles.screenCaption} aria-live="polite" aria-atomic="true">
          <h2>{screen.title}</h2>
          <p>{screen.description}</p>
        </figcaption>
      </figure>
    </section>
  );
}
