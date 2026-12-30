import * as T from "three";

const ink = 0x263239;
const red = 0xf35420;
const metal = (color: number) => new T.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.12 });

function rod(group: T.Object3D, material: T.Material, start: number[], end: number[], radius: number) {
  const from = new T.Vector3().fromArray(start);
  const delta = new T.Vector3().fromArray(end).sub(from);
  const tube = new T.Mesh(new T.CylinderGeometry(radius, radius, delta.length(), 10), material);
  tube.position.copy(from).addScaledVector(delta, 0.5);
  tube.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize());
  group.add(tube);
}

export function basket() {
  const stand = new T.Group();
  const frame = metal(0x667078);
  const white = metal(0xdce1e4);
  const orange = metal(red);
  const box = (x: number, y: number, z: number, w: number, d: number, h: number, mat: T.Material) => {
    const part = new T.Mesh(new T.BoxGeometry(w, d, h), mat);
    part.position.set(x, y, z);
    stand.add(part);
  };
  // Dimensions in metres, relative to the floor directly under the basket.
  box(
    0.404,
    0,
    3.43,
    0.036,
    1.83,
    1.07,
    new T.MeshBasicMaterial({
      color: 0xacbac7,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
  );
  for (const sign of [-1, 1]) {
    box(0.4, sign * 0.9, 3.43, 0.049, 0.032, 1.07, frame);
    box(0.4, 0, 3.43 + sign * 0.52, 0.049, 1.83, 0.032, frame);
    box(0.377, sign * 0.285, 3.28, 0.011, 0.032, 0.46, frame);
    box(0.377, 0, 3.28 + sign * 0.215, 0.011, 0.6, 0.031, frame);
  }
  box(0.4, 0, 2.895, 0.085, 1.865, 0.065, frame);
  box(0.304, 0, 3.027, 0.16, 0.15, 0.045, orange);
  box(0.46, 0, 3.22, 0.09, 0.12, 0.56, frame);
  box(0.776, 0, 3.18, 0.64, 0.095, 0.1, white);
  box(1.044, 0, 1.61, 0.115, 0.12, 3.22, white);
  rod(stand, frame, [0.48, 0, 3.15], [1.05, 0, 2.37], 0.029);
  box(1.044, 0, 0.714, 0.19, 0.24, 1.42, frame);
  box(1.044, 0, 0.04, 0.34, 0.46, 0.08, frame);

  const hoop = new T.Mesh(new T.TorusGeometry(0.237, 0.017, 12, 72), orange);
  hoop.position.z = 3.048;
  stand.add(hoop);
  const net = new T.Group();
  net.position.z = 3.044;
  stand.add(net);
  const cord = new T.MeshBasicMaterial({ color: 0x858e96 });
  const knot = (i: number, row: number) => {
    const angle = ((i + row * 0.5) * Math.PI) / 6;
    const r = 0.236 - Math.sin((row * Math.PI) / 12) * 0.104;
    return [r * Math.cos(angle), r * Math.sin(angle), -row * 0.069];
  };
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 6; j++) {
      rod(net, cord, knot(i, j), knot(i, j + 1), 0.0045);
      rod(net, cord, knot(i, j), knot(i - 1, j + 1), 0.0045);
    }
  }
  return { stand, net };
}

export function basketball() {
  const skin = document.createElement("canvas");
  skin.width = 512;
  skin.height = 256;
  const c = skin.getContext("2d")!;
  c.fillStyle = "#f46a22";
  c.fillRect(0, 0, 512, 256);
  c.lineWidth = 6;
  c.strokeStyle = "#361e16";
  c.beginPath();
  for (let x = 0; x <= 512; x += 128) {
    c.moveTo(x, 0);
    c.lineTo(x, 256);
  }
  c.moveTo(0, 128);
  c.lineTo(512, 128);
  for (const sign of [-1, 1]) {
    c.moveTo(0, 128);
    for (let x = 0; x <= 512; x += 2) c.lineTo(x, 128 + sign * 71 * Math.sin((x * Math.PI) / 256));
  }
  c.stroke();
  const map = new T.CanvasTexture(skin);
  map.colorSpace = T.SRGBColorSpace;
  return new T.Mesh(
    new T.SphereGeometry(0.12, 40, 28),
    new T.MeshStandardMaterial({ map, roughness: 0.7 }),
  );
}

export function badminton() {
  const racket = new T.Group();
  const grip = metal(ink);
  const frame = metal(red);
  const strings = new T.MeshBasicMaterial({ color: 0x737f87 });
  rod(racket, grip, [-0.058, 0, 0], [0.115, 0, 0], 0.015);
  rod(racket, grip, [0.105, 0, 0], [0.335, 0, 0], 0.006);
  const oval = new T.Mesh(new T.TorusGeometry(0.103, 0.008, 10, 64), frame);
  oval.scale.x = 0.128 / 0.103;
  oval.position.x = 0.443;
  racket.add(oval);
  for (let i = -6; i <= 6; i++) {
    const t = i / 7;
    const r = Math.sqrt(1 - t * t);
    const edge = (x: number, y: number) => [0.443 + x * 0.128, y * 0.103, 0];
    rod(racket, strings, edge(t, -r), edge(t, r), 0.0015);
    rod(racket, strings, edge(-r, t), edge(r, t), 0.0015);
  }

  const shuttle = new T.Group();
  const cork = new T.Mesh(new T.SphereGeometry(0.013, 16, 16), grip);
  cork.position.z = -0.008;
  const skirt = new T.Mesh(
    new T.CylinderGeometry(0.031, 0.013, 0.058, 14, 1, true),
    new T.MeshStandardMaterial({
      color: 0xff762a,
      side: T.DoubleSide,
      flatShading: true,
    }),
  );
  skirt.rotation.x = Math.PI / 2;
  skirt.position.z = 0.033;
  shuttle.add(cork, skirt);
  // A cutaway at the shuttle's crossing keeps the return visible.
  const net = new T.Group();
  const twine = new T.MeshBasicMaterial({ color: 0x939ca2, transparent: true, opacity: 0.65 });
  for (let i = -18; i <= 18; i++) rod(net, twine, [i * 0.066, 0, -0.76], [i * 0.066, 0, 0], 0.0025);
  for (let i = 1; i <= 11; i++) rod(net, twine, [-1.19, 0, -i * 0.068], [1.19, 0, -i * 0.068], 0.0025);
  rod(net, grip, [-1.2, 0, 0], [1.2, 0, 0], 0.012);
  rod(net, grip, [-1.2, 0, -1.524], [-1.2, 0, 0.03], 0.014);
  net.position.set(0.54, 1, 1.524);
  return { racket, shuttle, net };
}

// A single mesh for the strings keeps the net inexpensive at high pixel density.
function meshNet(group: T.Group, width: number, height: number, spacing: number) {
  const lines: number[] = [];
  const rows = Math.round(height / spacing);
  const cols = Math.round(width / spacing);
  for (let x = 0; x <= cols; x++) {
    const y = (x / cols - 0.5) * width;
    lines.push(0, y, 0, 0, y, -height);
  }
  for (let j = 0; j <= rows; j++) {
    const z = (-height * j) / rows;
    lines.push(0, -width / 2, z, 0, width / 2, z);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(lines, 3));
  group.add(
    new T.LineSegments(
      geometry,
      new T.LineBasicMaterial({ color: 0x9da9b0, opacity: 0.42, transparent: true }),
    ),
  );
}

function panel(
  group: T.Group,
  color: number,
  size: [number, number, number],
  pos: [number, number, number],
) {
  const mesh = new T.Mesh(new T.BoxGeometry(...size), metal(color));
  mesh.position.set(...pos);
  group.add(mesh);
}

export function tableTennis() {
  const table = new T.Group();
  const white = 0xe5eef0;
  panel(table, 0x235a83, [2.74, 1.525, 0.043], [0, 0, 0.7385]);
  const steel = metal(0x748594);
  for (const sign of [-1, 1]) {
    panel(table, white, [0.02, 1.525, 0.002], [sign * 1.36, 0, 0.76]);
    panel(table, white, [2.74, 0.02, 0.002], [0, sign * 0.7525, 0.76]);
    rod(table, steel, [0, sign * 0.915, 0.73], [0, sign * 0.915, 0.92], 0.013);
    rod(table, steel, [0, sign * 0.75, 0.734], [0, sign * 0.915, 0.734], 0.012);
    for (const y of [-0.57, 0.57]) {
      rod(table, steel, [sign * 1.04, y, 0], [sign * 1.04, y, 0.73], 0.024);
      rod(table, steel, [sign * 1.04, y, 0.23], [sign * 0.45, y, 0.73], 0.014);
    }
  }
  panel(table, white, [2.74, 0.006, 0.002], [0, 0, 0.76]);
  const net = new T.Group();
  meshNet(net, 1.83, 0.1525, 0.018);
  net.position.z = 0.9125;
  rod(net, metal(white), [0, -0.915, 0], [0, 0.915, 0], 0.008);
  table.add(net);
  const bat = new T.Group();
  rod(bat, metal(0xc38b58), [0, 0, -0.226], [0, 0, -0.068], 0.021);
  rod(bat, metal(0xef462b), [-0.006, 0, 0], [0.006, 0, 0], 0.078);
  rod(bat, metal(ink), [-0.008, 0, 0], [-0.006, 0, 0], 0.078);
  return { table, bat };
}

export function goal() {
  const frame = new T.Group();
  const post = metal(0xdfe5e9);
  const support = metal(0x88969f);
  rod(frame, post, [0, -3.72, 2.5], [0, 3.72, 2.5], 0.06);
  for (const y of [-3.72, 3.72]) {
    rod(frame, post, [0, y, 0], [0, y, 2.5], 0.06);
    rod(frame, support, [0, y, 2.5], [1.12, y, 2.5], 0.022);
    rod(frame, support, [1.12, y, 2.5], [1.65, y, 0], 0.022);
    rod(frame, support, [0, y, 0], [1.65, y, 0], 0.022);
  }
  const mesh = new T.Group();
  meshNet(mesh, 7.44, 2.56, 0.135);
  mesh.position.set(1.12, 0, 2.5);
  mesh.rotation.y = -0.209;
  frame.add(mesh);
  const roof = new T.Group();
  meshNet(roof, 7.44, 1.12, 0.135);
  roof.position.z = 2.5;
  roof.rotation.y = -Math.PI / 2;
  frame.add(roof);
  return frame;
}
export function volleyballNet() {
  const net = new T.Group();
  meshNet(net, 8.96, 1, 0.104);
  net.position.z = 2.24;
  const white = metal(0xebeff6);
  const pole = metal(0x5072aa);
  rod(net, white, [0, -4.48, 0], [0, 4.48, 0], 0.035);
  rod(net, white, [0, -4.48, -1], [0, 4.48, -1], 0.014);
  for (const side of [-1, 1]) {
    rod(net, pole, [0, 4.48 * side, -2.24], [0, 4.48 * side, 0.08], 0.045);
    for (let j = 0; j < 8; j++)
      rod(
        net,
        j % 2 ? white : metal(0xe65131),
        [0, 4 * side, j * 0.09],
        [0, 4 * side, (j + 1) * 0.09],
        0.016,
      );
  }
  return net;
}

// Local +Z runs from the knob to the end of the barrel. Use the simulator's
// collision profile through the taper so the ball touches the visible wood.
export function baseballBat() {
  const bat = new T.Group();
  const grip = metal(ink);
  rod(bat, grip, [0, 0, 0.012], [0, 0, 0.2752], 0.013);
  rod(bat, grip, [0, 0, 0], [0, 0, 0.015], 0.025);
  const profile = Array.from({ length: 15 }, (_, i) => {
    const t = 0.32 + (0.42 * i) / 14;
    return new T.Vector2(0.013 + 0.02 * T.MathUtils.smoothstep(t, 0.32, 0.74), 0.86 * t);
  });
  profile.push(
    new T.Vector2(0.033, 0.853),
    new T.Vector2(0.029, 0.86),
    new T.Vector2(0.024, 0.86),
    new T.Vector2(0, 0.849),
  );
  const barrel = new T.Mesh(
    new T.LatheGeometry(profile, 32).rotateX(Math.PI / 2),
    new T.MeshStandardMaterial({ color: 0xe2a864, roughness: 0.36 }),
  );
  barrel.castShadow = true;
  bat.add(barrel);
  return bat;
}

export function matchBall(clip: "penalties" | "table-tennis" | "volleyball" | "dodgeball" | "baseball") {
  const radius = {
    penalties: 0.11,
    "table-tennis": 0.02,
    volleyball: 0.105,
    dodgeball: 0.0889,
    baseball: 0.0366,
  }[clip];
  const ball = new T.Group();
  const sphere = new T.Mesh(
    new T.SphereGeometry(radius, 32, 24),
    metal(clip === "dodgeball" ? 0xfb5325 : clip === "table-tennis" ? 0xffae29 : 0xf4f6f5),
  );
  sphere.castShadow = true;
  ball.add(sphere);
  if (clip === "baseball") {
    const seam = new T.CatmullRomCurve3(
      Array.from({ length: 96 }, (_, i) => {
        const a = (2 * Math.PI * i) / 96;
        return new T.Vector3(
          0.8 * Math.cos(a) + 0.2 * Math.cos(3 * a),
          0.8 * Math.sin(2 * a),
          0.8 * Math.sin(a) - 0.2 * Math.sin(3 * a),
        ).multiplyScalar(radius - 0.0005);
      }),
      true,
    );
    ball.add(new T.Mesh(new T.TubeGeometry(seam, 96, 0.0016, 6, true), metal(0xc82227)));
  }
  if (clip === "penalties") {
    const patches = metal(0x202931);
    const corners = new T.IcosahedronGeometry(1).getAttribute("position");
    const placed = new Set<string>();
    for (let i = 0; i < corners.count; i++) {
      const n = new T.Vector3().fromBufferAttribute(corners, i);
      const key = n.toArray().join(",");
      if (placed.has(key)) continue;
      placed.add(key);
      const patch = new T.Mesh(new T.CircleGeometry(0.035, 5), patches);
      patch.position.copy(n).multiplyScalar(radius + 0.0001);
      patch.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), n);
      ball.add(patch);
    }
  }
  if (clip === "volleyball") {
    const panelColors = [metal(0xffbf23), metal(0x2766c9)];
    for (let i = 0; i < 6; i++) {
      const strip = new T.Mesh(
        new T.SphereGeometry(radius + 0.0004, 18, 16, (i * Math.PI) / 3, 0.67),
        panelColors[i % 2],
      );
      strip.rotation.x = 0.4;
      ball.add(strip);
    }
  }
  return ball;
}
