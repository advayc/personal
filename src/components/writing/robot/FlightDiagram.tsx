import s from "./robot.module.css";

// advayc/robot, scripts/train-table-tennis.ts, held-out flight 3 (seed 19007).
// launch(3.3967881350708193, 5.44237174782902, 1.1353435191186145, weights)
// with six zeros and then drive.json. Both runs use fly() at 480 Hz. Sample
// every 12 ticks and interpolate the final crossing at ball-centre z = 0.78 m.
// Plot 150 px/m on both axes. The net is shown 2.2 m from the launch point.
const gravityAim = `28,184.7 48.2,175.9 68.2,168.2 87.8,161.5 107.2,155.8 126.3,151.1
  145.2,147.4 163.8,144.6 182.2,142.8 200.3,141.9 218.3,142 236,142.9 253.5,144.8
  270.7,147.5 287.8,151.2 304.7,155.7 321.4,161 337.8,167.3 354.1,174.3 370.2,182.2
  386.1,190.9 401.7,200.4 417.2,210.7 432.5,221.8 447.6,233.7 452.81,238`;
const correctedAim = `28,184.7 48.2,172.4 68.1,161.2 87.7,151 107,142 126.1,133.9
  144.9,126.9 163.4,121 181.6,116 199.7,111.9 217.5,108.9 235.1,106.8 252.5,105.6
  269.7,105.4 286.6,106.1 303.4,107.7 320,110.1 336.4,113.5 352.6,117.8 368.7,122.9
  384.5,128.9 400.2,135.7 415.6,143.3 430.9,151.8 446,161.1 461,171.2 475.7,182.1
  490.2,193.7 504.6,206.1 518.8,219.3 532.8,233.2 537.38,238`;

export function FlightDiagram() {
  return (
    <figure className={s.diagram}>
      <svg
        viewBox="0 0 600 340"
        role="img"
        aria-label="One simulated flight with a target 3.40 metres away. Gravity-only aim lands 56.5 centimetres short. Raising the upward speed from 2.49 to 3.45 metres per second puts the ball about one millimetre short. Both flights include air resistance."
      >
        <g stroke="var(--stroke)" strokeWidth="1.5" fill="var(--wash)">
          <path d="M152.5 241H563.5V253H152.5Z" />
          <path d="M338 253H378L369 264H347Z" />
          <path d="M358 241V218M353 218H363" strokeWidth="3" />
        </g>
        <g fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <polyline points={gravityAim} stroke="var(--orange)" strokeDasharray="7 7" />
          <polyline points={correctedAim} stroke="var(--blue)" />
        </g>
        <g stroke="var(--paper)" strokeWidth="2">
          <circle cx="28" cy="184.7" r="7" fill="var(--ink)" />
          <circle cx="452.81" cy="238" r="6.5" fill="var(--orange)" />
          <circle cx="537.38" cy="238" r="6.5" fill="var(--blue)" />
        </g>
        <g fill="none" strokeWidth="1.5">
          <path d="M265 76V98M537.38 161V226" stroke="var(--blue)" />
          <path d="M208 149V167M452.81 257V271L428 291H410" stroke="var(--orange)" />
        </g>
        <path d="M537.52 255l-7 13h14Z" fill="var(--ink)" />
        <g textAnchor="middle">
          <text x="265" y="43" fill="var(--blue)">
            Corrected aim
          </text>
          <text x="265" y="67" className={s.detail}>
            3.45 m/s upward
          </text>
          <text x="208" y="189" fill="var(--orange)">
            Gravity-only aim
          </text>
          <text x="208" y="213" className={s.detail}>
            2.49 m/s upward
          </text>
          <text x="529" y="149" fill="var(--blue)">
            1 mm short
          </text>
          <text x="400" y="298" fill="var(--orange)" textAnchor="end">
            56.5 cm short
          </text>
          <text x="537.52" y="298">
            Target
          </text>
        </g>
      </svg>
      <figcaption className={s.caption}>
        <i>Fig. 7</i> One test flight, two ways to aim at the same spot 3.40 m away
      </figcaption>
    </figure>
  );
}
