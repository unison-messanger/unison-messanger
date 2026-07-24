'use client';

import type { HTMLAttributes } from 'react';
import { useState } from 'react';
import { FloatingLabel } from '@/shared/ui/FloatingLabel';
import styles from './Input.module.css';

interface InputProps {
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

export const Input = ({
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
}: InputProps) => {
    const [isFocused, setIsFocused] = useState(false);
    const isFloating = isFocused || value.length > 0;

    return (
        <div className={styles.field}>
            <input
                className={styles.input}
                type={type}
                name={name}
                id={id}
                value={value}
                inputMode={inputMode}
                autoComplete={autoComplete}
                maxLength={maxLength}
                autoFocus={autoFocus}
                onChange={(event) => onChange(event.target.value)}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                aria-label={label}
            />
            <FloatingLabel htmlFor={id} isFloating={isFloating}>
                {label}
            </FloatingLabel>
        </div>
    );
};
