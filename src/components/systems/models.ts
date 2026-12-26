export type GearLock = "ring" | "carrier" | "sun";
/** Willis: Ns(ws-wc) + Nr(wr-wc) = 0. The sun is input except when locked. */
export function planetarySpeeds(lock: GearLock, input: number) {
  const sun = lock === "sun" ? 0 : input;
  const ring = lock === "ring" ? 0 : lock === "sun" ? input : -input / 3;
  const carrier = (18 * sun + 54 * ring) / 72;
  const planetRelative = -(sun - carrier); // Nsun = Nplanet = 18.
  return {
    sun,
    ring,
    carrier,
    planetRelative,
    planet: carrier + planetRelative,
  };
}
