import type { GetStaticPaths, GetStaticProps } from "next";
import ProjectImage from "@/components/ProjectImage";
import ProjectVideo from "@/components/ProjectVideo";
import dynamic from "next/dynamic";
import Link from "next/link";
import { FiArrowDown, FiArrowLeft, FiArrowUpRight } from "react-icons/fi";
import SiteLayout from "@/components/SiteLayout";
import { projects, type Project } from "@/lib/projects";

const RobotShowcase = dynamic(() => import("@/components/projects/RobotShowcase"));
const ChessCaseStudy = dynamic(() => import("@/components/projects/ChessCaseStudy"));
const PsychologySession = dynamic(() => import("@/components/projects/PsychologySession"));
const GqSlides = dynamic(() => import("@/components/projects/GqSlides"));
const GqAtlasShowcase = dynamic(() => import("@/components/projects/GqAtlasShowcase"));
const GqAtlasDetails = dynamic(() => import("@/components/projects/GqAtlasDetails"));
const SevaShowcase = dynamic(() => import("@/components/projects/MobileProjects").then((module) => module.SevaShowcase));
const SpyShowcase = dynamic(() => import("@/components/projects/MobileProjects").then((module) => module.SpyShowcase));
const SevaRouting = dynamic(() => import("@/components/projects/SevaRouting"));
const NumsShowcase = dynamic(() => import("@/components/projects/NumsShowcase"));

export default function ProjectPage({ project }: { project: Project }) {
  const appProject = project.slug === "seva-eats" || project.slug === "spy";

  const intro = (
    <header className="page-intro">
      <div className="project-title-line">
        <h1>{project.title}</h1>
        <time>{project.year}</time>
      </div>
      <p>{project.summary}</p>
      <div className="project-links">
        {appProject && project.demo && (
          <a href="#demo">watch demo <FiArrowDown aria-hidden="true" /></a>
        )}
        {project.url && (
          <a href={project.url}>
            {project.urlLabel || "visit project"} <FiArrowUpRight aria-hidden="true" />
          </a>
        )}
        {project.github && (
          <a href={project.github}>
            GitHub <FiArrowUpRight aria-hidden="true" />
          </a>
        )}
        {project.links?.map((link) => (
          <a key={link.href} href={link.href}>
            {link.label} <FiArrowUpRight aria-hidden="true" />
          </a>
        ))}
      </div>
    </header>
  );

  return (
    <SiteLayout title={project.title} description={project.summary} wide>
      <Link className="back-link" href="/projects">
        <FiArrowLeft aria-hidden="true" /> all projects
      </Link>
      <article className={`project-article${appProject ? " app-project" : ""}`}>
        {project.slug === "seva-eats" ? <SevaShowcase>{intro}</SevaShowcase>
          : project.slug === "spy" ? <SpyShowcase>{intro}</SpyShowcase> : intro}
        {project.demo && <ProjectVideo key={project.slug} project={project} priority={!appProject} />}
        {project.slug === "robot" && <RobotShowcase />}
        {project.slug === "chess-tile-cnn" ? <ChessCaseStudy /> : (
          <section className="project-description">
            <h2>{project.slug === "robot" ? "how it works" : "about the project"}</h2>
            {project.description.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            {project.slug === "robot" && (
              <figure className="project-demo">
                <img src="/projects/robot/control-loop.svg" alt="Diagram showing how instructions and camera images become simulated robot movements" loading="lazy" style={{ width: "100%", height: "auto" }} />
                <figcaption>From instructions and camera observations to robot movement and feedback.</figcaption>
              </figure>
            )}
            {project.slug === "ib-psychology" && <PsychologySession />}
            {project.stack && (
              <div className="built-with">
                <span>built with</span>
                <span>{project.stack}</span>
              </div>
            )}
          </section>
        )}
        {project.image && (
          <figure className={project.slug === "67-detector" ? "project-demo photo-demo" : "project-demo"}>
            <ProjectImage
              className="project-hero-image"
              src={project.image}
              alt={project.imageAlt || project.title}
              width={project.imageWidth || 1440}
              height={project.imageHeight || 900}
              sizes={project.slug === "67-detector"
                ? "(max-width: 588px) calc(100vw - 48px), 540px"
                : "(max-width: 1088px) calc(100vw - 48px), 1040px"}
            />
            {project.imageCaption && <figcaption>{project.imageCaption}</figcaption>}
          </figure>
        )}
        {project.slug === "gq-atlas" && <GqAtlasShowcase />}
        {project.slug === "wrapped" && (
          <section className="wrapped-how" aria-labelledby="wrapped-how-title">
            <h2 id="wrapped-how-title">how it works</h2>
            <ol>
              <li>
                <span aria-hidden="true">01</span>
                <div>
                  <h3>run one command</h3>
                  <p>
                    Run one <code>curl</code> command in Terminal. It starts the
                    Go program with <code>go run</code>, so there is no separate
                    script to install or save. Wrapped reads{" "}
                    <code>~/Library/Messages/chat.db</code> and Address Book
                    contacts to match messages with names.
                  </p>
                </div>
              </li>
              <li>
                <span aria-hidden="true">02</span>
                <div>
                  <h3>pick a timeframe</h3>
                  <p>
                    Choose a timeframe and Wrapped analyzes message totals,
                    reply times, streaks, double texts, and more. It turns the
                    collected data into a self-contained HTML slideshow.
                  </p>
                </div>
              </li>
            </ol>
          </section>
        )}
        {project.slug === "seva-eats" && <SevaRouting />}
        {project.slug === "gq-atlas" && <GqAtlasDetails />}
        {project.slug === "gq-planets" && <GqSlides />}
        {project.slug === "nums" && <NumsShowcase />}
        {project.gallery && (
          <div className="project-gallery">
            {project.gallery.map((item) => (
              <figure key={item.src}>
                <ProjectImage
                  src={item.src}
                  alt={item.alt}
                  width={item.width || 1200}
                  height={item.height || 800}
                  sizes="(max-width: 740px) 90vw, 680px"
                />
                <figcaption>{item.caption}</figcaption>
              </figure>
            ))}
          </div>
        )}
      </article>
    </SiteLayout>
  );
}
export const getStaticPaths: GetStaticPaths = async () => ({
  paths: projects.map((p) => ({ params: { slug: p.slug } })),
  fallback: false,
});
export const getStaticProps: GetStaticProps = async ({ params }) => {
  const match = projects.find((p) => p.slug === params?.slug);
  if (!match) return { notFound: true };
  const { shareImage, ...project } = match;
  return {
    props: {
      project,
      ...(shareImage ? { shareImage } : {}),
    },
  };
};
