import { type FC, useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { BottomSheetItem } from '@/entities/bdui';
import { ACTIVE_ICON_FILTER_ID, BottomSheetOption } from './BottomSheetOption';
import { isOptionActive } from './utils/isOptionActive';
import { useSlidingIndicator } from './utils/useSlidingIndicator';
import styles from './BottomSheet.module.css';
import clsx from 'clsx';

interface BottomOptionsProps {
  options: BottomSheetItem[];
}

export const BottomOptions: FC<BottomOptionsProps> = ({ options }) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const containerRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLDivElement>(null);
  const maskRef = useRef<HTMLDivElement>(null);
  const maskInnerRef = useRef<HTMLUListElement>(null);
  const baseListRef = useRef<HTMLUListElement>(null);
  const itemRefs = useRef<Array<HTMLLIElement | null>>([]);
  itemRefs.current.length = options.length;
  const routeIndex = options.findIndex((option) =>
    isOptionActive(pathname, option.link),
  );

  const onCommitIndex = useCallback(
    (index: number) => {
      const option = options[index];
      if (!option || isOptionActive(pathname, option.link)) {
        return;
      }

      navigate(option.link);
    },
    [navigate, options, pathname],
  );

  useSlidingIndicator({
    containerRef,
    indicatorRef,
    maskRef,
    maskInnerRef,
    baseListRef,
    itemRefs,
    activeIndex: routeIndex,
    itemCount: options.length,
    onCommitIndex,
  });

  return (
    <>
      <svg
        className={styles.iconRecolorFilter}
        aria-hidden="true"
        focusable="false"
        width="0"
        height="0"
        style={{ color: 'var(--option-label-active)' }}
      >
        <filter id={ACTIVE_ICON_FILTER_ID} colorInterpolationFilters="sRGB">
          <feFlood floodColor="currentColor" result="flood" />
          <feComposite in="flood" in2="SourceAlpha" operator="in" />
        </filter>
      </svg>
      <nav ref={containerRef} className={clsx(styles.bottomOptions, 'liquidglass')}>
        <div
          ref={indicatorRef}
          className={styles.indicator}
          aria-hidden="true"
        />
        <ul ref={baseListRef} className={styles.list}>
          {options.map((option, index) => (
            <BottomSheetOption
              key={option.link}
              option={option}
              interactive
              isCurrent={routeIndex === index}
              itemRef={(element) => {
                itemRefs.current[index] = element;
              }}
            />
          ))}
        </ul>
        <div ref={maskRef} className={styles.activeMask} aria-hidden="true">
          <ul ref={maskInnerRef} className={`${styles.list} ${styles.listActive}`}>
            {options.map((option) => (
              <BottomSheetOption key={option.link} option={option} />
            ))}
          </ul>
        </div>
      </nav>
    </>
  );
};
