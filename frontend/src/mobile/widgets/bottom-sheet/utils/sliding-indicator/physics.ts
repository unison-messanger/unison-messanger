import {
  DAMPING,
  MASS,
  MAX_STRETCH,
  SETTLE_POS,
  SETTLE_VEL,
  STIFFNESS,
} from './constants';
import type { IndicatorLayout } from './layout';

export interface IndicatorPhysics {
  x: number;
  velocity: number;
  width: number;
  height: number;
  hasPosition: boolean;
  frameId: number;
  lastTime: number;
  targetX: number;
  targetWidth: number;
  targetHeight: number;
}

export function createIndicatorPhysics(): IndicatorPhysics {
  return {
    x: 0,
    velocity: 0,
    width: 0,
    height: 0,
    hasPosition: false,
    frameId: 0,
    lastTime: 0,
    targetX: 0,
    targetWidth: 0,
    targetHeight: 0,
  };
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function stretchFromMotion(displacement: number, velocity: number): number {
  return (
    1 +
    Math.min(
      MAX_STRETCH,
      Math.abs(displacement) / 280 + Math.abs(velocity) / 2100,
    )
  );
}

export function applyTarget(physics: IndicatorPhysics, layout: IndicatorLayout) {
  physics.targetX = layout.x;
  physics.targetWidth = layout.width;
  physics.targetHeight = layout.height;
}

export function copyTargetSize(physics: IndicatorPhysics) {
  physics.width = physics.targetWidth;
  physics.height = physics.targetHeight;
}

export function snapToTarget(physics: IndicatorPhysics) {
  physics.x = physics.targetX;
  physics.width = physics.targetWidth;
  physics.height = physics.targetHeight;
  physics.velocity = 0;
}

export function advanceSpring(physics: IndicatorPhysics, dt: number) {
  const displacement = physics.x - physics.targetX;
  const springForce = -STIFFNESS * displacement;
  const dampingForce = -DAMPING * physics.velocity;
  const acceleration = (springForce + dampingForce) / MASS;

  physics.velocity += acceleration * dt;
  physics.x += physics.velocity * dt;

  return displacement;
}

export function isSettled(physics: IndicatorPhysics): boolean {
  return (
    Math.abs(physics.targetX - physics.x) < SETTLE_POS &&
    Math.abs(physics.velocity) < SETTLE_VEL
  );
}

export function stopAnimation(physics: IndicatorPhysics) {
  if (physics.frameId) {
    window.cancelAnimationFrame(physics.frameId);
    physics.frameId = 0;
  }
}
