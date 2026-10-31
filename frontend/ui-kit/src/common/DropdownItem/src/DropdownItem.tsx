import type { ButtonHTMLAttributes, FC, ReactNode } from 'react';
import { Text } from '../../Text/src';
import styles from './DropdownItem.module.css';

export interface DropdownItemProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    children: ReactNode;
}

export const DropdownItem: FC<DropdownItemProps> = ({
    children,
    className,
    type = 'button',
    ...props
}) => {
    return (
        <button
            type={type}
            role="menuitem"
            className={[styles.item, className].filter(Boolean).join(' ')}
            {...props}
        >
            {typeof children === 'string' || typeof children === 'number' ? <Text>{children}</Text> : children}
        </button>
    );
}
