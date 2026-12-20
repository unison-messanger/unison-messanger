import { useEffect, type ButtonHTMLAttributes, type FC, type HTMLAttributes, type ReactNode } from 'react';
import { Button } from '../../../Button/src';
import { Cross } from '../../../Cross/src';
import { Text } from '../../../Text/src';
import { useBottomSheet } from '../lib/BottomSheetContext';
import { cx } from '../lib/utils/cx';
import styles from '../BottomSheet.module.css';

export const BottomSheetHandle: FC<HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...rest
}) => {
  const { dragProps } = useBottomSheet();
  return (
    <div aria-hidden="true" className={cx(styles.handle, className)} {...dragProps} {...rest} />
  );
};

export interface BottomSheetHeaderProps extends HTMLAttributes<HTMLElement> {
  /** Левый слот 44px (например, кнопка «Сегодня»). */
  leading?: ReactNode;
  /** Правый слот 44px. По умолчанию — кнопка закрытия; null скрывает её. */
  trailing?: ReactNode;
}

export const BottomSheetHeader: FC<BottomSheetHeaderProps> = ({
  leading,
  trailing,
  children,
  className,
  ...rest
}) => {
  const { dragProps } = useBottomSheet();
  return (
    <header className={cx(styles.header, className)} {...dragProps} {...rest}>
      <div className={styles.headerSide}>{leading}</div>
      <div className={styles.headerCenter}>{children}</div>
      <div className={styles.headerSide}>
        {trailing === undefined ? <BottomSheetClose /> : trailing}
      </div>
    </header>
  );
};

export const BottomSheetTitle: FC<HTMLAttributes<HTMLHeadingElement>> = ({
  children,
  className,
  ...rest
}) => {
  const { titleId, registerTitle } = useBottomSheet();
  useEffect(() => {
    registerTitle(true);
    return () => registerTitle(false);
  }, [registerTitle]);
  return (
    <Text as="h2" id={titleId} className={cx(styles.title, className)} {...rest}>
      {children}
    </Text>
  );
};

export const BottomSheetDescription: FC<HTMLAttributes<HTMLParagraphElement>> = ({
  children,
  className,
  ...rest
}) => {
  const { descriptionId, registerDescription } = useBottomSheet();
  useEffect(() => {
    registerDescription(true);
    return () => registerDescription(false);
  }, [registerDescription]);
  return (
    <Text as="p" id={descriptionId} className={cx(styles.description, className)} {...rest}>
      {children}
    </Text>
  );
};

export const BottomSheetClose: FC<ButtonHTMLAttributes<HTMLButtonElement>> = ({
  className,
  children,
  'aria-label': ariaLabel = 'Закрыть',
  onClick,
  ...rest
}) => {
  const { requestClose } = useBottomSheet();
  return (
    <Button
      type="button"
      variant="icon"
      aria-label={ariaLabel}
      className={cx(styles.close, className)}
      {...rest}
      onClick={event => { onClick?.(event); if (!event.defaultPrevented) requestClose(); }}
    >
      {children ?? <Cross width={25} height={25} />}
    </Button>
  );
};

export const BottomSheetBody: FC<HTMLAttributes<HTMLDivElement>> = ({
  children,
  className,
  ...rest
}) => (
  <div className={cx(styles.body, className)} {...rest}>
    {children}
  </div>
);

export const BottomSheetFooter: FC<HTMLAttributes<HTMLElement>> = ({
  children,
  className,
  ...rest
}) => (
  <footer className={cx(styles.footer, className)} {...rest}>
    {children}
  </footer>
);

