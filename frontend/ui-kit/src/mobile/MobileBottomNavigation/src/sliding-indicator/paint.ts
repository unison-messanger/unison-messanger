import type { IndicatorPhysics } from './physics';

export interface IndicatorPaintRefs {
  container: HTMLElement | null;
  indicator: HTMLElement | null;
  mask: HTMLElement | null;
  maskInner: HTMLElement | null;
  maskHole: SVGRectElement | null;
}

export function hideIndicator(
  indicator: HTMLElement | null,
  mask: HTMLElement | null,
  maskHole: SVGRectElement | null,
) {
  if (indicator) {
    indicator.style.opacity = '0';
  }

  if (mask) {
    mask.style.opacity = '0';
  }

  maskHole?.setAttribute('width', '0');
}

export function paintIndicator(
  physics: IndicatorPhysics,
  stretch: number,
  visible: boolean,
  refs: IndicatorPaintRefs,
) {
  const { container, indicator, mask, maskInner, maskHole } = refs;

  if (!indicator) {
    return;
  }

  const visualWidth = physics.width * stretch;
  const visualX = physics.x - (visualWidth - physics.width) / 2;

  indicator.style.width = `${physics.width}px`;
  indicator.style.height = `${physics.height}px`;
  indicator.style.opacity = visible ? '1' : '0';
  indicator.style.transform = `translate3d(${physics.x}px, -50%, 0) scaleX(${stretch})`;

  if (!container || !mask || !maskInner) {
    return;
  }

  const navWidth = container.clientWidth;
  const navHeight = container.clientHeight;
  const maskTop = (navHeight - physics.height) / 2;

  mask.style.width = `${visualWidth}px`;
  mask.style.height = `${physics.height}px`;
  mask.style.opacity = visible ? '1' : '0';
  mask.style.transform = `translate3d(${visualX}px, -50%, 0)`;

  maskInner.style.width = `${navWidth}px`;
  maskInner.style.height = `${navHeight}px`;
  maskInner.style.transform = `translate3d(${-visualX}px, ${-maskTop}px, 0)`;

  if (!maskHole) {
    return;
  }

  if (!visible || navWidth === 0 || navHeight === 0) {
    maskHole.setAttribute('width', '0');
    return;
  }

  const radius = Math.min(visualWidth, physics.height) / 2;
  maskHole.setAttribute('x', String(visualX / navWidth));
  maskHole.setAttribute('y', String(maskTop / navHeight));
  maskHole.setAttribute('width', String(visualWidth / navWidth));
  maskHole.setAttribute('height', String(physics.height / navHeight));
  maskHole.setAttribute('rx', String(radius / navWidth));
  maskHole.setAttribute('ry', String(radius / navHeight));
}
