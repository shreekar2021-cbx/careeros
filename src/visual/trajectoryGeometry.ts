import * as THREE from 'three';

const TOTAL_PARTICLES = 3400;
export const REDUCED_DRAW_COUNT = 1850;

const TRAJECTORY_SEED = 20261202;
const LCG_MULTIPLIER = 1664525;
const LCG_INCREMENT = 1013904223;
const UINT32_MODULUS = 4294967296;

const STRATUM_PERIOD = 20;
const PRIMARY_LANE_COUNT = 5;
const LANE_THRESHOLD = 11;
const FILAMENT_THRESHOLD = 15;
const UPPER_FILAMENT_LANE = 5;
const AMBIENT_DUST_LANE = 6;

const DUST_SPREAD_X = 14.0;
const DUST_SPREAD_Y = 9.0;
const DUST_SPREAD_Z = 5.0;

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (LCG_MULTIPLIER * state + LCG_INCREMENT) >>> 0;
    return state / UINT32_MODULUS;
  };
}

function getParticleLane(index: number): number {
  // Each stratum has 11 trajectory particles, 4 filament particles, and 5 dust particles.
  const stratum = index % STRATUM_PERIOD;
  if (stratum < LANE_THRESHOLD) return index % PRIMARY_LANE_COUNT;
  if (stratum < FILAMENT_THRESHOLD) return UPPER_FILAMENT_LANE;
  return AMBIENT_DUST_LANE;
}

interface ParticleStyleBuffers {
  speed: Float32Array;
  size: Float32Array;
  colorMix: Float32Array;
  alpha: Float32Array;
  offset: Float32Array;
}

function writeParticleStyle(
  { speed, size, colorMix, alpha, offset }: ParticleStyleBuffers,
  i: number,
  laneId: number,
  rand: () => number,
): void {
  const offsetIndex = i * 3;
  if (laneId < PRIMARY_LANE_COUNT) {
    speed[i] = 0.014 + rand() * 0.022;
    const isWarmLead = rand() < (laneId === 0 ? 0.24 : 0.12);
    colorMix[i] = isWarmLead ? 0.72 + rand() * 0.28 : 0.08 + rand() * 0.54;
    size[i] = isWarmLead ? 1.55 + rand() * 1.45 : 1.05 + rand() * 1.35;
    alpha[i] = isWarmLead ? 0.54 + rand() * 0.34 : 0.28 + rand() * 0.42;

    offset[offsetIndex] = (rand() - 0.5) * (laneId === 0 ? 0.65 : 1.05);
    offset[offsetIndex + 1] = (rand() - 0.5) * 0.58;
    offset[offsetIndex + 2] = (rand() - 0.5) * 0.95;
    return;
  }

  if (laneId === UPPER_FILAMENT_LANE) {
    speed[i] = 0.008 + rand() * 0.011;
    colorMix[i] = rand() < 0.10 ? 0.68 + rand() * 0.24 : 0.05 + rand() * 0.42;
    size[i] = 0.9 + rand() * 0.95;
    alpha[i] = 0.2 + rand() * 0.32;

    offset[offsetIndex] = (rand() - 0.5) * 0.8;
    offset[offsetIndex + 1] = (rand() - 0.5) * 0.7;
    offset[offsetIndex + 2] = (rand() - 0.5) * 1.1;
    return;
  }

  speed[i] = 0;
  colorMix[i] = rand() < 0.08 ? 0.75 : rand() * 0.45;
  size[i] = 0.7 + rand() * 0.85;
  alpha[i] = 0.1 + rand() * 0.24;

  offset[offsetIndex] = (rand() - 0.5) * DUST_SPREAD_X;
  offset[offsetIndex + 1] = (rand() - 0.5) * DUST_SPREAD_Y;
  offset[offsetIndex + 2] = (rand() - 0.5) * DUST_SPREAD_Z;
}

/**
 * Generates stratified, interleaved particles so reducing drawRange on slow
 * devices retains every trajectory lane, upper filament, and ambient dust.
 */
export function createTrajectoryGeometry(): THREE.BufferGeometry {
  const rand = seededRandom(TRAJECTORY_SEED);
  const geometry = new THREE.BufferGeometry();

  const positions = new Float32Array(TOTAL_PARTICLES * 3);
  const progress = new Float32Array(TOTAL_PARTICLES);
  const speed = new Float32Array(TOTAL_PARTICLES);
  const size = new Float32Array(TOTAL_PARTICLES);
  const colorMix = new Float32Array(TOTAL_PARTICLES);
  const alpha = new Float32Array(TOTAL_PARTICLES);
  const lane = new Float32Array(TOTAL_PARTICLES);
  const offset = new Float32Array(TOTAL_PARTICLES * 3);
  const phase = new Float32Array(TOTAL_PARTICLES);

  const styleBuffers = { speed, size, colorMix, alpha, offset };
  for (let i = 0; i < TOTAL_PARTICLES; i++) {
    const laneId = getParticleLane(i);
    lane[i] = laneId;
    progress[i] = rand();
    phase[i] = rand() * Math.PI * 2;
    writeParticleStyle(styleBuffers, i, laneId, rand);
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aProgress', new THREE.BufferAttribute(progress, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geometry.setAttribute('aColorMix', new THREE.BufferAttribute(colorMix, 1));
  geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  geometry.setAttribute('aLane', new THREE.BufferAttribute(lane, 1));
  geometry.setAttribute('aOffset', new THREE.BufferAttribute(offset, 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));

  return geometry;
}
