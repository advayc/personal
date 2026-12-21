import { useState } from "react";
import ProjectImage from "@/components/ProjectImage";
import styles from "./PsychologySession.module.css";

const steps = [
  {
    id: "start",
    label: "Start",
    description: "The instructor starts round one. Maya gets Noah, and Iris gets Luca. Both pairs discuss the same question.",
    instructor: "Round one pairings. Noah with Maya and Iris with Luca.",
    student: "Maya’s partner is Noah. The question asks who in class she’d want as a teammate in a zombie apocalypse.",
  },
  {
    id: "change",
    label: "Swap a pair",
    description: "The instructor picks Maya as Iris’s new partner. Luca takes Maya’s place with Noah. The question stays the same.",
    instructor: "Updated round one pairings. Noah with Luca and Iris with Maya.",
    student: "Maya’s partner changes to Iris. They keep the zombie apocalypse question.",
  },
  {
    id: "switch",
    label: "Next round",
    description: "The instructor taps Switch Partners to start round two. Maya gets Luca and a new question about growing up.",
    instructor: "Round two pairings. Iris with Noah and Maya with Luca.",
    student: "Maya’s partner is Luca. The question asks what she’d change if she could redo her childhood.",
  },
  {
    id: "reset",
    label: "Reset",
    description: "Full Reset clears the lobby and all pairings. Everyone returns to the join screen.",
    instructor: "The instructor’s lobby is empty and the start button is disabled.",
    student: "Maya’s phone shows the name field and Enter Lobby button again.",
  },
];

export default function PsychologySession() {
  const [step, setStep] = useState(steps[0]);

  return (
    <div className={styles.details}>
      <section aria-labelledby="session-heading">
        <h2 id="session-heading">replay the sample session</h2>
        <div className={styles.actions} role="group" aria-label="Replay the sample session">
          {steps.map((action) => (
            <button
              key={action.id}
              type="button"
              aria-pressed={step.id === action.id}
              onClick={() => setStep(action)}
            >
              {action.label}
            </button>
          ))}
        </div>
        <p aria-live="polite">{step.description}</p>
        <div className={styles.screens}>
          {(["instructor", "student"] as const).map((role) => (
            <figure key={role}>
              <figcaption>{role === "instructor" ? "Instructor" : "Maya’s phone"}</figcaption>
              <ProjectImage
                src={`/projects/ib-psychology/${step.id}-${role}.webp`}
                alt={step[role]}
                width={896}
                height={704}
                sizes="(max-width: 620px) calc(100vw - 48px), (max-width: 788px) calc(50vw - 34px), 360px"
              />
            </figure>
          ))}
        </div>
      </section>

      <section>
        <h2>how the screens stay in sync</h2>
        <p>
          I store the round, question and pairings in Neon Postgres. TanStack Query polls
          the activity API every two seconds on the admin dashboard and every three seconds
          on students’ phones. A mid-round swap shows up on the next poll.
        </p>
        <p>
          Each phone sends a heartbeat every 15 seconds. When the instructor starts a new
          round, the app shuffles everyone who checked in within the last five minutes.
        </p>
      </section>

      <section>
        <h2>study materials</h2>
        <p>
          The <a href="https://psych.advay.ca/learn">study guide</a> brings together DSM-5
          notes, a case study and an overview of treatments. The{" "}
          <a href="https://psych.advay.ca/revision">Exam Revision Hub</a> connects the
          Rosenhan and Copeland studies to factors that affect diagnosis and includes
          tips for writing exam responses.
        </p>
      </section>
    </div>
  );
}
