import { useId } from "react";
import type { Route } from "./sevaRoutePlanner";
import styles from "./SevaRouting.module.css";

const laneY = [13, 70];
const slots = [79, 135, 191];
type Face = readonly [number, number];
type Tone = readonly [top: string, front: string, side: string];

function project(x: number, y: number, z = 0): Face {
  return [16 + x + y * .33, 21 + y * .61 + x * .13 - z];
}

function face(points: Face[]) {
  return points.map((point) => point.join(",")).join(" ");
}

function Block({ x, y, w, d, h, tone }: { x: number; y: number; w: number; d: number; h: number; tone: Tone }) {
  const a = project(x, y, h);
  const b = project(x + w, y, h);
  const c = project(x + w, y + d, h);
  const e = project(x, y + d, h);
  const lowerC = project(x + w, y + d);
  return (
    <g stroke="#161714" strokeWidth=".55" strokeLinejoin="round">
      <polygon points={face([b, project(x + w, y), lowerC, c])} fill={tone[2]} />
      <polygon points={face([e, c, lowerC, project(x, y + d)])} fill={tone[1]} />
      <polygon points={face([a, b, c, e])} fill={tone[0]} />
    </g>
  );
}

const shell: Tone = ["#464943", "#2d302d", "#383b35"];
const guide: Tone = ["#686d62", "#343931", "#494d44"];
const tray: Tone = ["#2a2d29", "#242622", "#31352e"];
const labels: Tone[] = [["#fcac8a", "#9b4e34", "#b55d3d"], ["#86dfce", "#2e766a", "#3c8e80"]];

export default function SevaDispatchBoard({ routes }: { routes: Route[] }) {
  const title = useId();
  const pieces = routes.flatMap((route, lane) => route.points.slice(1, -1).map((point, order) => ({
    label: point.name, lane, anchor: project(slots[order], laneY[lane]),
  }))).sort((a, b) => a.label.localeCompare(b.label));

  return (
    <svg className={styles.board} viewBox="0 0 310 135" role="img" aria-labelledby={title}>
      <title id={title}>{routes.map((route, i) => `Volunteer ${i + 1} visits ${route.points.slice(1, -1).map((point) => point.name).join(", ")}`).join(". ")}</title>
      <Block x={6} y={1} w={240} d={108} h={5} tone={shell} />
      {[0, 1].map((lane) => {
        const y = laneY[lane];
        const [tx, ty] = project(21, y + 23, 5);
        return (
          <g key={lane}>
            <Block x={17} y={y - 4} w={216} d={45} h={6} tone={tray} />
            <Block x={69} y={y - 3} w={153} d={4} h={9} tone={guide} />
            <Block x={69} y={y + 33} w={153} d={4} h={9} tone={guide} />
            {slots.map((x) => <Block key={x} x={x} y={y + 3} w={29} d={28} h={6} tone={shell} />)}
            <Block x={18} y={y + 5} w={44} d={25} h={7} tone={labels[lane]} />
            <text x={tx} y={ty} fill="#262522" fontWeight="700" fontSize="11">V{lane + 1}</text>
            {[71, 224].map((x) => {
              const [cx, cy] = project(x, y + 35, 9);
              return <circle key={x} cx={cx} cy={cy} r="1.45" fill="#c1c3b5" stroke="#20211e" strokeWidth=".6" />;
            })}
          </g>
        );
      })}
      {pieces.map(({ label, anchor: [x, y], lane }) => (
        <g key={label} className={styles.tile} style={{ transform: `translate(${x}px, ${y}px)` }}>
          <Block x={-16} y={-19} w={30} d={27} h={10} tone={labels[lane]} />
          <text x="13" y="11" textAnchor="middle" fontWeight="750" fill="#222926" fontSize="14">{label}</text>
        </g>
      ))}
    </svg>
  );
}
