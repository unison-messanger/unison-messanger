import {
  useLayoutEffect,
  useRef,
  type MutableRefObject,
  type RefObject,
} from 'react';
import { attachIndicatorDrag } from './drag';
import { readItemLayout } from './layout';
import { hideIndicator, paintIndicator } from './paint';
import {
  advanceSpring,
  applyTarget,
  copyTargetSize,
  createIndicatorPhysics,
  isSettled,
  prefersReducedMotion,
  snapToTarget,
  stopAnimation,
  stretchFromMotion,
} from './physics';

interface SlidingIndicatorParams {
  containerRef: RefObject<HTMLElement | null>;
  indicatorRef: RefObject<HTMLElement | null>;
  maskRef: RefObject<HTMLElement | null>;
  maskInnerRef: RefObject<HTMLElement | null>;
  maskHoleRef: RefObject<SVGRectElement | null>;
  itemRefs: MutableRefObject<(HTMLElement | null)[]>;
  activeIndex: number;
  itemCount: number;
  onCommitIndex: (index: number) => void;
}

export function useSlidingIndicator({
  containerRef,
  indicatorRef,
  maskRef,
  maskInnerRef,
  maskHoleRef,
  itemRefs,
  activeIndex,
  itemCount,
  onCommitIndex,
}: SlidingIndicatorParams): void {
  const activeIndexRef = useRef(activeIndex);
  const commitRef = useRef(onCommitIndex);
  const moveToRef = useRef<(snap: boolean, index?: number) => void>(() => {});
  const draggingRef = useRef(false);

  activeIndexRef.current = activeIndex;
  commitRef.current = onCommitIndex;

  useLayoutEffect(() => {
    const physics = createIndicatorPhysics();

    const paintRefs = () => ({
      container: containerRef.current,
      indicator: indicatorRef.current,
      mask: maskRef.current,
      maskInner: maskInnerRef.current,
      maskHole: maskHoleRef.current,
    });

    const hide = () => {
      hideIndicator(indicatorRef.current, maskRef.current, maskHoleRef.current);
    };

    const paint = (stretch: number, visible: boolean) => {
      paintIndicator(physics, stretch, visible, paintRefs());
    };

    const readTarget = (index = activeIndexRef.current) => {
      const layout = readItemLayout(
        containerRef.current,
        itemRefs.current,
        index,
        itemCount,
      );

      if (!layout) {
        return false;
      }

      applyTarget(physics, layout);
      return true;
    };

    const settle = (index = activeIndexRef.current) => {
      snapToTarget(physics);
      paint(1, true);
      activeIndexRef.current = index;
    };

    const step = (time: number) => {
      if (draggingRef.current) {
        physics.frameId = 0;
        return;
      }

      const dt = Math.min(0.032, (time - physics.lastTime) / 1000 || 0.016);
      physics.lastTime = time;

      if (!readTarget()) {
        hide();
        physics.frameId = 0;
        return;
      }

      copyTargetSize(physics);
      const displacement = advanceSpring(physics, dt);
      paint(stretchFromMotion(displacement, physics.velocity), true);

      if (isSettled(physics)) {
        settle();
        physics.frameId = 0;
        return;
      }

      physics.frameId = window.requestAnimationFrame(step);
    };

    const moveTo = (snap: boolean, index = activeIndexRef.current) => {
      if (draggingRef.current) {
        return;
      }

      activeIndexRef.current = index;

      if (itemCount === 0 || index < 0 || !readTarget(index)) {
        hide();
        return;
      }

      copyTargetSize(physics);

      if (snap || prefersReducedMotion() || !physics.hasPosition) {
        physics.hasPosition = true;
        settle(index);
        return;
      }

      if (physics.frameId === 0) {
        physics.lastTime = performance.now();
        physics.frameId = window.requestAnimationFrame(step);
      }
    };

    moveToRef.current = moveTo;
    moveTo(true);

    const container = containerRef.current;
    if (!container) {
      return;
    }

    const resizeObserver = new ResizeObserver(() => {
      moveTo(true);
    });
    resizeObserver.observe(container);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onReducedMotion = () => moveTo(true);
    reducedMotion.addEventListener('change', onReducedMotion);

    const detachDrag = attachIndicatorDrag(container, {
      physics,
      itemCount,
      itemRefs: itemRefs.current,
      draggingRef,
      paint,
      stopSpring: () => stopAnimation(physics),
      onRelease: (index) => {
        commitRef.current(index);
        moveTo(prefersReducedMotion(), index);
      },
    });

    return () => {
      stopAnimation(physics);
      resizeObserver.disconnect();
      reducedMotion.removeEventListener('change', onReducedMotion);
      detachDrag();
    };
  }, [
    containerRef,
    indicatorRef,
    itemCount,
    itemRefs,
    maskHoleRef,
    maskInnerRef,
    maskRef,
  ]);

  useLayoutEffect(() => {
    if (draggingRef.current) {
      return;
    }

    moveToRef.current(false, activeIndex);
  }, [activeIndex, itemCount]);
}
