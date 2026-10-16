import type { ButtonHTMLAttributes, ReactNode, FC } from 'react';
import styles from './Button.module.css';

type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'ghost' | 'link' | 'icon';

type ButtonProps = {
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
            {children}
        </button>
    );
};
