import { INDICATOR_INSET } from './constants';

export interface IndicatorLayout {
  x: number;
  width: number;
  height: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function measureLayout(
  container: HTMLElement,
  item: HTMLElement,
  index: number,
  itemCount: number,
): IndicatorLayout {
  const containerRect = container.getBoundingClientRect();
  const itemRect = item.getBoundingClientRect();
  const height = Math.max(
    40,
    Math.round(containerRect.height - INDICATOR_INSET * 2),
  );
  const isFirst = index === 0;
  const isLast = index === itemCount - 1;
  const left = isFirst
    ? INDICATOR_INSET
    : itemRect.left - containerRect.left;
  const right = isLast
    ? containerRect.width - INDICATOR_INSET
    : itemRect.right - containerRect.left;

  return {
    x: left,
    width: Math.max(height, Math.round(right - left)),
    height,
  };
}

export function readItemLayout(
  container: HTMLElement | null,
  items: Array<HTMLElement | null>,
  index: number,
  itemCount: number,
): IndicatorLayout | null {
  const item = items[index];

  if (!container || index < 0 || !item) {
    return null;
  }

  return measureLayout(container, item, index, itemCount);
}

export function nearestIndex(
  container: HTMLElement,
  items: Array<HTMLElement | null>,
  centerX: number,
): number {
  const containerLeft = container.getBoundingClientRect().left;
  let bestIndex = 0;
  let bestDistance = Number.POSITIVE_INFINITY;

  items.forEach((item, index) => {
    if (!item) {
      return;
    }

    const rect = item.getBoundingClientRect();
    const itemCenter = rect.left - containerLeft + rect.width / 2;
    const distance = Math.abs(itemCenter - centerX);

    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = index;
    }
  });

  return bestIndex;
}

export function dragBounds(containerWidth: number, indicatorWidth: number) {
  return {
    minX: INDICATOR_INSET,
    maxX: Math.max(
      INDICATOR_INSET,
      containerWidth - indicatorWidth - INDICATOR_INSET,
    ),
  };
}
