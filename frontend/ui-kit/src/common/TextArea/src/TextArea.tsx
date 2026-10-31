import { Text } from '../../Text/src';
import { useState, type FC } from 'react';
import { FloatingLabel } from '../../FloatingLabel/src';
import styles from './TextArea.module.css';

export interface TextAreaProps {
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

export const TextArea: FC<TextAreaProps> = ({
    label,
    name,
    id,
    value,
    onChange,
    maxLength,
    rows = 3,
    autoComplete,
    showCounter = false,
}) => {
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
                <Text className={styles.counter} aria-live="polite">
                    {value.length}/{maxLength}
                </Text>
            ) : null}
        </div>
    );
};
