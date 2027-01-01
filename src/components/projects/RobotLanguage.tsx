import styles from "./RobotLanguage.module.css";

const source = "https://github.com/advayc/vla-sim/blob/main/docs/research.md";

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
          aria-label="Animated diagram of the robot language pipeline; scroll horizontally on small screens"
          tabIndex={0}
        >
          <svg
            viewBox="0 0 600 376"
            role="img"
            aria-labelledby="robot-pipeline-title robot-pipeline-desc"
          >
            <title id="robot-pipeline-title">From an English instruction to joint targets</title>
            <desc id="robot-pipeline-desc">
              The instruction is typed in, split into words, and encoded as numbers by a frozen
              sentence encoder. A policy reads those numbers with a 96 by 96 overhead camera
              image and predicts a skill, a target and a steering action. A controller turns
              that into joints, MuJoCo simulates contact and gravity, Three.js draws the result,
              and the next camera frame feeds back into the policy.
            </desc>
          <defs>
          <marker id="robot-arrow" markerWidth="7" markerHeight="7" refX="5.6" refY="3.5" orient="auto">
          <path d="M1 1 6 3.5 1 6" stroke="var(--muted)" strokeWidth="1.1" fill="none" strokeLinejoin="round"/>
          </marker>
          <clipPath id="robot-say-clip"><rect className={styles.reveal} x="14" y="30" width="272" height="42"/></clipPath>
          </defs>
          <text className={styles.tag} x="16" y="22">01 instruction</text>
          <g clipPath="url(#robot-say-clip)">
          <text className={styles.say} x="16" y="48">walk forward three steps while waving,</text>
          <text className={styles.say} x="16" y="66">then give me a high five</text>
          </g>
          <g>
          <rect className={`${styles.chip} ${styles.tok} ${styles.tok0}`} x="16" y="78" width="30" height="20" rx="4"/><text className={`${styles.chiptext} ${styles.tok} ${styles.tok0}`} x="31" y="91" textAnchor="middle">walk</text>
          <rect className={`${styles.chip} ${styles.tok} ${styles.tok1}`} x="50" y="78" width="46" height="20" rx="4"/><text className={`${styles.chiptext} ${styles.tok} ${styles.tok1}`} x="73" y="91" textAnchor="middle">forward</text>
          <rect className={`${styles.chip} ${styles.tok} ${styles.tok2}`} x="100" y="78" width="36" height="20" rx="4"/><text className={`${styles.chiptext} ${styles.tok} ${styles.tok2}`} x="118" y="91" textAnchor="middle">steps</text>
          <rect className={`${styles.chip} ${styles.tok} ${styles.tok3}`} x="140" y="78" width="46" height="20" rx="4"/><text className={`${styles.chiptext} ${styles.tok} ${styles.tok3}`} x="163" y="91" textAnchor="middle">waving</text>
          <rect className={`${styles.chip} ${styles.tok} ${styles.tok4}`} x="190" y="78" width="52" height="20" rx="4"/><text className={`${styles.chiptext} ${styles.tok} ${styles.tok4}`} x="216" y="91" textAnchor="middle">high five</text>
          </g>
          <text className={styles.tag} x="300" y="118">02 sentence encoder</text>
          <text className={styles.sub} x="300" y="130">all-MiniLM-L6-v2, frozen</text>
          <text className={styles.sub} x="300" y="252">384 numbers per word</text>
          <text className={styles.tag} x="430" y="118">03 policy</text>
          <text className={styles.sub} x="430" y="130">149,450 parameters</text>
          <g className={styles.wire}>
          <path d="M46 98L291 148"/><path d="M96 98L291 176"/><path d="M136 98L291 204"/>
          <path d="M186 98L291 232"/><path d="M242 98L291 190"/>
          </g>
          <g className={styles.wire}>
          <path d="M309 148L421 148"/><path d="M309 148L421 176"/><path d="M309 148L421 204"/><path d="M309 148L421 232"/>
          <path d="M309 176L421 148"/><path d="M309 176L421 176"/><path d="M309 176L421 204"/><path d="M309 176L421 232"/>
          <path d="M309 204L421 148"/><path d="M309 204L421 176"/><path d="M309 204L421 204"/><path d="M309 204L421 232"/>
          <path d="M309 232L421 148"/><path d="M309 232L421 176"/><path d="M309 232L421 204"/><path d="M309 232L421 232"/>
          </g>
          <g className={styles.wire} markerEnd="url(#robot-arrow)">
          <path d="M439 148L505 157"/><path d="M439 176L505 189"/><path d="M439 204L505 221"/>
          </g>
          <path className={styles.wire} d="M378 310L421 236" markerEnd="url(#robot-arrow)"/>
          <circle className={`${styles.node} ${styles.enc0}`} cx="300" cy="148" r="9"/>
          <circle className={`${styles.node} ${styles.enc1}`} cx="300" cy="176" r="9"/>
          <circle className={`${styles.node} ${styles.enc2}`} cx="300" cy="204" r="9"/>
          <circle className={`${styles.node} ${styles.enc3}`} cx="300" cy="232" r="9"/>
          <circle className={`${styles.pnode} ${styles.pol0}`} cx="430" cy="148" r="9"/>
          <circle className={`${styles.pnode} ${styles.pol1}`} cx="430" cy="176" r="9"/>
          <circle className={`${styles.pnode} ${styles.pol2}`} cx="430" cy="204" r="9"/>
          <circle className={`${styles.pnode} ${styles.pol3}`} cx="430" cy="232" r="9"/>
          <rect className={`${styles.out} ${styles.out1}`} x="505" y="146" width="80" height="22" rx="11"/>
          <text className={`${styles.outtext} ${styles.outtext1}`} x="545" y="161" textAnchor="middle">skill</text>
          <rect className={`${styles.out} ${styles.out2}`} x="505" y="178" width="80" height="22" rx="11"/>
          <text className={`${styles.outtext} ${styles.outtext2}`} x="545" y="193" textAnchor="middle">target</text>
          <rect className={`${styles.out} ${styles.out3}`} x="505" y="210" width="80" height="22" rx="11"/>
          <text className={`${styles.outtext} ${styles.outtext3}`} x="545" y="225" textAnchor="middle">steer</text>
          <text className={styles.sub} x="505" y="252">39 skills · 2 targets</text>
          <text className={styles.sub} x="505" y="264">11 steering actions</text>
          <path className={styles.wire} d="M430 241V266H64V292" markerEnd="url(#robot-arrow)"/>
          <rect className={`${styles.ctrl} ${styles.ctrl1}`} x="16" y="292" width="96" height="24" rx="5"/>
          <text className={styles.ctrltext} x="64" y="308" textAnchor="middle">controller</text>
          <rect className={`${styles.ctrl} ${styles.ctrl2}`} x="128" y="292" width="80" height="24" rx="5"/>
          <text className={styles.ctrltext} x="168" y="308" textAnchor="middle">MuJoCo</text>
          <rect className={`${styles.ctrl} ${styles.ctrl3}`} x="224" y="292" width="76" height="24" rx="5"/>
          <text className={styles.ctrltext} x="262" y="308" textAnchor="middle">Three.js</text>
          <g className={styles.wire} markerEnd="url(#robot-arrow)">
          <path d="M112 304H128"/><path d="M208 304H224"/>
          </g>
          <rect className={styles.frame} x="330" y="296" width="48" height="48" rx="4"/>
          <line className={styles.wire} x1="330" y1="320" x2="378" y2="320" opacity=".4"/>
          <line className={styles.wire} x1="354" y1="296" x2="354" y2="344" opacity=".4"/>
          <circle className={styles.camdot} cx="342" cy="310" r="3.4"/>
          <circle className={`${styles.camdot} ${styles.camdot1}`} cx="366" cy="330" r="3.4"/>
          <circle className={`${styles.camdot} ${styles.camdot2}`} cx="370" cy="306" r="3.4"/>
          <rect className={styles.scan} x="331" y="298" width="46" height="1.4"/>
          <text className={styles.sub} x="330" y="358">96 × 96 overhead</text>
          <path className={styles.loop} d="M300 304H330" markerEnd="url(#robot-arrow)"/>
          <text className={styles.sub} x="302" y="292">next frame</text>
          </svg>
        </div>
        <figcaption>
          One instruction through the policy. The encoder and the policy are two ONNX files that
          load with the page; the controller, MuJoCo and Three.js all run in the browser, and the
          next camera frame feeds back into the policy.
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
