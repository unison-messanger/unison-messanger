import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AnimationEvent,
  CSSProperties,
  FC,
  MouseEvent,
  PointerEvent,
  ReactNode,
  RefObject,
  SyntheticEvent,
  TransitionEvent,
} from 'react';
import { useIsomorphicLayoutEffect } from './lib/hooks/useIsomorphicLayoutEffect';
import { useScrollLock } from './lib/hooks/useScrollLock';
import { cx } from './lib/utils/cx';
import { animationDuration, transitionDuration, translateYOf } from './lib/utils/dom';
import { BottomSheetContext, type BottomSheetContextValue, type DragProps } from './lib/BottomSheetContext';
import { BottomSheetHandle, BottomSheetHeader, BottomSheetTitle, BottomSheetDescription, BottomSheetClose, BottomSheetBody, BottomSheetFooter } from './components/BottomSheetParts';
import styles from './BottomSheet.module.css';

/*
 * Архитектура:
 *  - нативный <dialog> + showModal(): фокус-ловушка, inert-фон, Esc и top-layer — бесплатно;
 *  - управляемый компонент (open / onClose) с конечным автоматом фаз:
 *    closed → opening → open ⇄ dragging/settling → closing/closing-drag → closed;
 *  - закрытие всегда анимируется: dialog.close() вызывается только после animationend
 *    (страховочный таймер + мгновенный путь при prefers-reduced-motion);
 *  - compound API через контекст: Handle / Header / Title / Description / Close / Body / Footer;
 *  - свайп вниз по ручке и шапке: pointer capture, скорость броска, упругий возврат,
 *    затемнение фона синхронно с жестом.
 */

type Phase =
  | 'closed'
  | 'opening'
  | 'open'
  | 'dragging'
  | 'settling'
  | 'closing'
  | 'closing-drag';

export interface BottomSheetProps {
  open: boolean;
  /** Запрос на закрытие: родитель должен установить open=false. */
  onClose: () => void;
  /** Вызывается после анимации; здесь можно размонтировать панель. */
  onAfterClose?: () => void;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  size?: 'content' | 'half' | 'full';
  /** Произвольная CSS-высота или число в px; ограничена высотой экрана. */
  height?: CSSProperties['height'];
  /** Клик по затемнённому фону закрывает панель. По умолчанию true. */
  closeOnBackdrop?: boolean;
  /** Esc закрывает панель. По умолчанию true. */
  closeOnEsc?: boolean;
  /** Свайп вниз по ручке/шапке закрывает панель. По умолчанию true. */
  swipeToClose?: boolean;
  /** Элемент, получающий фокус при открытии (по умолчанию — первый фокусируемый). */
  initialFocusRef?: RefObject<HTMLElement | null>;
  'aria-label'?: string;
}

/* ─── Корень ─────────────────────────────────────────────────────── */

const BottomSheetRoot: FC<BottomSheetProps> = ({
  open,
  onClose,
  onAfterClose,
  children,
  className,
  style,
  size = 'content',
  height,
  closeOnBackdrop = true,
  closeOnEsc = true,
  swipeToClose = true,
  initialFocusRef,
  'aria-label': ariaLabel,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [phase, setPhase] = useState<Phase>('closed');
  const [hasTitle, setHasTitle] = useState(false);
  const [hasDescription, setHasDescription] = useState(false);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const openRef = useRef(open);
  openRef.current = open;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const afterCloseRef = useRef(onAfterClose);
  afterCloseRef.current = onAfterClose;
  const swipeRef = useRef(swipeToClose);
  swipeRef.current = swipeToClose;

  const timerRef = useRef<number | undefined>(undefined);
  const dragRef = useRef({
    active: false,
    pointerId: -1,
    startY: 0,
    lastY: 0,
    lastT: 0,
    velocity: 0,
    offset: 0,
  });

  const uid = useId();
  const titleId = `${uid}-title`;
  const descriptionId = `${uid}-description`;

  const setVars = useCallback((y: number, backdrop: number) => {
    const el = dialogRef.current;
    if (!el) return;
    el.style.setProperty('--drag-y', `${y}px`);
    el.style.setProperty('--backdrop-k', `${backdrop}`);
  }, []);

  const resetVars = useCallback(() => {
    const el = dialogRef.current;
    el?.style.removeProperty('--drag-y');
    el?.style.removeProperty('--backdrop-k');
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
  }, []);

  const finishClose = useCallback(() => {
    const el = dialogRef.current;
    if (!el) return;
    resetVars();
    if (openRef.current) {
      // Родитель не подтвердил закрытие — синхронизируемся обратно.
      setPhase('opening');
      return;
    }
    phaseRef.current = 'closed';
    setPhase('closed');
    if (el.open) el.close();
    afterCloseRef.current?.();
  }, [resetVars]);

  /* props.open → жизненный цикл dialog */
  useIsomorphicLayoutEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open) {
      if (!el.open) {
        el.showModal();
        initialFocusRef?.current?.focus();
      }
      const prev = phaseRef.current;
      if (prev === 'closed' || prev === 'closing' || prev === 'closing-drag') {
        if (prev !== 'closed') resetVars();
        setPhase('opening');
      }
    } else if (el.open) {
      const prev = phaseRef.current;
      if (prev !== 'closing' && prev !== 'closing-drag') {
        if (prev === 'opening' || prev === 'settling' || prev === 'dragging') {
          setVars(translateYOf(el), 1); // продолжаем с текущей позиции без скачка
        }
        setPhase('closing');
      }
    } else {
      setPhase('closed');
    }
  }, [open, initialFocusRef, resetVars, setVars]);

  useIsomorphicLayoutEffect(() => {
    const el = dialogRef.current;
    return () => {
      clearTimer();
      dragRef.current.active = false;
      phaseRef.current = 'closed';
      el?.close();
    };
  }, [clearTimer]);

  /* Таймеры фаз: страховка к animationend/transitionend и мгновенный путь без анимаций */
  useIsomorphicLayoutEffect(() => {
    const el = dialogRef.current;
    if (!el) return;

    if (phase === 'opening') {
      const ms = animationDuration(el);
      if (ms === 0) {
        setPhase('open');
        return;
      }
      timerRef.current = window.setTimeout(() => {
        if (phaseRef.current === 'opening') setPhase('open');
      }, ms + 80);
    } else if (phase === 'closing' || phase === 'closing-drag') {
      const ms = animationDuration(el);
      if (ms === 0) {
        finishClose();
        return;
      }
      timerRef.current = window.setTimeout(() => {
        if (phaseRef.current === 'closing' || phaseRef.current === 'closing-drag') {
          finishClose();
        }
      }, ms + 80);
    } else if (phase === 'settling') {
      const settle = () => {
        resetVars();
        if (phaseRef.current === 'settling') setPhase('open');
      };
      const ms = transitionDuration(el);
      if (ms === 0) {
        settle();
        return;
      }
      timerRef.current = window.setTimeout(settle, ms + 80);
    }

    return clearTimer;
  }, [phase, finishClose, clearTimer, resetVars]);

  useScrollLock(phase !== 'closed');

  const requestClose = useCallback(() => {
    const prev = phaseRef.current;
    if (prev === 'closed' || prev === 'closing' || prev === 'closing-drag') return;
    const el = dialogRef.current;
    if (el && (prev === 'opening' || prev === 'settling' || prev === 'dragging')) {
      setVars(translateYOf(el), 1);
    }
    onCloseRef.current();
    setPhase('closing');
  }, [setVars]);

  /* ─── Свайп вниз ─── */

  const onDragPointerDown = useCallback((event: PointerEvent<HTMLElement>) => {
    if (!swipeRef.current || phaseRef.current !== 'open' || !event.isPrimary) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, a, input, select, textarea, [data-no-drag]')) return;
    dragRef.current = {
      active: true,
      pointerId: event.pointerId,
      startY: event.clientY,
      lastY: event.clientY,
      lastT: event.timeStamp,
      velocity: 0,
      offset: 0,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }, []);

  const onDragPointerMove = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      const s = dragRef.current;
      if (!s.active || event.pointerId !== s.pointerId) return;
      const offset = Math.max(0, event.clientY - s.startY);
      const dt = Math.max(1, event.timeStamp - s.lastT);
      s.velocity = (event.clientY - s.lastY) / dt;
      s.lastY = event.clientY;
      s.lastT = event.timeStamp;
      s.offset = offset;
      if (offset > 6 && phaseRef.current === 'open') setPhase('dragging');
      if (offset > 6 || phaseRef.current === 'dragging') {
        setVars(offset, Math.max(0.25, 1 - offset / 360));
      }
    },
    [setVars],
  );

  const endDrag = useCallback(
    (event: PointerEvent<HTMLElement>, cancelled: boolean) => {
      const s = dragRef.current;
      if (!s.active || event.pointerId !== s.pointerId) return;
      s.active = false;
      const el = event.currentTarget;
      if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
      if (phaseRef.current !== 'dragging') {
        resetVars();
        return;
      }
      const dismiss =
        !cancelled && (s.offset > 120 || (s.velocity > 0.55 && s.offset > 24));
      if (dismiss) {
        onCloseRef.current();
        setPhase('closing-drag');
      } else {
        setVars(0, 1);
        setPhase('settling');
      }
    },
    [resetVars, setVars],
  );

  const onDragPointerUp = useCallback(
    (event: PointerEvent<HTMLElement>) => endDrag(event, false),
    [endDrag],
  );
  const onDragPointerCancel = useCallback(
    (event: PointerEvent<HTMLElement>) => endDrag(event, true),
    [endDrag],
  );

  /* ─── События dialog ─── */

  const handleCancel = useCallback(
    (event: SyntheticEvent<HTMLDialogElement>) => {
      event.preventDefault(); // всегда закрываем через анимацию, а не мгновенно
      if (closeOnEsc) requestClose();
    },
    [closeOnEsc, requestClose],
  );

  const handleClick = useCallback(
    (event: MouseEvent<HTMLDialogElement>) => {
      if (!closeOnBackdrop || event.target !== dialogRef.current) return;
      const rect = dialogRef.current!.getBoundingClientRect();
      const inside =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;
      if (!inside) requestClose();
    },
    [closeOnBackdrop, requestClose],
  );

  const handleAnimationEnd = useCallback(
    (event: AnimationEvent<HTMLDialogElement>) => {
      if (event.target !== dialogRef.current) return;
      const prev = phaseRef.current;
      if (prev === 'opening') setPhase('open');
      else if (prev === 'closing' || prev === 'closing-drag') finishClose();
    },
    [finishClose],
  );

  const handleTransitionEnd = useCallback(
    (event: TransitionEvent<HTMLDialogElement>) => {
      if (event.target !== dialogRef.current || event.propertyName !== 'transform') return;
      if (phaseRef.current === 'settling') {
        resetVars();
        setPhase('open');
      }
    },
    [resetVars],
  );

  const handleNativeClose = useCallback(() => {
    // A close event from a previous cycle may arrive after the next showModal.
    if (dialogRef.current?.open || phaseRef.current === 'closed') return;
    resetVars();
    phaseRef.current = 'closed';
    setPhase('closed');
    if (openRef.current) onCloseRef.current();
    afterCloseRef.current?.();
  }, [resetVars]);

  /* ─── Контекст ─── */

  const registerTitle = useCallback((mounted: boolean) => setHasTitle(mounted), []);
  const registerDescription = useCallback(
    (mounted: boolean) => setHasDescription(mounted),
    [],
  );

  const dragProps = useMemo<DragProps>(
    () => ({
      onPointerDown: onDragPointerDown,
      onPointerMove: onDragPointerMove,
      onPointerUp: onDragPointerUp,
      onPointerCancel: onDragPointerCancel,
      onLostPointerCapture: onDragPointerCancel,
    }),
    [onDragPointerDown, onDragPointerMove, onDragPointerUp, onDragPointerCancel],
  );

  const context = useMemo<BottomSheetContextValue>(
    () => ({ titleId, descriptionId, registerTitle, registerDescription, requestClose, dragProps }),
    [titleId, descriptionId, registerTitle, registerDescription, requestClose, dragProps],
  );

  return (
    <BottomSheetContext.Provider value={context}>
      <dialog
        ref={dialogRef}
        className={cx(
          styles.sheet,
          phase === 'opening' && styles.opening,
          phase === 'dragging' && styles.dragging,
          phase === 'settling' && styles.settling,
          phase === 'closing' && styles.closing,
          phase === 'closing-drag' && styles.closingDrag,
          className,
        )}
        data-phase={phase}
        data-size={size}
        style={{ ...style, height: height ?? style?.height }}
        aria-modal="true"
        aria-label={ariaLabel}
        aria-labelledby={hasTitle ? titleId : undefined}
        aria-describedby={hasDescription ? descriptionId : undefined}
        onCancel={handleCancel}
        onClose={handleNativeClose}
        onClick={handleClick}
        onAnimationEnd={handleAnimationEnd}
        onTransitionEnd={handleTransitionEnd}
      >
        {open || phase !== 'closed' ? children : null}
      </dialog>
    </BottomSheetContext.Provider>
  );
};

/* ─── Составные части ────────────────────────────────────────────── */

export const BottomSheet = Object.assign(BottomSheetRoot, {
  Handle: BottomSheetHandle,
  Header: BottomSheetHeader,
  Title: BottomSheetTitle,
  Description: BottomSheetDescription,
  Close: BottomSheetClose,
  Body: BottomSheetBody,
  Footer: BottomSheetFooter,
});

export { BottomSheetHandle, BottomSheetHeader, BottomSheetTitle, BottomSheetDescription, BottomSheetClose, BottomSheetBody, BottomSheetFooter };
export type { BottomSheetHeaderProps } from './components/BottomSheetParts';
export { useBottomSheet } from './lib/BottomSheetContext';
