// Las piezas de los puzzles del Archivo a la vista (plan de historia y puzzles físicos, T6): las cinco esferas del
// Planetario (miniaturas de sus mundos: orrerySpheres.ts), el prisma de la Ranura y el
// abanico de luz que abre sobre la tablilla. Dónde está cada pieza lo decide game/archivoPlay.ts. Todo cuelga de las
// marcas del Archivo (sus ejes son los del suelo de la Galería, Z arriba).
import {
  BoxGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  OctahedronGeometry,
  TorusGeometry,
  Vector3,
  type Object3D,
  type Scene,
} from 'three';
import type { PieceWhere } from '../game/archivoPlay';
import { placeLoose } from './looseObjects';
import { SPHERE_REST, sphereModel } from './orrerySpheres';
import { alignedAngles, ORRERY } from '../puzzles/orrery';
import {
  RAIL_MARK_LIFT,
  RAIL_RADII,
  SPHERE_LIFT,
  railAngle,
} from '../worlds/procedural/archivoPuzzlesShape';
import type { Hands } from './explorerView';

/** Del centro del prisma a su base, para apoyarlo (m). */
const PRISM_LIFT = 0.2;
/** Cuánto se hunde una pieza en reposo bajo su marca (m). */
const HOME_DROP = 0.35;
/** Las esferas esperan encima de su pedestal. */
const SPHERE_HOME_DROP = 0.17;

function material(color: string, emissive = '#000000', opacity = 1): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: new Color(color),
    emissive: new Color(emissive),
    metalness: 0.5,
    roughness: 0.45,
    side: DoubleSide,
    transparent: opacity < 1,
    opacity,
  });
}

function prismModel(): Group {
  const group = new Group();
  const crystal = new Mesh(new OctahedronGeometry(0.13), material('#BFE4FF', '#4A7090', 0.78));
  crystal.scale.set(0.8, 0.8, 1.5);
  group.add(crystal);
  return group;
}

export interface ArchivoAnchors {
  /** La marca de cada esfera y la del prisma (donde esperan). */
  homes: Readonly<Record<string, Object3D>>;
  /** Las seis marcas de los rieles, de dentro afuera. */
  rails: readonly Object3D[];
  stand: Object3D;
  /** La tablilla de la ranura: adonde apunta el abanico. */
  tablet: Object3D | undefined;
  /** El marco del mundo: de él cuelgan las piezas que se dejan sueltas por ahí. */
  world: Object3D;
}

export interface ArchivoShown {
  pieces: readonly { id: string; where: PieceWhere }[];
  crank: number;
  slotEvent: boolean;
  prismFitted: boolean;
  /** El riel (1–6) en el que actuaría ahora la mesa, para marcarlo. */
  aim: number | undefined;
}

export interface ArchivoPuzzlesView {
  update(shown: ArchivoShown): void;
  dispose(): void;
}

export function createArchivoPuzzlesView(
  scene: Scene,
  anchors: ArchivoAnchors,
  /** Las manos del explorador: lo que se lleva va entre ellas, a su tamaño real. */
  hands: Hands,
): ArchivoPuzzlesView {
  const objects = new Map<string, Group>();
  for (const id of ORRERY.spheres) objects.set(id, sphereModel(id));
  objects.set('prisma', prismModel());
  for (const object of objects.values()) scene.add(object);

  // El abanico de luz del prisma sobre la tablilla: cinco rayos de color.
  const fan = new Group();
  const colors = ['#FF8A70', '#FFD070', '#A8E890', '#80C8FF', '#B8A0FF'];
  const rays = colors.map((color) => {
    const ray = new Mesh(
      new BoxGeometry(0.03, 1, 0.03),
      new MeshStandardMaterial({
        color: new Color(color),
        emissive: new Color(color),
        emissiveIntensity: 1.5,
        transparent: true,
        opacity: 0.8,
      }),
    );
    fan.add(ray);
    return ray;
  });
  fan.visible = false;
  anchors.stand.add(fan);

  // La marca de la ranura en la que caerá (o de la que saldrá) la esfera.
  const aimRing = new Mesh(new TorusGeometry(0.21, 0.018, 6, 28), material('#BFFFE0', '#60E0A8'));
  aimRing.visible = false;

  const startAngles = [1, 2, 3, 4, 5, 6].map(railAngle);
  const from = new Vector3();
  const to = new Vector3();

  function place(object: Group, parent: Object3D, offset: Vector3): void {
    if (object.parent !== parent) parent.add(object);
    object.position.copy(offset);
    object.quaternion.identity();
    object.scale.setScalar(1);
  }

  return {
    update(shown) {
      const angles = alignedAngles(shown.crank, startAngles);
      for (const { id, where } of shown.pieces) {
        const object = objects.get(id);
        if (!object) continue;
        if (where === 'hands') {
          hands.hold(object);
        } else if (where === 'home') {
          const home = anchors.homes[id];
          if (home)
            place(
              object,
              home,
              new Vector3(0, 0, id === 'prisma' ? -HOME_DROP : -SPHERE_HOME_DROP),
            );
          object.visible = home !== undefined;
        } else if (where === 'stand') {
          place(object, anchors.stand, new Vector3(0, 0, -0.26));
          object.visible = true;
        } else if ('loose' in where) {
          placeLoose(
            object,
            anchors.world,
            where.loose,
            id === 'prisma' ? PRISM_LIFT : SPHERE_REST,
          );
          object.visible = true;
        } else {
          const rail = anchors.rails[where.rail - 1];
          const radius = RAIL_RADII[where.rail - 1] ?? 1;
          if (!rail) continue;
          // Sobre su riel: la esfera gira a su paso; el marcador del riel se queda donde estaba.
          const a = ((angles[where.rail - 1] ?? 0) * Math.PI) / 180;
          const start = (railAngle(where.rail) * Math.PI) / 180;
          place(
            object,
            rail,
            new Vector3(
              radius * (Math.cos(a) - Math.cos(start)),
              radius * (Math.sin(a) - Math.sin(start)),
              -(RAIL_MARK_LIFT - SPHERE_LIFT),
            ),
          );
          object.visible = true;
          object.rotateZ(a);
        }
      }
      const aimed = shown.aim === undefined ? undefined : anchors.rails[shown.aim - 1];
      aimRing.visible = aimed !== undefined;
      if (aimed) {
        if (aimRing.parent !== aimed) aimed.add(aimRing);
        aimRing.position.set(0, 0, 0.04 - RAIL_MARK_LIFT);
      }
      const showFan = shown.prismFitted && shown.slotEvent && anchors.tablet !== undefined;
      fan.visible = showFan;
      if (showFan && anchors.tablet) {
        from.set(0, 0, -0.26);
        anchors.tablet.getWorldPosition(to);
        anchors.stand.worldToLocal(to);
        const along = to.clone().sub(from);
        const length = along.length();
        rays.forEach((ray, index) => {
          const spread = (index - 2) * 0.12;
          const target = along
            .clone()
            .add(new Vector3(spread * length * 0.25, spread * length * 0.25, 0));
          ray.scale.set(1, target.length(), 1);
          ray.position.copy(from).addScaledVector(target, 0.5);
          ray.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), target.clone().normalize());
        });
      }
    },
    dispose() {
      for (const object of objects.values()) object.removeFromParent();
      fan.removeFromParent();
    },
  };
}
