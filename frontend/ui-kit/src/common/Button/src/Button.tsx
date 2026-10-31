import type { ButtonHTMLAttributes, ReactNode, FC } from 'react';
import { Text } from '../../Text/src';
import styles from './Button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'ghost' | 'link' | 'icon';

export type ButtonProps = {
    children: ReactNode;
    variant?: ButtonVariant;
    fullWidth?: boolean;
    className?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'>;

export const Button: FC<ButtonProps> = ({
    children,
    className,
    type = 'button',
    variant = 'primary',
    fullWidth = false,
    disabled = false,
    ...props
}) => {
    const classNames = [
        styles.button,
        styles[variant],
        fullWidth ? styles.fullWidth : '',
        className,
    ]
        .filter(Boolean)
        .join(' ');

    return (
        <button
            type={type}
            disabled={disabled}
            className={classNames}
            {...props}
        >
            {typeof children === 'string' || typeof children === 'number' ? <Text>{children}</Text> : children}
        </button>
    );
};
