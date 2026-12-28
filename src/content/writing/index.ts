/** Register a Markdown article here to publish it on /writing. */
export type WritingEntry = {
  slug: string;
  title: string;
  markdownFile: string;
  date?: string;
  summary?: string;
  pdfFile?: string;
};

export const writings: WritingEntry[] = [
  {
    slug: "robot",
    title: "Teaching robots to play sports",
    markdownFile: "robot.md",
    date: "2026-12-27",
    summary: "How I trained simulated robots to play six sports, from a basketball jump shot to a two-handed catch.",
  },
  {
    slug: "lossy-compression",
    title: "Lossy Compression Algorithms",
    markdownFile: "lossy-compression.md",
    date: "2026-10-22",
    summary: "Essay on Lossy Compression Algorithms (modified my ib EE)",
    pdfFile: "/ee.pdf",
  },
];

export function getWriting(slug: string) {
  return writings.find((entry) => entry.slug === slug);
}

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
});

export function formatWritingDate(date: string) {
  return dateFormat.format(new Date(date));
}
