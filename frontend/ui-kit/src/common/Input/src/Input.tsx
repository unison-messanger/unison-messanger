import { forwardRef, type FocusEventHandler, type HTMLAttributes } from 'react';
import styles from './Input.module.css';

export interface InputProps {
    value: string;
    onChange: (value: string) => void;
    type?: string;
    name?: string;
    id?: string;
    placeholder?: string;
    disabled?: boolean;
    className?: string;
    inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'];
    autoComplete?: string;
    maxLength?: number;
    autoFocus?: boolean;
    'aria-label'?: string;
    'aria-invalid'?: HTMLAttributes<HTMLInputElement>['aria-invalid'];
    onFocus?: FocusEventHandler<HTMLInputElement>;
    onBlur?: FocusEventHandler<HTMLInputElement>;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
    {
        value,
        onChange,
        type = 'text',
        name,
        id,
        placeholder,
        disabled,
        className,
        inputMode,
        autoComplete,
        maxLength,
        autoFocus,
        'aria-label': ariaLabel,
        'aria-invalid': ariaInvalid,
        onFocus,
        onBlur,
    },
    ref,
) {
    return (
        <input
            ref={ref}
            className={[styles.input, className].filter(Boolean).join(' ')}
            type={type}
            name={name}
            id={id}
            value={value}
            placeholder={placeholder}
            disabled={disabled}
            inputMode={inputMode}
            autoComplete={autoComplete}
            maxLength={maxLength}
            autoFocus={autoFocus}
            aria-label={ariaLabel}
            aria-invalid={ariaInvalid}
            onChange={(event) => onChange(event.target.value)}
            onFocus={onFocus}
            onBlur={onBlur}
        />
    );
});
