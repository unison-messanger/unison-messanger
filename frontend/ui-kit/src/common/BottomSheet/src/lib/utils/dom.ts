/* DOM-утилиты для анимаций: читаем реальные длительности из computed style,
   чтобы корректно работать при prefers-reduced-motion. */

export const timeToMs = (value: string): number =>
  Math.max(
    0,
    ...value.split(',').map(chunk => {
      const n = parseFloat(chunk);
      if (Number.isNaN(n)) return 0;
      return chunk.trim().endsWith('ms') ? n : n * 1000;
    }),
  );

export const animationDuration = (el: HTMLElement): number => {
  const cs = getComputedStyle(el);
  return cs.animationName === 'none' ? 0 : timeToMs(cs.animationDuration);
};

export const transitionDuration = (el: HTMLElement): number => {
  const cs = getComputedStyle(el);
  return cs.transitionProperty === 'none' ? 0 : timeToMs(cs.transitionDuration);
};

export const translateYOf = (el: HTMLElement): number => {
  const transform = getComputedStyle(el).transform;
  if (!transform || transform === 'none') return 0;
  try {
    return new DOMMatrixReadOnly(transform).m42;
  } catch {
    return 0;
  }
};