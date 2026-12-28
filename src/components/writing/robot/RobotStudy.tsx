import { FlightDiagram } from "./FlightDiagram";
import type { ReactNode } from "react";
import { HalfCourt, Release, Training } from "./Diagrams";
import MotionFigure from "./MotionFigure";
import { clips, type Clip } from "./clips";
import s from "./robot.module.css";

const diagrams = { flight: FlightDiagram, release: Release, team: HalfCourt, training: Training };

export default function RobotStudy({ type, children }: { type: string; children: ReactNode }) {
  const Diagram = Object.hasOwn(diagrams, type) ? diagrams[type as keyof typeof diagrams] : undefined;
  if (!Diagram && !Object.hasOwn(clips, type)) return <>{children}</>;
  return (
    <div className={s.study}>
      <div>{children}</div>
      {Diagram ? <Diagram /> : <MotionFigure clip={type as Clip} />}
    </div>
  );
}
