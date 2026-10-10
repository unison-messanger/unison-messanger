import { DRAG_THRESHOLD } from './constants';
import { clamp, dragBounds, nearestIndex } from './layout';
import type { IndicatorPhysics } from './physics';
import { stretchFromMotion } from './physics';

interface DragSession {
  pointerId: number;
  startClientX: number;
  originX: number;
  dragged: boolean;
  lastTime: number;
}

interface IndicatorDragOptions {
  physics: IndicatorPhysics;
  itemCount: number;
  itemRefs: Array<HTMLElement | null>;
  draggingRef: { current: boolean };
  paint: (stretch: number, visible: boolean) => void;
  stopSpring: () => void;
  onRelease: (index: number) => void;
}

export function attachIndicatorDrag(
  container: HTMLElement,
  options: IndicatorDragOptions,
): () => void {
  const {
    physics,
    itemCount,
    itemRefs,
    draggingRef,
    paint,
    stopSpring,
    onRelease,
  } = options;

  let tracking: DragSession | null = null;
  let suppressClick = false;

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }

    if (itemCount === 0 || !physics.hasPosition) {
      return;
    }

    tracking = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      originX: physics.x,
      dragged: false,
      lastTime: event.timeStamp,
    };
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!tracking || event.pointerId !== tracking.pointerId) {
      return;
    }

    const dx = event.clientX - tracking.startClientX;
    if (!tracking.dragged && Math.abs(dx) < DRAG_THRESHOLD) {
      return;
    }

    if (!tracking.dragged) {
      tracking.dragged = true;
      suppressClick = true;
      draggingRef.current = true;
      stopSpring();
      container.setPointerCapture(event.pointerId);
      container.dataset.dragging = 'true';
    }

    event.preventDefault();
    const { minX, maxX } = dragBounds(container.clientWidth, physics.width);
    const nextX = clamp(tracking.originX + dx, minX, maxX);
    const dt = Math.min(0.05, (event.timeStamp - tracking.lastTime) / 1000);
    if (dt > 0) {
      physics.velocity = (nextX - physics.x) / dt;
    }
    physics.x = nextX;
    tracking.lastTime = event.timeStamp;
    paint(stretchFromMotion(0, physics.velocity), true);
  };

  const finishTracking = (event: PointerEvent) => {
    if (!tracking || event.pointerId !== tracking.pointerId) {
      return;
    }

    const wasDragging = tracking.dragged;
    tracking = null;
    draggingRef.current = false;
    container.dataset.dragging = 'false';

    if (!wasDragging) {
      return;
    }

    onRelease(
      nearestIndex(container, itemRefs, physics.x + physics.width / 2),
    );
  };

  const onClickCapture = (event: MouseEvent) => {
    if (!suppressClick) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    suppressClick = false;
  };

  container.addEventListener('pointerdown', onPointerDown);
  container.addEventListener('pointermove', onPointerMove, { passive: false });
  container.addEventListener('pointerup', finishTracking);
  container.addEventListener('pointercancel', finishTracking);
  container.addEventListener('click', onClickCapture, true);

  return () => {
    container.removeEventListener('pointerdown', onPointerDown);
    container.removeEventListener('pointermove', onPointerMove);
    container.removeEventListener('pointerup', finishTracking);
    container.removeEventListener('pointercancel', finishTracking);
    container.removeEventListener('click', onClickCapture, true);
  };
}
