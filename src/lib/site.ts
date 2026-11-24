export const SITE_ORIGIN = "https://www.advay.ca";
export const SITE_NAME = "Advay Chandorkar";
export const HOME_TITLE = "Advay Chandorkar | Software Projects and Writing";
export const HOME_DESCRIPTION = "Advay Chandorkar’s software projects, technical writing, and work on AI tools at Magic Hour while studying computer engineering at Queen’s University.";

/** All indexable pages use path-based URLs. Campaign tags, fragments and trailing slashes are navigation details. */
export function pageUrl(asPath: string) {
  const path = asPath.split(/[?#]/, 1)[0].replace(/\/+$/, "");
  return SITE_ORIGIN + (path || "/");
}
