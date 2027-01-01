import styles from "./RobotLanguage.module.css";

const source = "https://github.com/advayc/vla-sim/blob/main/docs/research.md";

type BoxProps = {
  x: number;
  y: number;
  width: number;
  height: number;
  step: string;
  title: string;
  lines: string[];
  accent?: boolean;
};

function Box({ x, y, width, height, step, title, lines, accent }: BoxProps) {
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx="7"
        fill="var(--wash)"
        stroke={accent ? "var(--accent)" : "var(--line)"}
        strokeWidth={accent ? 1.2 : 1}
      />
      <text className={styles.step} x={x + 14} y={y + 20}>
        {step}
      </text>
      <text className={styles.title} x={x + 14} y={y + 40}>
        {title}
      </text>
      {lines.map((line, index) => (
        <text className={styles.line} key={line} x={x + 14} y={y + 58 + index * 16}>
          {line}
        </text>
      ))}
    </g>
  );
}

export default function RobotLanguage({ stack }: { stack: string }) {
  return (
    <div className={styles.language}>
      <section className="project-description">
        <h2>how it works with the llm</h2>
        <p>
          The language model is a sentence encoder, not a chat model. Each clause of an
          instruction goes through all-MiniLM-L6-v2, which stays frozen and returns 384
          numbers per word. Those numbers are the only thing the robot reads from the
          sentence. Nothing is generated as text, and a repeated phrase is served from a
          cache of 64 clauses.
        </p>
        <p>
          A second network with 149,450 trained parameters takes those numbers along with a
          96 × 96 overhead camera image and the robot’s position and heading. It picks a
          skill from 39 classes, binds up to two colored targets to the words, chooses
          nearer or farther when the sentence asks for a comparison, and selects one of 11
          steering actions. If the best guess scores below 0.5 it says it is unsure instead
          of moving.
        </p>
        <p>
          Both models run in ONNX Runtime Web, so the instruction, the image and the decision
          stay in the browser. A controller turns the decision into joints: fitted gaits and
          inverse kinematics for the two Arduino robots, a diagonal trot for Spot, analytic
          inverse kinematics for the two Panda arms. MuJoCo integrates contact and gravity in
          WebAssembly, Three.js draws the result, and the next camera frame closes the loop.
        </p>
      </section>
      <figure className={styles.figure}>
        <div
          className={styles.scroller}
          role="region"
          aria-label="Robot language pipeline; scroll horizontally on small screens"
          tabIndex={0}
        >
          <svg
            viewBox="0 0 620 480"
            role="img"
            aria-labelledby="robot-language-title robot-language-desc"
          >
            <title id="robot-language-title">From an English instruction to joint targets</title>
            <desc id="robot-language-desc">
              An instruction is encoded into numbers by a frozen sentence encoder. A trained
              policy reads those numbers with a 96 by 96 overhead camera image and the robot’s
              pose, then predicts a skill, targets, a comparison and a steering action. A
              controller converts that into joints, MuJoCo simulates contact and gravity, and
              Three.js draws the result. The next camera frame feeds back into the policy.
            </desc>
            <defs>
              <marker id="robot-language-arrow" markerWidth="7" markerHeight="7" refX="5.6" refY="3.5" orient="auto">
                <path d="M1 1 6 3.5 1 6" stroke="var(--muted)" strokeWidth="1.2" strokeLinejoin="round" fill="none" />
              </marker>
            </defs>
            <Box
              x={186}
              y={18}
              width={418}
              height={64}
              step="01"
              title="instruction"
              lines={["“walk forward three steps while waving, then give me a high five”"]}
            />
            <Box
              x={186}
              y={104}
              width={418}
              height={64}
              step="02"
              title="sentence encoder"
              lines={["all-MiniLM-L6-v2, frozen · 384 numbers per word"]}
              accent
            />
            <Box
              x={186}
              y={190}
              width={418}
              height={96}
              step="03"
              title="policy"
              lines={[
                "149,450 trained parameters",
                "skill from 39 classes · up to two colored targets",
                "nearer or farther · one of 11 steering actions",
              ]}
              accent
            />
            <Box
              x={186}
              y={312}
              width={418}
              height={64}
              step="04"
              title="controller"
              lines={["fitted gaits and inverse kinematics, or an opt-in walking policy"]}
            />
            <Box
              x={186}
              y={398}
              width={418}
              height={64}
              step="05"
              title="MuJoCo and Three.js"
              lines={["contact and gravity in WebAssembly, drawn in the browser"]}
            />
            <Box
              x={16}
              y={190}
              width={140}
              height={96}
              step="06"
              title="camera"
              lines={["96 × 96 RGB", "overhead view", "six colors"]}
            />
            <g fill="none" stroke="var(--muted)" strokeWidth="1.2" markerEnd="url(#robot-language-arrow)">
              <path d="M395 82V104" />
              <path d="M395 168V190" />
              <path d="M395 286V312" />
              <path d="M395 376V398" />
              <path d="M156 238H186" />
            </g>
            <path
              className={styles.feedback}
              d="M186 430H86V286"
              fill="none"
              stroke="var(--muted)"
              strokeWidth="1.2"
              strokeDasharray="4 4"
              markerEnd="url(#robot-language-arrow)"
            />
            <text className={styles.note} x={95} y={421}>
              next camera frame
            </text>
          </svg>
        </div>
        <figcaption>
          One instruction from words to joints. The encoder and the policy are two ONNX files
          that load with the page, so the controller and the physics never leave the browser.
        </figcaption>
      </figure>
      <section className="project-description">
        <p>
          On 120 conversational phrases the retrained network matched the skill, the order of
          the targets and any comparison on 112, up from 99 with the previous weights.
          Requests outside its vocabulary come back as an explanation instead of motion.
        </p>
        <p>
          <a href={source}>Training and evaluation notes</a>
        </p>
        <div className="built-with">
          <span>built with</span>
          <span>{stack}</span>
        </div>
      </section>
    </div>
  );
}
