import s from "./robot.module.css";

function Arrow({ name, color }: { name: string; color: string }) {
  return (
    <marker id={name} markerWidth="8" markerHeight="8" refX="6.6" refY="4" orient="auto">
      <path d="M1 1 7 4 1 7" stroke={color} strokeWidth="1.35" strokeLinejoin="round" fill="none" />
    </marker>
  );
}

function Ball({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x},${y}) scale(${r / 20}) rotate(-28)`} stroke="#67260f" strokeWidth="1.2">
      <circle r="20" fill="#fc8041" />
      <path d="M0 -20V20M-20 0H20M-12 -16Q2 0 -12 16M12 -16Q-2 0 12 16" fill="none" />
    </g>
  );
}

export function Release() {
  return (
    <figure className={s.diagram}>
      <svg
        viewBox="0 0 600 360"
        role="img"
        aria-label="The ball’s position and velocity go into the shooting network. It sets a hand force of 47.35 newtons for this shot. The release angle is 52.9 degrees above horizontal."
      >
        <defs>
          <Arrow name="feed" color="var(--muted)" />
          <Arrow name="launch" color="var(--orange)" />
        </defs>
        <g fill="none" strokeWidth="1.5" stroke="var(--muted)" markerEnd="url(#feed)">
          <path d="M155 92 H183 Q199 92 199 108 V145 Q199 161 215 161 H235" />
          <path d="M155 246 H183 Q199 246 199 230 V193 Q199 177 215 177 H235" />
          <path d="M364 169 H421" />
        </g>
        <g textAnchor="middle">
          <text x="85" y="55">
            Position
          </text>
          <text x="85" y="209">
            Velocity
          </text>
          {[92, 246].map((y) => (
            <g key={y}>
              {["x", "y", "z"].map((name, i) => (
                <g key={name} transform={`translate(${42 + 43 * i},${y})`}>
                  <circle r="18" fill="var(--wash)" stroke="var(--blue)" />
                  <text y="6" fill="var(--blue)">
                    {y === 92 ? (
                      name
                    ) : (
                      <>
                        v
                        <tspan dy="4" fontSize="13">
                          {name}
                        </tspan>
                      </>
                    )}
                  </text>
                </g>
              ))}
            </g>
          ))}
          <g stroke="var(--stroke)" fill="none">
            {[0, 1, 2].map((i) =>
              [0, 1, 2, 3].map((j) => (
                <path
                  key={i + "-" + j}
                  d={`M259 ${133 + i * 36}L301 ${115 + j * 36}L343 ${133 + i * 36}`}
                />
              )),
            )}
          </g>
          {[3, 4, 3].map((count, i) =>
            Array.from({ length: count }, (_, j) => (
              <circle
                key={j}
                cx={259 + i * 42}
                cy={169 + (j - (count - 1) / 2) * 36}
                r="8"
                fill={i === 2 ? "#f8783d" : "var(--wash)"}
                stroke={i === 2 ? "#c44515" : "var(--blue)"}
                strokeWidth="1.6"
              />
            )),
          )}
          <text x="301" y="265">
            Shooting
          </text>
          <text x="301" y="287">
            network
          </text>
          <text x="503" y="265">
            Hand force
          </text>
          <text x="503" y="291" className={s.detail}>
            47.35 N
          </text>
        </g>
        <g stroke="#979da1" strokeDasharray="4 5" fill="none">
          <path d="M464 169H590" />
          <path d="M519 169A55 55 0 0 0 497 125" />
        </g>
        <path d="M464 169L542 66" stroke="var(--orange)" strokeWidth="3" markerEnd="url(#launch)" />
        <text x="525" y="140" className={s.detail}>
          52.9°
        </text>
        <Ball x={464} y={169} r={25} />
        <text x="485" y="47" className={s.detail}>
          Release
        </text>
      </svg>
      <figcaption className={s.caption}>
        <i>Fig. 2</i> From ball motion to hand force
      </figcaption>
    </figure>
  );
}

// Seed 824, 2.842 s into the possession. Project metres onto the half court.
const positions = [
  [1, -6.6, 2.6],
  [2, -6.177, 4.893],
  [3, -2.14, -0.769],
  [4, -4.822, 1.357],
  [5, -0.575, -0.291],
  [6, -1.956, -2.547],
];
export function HalfCourt() {
  return (
    <figure className={s.diagram}>
      <svg
        viewBox="0 0 600 404"
        role="img"
        aria-label="Overhead view of the drive and kick. Blue 3 drives into the lane. Defender 5 leaves the right wing. Blue 3 passes back to Blue 2, outside the arc."
      >
        <defs>
          <Arrow name="run" color="var(--blue)" />
          <Arrow name="pass" color="var(--orange)" />
          <Arrow name="help" color="var(--coral)" />
          <linearGradient id="base" x1="0" x2="0" y1="0" y2="1">
            <stop offset=".85" stopColor="white" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </linearGradient>
          <mask id="sidelines">
            <rect width="600" height="400" fill="url(#base)" />
          </mask>
        </defs>
        <g mask="url(#sidelines)" stroke="var(--stroke)" strokeWidth="1.65" fill="none">
          <path d="M22 401V21H578V401" />
          <path fill="var(--wash)" d="M211 21V232H389V21Z" />
          <path d="M211 232a89 89 0 0 0 178 0" transform="translate(75 58) scale(.75)" />
          <path d="M233.25 232A66.75 66.75 0 0 1 366.75 232" strokeDasharray="8 6" />
          <path d="M55.3 21V178A264 264 0 0 0 544.7 178V21" />
          <path d="M255.5 66V78.5a44.5 44.5 0 0 0 89 0V66" />
          <path d="M266.5 64.5H333.5M300 64.5v6" stroke="var(--ink)" strokeWidth="3" />
          <circle cx="300" cy="78.5" r="8.65" stroke="var(--orange)" strokeWidth="2.3" />
        </g>
        <g fill="none" strokeWidth="2.5" strokeLinecap="round">
          <path d="M100 285L255 170" stroke="var(--blue)" markerEnd="url(#run)" />
          <path
            d="M446 229 Q434 108 311 100"
            stroke="var(--coral)"
            strokeDasharray="5 7"
            markerEnd="url(#help)"
          />
          <path d="M297 168 L461 290" stroke="var(--orange)" strokeDasharray="5 7" markerEnd="url(#pass)" />
        </g>
        <text x="111" y="219" fill="var(--blue)">
          Drive
        </text>
        <text x="417" y="105" fill="var(--coral)">
          Help
        </text>
        <text x="415" y="246" fill="var(--orange)">
          Pass
        </text>
        <text x="479" y="355" textAnchor="middle">
          Open three
        </text>
        <circle cx="478.6" cy="304" r="27" stroke="#6698e4" fill="var(--wash)" />
        {positions.map(([jersey, x, y]) => (
          <g key={jersey} transform={`translate(${300 + 36.5 * y},${21 + (1.575 - x) * 36.5})`}>
            <circle
              r="15.6"
              fill={jersey <= 3 ? "#205fc2" : "#ba4a32"}
              stroke="var(--paper)"
              strokeWidth="2"
            />
            <text textAnchor="middle" y="5.6" fill="white" fontSize="16" fontWeight="550">
              {jersey}
            </text>
          </g>
        ))}
        <Ball x={280} y={132} r={8} />
      </svg>
      <figcaption className={s.caption}>
        <i>Fig. 3</i> The drive and kick, from above
      </figcaption>
    </figure>
  );
}

export function Training() {
  return (
    <figure className={s.diagram}>
      <svg
        viewBox="0 0 600 420"
        role="img"
        aria-label="Of 8,000 attempts, 7,208 passed the filters. 5,774 were used for training and 1,434 for model selection. On new smashes, mean velocity error fell from 0.99 to 0.35 metres per second."
      >
        <defs>
          <Arrow name="train" color="var(--muted)" />
        </defs>
        <g stroke="var(--muted)" strokeWidth="1.6" fill="none" markerEnd="url(#train)">
          <path d="M146 101 H214" />
          <path d="M371 101 H405 Q414 101 414 92 V52 Q414 43 423 43 H449" />
          <path d="M371 101 H405 Q414 101 414 110 V150 Q414 159 423 159 H449" />
        </g>
        <g textAnchor="middle">
          {[
            [78, 101, "8,000", "Jumps"],
            [292, 101, "7,208", "Usable trials"],
            [516, 43, "5,774", "Training"],
            [516, 159, "1,434", "Validation"],
          ].map(([x, y, count, label]) => (
            <g key={count} transform={`translate(${x},${y})`}>
              <text className={s.number}>{count}</text>
              <text y="25" className={s.detail}>
                {label}
              </text>
            </g>
          ))}
        </g>
        <path d="M16 224H584" stroke="var(--line)" />
        <text x="16" y="267" fontWeight="500">
          Mean velocity error
        </text>
        <text x="584" y="267" textAnchor="end" className={s.detail}>
          128 test shots
        </text>
        {["Fixed swing", "Trained swing"].map((name, i) => (
          <g key={name} transform={`translate(16,${317 + 54 * i})`}>
            <text y="6">{name}</text>
            <rect
              width={i ? 111 : 314}
              height="17"
              x="148"
              y="-9"
              fill={i ? "var(--blue)" : "var(--stroke)"}
            />
            <text x={i ? 274 : 477} y="6" className={s.detail}>
              {i ? "0.35" : "0.99"} m/s
            </text>
          </g>
        ))}
      </svg>
      <figcaption className={s.caption}>
        <i>Fig. 5</i> Training and testing the smash
      </figcaption>
    </figure>
  );
}
