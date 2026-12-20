import ProjectImage from "@/components/ProjectImage";
import { DemoPlayer } from "@/components/ProjectVideo";
import styles from "./ChessCaseStudy.module.css";

const root = "/projects/chess-tile-cnn";
const source = "https://github.com/advayc/chess-classifier";
const scanImageSizes = "(max-width: 788px) calc((100vw - 64px) / 2), 358px";

export default function ChessCaseStudy() {
  return (
    <div className={styles.study}>
      <section className="project-description">
        <h2>Game review with Stockfish 19</h2>
        <p>Import a Chess.com or Lichess game by username or link, or load a PGN. Stockfish runs in a browser worker and returns up to three candidate lines. Play a different move on the board to see how the position changes, then return to the original game.</p>
        <p>The review shows an evaluation graph, move classifications, accuracy and estimated performance ratings. Game history can also estimate Elo from your results and opponent ratings across up to 50 recent games in the same rating pool.</p>
        <a href="https://chess.advay.ca/review?example=opera">Replay the Opera Game</a>
      </section>
      <figure className="project-demo">
        <ProjectImage
          src={`${root}/opera-game-review.webp`}
          alt="BetterTile labels Paul Morphy’s queen sacrifice on b8 Brilliant in the Opera Game move list."
          width={1600}
          height={900}
          sizes="(max-width: 1088px) calc(100vw - 48px), 1040px"
        />
        <figcaption>Morphy’s 16.Qb8+ gives up the queen to set up mate with the rook.</figcaption>
      </figure>
      <section className="project-description">
        <h2>From screenshot to editable position</h2>
        <p>Drop or paste a full 2D board screenshot into Position. BetterTile reads it on your device and shows the pieces it found. You can also paste FEN, load PGN or arrange the board by hand.</p>
        <p>Review flagged squares and confirm the viewing side, whose turn it is, castling rights and en passant. Once the position is ready, step through a Stockfish line or restart the search from a move in that line.</p>
        <a href="https://chess.advay.ca/position?example=bishop">Try the Italian Game example</a>
      </section>
      <div className={styles.scanPair}>
        <figure>
          <ProjectImage
            src={`${root}/scan-labeled.webp`}
            alt="A green Chess.com board with detection boxes around the pieces in an Italian Game position."
            width={560}
            height={560}
            sizes={scanImageSizes}
          />
          <figcaption>Piece labels on the uploaded board</figcaption>
        </figure>
        <figure>
          <ProjectImage
            src={`${root}/scan-decoded.webp`}
            alt="The same Italian Game position rebuilt with blue squares and classic pieces."
            width={560}
            height={560}
            sizes={scanImageSizes}
          />
          <figcaption>The reconstructed board ready to edit</figcaption>
        </figure>
      </div>
      <section className="project-description">
        <h2>The BetterTile 0.4 reader</h2>
        <p>The board finder checks for seven evenly spaced grid lines on each axis, then samples the 64 squares at 32 × 32 pixels each. The new model uses the rest of the board as context for each square. A second model helps with low-confidence reads, and a separate network reads the printed coordinates to help infer the viewing side.</p>
        <p>I trained the piece classifiers in PyTorch on 90,112 rendered boards and 589,824 individual squares. They run in the browser through ONNX Runtime Web. The reader checks four slightly shifted crops when a square is ambiguous.</p>
        <a href={`${source}/tree/main/packages/bettertile`}>Reader source and model weights</a>
      </section>
      <section className="project-description">
        <h2>Accuracy and scan time</h2>
        <table className={styles.benchmarks}>
          <caption>Paired grayscale test on 6,144 rendered screenshots</caption>
          <thead>
            <tr>
              <th scope="col">Measurement</th>
              <th scope="col">Version 0.3</th>
              <th scope="col">Version 0.4</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">All 64 squares correct</th>
              <td>4,705</td>
              <td>6,136</td>
            </tr>
            <tr>
              <th scope="row">All squares and viewing side correct</th>
              <td>4,556</td>
              <td>6,085</td>
            </tr>
            <tr>
              <th scope="row">Median warm scan</th>
              <td>766.34 ms</td>
              <td>9.82 ms</td>
            </tr>
          </tbody>
        </table>
        <p>The test used familiar artwork. On an Apple M3, the median paired speedup was <strong>70.7×</strong>. The timer covers grid finding, sampling, classification and retries. It starts from a grayscale image and ends before orientation.</p>
        <p>On 156 positions rendered in Chrome, the warmed browser worker was <strong>25.6×</strong> faster by the median of paired times, including decoding, resizing and orientation. It read every square correctly on 152 boards, up from 129. After tall pieces were fitted inside their squares, a replay got all 156 placements right. Five still needed orientation correction.</p>
        <a href={`${source}/tree/main/docs/vision/v4`}>Benchmark methods and results</a>
      </section>
      <section className="project-description">
        <h2>Three readers on the original benchmark</h2>
        <p>On the historical 155-board set, Fenshot 0.1.6 read 123 boards exactly and BetterTile 0.2 read 145. BetterTile 0.4 got all 155 on a regression replay. This benchmark requires a match on all 64 squares and the viewing side.</p>
      </section>
      <DemoPlayer
        title="Three-reader comparison"
        src={`${root}/three-reader-comparison.mp4`}
        poster={`${root}/three-reader-comparison-poster.webp`}
        duration={25}
        caption="Three readers scan the same four screenshots. Each clock replays a separate Apple M3 run at one-fifth speed."
      />
    </div>
  );
}
