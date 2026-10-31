import { Text } from '../../Text/src';
import styles from './FloatingLabel.module.css';
import { type FC } from 'react';

export interface FloatingLabelProps {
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
        <Text as="label"
            htmlFor={htmlFor}
            className={[styles.label, isFloating ? styles.labelFloating : '', className]
                .filter(Boolean)
                .join(' ')}
        >
            {children}
        </Text>
    );
};
