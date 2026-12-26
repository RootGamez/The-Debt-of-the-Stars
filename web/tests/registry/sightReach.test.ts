// Ninguna fuente puede quedar ilegible por la regla de la línea de vista: todas deben tener, alrededor, algún sitio
// desde el que se vean de verdad.
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { EYE_HEIGHT } from '../../src/data/movement';
import { surfaceUp } from '../../src/physics/gravity';
import { inSight, INTERACT_RANGE } from '../../src/registry/interaction';
import { buildWorld } from '../../src/worlds/loadWorld';
import { createWorldRuntime } from '../../src/worlds/worldRuntime';

const WORLDS = [
  'hogar',
  'luna',
  'umbral',
  'archivo',
  'taller',
  'cicatriz',
  'observatorio',
  'laboratorio',
  'puertas',
  'anclaje_norte',
  'anclaje_sur',
  'contrapeso',
];
const RADII = [0.4, 0.8, 1.2, 1.6, 2];
const TURNS = 16;

describe('every source can be seen from somewhere within reach', () => {
  for (const id of WORLDS) {
    const world = buildWorld(id);
    if (!world) continue;
    const runtime = createWorldRuntime(world);
    it(id, () => {
      const hidden: string[] = [];
      for (const mark of world.markers.interactions) {
        const target = mark.object.getWorldPosition(new Vector3());
        const up = surfaceUp(target, runtime.well);
        const side = new Vector3(up.y, up.z, up.x).cross(up).normalize();
        const seen = RADII.some((radius) =>
          Array.from({ length: TURNS }, (_, k) => k).some((k) => {
            const spot = target
              .clone()
              .addScaledVector(side.clone().applyAxisAngle(up, (k / TURNS) * Math.PI * 2), radius)
              .addScaledVector(up, 0.3);
            const drop = runtime.collision.raycast(spot, up.clone().negate(), 6);
            if (drop === null) return false;
            const eye = spot.addScaledVector(up, EYE_HEIGHT - drop);
            return (
              eye.distanceTo(target) <= INTERACT_RANGE && inSight(runtime.collision, eye, target)
            );
          }),
        );
        if (!seen) hidden.push(mark.object.name);
      }
      expect(hidden).toEqual([]);
    });
  }
});
