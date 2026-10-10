import { type CSSProperties, type FC } from 'react';
import { Link } from 'react-router';
import { BottomSheetItem } from '../../../entities/bdui';
import styles from './BottomSheet.module.css';

export const ACTIVE_ICON_FILTER_ID = 'bottom-sheet-active-icon';

interface BottomSheetOptionProps {
  option: BottomSheetItem;
  isCurrent?: boolean;
  interactive?: boolean;
  itemRef?: (element: HTMLLIElement | null) => void;
}

export const BottomSheetOption: FC<BottomSheetOptionProps> = ({
  option,
  isCurrent = false,
  interactive = false,
  itemRef,
}) => {
  const content = (
    <>
      <picture className={styles.icon}>
        <source
          media="(prefers-color-scheme: dark)"
          srcSet={option.image.dark}
        />
        <img
          src={option.image.light}
          alt={interactive ? option.label.value : ''}
          aria-hidden="true"
        />
      </picture>
      <span>{option.label.value}</span>
    </>
  );

  const colorVars = {
    '--option-label-light': option.label.color?.light,
    '--option-label-dark': option.label.color?.dark,
  } as CSSProperties;

  return (
    <li ref={interactive ? itemRef : undefined}>
      {interactive ? (
        <Link
          to={option.link}
          className={styles.option}
          aria-current={isCurrent ? 'page' : undefined}
          style={colorVars}
        >
          {content}
        </Link>
      ) : (
        <div className={styles.option} style={colorVars}>
          {content}
        </div>
      )}
    </li>
  );
};
