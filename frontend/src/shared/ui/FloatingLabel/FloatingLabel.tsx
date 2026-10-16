import styles from './FloatingLabel.module.css';
import { type FC } from 'react';

interface FloatingLabelProps {
    children: string;
    htmlFor?: string;
    isFloating: boolean;
    className?: string;
}

export const FloatingLabel: FC<FloatingLabelProps> = ({
    children,
    htmlFor,
    isFloating,
    className,
}) => {
    return (
        <label
            htmlFor={htmlFor}
            className={[styles.label, isFloating ? styles.labelFloating : '', className]
                .filter(Boolean)
                .join(' ')}
        >
            {children}
        </label>
    );
};
