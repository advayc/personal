import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { FiArrowRight, FiFlag, FiMapPin, FiPause, FiPlay } from "react-icons/fi";
import { driverPosition, maxCandidates, position, searches, type Goal, type Route, type SearchStep } from "./sevaRoutePlanner";
import SevaDispatchBoard from "./SevaDispatchBoard";
import styles from "./SevaRouting.module.css";

const stageNames = ["Initial assignment", "Try a swap", "Check another plan", "Best assignment"] as const;
const demonstrations = {
  total: selectDemonstration(searches.total),
  longest: selectDemonstration(searches.longest),
};

function selectDemonstration(steps: SearchStep[]) {
  return [steps[0], steps[1], steps.find((step) => step.status === "candidate")!, steps[steps.length - 1]];
}

const colours = [styles.orange, styles.teal];
const driveDuration = 8800;

function RouteCar({ route, carRef }: { route: Route; carRef: (node: SVGGElement | null) => void }) {
  const car = driverPosition(route, 0);
  return (
    <g ref={carRef} className={styles.car} transform={`translate(${car.x} ${car.y}) rotate(${car.angle})`} style={{ display: "none" }}>
      <rect x="-14" y="-8" width="28" height="16" rx="5" />
      <path d="M2 -5h4l3 3v4L6 5H2Z" />
    </g>
  );
}

function RouteMap({
  step, previous, carsRef, driving,
}: {
  step: SearchStep;
  previous?: SearchStep;
  carsRef: RefObject<(SVGGElement | null)[]>;
  driving: boolean;
}) {
  const title = useId();
  const description = useId();
  const rejected = step.status === "candidate";
  const points = (route: SearchStep["plan"]["routes"][number]) =>
    route.points.map(position).map(({ x, y }) => `${x},${y}`).join(" ");

  return (
    <div className={styles.mapPane}>
      <svg className={styles.map} viewBox="0 0 670 358" role="img" aria-labelledby={`${title} ${description}`}>
        <title id={title}>Two volunteer routes across the western Greater Toronto Area</title>
        <desc id={description}>{step.plan.routes.map((route, index) =>
          `Volunteer ${index + 1} starts at ${route.points[0].name}, then visits ${route.points.slice(1, -1).map((point) => point.name).join(", ")}.`
        ).join(" ")}</desc>
        <image href="/projects/seva-eats/route-map.webp" width="670" height="358" aria-hidden="true" />
        {rejected && step.best.routes.map((route, index) => (
          <polyline key={index} className={`${styles.bestLine} ${colours[index]}`} points={points(route)} />
        ))}
        {step.plan.routes.map((route, index) => (
          <g key={index} className={colours[index]}>
            {!rejected && <polyline className={styles.routeHalo} points={points(route)} />}
            <polyline key={points(route)} className={rejected ? styles.candidateLine : styles.routeLine}
              pathLength="1" points={points(route)} />
          </g>
        ))}
        {step.plan.routes.map((route, index) => (
          <g key={index} className={colours[index]}>
            {route.points.map((point, order) => {
              const { x, y } = position(point);
              const first = order === 0;
              const last = order === route.points.length - 1;
              const moved = !first && !last && previous && !previous.plan.routes[index].points.includes(point);
              return (
                <g key={point.name} transform={`translate(${x} ${y})`} className={first || last ? styles.endpoint : styles.stop}>
                  <title>{first || last ? point.name : `Stop ${point.name}, volunteer ${index + 1}, visit ${order}`}</title>
                  {moved && <circle className={styles.pulse} r="17" />}
                  <circle r={first || last ? 15 : 13} />
                  {first && <FiMapPin x="-9" y="-9" width="18" height="18" aria-hidden="true" />}
                  {last && <FiFlag x="-8" y="-8" width="16" height="16" aria-hidden="true" />}
                  {!first && !last && <text y="5" textAnchor="middle">{point.name}</text>}
                </g>
              );
            })}
            {driving && (
              <RouteCar
                route={route}
                carRef={(node) => {
                  if (!carsRef.current) return;
                  carsRef.current[index] = node;
                }}
              />
            )}
          </g>
        ))}
      </svg>
      <div className={styles.mapFooter}>
        <div className={styles.legend}>
          <span><FiMapPin aria-hidden="true" /> Pickup</span>
          <span><FiFlag aria-hidden="true" /> Endpoint</span>
          {rejected && <span><i /> Candidate route</span>}
        </div>
        <div className={styles.attribution}>
          <a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>
        </div>
      </div>
    </div>
  );
}

function describeStep(step: SearchStep, goal: Goal, before: SearchStep) {
  const metric = goal === "total" ? "total distance" : "longest route";
  const savings = (before.plan[goal] - step.plan[goal]).toFixed(1);
  if (step.status === "baseline") return "Start by taking turns assigning the five drop-offs in request order.";
  if (step.status === "candidate") return `The dashed trial adds ${(step.plan[goal] - step.best[goal]).toFixed(1)} km to the ${metric}. The planner keeps the current best plan.`;
  if (step.status === "improvement") return `The first trial moves stops between volunteers and cuts ${savings} km from the ${metric}. The planner keeps it for now.`;
  return `After testing all ${maxCandidates} plans, this assignment saves ${savings} km on the ${metric} compared with the starting plan.`;
}

export default function SevaRouting() {
  const heading = useId();
  const carsRef = useRef<(SVGGElement | null)[]>([]);
  const progressRef = useRef<number | null>(null);
  const [goal, setGoal] = useState<Goal>("total");
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [driveStart, setDriveStart] = useState<number | null>(null);
  const [driving, setDriving] = useState(false);
  const [driveDone, setDriveDone] = useState(false);
  const [hasDriveProgress, setHasDriveProgress] = useState(false);
  const steps = demonstrations[goal];
  const step = steps[index];
  const last = steps.length - 1;
  const atEnd = index === last;

  useEffect(() => {
    if (!playing) return;
    const timeout = window.setTimeout(() => {
      if (atEnd) {
        setPlaying(false);
        progressRef.current = 0;
        setDriveDone(false);
        setHasDriveProgress(true);
        setDriving(true);
        setDriveStart(0);
      } else {
        setIndex(index + 1);
      }
    }, index === 0 ? 900 : atEnd ? 1200 : 1800);
    return () => window.clearTimeout(timeout);
  }, [playing, atEnd, index]);

  useEffect(() => {
    if (driveStart === null || !driving) return;
    let frame = 0;
    let timeout = 0;
    let offscreen = false;
    let stopped = false;
    let start: number | undefined;
    const routes = step.plan.routes;
    const longest = step.plan.longest;
    const progressAt = (now: number) => Math.min(1, driveStart + (now - (start ?? now)) / driveDuration);

    const finishTransitions = () => {
      // Don't let the site's 360ms transition interpolate across missed frames.
      for (const car of carsRef.current) {
        for (const animation of car?.getAnimations() ?? []) {
          if ("transitionProperty" in animation && animation.transitionProperty === "transform") animation.finish();
        }
      }
    };

    const paint = (fraction: number, snap = false) => {
      progressRef.current = fraction;
      routes.forEach((route, routeIndex) => {
        const node = carsRef.current[routeIndex];
        if (!node) return;
        const car = driverPosition(route, fraction * longest);
        node.style.display = "";
        node.setAttribute("transform", `translate(${car.x} ${car.y}) rotate(${car.angle})`);
      });
      if (snap) finishTransitions();
    };

    paint(driveStart);
    const animate = (now: number, snap = false) => {
      start ??= now;
      const fraction = progressAt(now);
      if (offscreen && fraction < 1) {
        // The controls can still be visible. Wake once to finish on schedule.
        timeout = window.setTimeout(() => animate(performance.now(), true), Math.ceil((1 - fraction) * driveDuration));
        return;
      }
      paint(fraction, snap);
      if (fraction < 1) frame = requestAnimationFrame(animate);
      else {
        stopped = true;
        setDriveStart(null);
        setDriveDone(true);
      }
    };
    const map = carsRef.current[0]?.ownerSVGElement;
    const observer = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver((entries) => {
      if (stopped) return;
      offscreen = !entries[entries.length - 1].isIntersecting;
      if (offscreen) {
        finishTransitions();
      } else if (timeout) {
        window.clearTimeout(timeout);
        timeout = 0;
        animate(performance.now(), true);
      }
    }, { rootMargin: "16px" }) : null;
    if (map) observer?.observe(map);
    frame = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timeout);
      observer?.disconnect();
      // Pause preserves the cars, while seeking removes them and clears progress.
      if (offscreen && !stopped && carsRef.current[0]) paint(progressAt(performance.now()), true);
      stopped = true;
    };
  }, [driveStart, driving, step]);

  function seek(next: number) {
    setPlaying(false);
    setDriveStart(null);
    setDriving(false);
    setDriveDone(false);
    setHasDriveProgress(false);
    progressRef.current = null;
    carsRef.current = [];
    setIndex(next);
  }

  return (
    <section id="route-planner" className={styles.section} aria-labelledby={heading}>
      <header>
        <h2 id={heading}>How Seva plans delivery routes</h2>
        <p>Each tile is one meal drop-off. Watch the planner move tiles between two volunteers, compare their routes, and keep the best assignment.</p>
      </header>
      <div className={styles.sandbox}>
        <div className={styles.mapSide}>
          <div className={styles.boardPane}>
            <h3>Drop-off order</h3>
            <SevaDispatchBoard routes={step.plan.routes} />
          </div>
          <RouteMap step={step} previous={steps[index - 1]} carsRef={carsRef} driving={driving} />
          <div className={styles.timeline}>
            <div className={styles.playback}>
              <button type="button" onClick={() => {
                if (playing) return setPlaying(false);
                if (atEnd) seek(0);
                setPlaying(true);
              }}>
                {playing ? <FiPause aria-hidden="true" /> : <FiPlay aria-hidden="true" />}
                {playing ? "Pause search" : atEnd ? "Replay optimization" : index === 0 ? "Watch optimization" : "Resume search"}
              </button>
            </div>
            <div className={styles.phases} role="group" aria-label="Optimization stages">
              {stageNames.map((label, i) => (
                <button key={label} type="button" aria-current={index === i ? "step" : undefined} onClick={() => seek(i)}>{label}</button>
              ))}
            </div>
          </div>
        </div>
        <div className={styles.controls}>
          <label className={styles.objective}>
            Optimize for
            <select value={goal} onChange={(event) => {
              setGoal(event.currentTarget.value === "longest" ? "longest" : "total");
              seek(0);
            }}>
              <option value="total">Least combined distance</option>
              <option value="longest">Shorten the longest route</option>
            </select>
          </label>
          <div className={styles.result} aria-live={playing ? "off" : "polite"} aria-atomic="true">
            <h3>{stageNames[index]}</h3>
            <p>{describeStep(step, goal, steps[0])}</p>
            <dl className={styles.metrics}>
              <div><dt>Combined</dt><dd>{step.plan.total.toFixed(1)} km</dd></div>
              <div><dt>Longest</dt><dd>{step.plan.longest.toFixed(1)} km</dd></div>
            </dl>
            <ul className={styles.routes}>
              {step.plan.routes.map((route, i) => (
                <li key={i} className={colours[i]}>
                  <div><span><i /> Volunteer {i + 1}</span><strong>{route.length.toFixed(1)} km</strong></div>
                  <small>{route.points[0].name}</small>
                  <small className={styles.order}>Stops {route.points.slice(1, -1).map((point) => point.name).join(" → ")}</small>
                </li>
              ))}
            </ul>
          </div>
          {atEnd && (
            <button type="button" className={styles.drive} onClick={() => {
              setPlaying(false);
              if (driveStart !== null) {
                setDriveStart(null);
                setHasDriveProgress(true);
                return;
              }
              const start = driveDone ? 0 : progressRef.current ?? 0;
              setDriveDone(false);
              setHasDriveProgress(true);
              setDriving(true);
              progressRef.current = start;
              setDriveStart(start);
            }}>
              {driveStart !== null ? <FiPause aria-hidden="true" /> : <FiPlay aria-hidden="true" />}
              {driveStart !== null ? "Pause drivers" : driveDone ? "Replay drivers" : hasDriveProgress ? "Resume drivers" : "Play both routes"}
            </button>
          )}
        </div>
      </div>
      <p className={styles.note}>The demo checks all {maxCandidates} eligible plans with a three-stop limit per volunteer. The walkthrough shows two example trials before the final result. The pickup locations are real. Drop-offs and endpoints are fictional, and distances are straight-line estimates.</p>
      <div className={styles.architecture}>
        <h3>From meal request to handoff</h3>
        <dl>
          <div><dt>Collect requests</dt><dd>A request records the kitchen, meal quantities and handoff details. Dispatch groups approved requests into a driver’s shift.</dd></div>
          <div><dt>Sequence stops</dt><dd>The dispatch design uses Haversine distance to compare coordinates. Nearest neighbour gives a starting route and 2-opt refines it before the stop order and estimated arrival times are saved.</dd></div>
          <div><dt>Share progress</dt><dd>The architecture calls for ordered stops in Supabase, driver location updates, and a delivery confirmation tied to each stop.</dd></div>
        </dl>
        <a href="https://github.com/Seva-Eats/seva-web/blob/main/docs/ROUTING.md">Read the dispatch design <FiArrowRight aria-hidden="true" /></a>
      </div>
    </section>
  );
}
