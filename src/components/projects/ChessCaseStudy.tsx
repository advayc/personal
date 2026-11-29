import ProjectImage from "@/components/ProjectImage";
import ProjectVideo from "@/components/ProjectVideo";
import HoverVideo from "./HoverVideo";
import styles from "./ChessCaseStudy.module.css";

const root = "/projects/chess-tile-cnn";

export default function ChessCaseStudy() {
  return (
    <div className={styles.study}>
      <figure className={`project-demo ${styles.reviewDemo}`}>
        <ProjectVideo
          src={`${root}/game-review-demo.mp4`}
          poster={`${root}/game-review-demo.webp`}
          alt="Chess Engine game review walkthrough"
        />
        <figcaption>Step through the Opera Game to see how Stockfish classifies moves and suggests alternatives.</figcaption>
      </figure>
      <section className="project-description">
        <h2>Reading the board, one square at a time</h2>
        <p>Before Stockfish can search, the image has to become a position. BetterTile’s board finder searches the grayscale image for an 8 × 8 grid; a browser worker samples it into 64 tiles. BetterTile scores every tile in a single batch as empty or one of 12 piece and color combinations.</p>
        <p>The app shows detection boxes and flags uncertain squares for review. The finder checks small shifts of the grid and lowers confidence when a square’s label changes. Pawn direction helps infer orientation; without pawns, White remains at the bottom. The player confirms the position before analysis.</p>
      </section>
      <figure className="project-demo">
        <ProjectImage
          src={`${root}/chess-scan.gif`}
          alt="BetterTile labels pieces on a Chess.com board"
          width={880}
          height={520}
          sizes="(max-width: 1088px) calc(100vw - 48px), 1040px"
        />
        <figcaption>BetterTile’s detection overlay on a Chess.com board.</figcaption>
      </figure>
      <figure className="project-demo">
        <ProjectImage
          src={`${root}/pipeline.png`}
          alt="Screenshot detection pipeline from input image through grayscale tiles to labeled pieces"
          width={1280}
          height={578}
          sizes="(max-width: 1088px) calc(100vw - 48px), 1040px"
        />
        <figcaption>From screenshot to sampled grid to a position with detection labels.</figcaption>
      </figure>
      <section className="project-description">
        <h2>What the network learns</h2>
        <p>I trained BetterTile from scratch on rendered pieces, varying the board texture, piece size, placement, lighting and annotations. Four convolutional layers build features from each 32 × 32 tile; pooling reduces the grid before a small dense layer produces 13 class scores.</p>
        <p>The illustration follows a real knight tile through the released model’s activations. The model runs through ONNX Runtime Web in a single-threaded WebAssembly worker.</p>
      </section>
      <figure className="project-demo">
        <ProjectImage
          src={`${root}/architecture.png`}
          alt="A knight tile passes through feature maps to three class probabilities"
          width={1280}
          height={482}
          sizes="(max-width: 1088px) calc(100vw - 48px), 1040px"
        />
        <figcaption>Intermediate activations from the released model.</figcaption>
      </figure>
      <section className="project-description">
        <h2>Better reads, measured on the same boards</h2>
        <p>In the historical v0.2.0 benchmark, using Fenshot as the board finder, BetterTile read 145 of 155 labeled boards exactly; Fenshot 0.1.6 read 123. An exact read requires all 64 squares to match. BetterTile flagged all 10 incorrect reads for review.</p>
        <p>On an Apple M3, its median paired warm full scan was 2.84× faster using the same board-finding algorithm. This is a historical comparison, not a timing result for the current finder; the timings exclude image decode, model startup, rendering and Stockfish.</p>
        <p>The app now uses BetterTile’s own finder. On the same 155 boards in a Node CPU accuracy test, 106 were exact without flags and 40 more were exact with flags; nine were wrong and all nine were flagged. All 25 non-board images were rejected. This test measured accuracy only.</p>
      </section>
      <figure className="project-demo">
        <HoverVideo src={`${root}/comparison.mp4`} poster={`${root}/demo-poster.png`} />
        <figcaption>Measured scans replay at one-fifth speed. Each clock stops at its recorded time.</figcaption>
      </figure>
      <section className="project-description">
        <h2>Moves, accuracy and rating estimates</h2>
        <p>Stockfish searches up to three lines for each position. The review compares the played move’s estimated win chance with the best line and assigns labels such as Book, Best, Great or Brilliant; the move labels contribute to accuracy and a rough game-rating estimate.</p>
        <p>Game history separately estimates Elo from results and opponent ratings in up to 50 recent games in the same rating pool, using the Elo expected-score curve. It reports a 95% model range, or a one-sided bound for all wins or all losses. Chess.com games include an 18-point adjustment for White, based on <a href="https://hdsr.mitpress.mit.edu/pub/ex6vbavk/release/2">Jeffrey Rosenthal’s analysis</a>; other games use 12 points. This is a model estimate, not an official rating.</p>
      </section>
    </div>
  );
}
