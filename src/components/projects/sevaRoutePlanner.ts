export type Place = { name: string; lat: number; lon: number };
export type Goal = "total" | "longest";

const drivers = [
  {
    kitchen: { name: "Ontario Khalsa Darbar", lat: 43.6766932, lon: -79.6775452 },
    finish: { name: "Volunteer A endpoint", lat: 43.722, lon: -79.805 },
  },
  {
    kitchen: { name: "Sikh Spiritual Centre Toronto", lat: 43.7382275, lon: -79.6034417 },
    finish: { name: "Volunteer B endpoint", lat: 43.68, lon: -79.77 },
  },
] as const;

const stops: Place[] = [
  { name: "A", lat: 43.703, lon: -79.777 },
  { name: "B", lat: 43.673, lon: -79.754 },
  { name: "C", lat: 43.739, lon: -79.714 },
  { name: "D", lat: 43.688, lon: -79.693 },
  { name: "E", lat: 43.714, lon: -79.658 },
];

function distance(a: Place, b: Place) {
  const radians = Math.PI / 180;
  const latitude = (b.lat - a.lat) * radians / 2;
  const longitude = (b.lon - a.lon) * radians / 2;
  const h = Math.sin(latitude) ** 2 +
    Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * Math.sin(longitude) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export type Route = { points: Place[]; legs: number[]; length: number };
type Plan = { routes: Route[]; total: number; longest: number };
export type SearchStep = {
  plan: Plan;
  best: Plan;
  checked: number;
  status: "baseline" | "candidate" | "improvement" | "result";
};

function makePlan(first: Place[], second: Place[]): Plan {
  const routes = [first, second].map((assigned, index) => {
    const { kitchen, finish } = drivers[index];
    const points = [kitchen, ...assigned, finish];
    const legs = points.slice(1).map((point, i) => distance(points[i], point));
    return { points, legs, length: legs.reduce((sum, leg) => sum + leg, 0) };
  });
  return { routes, total: routes[0].length + routes[1].length, longest: Math.max(routes[0].length, routes[1].length) };
}

function* permutations(remaining: Place[], prefix: Place[] = []): Generator<Place[]> {
  if (remaining.length === 0) yield prefix;
  for (const point of remaining) {
    yield* permutations(remaining.filter((other) => other !== point), [...prefix, point]);
  }
}

function compare(goal: Goal, candidate: Plan, best: Plan) {
  const secondary = goal === "total" ? "longest" : "total";
  const difference = candidate[goal] - best[goal];
  return Math.abs(difference) < 1e-9 ? candidate[secondary] - best[secondary] : difference;
}

function search(goal: Goal): SearchStep[] {
  const baseline = makePlan([stops[0], stops[2], stops[4]], [stops[1], stops[3]]);
  let best = baseline;
  let checked = 0;
  const steps: SearchStep[] = [{ plan: baseline, best, checked, status: "baseline" }];
  for (const order of permutations(stops)) {
    // Five stops and a three-stop limit per volunteer permit these two splits.
    for (const split of [2, 3]) {
      const plan = makePlan(order.slice(0, split), order.slice(split));
      checked++;
      if (compare(goal, plan, best) < -1e-9) {
        best = plan;
        steps.push({ plan, best, checked, status: "improvement" });
      } else if (checked === 2 || checked % 60 === 0) {
        steps.push({ plan, best, checked, status: "candidate" });
      }
    }
  }
  steps.push({ plan: best, best, checked, status: "result" });
  return steps;
}

export const searches = { total: search("total"), longest: search("longest") };
export const maxCandidates = searches.total[searches.total.length - 1].checked;

// The fixed basemap and overlay share this Web Mercator camera.
const mapWorldSize = 512 * 2 ** 10.65;
function mercatorY(latitude: number) {
  return Math.asinh(Math.tan(latitude * Math.PI / 180)) / (2 * Math.PI);
}

export function position(point: Place) {
  return {
    x: 335 + (point.lon + 79.705) / 360 * mapWorldSize,
    y: 179 + (mercatorY(43.708) - mercatorY(point.lat)) * mapWorldSize,
  };
}

export function driverPosition(route: Route, travelled: number) {
  let index = 0;
  while (index < route.legs.length - 1 && travelled > route.legs[index]) {
    travelled -= route.legs[index];
    index++;
  }
  const start = position(route.points[index]);
  const end = position(route.points[index + 1]);
  const fraction = Math.min(1, travelled / route.legs[index]);
  return {
    x: start.x + (end.x - start.x) * fraction,
    y: start.y + (end.y - start.y) * fraction,
    angle: Math.atan2(end.y - start.y, end.x - start.x) * 180 / Math.PI,
  };
}
