'use client';

import { useState } from 'react';
import { FloatingLabel } from '@/shared/ui/FloatingLabel';
import styles from './TextArea.module.css';

interface TextAreaProps {
    label: string;
    name: string;
    id: string;
    value: string;
    onChange: (value: string) => void;
    maxLength?: number;
    rows?: number;
    autoComplete?: string;
    showCounter?: boolean;
}

export const TextArea = ({
    label,
    name,
    id,
    value,
    onChange,
    maxLength,
    rows = 3,
    autoComplete,
    showCounter = false,
}: TextAreaProps) => {
    const [isFocused, setIsFocused] = useState(false);
    const isFloating = isFocused || value.length > 0;

    return (
        <div className={styles.field}>
            <textarea
                className={styles.textarea}
                name={name}
                id={id}
                value={value}
                rows={rows}
                maxLength={maxLength}
                autoComplete={autoComplete}
                onChange={(event) => onChange(event.target.value)}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                aria-label={label}
            />
            <FloatingLabel
                htmlFor={id}
                isFloating={isFloating}
                className={isFloating ? undefined : styles.labelResting}
            >
                {label}
            </FloatingLabel>
            {showCounter && maxLength !== undefined ? (
                <span className={styles.counter} aria-live="polite">
                    {value.length}/{maxLength}
                </span>
            ) : null}
        </div>
    );
};
