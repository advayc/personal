export const backgrounds = [
  { name: "black", color: "#000000" },
  { name: "gray", color: "#171717" },
  { name: "cream", color: "#f4f1ea" },
  { name: "white", color: "#ffffff" },
] as const;

export type Background = (typeof backgrounds)[number]["name"];

export const accentColors = [
  { name: "orange", value: "#ff3908" },
  { name: "cyan", value: "#22d3ee" },
  { name: "violet", value: "#a78bfa" },
  { name: "lime", value: "#a3e635" },
  { name: "pink", value: "#f472b6" },
] as const;

export type AccentColor = (typeof accentColors)[number]["name"];
