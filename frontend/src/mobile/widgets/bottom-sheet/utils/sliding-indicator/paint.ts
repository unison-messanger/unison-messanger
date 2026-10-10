import type { IndicatorPhysics } from './physics';

export interface IndicatorPaintRefs {
  container: HTMLElement | null;
  indicator: HTMLElement | null;
  mask: HTMLElement | null;
  maskInner: HTMLElement | null;
  baseList: HTMLElement | null;
}

function clearMask(element: HTMLElement) {
  element.style.maskImage = '';
  element.style.webkitMaskImage = '';
  element.style.maskSize = '';
  element.style.webkitMaskSize = '';
  element.style.maskRepeat = '';
  element.style.webkitMaskRepeat = '';
  element.style.maskMode = '';
}

function roundedRectPath(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): string {
  const r = Math.min(radius, width / 2, height / 2);

  return `M${x + r} ${y} H${x + width - r} A${r} ${r} 0 0 1 ${x + width} ${y + r} V${y + height - r} A${r} ${r} 0 0 1 ${x + width - r} ${y + height} H${x + r} A${r} ${r} 0 0 1 ${x} ${y + height - r} V${y + r} A${r} ${r} 0 0 1 ${x + r} ${y} Z`;
}

function punchInactiveHole(
  baseList: HTMLElement,
  navWidth: number,
  navHeight: number,
  visualX: number,
  visualWidth: number,
  height: number,
) {
  const maskTop = (navHeight - height) / 2;
  const hole = roundedRectPath(
    visualX,
    maskTop,
    visualWidth,
    height,
    height / 2,
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${navWidth}" height="${navHeight}"><path fill="white" fill-rule="evenodd" d="M0 0 H${navWidth} V${navHeight} H0 Z ${hole}"/></svg>`;
  const image = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

  baseList.style.maskImage = image;
  baseList.style.webkitMaskImage = image;
  baseList.style.maskSize = '100% 100%';
  baseList.style.webkitMaskSize = '100% 100%';
  baseList.style.maskRepeat = 'no-repeat';
  baseList.style.webkitMaskRepeat = 'no-repeat';
}

export function hideIndicator(
  indicator: HTMLElement | null,
  mask: HTMLElement | null,
  baseList: HTMLElement | null,
) {
  if (indicator) {
    indicator.style.opacity = '0';
  }

  if (mask) {
    mask.style.opacity = '0';
  }

  if (baseList) {
    clearMask(baseList);
  }
}

export function paintIndicator(
  physics: IndicatorPhysics,
  stretch: number,
  visible: boolean,
  refs: IndicatorPaintRefs,
) {
  const { container, indicator, mask, maskInner, baseList } = refs;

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

  if (!baseList) {
    return;
  }

  if (!visible) {
    clearMask(baseList);
    return;
  }

  punchInactiveHole(
    baseList,
    navWidth,
    navHeight,
    visualX,
    visualWidth,
    physics.height,
  );
}
