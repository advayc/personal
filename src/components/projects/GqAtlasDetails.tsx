import { useState, type KeyboardEvent } from "react";
import { FiArrowLeft, FiArrowRight, FiArrowUpRight } from "react-icons/fi";
import ProjectImage from "@/components/ProjectImage";
import styles from "./GqAtlas.module.css";

const deckUrl = "https://docs.google.com/presentation/d/1rZxyGwKbv7PtZmtQimCEXE2i5lZg70zQhmsBGoMRfsE/edit?usp=sharing";

const slides = [
  { title: "GQ Atlas", summary: "The Sonic Waves introduce their entry for NASA’s Be An Earth System Trend Detective challenge." },
  { title: "The problem", summary: "Global climate averages can hide regional differences. The team set out to make local records easier to explore." },
  { title: "How we solved it", summary: "The atlas combines an interactive timeline, maps, local charts, and comparisons. The slide shows the global NASA temperature record and the Toronto precipitation baseline." },
  { title: "Web interface", summary: "Search cities or coordinates, change the layer and time period, and compare variables. The slide shows two map years and a scatter plot." },
  { title: "Why GQ Atlas matters", summary: "Maps, charts, and statistical tests support lessons, local comparisons, exploratory research, and public outreach." },
  { title: "How projections work", summary: "The site fits 30 measured years, reduces weak slopes, and adds a widening range. The slide also discusses climate impacts." },
  { title: "Next steps", summary: "The team proposes emissions scenarios, daily extremes, finer local detail, shareable views, and classroom resources." },
];

function AtlasDeck() {
  const [activeSlide, setActiveSlide] = useState(0);
  const slide = slides[activeSlide];
  const advance = (direction: number) => {
    setActiveSlide((current) => Math.max(0, Math.min(slides.length - 1, current + direction)));
  };
  const handleKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLSelectElement || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      advance(event.key === "ArrowLeft" ? -1 : 1);
    }
  };

  return (
    <section id="presentation" className={styles.detailSection} aria-labelledby="atlas-deck-heading">
      <div className={styles.deckHeading}>
        <h2 id="atlas-deck-heading">NASA Space Apps presentation</h2>
        <a className={styles.textLink} href={deckUrl}>Open in Google Slides <FiArrowUpRight aria-hidden="true" /></a>
      </div>
      <div className={styles.deck}>
        <div className={styles.deckToolbar} onKeyDown={handleKey}>
          <button type="button" onClick={() => advance(-1)} disabled={activeSlide === 0} aria-label="Previous slide">
            <FiArrowLeft aria-hidden="true" />
          </button>
          <select aria-label="Select a presentation slide" value={activeSlide} onChange={(event) => setActiveSlide(Number(event.currentTarget.value))}>
            {slides.map((page, index) => <option value={index} key={page.title}>{index + 1} of {slides.length} · {page.title}</option>)}
          </select>
          <button type="button" onClick={() => advance(1)} disabled={activeSlide === slides.length - 1} aria-label="Next slide">
            <FiArrowRight aria-hidden="true" />
          </button>
        </div>
        <figure>
          <ProjectImage
            src={`/projects/gq-atlas/slide-${activeSlide + 1}.webp`}
            alt={`Slide ${activeSlide + 1}: ${slide.title}`}
            width={1440}
            height={810}
            sizes="(max-width: 1088px) calc(100vw - 48px), 1040px"
          />
          <figcaption aria-live="polite" aria-atomic="true">{slide.summary}</figcaption>
        </figure>
      </div>
    </section>
  );
}

function ProjectionExample() {
  const [year, setYear] = useState(2050);
  const midpoint = 2010.5;
  const mean = 0.60;
  const fittedSlope = 0.04;
  const weight = 0.75;
  const estimate = mean + weight * fittedSlope * (year - midpoint);

  return (
    <div className={styles.example}>
      <div>
        <h3>Try a hypothetical cell</h3>
        <p>Assume a mean anomaly of 0.60 °C over 1996–2025 and a fitted slope of 0.04 °C per year. At twice its standard error, the slope keeps 75% of its value.</p>
      </div>
      <div className={styles.yearControls}>
        <label htmlFor="atlas-example-year">Projection year <strong>{year}</strong></label>
        <input id="atlas-example-year" type="range" min={2026} max={2100} value={year} onChange={(event) => setYear(event.currentTarget.valueAsNumber)} />
        <div className={styles.rangeYears} aria-hidden="true"><span>2026</span><span>2100</span></div>
        <p className={styles.estimate}>
          <output htmlFor="atlas-example-year">+{estimate.toFixed(2)} °C</output>
          <span>Central estimate above baseline</span>
        </p>
      </div>
    </div>
  );
}

export default function GqAtlasDetails() {
  return (
    <div className={styles.details}>
      <section id="projections" className={styles.detailSection} aria-labelledby="atlas-method-title">
        <h2 id="atlas-method-title">How the projections work</h2>
        <div className={styles.methodLayout}>
          <ol className={styles.methodSteps}>
            <li>
              <h3>Fit the latest 30 years</h3>
              <p>Atlas fits a least-squares line to a grid cell’s anomalies. The center of the line is the mean anomaly. The yearly slope times 10 gives the trend per decade.</p>
            </li>
            <li>
              <h3>Reduce slopes with little signal</h3>
              <p>Divide the slope by its ordinary standard error to get <var>t</var>. Atlas keeps <span className={styles.formula}>max(0, 1 − 1/<var>t</var><sup>2</sup>)</span> of the slope, using zero when <span className={styles.formula}>|<var>t</var>| ≤ 1</span>. The central projection equals the mean plus this adjusted slope times the years since the fitting window’s midpoint. The historical significance test uses a Newey–West standard error to account for related errors across nearby years.</p>
            </li>
            <li>
              <h3>Show how uncertainty grows</h3>
              <p>Atlas builds a Student’s <var>t</var> prediction interval and scales it by <span className={styles.formula}>min(2, 1.25 + 0.03<var>k</var>)</span>, where <var>k</var> is zero in the first projected year. Hindcasts check the range against years with known observations. The projections extend historical patterns without modeling future emissions scenarios.</p>
            </li>
          </ol>
          <figure className={styles.projectionFigure}>
            <ProjectImage
              src="/projects/gq-atlas/projection.webp"
              alt="Atlas global temperature chart showing observed values, the recent line of best fit, and the widening prediction range through 2100"
              width={1908}
              height={1182}
              sizes="(max-width: 760px) calc(100vw - 48px), (max-width: 1088px) 49vw, 510px"
            />
            <figcaption>The global temperature series, its recent trend, and the widening prediction range in GQ Atlas.</figcaption>
          </figure>
        </div>
        <ProjectionExample />
        <div className={styles.methodLinks}>
          <a className={styles.textLink} href="https://space.advay.ca/projections/">Projection formulas and hindcasts <FiArrowUpRight aria-hidden="true" /></a>
          <a className={styles.textLink} href="https://space.advay.ca/data-and-methods/">Data and methods <FiArrowUpRight aria-hidden="true" /></a>
          <a className={styles.textLink} href="https://www.spaceappschallenge.org/2026/challenges/earth-system-trend-detective/">NASA challenge <FiArrowUpRight aria-hidden="true" /></a>
        </div>
      </section>
      <AtlasDeck />
    </div>
  );
}
