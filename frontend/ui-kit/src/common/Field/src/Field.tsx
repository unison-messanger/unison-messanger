import type { HTMLAttributes } from 'react';
import { useState, type FC } from 'react';
import { FloatingLabel } from '../../FloatingLabel/src';
import { Input } from '../../Input/src';
import styles from './Field.module.css';

export interface FieldProps {
    label: string;
    name: string;
    id: string;
    type?: string;
    value: string;
    onChange: (value: string) => void;
    inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'];
    autoComplete?: string;
    maxLength?: number;
    autoFocus?: boolean;
}

export const Field: FC<FieldProps> = ({
    label,
    name,
    id,
    type = 'text',
    value,
    onChange,
    inputMode,
    autoComplete,
    maxLength,
    autoFocus,
}) => {
    const [isFocused, setIsFocused] = useState(false);
    const isFloating = isFocused || value.length > 0;

    return (
        <div className={styles.field}>
            <Input
                type={type}
                name={name}
                id={id}
                value={value}
                inputMode={inputMode}
                autoComplete={autoComplete}
                maxLength={maxLength}
                autoFocus={autoFocus}
                aria-label={label}
                onChange={onChange}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
            />
            <FloatingLabel htmlFor={id} isFloating={isFloating}>
                {label}
            </FloatingLabel>
        </div>
    );
};
