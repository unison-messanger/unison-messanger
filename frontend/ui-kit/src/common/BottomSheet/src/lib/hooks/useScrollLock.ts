import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';

/* Счётчик поддерживает вложенные модалки: фон освобождает только последняя. */
let lockCount = 0;
let unlock: (() => void) | null = null;

export function useScrollLock(locked: boolean): void {
  useIsomorphicLayoutEffect(() => {
    if (!locked) return;
    lockCount += 1;

    if (lockCount === 1) {
      const { body } = document;
      const scrollY = window.scrollY;
      const scrollbar = window.innerWidth - document.documentElement.clientWidth;
      const prev = {
        position: body.style.position,
        top: body.style.top,
        left: body.style.left,
        right: body.style.right,
        overflow: body.style.overflow,
        paddingRight: body.style.paddingRight,
      };

      body.style.position = 'fixed';
      body.style.top = `-${scrollY}px`;
      body.style.left = '0';
      body.style.right = '0';
      body.style.overflow = 'hidden';
      if (scrollbar > 0) {
        body.style.paddingRight = `${parseFloat(getComputedStyle(body).paddingRight) + scrollbar}px`;
      }

      unlock = () => {
        body.style.position = prev.position;
        body.style.top = prev.top;
        body.style.left = prev.left;
        body.style.right = prev.right;
        body.style.overflow = prev.overflow;
        body.style.paddingRight = prev.paddingRight;
        window.scrollTo({ top: scrollY, behavior: 'instant' as ScrollBehavior });
      };
    }

    return () => {
      lockCount -= 1;
      if (lockCount === 0 && unlock) {
        unlock();
        unlock = null;
      }
    };
  }, [locked]);
}