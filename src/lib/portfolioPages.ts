import { writings } from "@/content/writing";
import { projects } from "@/lib/projects";

const currentPages = [
  "/",
  "/projects",
  ...projects.map(({ slug }) => `/projects/${slug}`),
  "/writing",
  ...writings.map(({ slug }) => `/writing/${slug}`),
  "/systems",
];

export const indexablePages = [...currentPages, "/privacy"];
const trackedPages = new Set([...currentPages, "/archive", "/versions/1", "/versions/2"]);

/** Validate submitted page paths against the same slugs used by getStaticPaths. */
export function isPublishedPage(path: unknown): path is string {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) return false;
  return trackedPages.has(path === "/" ? path : path.replace(/\/$/, ""));
}
