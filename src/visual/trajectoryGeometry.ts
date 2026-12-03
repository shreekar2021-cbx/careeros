import * as THREE from 'three';

export const TOTAL_PARTICLES = 3400;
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

  for (let i = 0; i < TOTAL_PARTICLES; i++) {
    // Stratified modulo pattern (period 20): 11 trajectory lane particles, 4 upper filament, 5 dust
    const stratum = i % STRATUM_PERIOD;
    let laneId: number;

    if (stratum < LANE_THRESHOLD) {
      laneId = i % PRIMARY_LANE_COUNT;
    } else if (stratum < FILAMENT_THRESHOLD) {
      laneId = UPPER_FILAMENT_LANE;
    } else {
      laneId = AMBIENT_DUST_LANE;
    }

    lane[i] = laneId;
    progress[i] = rand();
    phase[i] = rand() * Math.PI * 2;

    if (laneId < PRIMARY_LANE_COUNT) {
      speed[i] = 0.014 + rand() * 0.022;
      const isWarmLead = laneId === 0 ? rand() < 0.24 : rand() < 0.12;
      colorMix[i] = isWarmLead ? 0.72 + rand() * 0.28 : 0.08 + rand() * 0.54;
      size[i] = isWarmLead ? 1.55 + rand() * 1.45 : 1.05 + rand() * 1.35;
      alpha[i] = isWarmLead ? 0.54 + rand() * 0.34 : 0.28 + rand() * 0.42;

      offset[i * 3] = (rand() - 0.5) * (laneId === 0 ? 0.65 : 1.05);
      offset[i * 3 + 1] = (rand() - 0.5) * 0.58;
      offset[i * 3 + 2] = (rand() - 0.5) * 0.95;
    } else if (laneId === UPPER_FILAMENT_LANE) {
      speed[i] = 0.008 + rand() * 0.011;
      colorMix[i] = rand() < 0.10 ? 0.68 + rand() * 0.24 : 0.05 + rand() * 0.42;
      size[i] = 0.9 + rand() * 0.95;
      alpha[i] = 0.2 + rand() * 0.32;

      offset[i * 3] = (rand() - 0.5) * 0.8;
      offset[i * 3 + 1] = (rand() - 0.5) * 0.7;
      offset[i * 3 + 2] = (rand() - 0.5) * 1.1;
    } else {
      speed[i] = 0;
      colorMix[i] = rand() < 0.08 ? 0.75 : rand() * 0.45;
      size[i] = 0.7 + rand() * 0.85;
      alpha[i] = 0.1 + rand() * 0.24;

      offset[i * 3] = (rand() - 0.5) * DUST_SPREAD_X;
      offset[i * 3 + 1] = (rand() - 0.5) * DUST_SPREAD_Y;
      offset[i * 3 + 2] = (rand() - 0.5) * DUST_SPREAD_Z;
    }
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
