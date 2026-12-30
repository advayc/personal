import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import {
  badminton,
  baseballBat,
  basket,
  basketball,
  goal,
  matchBall,
  tableTennis,
  volleyballNet,
} from "./equipment";

import { clips, type Clip } from "./clips";
type Frame = { pose: number[][]; ball: number[]; bat: number[]; racket: number[]; shuttle: number[] };
type Replay = {
  scale: number;
  fps: number;
  links: string[];
  frames: Frame[];
  release: number;
  contact: number;
  score: number;
  barrel: number;
  exit?: number;
};
export type Point = [number, number];

const root = "/robot-motion/";
const V = T.Vector3;
const Q = T.Quaternion;
const width = 660;
// The cameras use the simulator's coordinates. Each one frames just the
// participant involved in the contact, with room for the measured path.
const views: Record<Clip, { center: number[]; eye: number[]; span: number; first?: number }> = {
  shot: { center: [-1.92, 1.02, 2.03], eye: [-1.35, -9, 1.92], span: 7.13 },
  strike: { center: [0.27, 1.35, 1.79], eye: [9, 3.45, 1.44], span: 5.45 },
  "table-tennis": { center: [-0.5, 0, 0.93], eye: [2.1, -9, 2.65], span: 4.8 },
  volleyball: { center: [1.77, -1.5, 2.12], eye: [2.15, -10, 1.38], span: 8.66 },
  penalties: { center: [0, -0.15, 1.02], eye: [-16, -4, 2.18], span: 8.79 },
  dodgeball: { center: [-3.55, 0.68, 1.04], eye: [7, -8, 2.95], span: 5.12, first: 9 },
  baseball: { center: [-0.72, -0.45, 0.975], eye: [6.5, 8, 2.8], span: 4.23 },
};

// Both simulators record world-space link transforms, with Z pointing up.
// Keep the quantized local transforms from the G1 meshes inside each link.
function player(models: T.Group[], replay: Replay) {
  const links = replay.links.map(() => new T.Group());
  const shell = new T.MeshStandardMaterial({ color: 0xd6d9df, metalness: 0.22, roughness: 0.37 });
  const rubber = new T.MeshStandardMaterial({ color: 0x333946, roughness: 0.48, metalness: 0.08 });
  const blue = new T.MeshStandardMaterial({ color: 0x3671e9, roughness: 0.42 });
  models.forEach((model, i) => {
    model.traverse((mesh) => {
      if (!(mesh instanceof T.Mesh)) return;
      const name = mesh.name.split("__")[0];
      const index = replay.links.indexOf(name);
      if (index < 0) return;
      const side = name.split("_")[0];
      if (i === 0 && name.endsWith("wrist_yaw_link") && replay.links.includes(side + "_hand_index_0_link"))
        return;
      const part = mesh.clone();
      part.geometry = mesh.geometry.clone();
      part.material =
        mesh.material.name === "black" ? rubber : /shoulder_roll|hip_roll|pelvis/.test(name) ? blue : shell;
      part.castShadow = part.receiveShadow = true;
      links[index].add(part);
    });
  });
  const visor = new T.Mesh(
    new T.SphereGeometry(1, 28, 18),
    new T.MeshStandardMaterial({ color: 0x111a27, metalness: 0.25, roughness: 0.25 }),
  );
  visor.scale.set(0.056, 0.052, 0.068);
  visor.position.set(0.006, 0, 0.401);
  links[replay.links.indexOf("torso_link")].add(visor);
  links.forEach((link) => link.scale.setScalar(replay.scale));
  return links;
}

function projections(camera: T.Camera, replay: Replay, clip: Clip) {
  const shot = clip === "shot";
  const height = clips[clip].height;
  function project(pos: number[]): Point {
    const p = new V().fromArray(pos).project(camera);
    return [Math.round((p.x + 1) * width * 5) / 10, Math.round((1 - p.y) * height * 5) / 10];
  }
  const line = (a: number[], b: number[]) => "M" + project(a) + "L" + project(b);
  const grid: string[] = [];
  const d = views[clip].span > 5 ? 0.5 : 0.25;
  for (let i = -16; i <= 16; i++) {
    grid.push(line([i * d, -8, 0], [i * d, 8, 0]), line([-8, i * d, 0], [8, i * d, 0]));
  }
  const arc = (x: number, radius: number) =>
    "M" +
    Array.from({ length: 65 }, (_, i) => {
      const a = (i * Math.PI) / 64;
      return project([x - radius * Math.sin(a), -radius * Math.cos(a), 0]);
    }).join("L");
  function battersBox() {
    // Home plate and the chalk centre lines in the simulator's field coordinates.
    const edge = 0.2159;
    const outline = (...points: number[][]) =>
      "M" + points.map(([x, y]) => project([x, y, 0])).join("L") + "Z";
    return [
      outline([edge, 0], [0, edge], [-edge, edge], [-edge, -edge], [0, -edge]),
      outline([-0.8763, -0.4064], [0.8763, -0.4064], [0.8763, -1.5494], [-0.8763, -1.5494]),
    ];
  }
  const courts = {
    shot: () => [
      line([-4.215, -2.44, 0], [1.575, -2.44, 0]),
      line([-4.215, 2.44, 0], [1.575, 2.44, 0]),
      line([-4.215, -2.44, 0], [-4.215, 2.44, 0]),
      line([1.575, -6, 0], [1.575, 7, 0]),
      arc(0, 1.22),
      arc(-4.215, 1.83),
    ],
    strike: () => [
      line([-4, -0.98, 0], [4, -0.98, 0]),
      line([-4, 2.98, 0], [4, 2.98, 0]),
      line([0, -3, 0], [0, 4, 0]),
    ],
    "table-tennis": () => [],
    volleyball: () => [
      line([0, -4, 0], [0, 4, 0]),
      line([-7, -4, 0], [7, -4, 0]),
      line([3, -4, 0], [3, 4, 0]),
    ],
    penalties: () => [line([0, -6, 0], [0, 6, 0]), line([-5.5, -6, 0], [-5.5, 6, 0])],
    dodgeball: () => [line([-6, -5, 0], [-6, 5, 0]), line([-3, -5, 0], [-3, 5, 0])],
    baseball: battersBox,
  };
  const flight = replay.frames.map((f) => project(f.shuttle ?? f.ball));
  const contact = shot ? replay.release : replay.contact;
  const peak = shot
    ? replay.frames.reduce((i, f, k) => (f.ball[2] > replay.frames[i].ball[2] ? k : i), 0)
    : contact;
  function trace(side: string, start: number, end: number, view = project) {
    const wrist = replay.links.indexOf(side + "_wrist_yaw_link");
    return replay.frames.slice(start, end + 1).map((frame) => {
      const pose = frame.bat ?? frame.racket ?? frame.pose[wrist];
      const offset = frame.racket ? (clip === "strike" ? 0.443 : 0) : 0.14;
      const point = frame.bat ? new V(0, 0, replay.barrel) : new V(offset, 0, 0);
      return view(point.applyQuaternion(new Q().fromArray(pose, 3)).add(new V().fromArray(pose)).toArray());
    });
  }
  const trails = {
    shot: () => [trace("right", 17, 34)],
    strike: () => [trace("right", 13, 46)],
    "table-tennis": () => [trace("right", 22, 46)],
    volleyball: () => [trace("right", 12, 28)],
    penalties: () => [trace("right", 8, 29)],
    dodgeball: () => [trace("left", 10, 25), trace("right", 10, 25)],
    baseball: () => [trace("right", contact - 17, contact + 10)],
  };
  // Top view of the catch, centred between the palms. One metre spans
  // 200 SVG units, so the foam ball has a radius of 17.78 units here.
  const [cx, cy] = replay.frames[contact].ball ?? [];
  function topView([x, y]: number[]): Point {
    return [200 * (x - cx + 0.1), 200 * (cy - y)];
  }
  const grip =
    clip === "dodgeball"
      ? [
          trace("left", 10, contact, topView),
          trace("right", 10, contact, topView),
          replay.frames.slice(10, contact + 1).map((f) => topView(f.ball)),
        ]
      : null;
  return {
    grip,
    grid: grid.join(""),
    court: courts[clip]().join(""),
    flight,
    contact,
    peak,
    trails: trails[clip](),
    rim: project([0, 0, 3.048]),
    floor: project([0, 0, 0]),
    score: replay.score,
    exit: replay.exit,
    start: clip === "penalties" || clip === "dodgeball" ? 0 : contact,
    stop: clip === "dodgeball" ? contact : (replay.score ?? flight.length - 1),
  };
}

export type Overlays = ReturnType<typeof projections>;

// Keep decoded geometry in memory when a reader moves between chapters.
// Each active scene owns its materials and its own WebGL resources.
const modelsByName = new Map<string, Promise<T.Group>>();
function loadModel(name: string) {
  const cached = modelsByName.get(name);
  if (cached) return cached;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const model = loader
    .loadAsync(root + name + ".glb")
    .then((result) => result.scene)
    .catch((error) => {
      modelsByName.delete(name);
      throw error;
    });
  modelsByName.set(name, model);
  return model;
}

export async function createReplay(canvas: HTMLCanvasElement, clip: Clip, signal: AbortSignal) {
  const shot = clip === "shot",
    strike = clip === "strike",
    tennis = clip === "table-tennis";
  const height = clips[clip].height;
  const view = views[clip];

  const [replay, ...models] = await Promise.all([
    fetch(root + clip + ".json", { signal }).then((r): Promise<Replay> => r.json()),
    ...["g1", ...(strike || tennis ? ["g1-hands"] : [])].map(loadModel),
  ]);
  signal.throwIfAborted();
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const scene = new T.Scene();
  const span = view.span;
  const h = (span * height) / width;
  const camera = new T.OrthographicCamera(-span / 2, span / 2, h / 2, -h / 2, 0.1, 45);
  const center = new V().fromArray(view.center);
  camera.up.set(0, 0, 1);
  camera.position.copy(center).add(new V().fromArray(view.eye));
  camera.lookAt(center);
  camera.updateMatrixWorld();

  const sun = new T.DirectionalLight(0xfff8ee, 2.3);
  sun.position.copy(center).add(new V(-1.85, -3.4, 6.5));
  sun.target.position.copy(center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.05, far: 16 });
  sun.shadow.normalBias = 0.006;
  sun.shadow.radius = 4;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const fill = new T.DirectionalLight(0xe6edff, 1.6);
  fill.position.set(-4, 4, 2.5);
  scene.add(new T.HemisphereLight(0xffffff, 0xcad2e3, 1.58), sun, sun.target, fill);
  const ground = new T.Mesh(
    new T.PlaneGeometry(24, 24),
    new T.ShadowMaterial({ color: 0x34302a, opacity: 0.16 }),
  );
  ground.receiveShadow = true;
  scene.add(ground);
  const links = player(models, replay);
  scene.add(...links);
  const hoop = shot ? basket() : null;
  const ball = shot ? basketball() : strike ? null : matchBall(clip);
  const gear = strike ? badminton() : null;
  const table = tennis ? tableTennis() : null;
  const bat = clip === "baseball" ? baseballBat() : null;
  if (ball) scene.add(ball);
  if (hoop) scene.add(hoop.stand);
  if (table) scene.add(table.table, table.bat);
  if (bat) scene.add(bat);
  if (clip === "volleyball") scene.add(volleyballNet());
  if (clip === "penalties") scene.add(goal());
  if (gear) scene.add(gear.racket, gear.shuttle, gear.net);

  const end = replay.frames.length - 1;
  const first = view.first ?? 0;
  const duration = (end - first) / replay.fps;
  const position = new V();
  const rotation = new Q();
  const draw = (progress: number) => {
    const time = first + progress * (end - first);
    const index = Math.floor(time);
    const blend = time - index;
    const a = replay.frames[index],
      b = replay.frames[Math.min(index + 1, end)];
    function move(object: T.Object3D, from: number[], to: number[]) {
      object.position.fromArray(from).lerp(position.fromArray(to), blend);
      if (from.length === 7)
        object.quaternion
          .fromArray(from, 3)
          .normalize()
          .slerp(rotation.fromArray(to, 3).normalize(), blend);
    }
    links.forEach((link, i) => move(link, a.pose[i], b.pose[i]));
    if (ball) move(ball, a.ball, b.ball);
    if (table) move(table.bat, a.racket, b.racket);
    if (bat) move(bat, a.bat, b.bat);
    if (hoop) {
      const load = Math.max(0, Math.min(1, (time - replay.score) / 6));
      hoop.net.scale.z = 1 + Math.sin(Math.PI * load) * 0.13;
    }
    if (gear) {
      move(gear.shuttle, a.shuttle, b.shuttle);
      move(gear.racket, a.racket, b.racket);
    }
    renderer.render(scene, camera);
    return time;
  };

  function resize() {
    const w = Math.min(2000, Math.round(canvas.clientWidth * Math.max(2, window.devicePixelRatio)));
    renderer.setSize(w, Math.round((w * height) / width), false);
  }
  function dispose() {
    const materials = new Set<T.Material>();
    scene.traverse((node) => {
      if (!(node instanceof T.Mesh || node instanceof T.Line)) return;
      node.geometry.dispose();
      materials.add(node.material);
    });
    materials.forEach((material) => {
      if (material instanceof T.MeshStandardMaterial) material.map?.dispose();
      material.dispose();
    });
    sun.shadow.dispose();
    renderer.dispose();
  }
  const overlay = projections(camera, replay, clip);
  return { draw, resize, dispose, overlay, duration, contact: (overlay.contact - first) / (end - first) };
}
