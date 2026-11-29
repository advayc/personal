import ProjectVideo from "@/components/ProjectVideo";
import HoverVideo from "./HoverVideo";
import styles from "./ChessCaseStudy.module.css";

const root = "/projects/chess-tile-cnn";

export default function ChessCaseStudy() {
  return (
    <div className={styles.study}>
      <section className={styles.lead}>
        <p className={styles.eyebrow}>CHESS ENGINE / BETTERTILE</p>
        <h1>From a screenshot to the next move.</h1>
        <p className={styles.dek}>A chess analysis app with full game review, Stockfish analysis, and a neural network I trained to read the board.</p>
        <div className={styles.links}>
          <a href="https://github.com/advayc/chess-classifier">Source code ↗</a>
          <a href="https://www.npmjs.com/package/@advayc/chess-engine">Engine npm ↗</a>
          <a href="https://www.npmjs.com/package/@advayc/chess-tile-cnn">Classifier npm ↗</a>
          <a href="https://huggingface.co/advaycc/bettertile-chess-classifier">Model on Hugging Face ↗</a>
          <a href="https://github.com/advayc/chess-classifier/releases/download/chess-tile-cnn-v0.2.0/advayc-bettertile-0.2.0.tgz">BetterTile package ↗</a>
          <a href={`${root}/report.pdf`}>Read the paper ↗</a>
        </div>
      </section>
      <figure className={styles.hero}>
        <ProjectVideo src="/projects/chess-tile-cnn-demo.mp4" poster="/projects/chess-tile-cnn-poster.png" alt="The chess engine reads a screenshot, suggests a move, and imports a Chess.com game" />
        <figcaption>The engine in use: screenshot analysis and a Chess.com game review.</figcaption>
      </figure>
      <section className={styles.section}>
        <div className={styles.sectionHeading}><span>01 / THE APP</span><h2>One workspace for positions and games</h2></div>
        <div className={styles.copy}><p>Chess Engine runs Stockfish 19 in the browser. Load a screenshot, FEN or PGN, or arrange a board by hand to see the best move and alternative lines. For a screenshot, check the detected pieces, side to move and castling rights before analysis.</p><p>For game review, import a Chess.com or Lichess username or game link, paste PGN, or load a file. The app analyzes the moves, shows classifications and accuracy, and lets you explore variations. Game history also estimates a rating from recent results.</p><p className={styles.command}><code>npx @advayc/chess-engine</code> <span>Node.js 20.19+ or 22.12+</span></p><p>The published classifier npm package and BetterTile release tarball contain the tile classifier; the current board finder is in the repository source.</p></div>
      </section>
      <section className={styles.section}>
        <div className={styles.sectionHeading}><span>02 / VISION</span><h2>Reading the board, one square at a time</h2></div>
        <div className={styles.copy}><p>Before Stockfish can search, the image has to become a position. BetterTile’s board finder searches the grayscale image for an 8 × 8 grid; a browser worker samples it into 64 tiles. BetterTile scores every tile in a single batch as empty or one of 12 piece and color combinations.</p><p>The app shows detection boxes and flags uncertain squares for review. The finder checks small shifts of the grid and lowers confidence when a square’s label changes. Pawn direction helps infer orientation; without pawns, White remains at the bottom. The player confirms the position before analysis.</p></div>
      </section>
      <figure className={styles.visual}><img src={`${root}/chess-scan.gif`} alt="BetterTile labels pieces on a Chess.com board" /><figcaption>BetterTile’s detection overlay on a Chess.com board.</figcaption></figure>
      <figure className={styles.visual}><img src={`${root}/pipeline.png`} alt="Screenshot detection pipeline from input image through grayscale tiles to labeled pieces" /><figcaption>From screenshot to sampled grid to a position with detection labels.</figcaption></figure>
      <section className={styles.section}>
        <div className={styles.sectionHeading}><span>03 / THE MODEL</span><h2>What the network learns</h2></div>
        <div className={styles.copy}><p>I trained BetterTile from scratch on rendered pieces, varying the board texture, piece size, placement, lighting and annotations. Four convolutional layers build features from each 32 × 32 tile; pooling reduces the grid before a small dense layer produces 13 class scores.</p><p>The illustration follows a real knight tile through the released model’s activations. The model runs through ONNX Runtime Web in a single-threaded WebAssembly worker.</p></div>
      </section>
      <figure className={styles.visual}><img src={`${root}/architecture.png`} alt="A knight tile passes through feature maps to three class probabilities" /><figcaption>Intermediate activations from the released model.</figcaption></figure>
      <section className={styles.section}>
        <div className={styles.sectionHeading}><span>04 / THE BENCHMARK</span><h2>Better reads, measured on the same boards</h2></div>
        <div className={styles.copy}><p>In the historical v0.2.0 benchmark, using Fenshot as the board finder, BetterTile read 145 of 155 labeled boards exactly; Fenshot 0.1.6 read 123. An exact read requires all 64 squares to match. BetterTile flagged all 10 incorrect reads for review.</p><p>On an Apple M3, its median paired warm full scan was 2.84× faster using the same board-finding algorithm. This is a historical comparison, not a timing result for the current finder; the timings exclude image decode, model startup, rendering and Stockfish.</p></div>
      </section>
      <p className={styles.note}>The app now uses BetterTile’s own finder. On the same 155 boards in a Node CPU accuracy test, 106 were exact without flags and 40 more were exact with flags; nine were wrong and all nine were flagged. All 25 non-board images were rejected. This test did not compare timings.</p>
      <div className={styles.stats}><div><strong>145 / 155</strong><span>exact boards · BetterTile</span></div><div><strong>123 / 155</strong><span>exact boards · Fenshot</span></div><div><strong>2.84×</strong><span>median paired warm scan speedup</span></div></div>
      <figure className={styles.hero}><HoverVideo src={`${root}/comparison.mp4`} poster={`${root}/demo-poster.png`} /><figcaption>Hover or focus to play · measured scans replayed at one-fifth speed; each clock stops at its recorded time.</figcaption></figure>
      <div className={styles.visualGrid}><figure><img src={`${root}/benchmark.png`} alt="Inference and full scan timings for the classifiers" /><figcaption>Warm inference and full scan timings.</figcaption></figure><figure><img src={`${root}/accuracy.png`} alt="Board failure and warning rates across classifiers" /><figcaption>Exact-board failures and confidence warnings.</figcaption></figure></div>
      <section className={styles.section}>
        <div className={styles.sectionHeading}><span>05 / GAME REVIEW</span><h2>Moves, accuracy and rating estimates</h2></div>
        <div className={styles.copy}><p>Stockfish searches up to three lines for each position. The review compares the played move’s estimated win chance with the best line and assigns labels such as Book, Best, Great or Brilliant; the move labels contribute to accuracy and a rough game-rating estimate.</p><p>Game history separately estimates Elo from results and opponent ratings in up to 50 recent games in the same rating pool, using the Elo expected-score curve. It reports a 95% model range, or a one-sided bound for all wins or all losses. Chess.com games include an 18-point adjustment for White, based on <a href="https://hdsr.mitpress.mit.edu/pub/ex6vbavk/release/2">Jeffrey Rosenthal’s analysis</a>; other games use 12 points. This is a model estimate, not an official rating.</p></div>
      </section>
      <section className={styles.section}>
        <div className={styles.sectionHeading}><span>06 / LIMITS & DETAILS</span><h2>Where it still struggles</h2></div>
        <div className={styles.copy}><p>Unusual piece styles remain difficult: XKCD pieces accounted for most BetterTile errors in this benchmark. Confidence is a useful warning, not a guarantee. The benchmark includes rendered and upstream screenshots; only Chessboart was held out of BetterTile training among the themed cohorts.</p><p>Explore the full methods, per-image results, examples and reproduction instructions in the <a href="https://github.com/advayc/chess-classifier/tree/main/docs/vision">vision README</a>, or read the <a href={`${root}/report.pdf`}>short report</a>.</p></div>
      </section>
      <figure className={styles.visual}><img src={`${root}/examples.png`} alt="Examples of classified chessboards including difficult piece styles" /><figcaption>Sample reads across board and piece styles.</figcaption></figure>
    </div>
  );
}
