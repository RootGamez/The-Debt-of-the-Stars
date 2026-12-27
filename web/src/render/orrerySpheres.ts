// Las cinco esferas del Planetario (P2): cada una es una miniatura de su mundo, con lo mismo que lo distingue en el
// dibujo de la bitácora (ui/worldDrawings.ts). Marco: Z arriba, unos 0,4 m de ancho.
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  OctahedronGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
} from 'three';
import type { SphereId } from '../puzzles/orrery';

/** Del centro de una esfera a su base, para apoyarla (m). */
export const SPHERE_REST = 0.18;

const R = SPHERE_REST;
const UP = new Vector3(0, 0, 1);

function material(color: string, emissive = '#000000'): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: new Color(color),
    emissive: new Color(emissive),
    metalness: 0.15,
    roughness: 0.65,
    side: DoubleSide,
    flatShading: true,
  });
}

/** Pone `mesh` sobre la superficie, a `lift` del centro, con su eje Z hacia fuera. */
function onSurface(mesh: Mesh | Group, direction: readonly [number, number, number], lift: number) {
  const out = new Vector3(...direction).normalize();
  mesh.position.copy(out).multiplyScalar(lift);
  mesh.quaternion.setFromUnitVectors(UP, out);
  return mesh;
}

/** El Taller: gigante de gas a bandas, con dos islas flotando encima. */
function workshop(group: Group): void {
  const radius = R * 0.92;
  const geometry = new SphereGeometry(radius, 20, 18).rotateX(Math.PI / 2).toNonIndexed();
  const bands = ['#f1e6d2', '#e3a35f', '#7fb7c4', '#f6d9a8', '#d9865a'].map((c) => new Color(c));
  const position = geometry.getAttribute('position');
  const colors: number[] = [];
  for (let i = 0; i < position.count; i += 3) {
    const z = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3;
    const band = Math.min(8, Math.floor(((z / radius + 1) / 2) * 9));
    const color = bands[band % bands.length] ?? new Color('#f1e6d2');
    for (let k = 0; k < 3; k++) colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const gas = material('#ffffff', '#1a1008');
  gas.vertexColors = true;
  group.add(new Mesh(geometry, gas));
  const top = material('#857a70', '#201c18');
  const rock = material('#4f463f');
  for (const [x, y, size] of [
    [0.55, 0.2, 0.075],
    [-0.5, -0.35, 0.052],
  ] as const) {
    const island = new Group();
    const cap = new Mesh(new CylinderGeometry(size, size, size * 0.25, 8), top);
    cap.rotation.x = Math.PI / 2;
    const under = new Mesh(new ConeGeometry(size, size * 1.5, 8), rock);
    under.rotation.x = -Math.PI / 2;
    under.position.z = -size * 0.85;
    island.add(cap, under);
    island.position.set(x * R, y * R, radius + size * 1.3);
    group.add(island);
  }
}

/** Cicatriz: roca color brasa mordida en cuencos, con su anillo de fragmentos. */
function scar(group: Group): void {
  const radius = R * 0.85;
  group.add(new Mesh(new SphereGeometry(radius, 14, 10), material('#a4503a', '#2a0e06')));
  const hole = material('#1a0806');
  const rim = material('#ff9a4a', '#a04010');
  for (const [direction, size] of [
    [[0.3, -0.5, 0.8], 0.085],
    [[-0.8, 0.3, 0.4], 0.065],
    [[0.7, 0.6, -0.1], 0.06],
    [[-0.2, -0.9, -0.2], 0.055],
  ] as const) {
    const bite = new Group();
    const bowl = new Mesh(new CylinderGeometry(size, size, 0.012, 14), hole);
    bowl.rotation.x = Math.PI / 2;
    bite.add(bowl, new Mesh(new TorusGeometry(size, 0.011, 6, 16), rim));
    group.add(onSurface(bite, direction, radius * 0.95));
  }
  const ring = new Group();
  const shard = material('#c98a6a', '#3a1a0c');
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2;
    const stone = new Mesh(new OctahedronGeometry(0.016 + (k % 3) * 0.006), shard);
    stone.position.set(Math.cos(a) * R * 1.3, Math.sin(a) * R * 1.3, 0);
    stone.rotation.set(a, a * 2, 0);
    ring.add(stone);
  }
  ring.rotation.x = 0.35;
  group.add(ring);
}

/** El Archivo: un mundo de agua con nubes y sus torres asomando. */
function archive(group: Group): void {
  const radius = R * 0.85;
  group.add(new Mesh(new SphereGeometry(radius, 16, 12), material('#2f7fc0', '#0a2440')));
  const cloud = material('#eef4ff', '#30384a');
  for (const direction of [
    [0.9, 0.3, 0.2],
    [-0.6, -0.7, 0.3],
    [-0.3, 0.9, -0.2],
    [0.2, -0.9, -0.4],
  ] as const) {
    const puff = new Mesh(new SphereGeometry(0.055, 8, 6), cloud);
    puff.scale.set(1.4, 0.8, 0.3);
    group.add(onSurface(puff, direction, radius));
  }
  const stone = material('#d8d4e4', '#2a2838');
  const lamp = material('#ffdf9a', '#c08830');
  for (const [x, y, height] of [
    [0, 0, 0.15],
    [0.45, 0.1, 0.11],
    [-0.4, 0.25, 0.12],
    [-0.1, -0.45, 0.09],
  ] as const) {
    const tower = new Group();
    const shaft = new Mesh(new BoxGeometry(0.032, 0.032, height), stone);
    shaft.position.z = height / 2;
    const light = new Mesh(new BoxGeometry(0.044, 0.044, 0.02), lamp);
    light.position.z = height;
    tower.add(shaft, light);
    group.add(onSurface(tower, [x, y, 1], radius * 0.96));
  }
}

/** Umbral: arena de atardecer con La Boca de pie y su banco. */
function threshold(group: Group): void {
  const radius = R * 0.85;
  group.add(new Mesh(new SphereGeometry(radius, 14, 10), material('#d8964e', '#3a2008')));
  const stone = material('#4a2c20', '#120804');
  const arch = new Mesh(new TorusGeometry(0.105, 0.022, 8, 18, Math.PI), stone);
  arch.rotation.x = Math.PI / 2;
  arch.position.z = radius * 0.97;
  const glow = new Mesh(
    new TorusGeometry(0.078, 0.008, 6, 18, Math.PI),
    material('#ffdca0', '#d09040'),
  );
  glow.rotation.x = Math.PI / 2;
  glow.position.z = radius * 0.97;
  const bench = new Mesh(new BoxGeometry(0.08, 0.03, 0.02), stone);
  group.add(arch, glow, onSurface(bench, [0.1, -0.7, 0.75], radius * 1.04));
}

/** El Observatorio: un asteroide alargado con su cúpula y el telescopio. */
function observatory(group: Group): void {
  const rock: BufferGeometry = new IcosahedronGeometry(R * 0.8, 1);
  const body = new Mesh(rock, material('#7d7480', '#141018'));
  body.scale.set(1.3, 0.85, 0.72);
  group.add(body);
  const pearl = material('#eef0f4', '#383c44');
  const base = R * 0.5;
  const drum = new Mesh(new CylinderGeometry(0.085, 0.085, 0.04, 14), pearl);
  drum.rotation.x = Math.PI / 2;
  drum.position.z = base + 0.02;
  const dome = new Mesh(new SphereGeometry(0.085, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), pearl);
  dome.rotation.x = Math.PI / 2;
  dome.position.z = base + 0.04;
  const scope = new Mesh(
    new CylinderGeometry(0.018, 0.026, 0.14, 8),
    material('#c9a04a', '#3a2a0c'),
  );
  onSurface(scope, [0.8, 0, 0.6], 0).position.set(0.07, 0, base + 0.12);
  scope.rotateX(Math.PI / 2);
  group.add(drum, dome, scope);
}

const BUILDERS: Readonly<Record<SphereId, (group: Group) => void>> = {
  taller: workshop,
  cicatriz: scar,
  archivo: archive,
  umbral: threshold,
  observatorio: observatory,
};

export function sphereModel(id: SphereId): Group {
  const group = new Group();
  BUILDERS[id](group);
  return group;
}
