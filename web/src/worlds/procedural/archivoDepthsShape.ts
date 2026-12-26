// Dónde están la Cisterna del Fondo del Cañón (P4) y la Sala Cerrada con sus péndulos (P3) del Archivo (plan de
// historia y puzzles físicos, T7; 🟡). Latitud y longitud sobre el suelo de la Galería (grados); el resto, en metros,
// en el marco de cada sitio (Z arriba).
import { PENDULUMS } from '../../puzzles/pendulums';
import type { Triple } from './kit';

/** La cisterna: una pila de piedra junto a los registros del Fondo, en la parte llana. */
export const CISTERN_AT = { lat: 0, lon: -103.5 } as const;
export const BASIN = { radius: 1.3, height: 1.1 } as const;
/** La altura del agua (m sobre el suelo de la cisterna) para `parts` partes de piedra: a 7 llega al borde. */
export function waterHeight(parts: number): number {
  return 0.15 + parts * 0.1357;
}

/** Los montones de piedra y madera, junto a la cisterna. */
export const PILE_HOMES = {
  b1: { lat: 2.6, lon: -104.6 },
  b2: { lat: 2.6, lon: -102.4 },
  b3: { lat: 2.6, lon: -100.3 },
  wood: { lat: -2.6, lon: -102.2 },
} as const;
/** El tamaño de cada bloque (m) según sus partes de piedra, y el de un tablón. */
export const BLOCK_SIZE = { b1: 0.28, b2: 0.38, b3: 0.5 } as const;

/** La Sala Cerrada: una cámara sellada en el pasillo de los cajones (marco: Y al este, X al sur). */
export const CELL_AT = { lat: 0, lon: 178 } as const;
// El largo (`end`) deja entera dentro la esfera de gusano del anillo de vuelta: si no, asoma por la pared.
export const CELL = { half: 2.8, end: 4.8, wall: 0.4, height: 3.7 } as const;
/** A cuántos grados del centro de la cámara no hay paredes de cajones. */
export const CELL_CLEAR = 5.8;

/**
 * El soporte de los péndulos: en la sala del Índice, unos pasos al oeste de la trampilla que traban (dentro de la
 * cámara no se podrían tocar antes de abrirla). Mira al norte, hacia el paso.
 */
export const BEAM_AT = { lat: -2.8, lon: 18, heading: 180 } as const;
/** Medio largo de la viga (m); sus dos postes van en las puntas. */
export const BEAM_HALF = 3;
/** A cuántos grados de longitud del soporte no hay farolas. */
export const BEAM_CLEAR = 3.5;
/** La viga de cobre de los péndulos y dónde cuelga cada uno (x en el marco del soporte). */
export const BEAM = { y: 0, z: 3.35 } as const;
/** Lo que mide cada muesca de largo de la vara (m). */
export const ROD_PER_NOTCH = 0.45;
export function pendulumX(index: number): number {
  return (index - (PENDULUMS.count - 1) / 2) * 0.9;
}

/** El anillo de la trampilla (en la sala del Índice, junto al pie de su muro) y su gemelo dentro de la cámara. */
export const TRAPDOOR_AT = { lat: -2.5, lon: 23 } as const;
export const CELL_RING: Triple = [0, 2.7, 0];

/** Dónde están las tres fuentes de la cámara (marco de la cámara). */
export const CELL_SOURCES = {
  informe: [-2.2, -1.9, 1.25],
  peticion: [0, -(CELL.end - 0.2), 1.5],
  modelo: [2.0, -1.9, 1.2],
} as const satisfies Record<string, Triple>;

/**
 * La petición clavada en la pared: a cuánto queda cada capa de su punto, hacia dentro de la cámara, y su grueso.
 * El sello y lo escrito van por delante de la hoja.
 */
export const PETITION = {
  sheet: { depth: -0.18, thick: 0.02 },
  ink: { depth: -0.166, thick: 0.01 },
  seal: { depth: -0.155, thick: 0.03 },
} as const;
