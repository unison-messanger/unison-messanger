import {
    type ClipboardEvent,
    type KeyboardEvent,
    forwardRef,
    useEffect,
    useImperativeHandle,
    useRef,
} from 'react';
import styles from './OtpInput.module.css';
import { Text } from '../../Text/src';

export interface OtpInputProps {
    length?: number;
    value: string;
    onChange: (value: string) => void;
    label: string;
    name?: string;
    id?: string;
    disabled?: boolean;
    autoFocus?: boolean;
    onComplete?: (value: string) => void;
}

export interface OtpInputHandle {
    focus: (options?: FocusOptions) => void;
}

function sanitizeDigits(value: string, length: number): string {
    return value.replace(/\D/g, '').slice(0, length);
}

export const OtpInput = forwardRef<OtpInputHandle, OtpInputProps>(function OtpInput(
    {
        length = 6,
        value,
        onChange,
        label,
        name = 'otp',
        id = 'otp',
        disabled = false,
        autoFocus = false,
        onComplete,
    },
    ref,
) {
    const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
    const digits = Array.from({ length }, (_, index) => value[index] ?? '');

    useImperativeHandle(ref, () => ({
        focus: (options) => {
            const nextIndex = Math.min(value.length, length - 1);
            inputsRef.current[nextIndex]?.focus(options);
        },
    }));

    useEffect(() => {
        if (!autoFocus) {
            return;
        }

        inputsRef.current[0]?.focus({ preventScroll: true });
    }, [autoFocus]);

    const updateValue = (nextValue: string) => {
        const sanitized = sanitizeDigits(nextValue, length);
        onChange(sanitized);

        if (sanitized.length === length) {
            onComplete?.(sanitized);
        }
    };

    const focusIndex = (index: number) => {
        const clamped = Math.max(0, Math.min(index, length - 1));
        inputsRef.current[clamped]?.focus();
        inputsRef.current[clamped]?.select();
    };

    const handleChange = (index: number, rawValue: string) => {
        const incoming = sanitizeDigits(rawValue, length);

        if (!incoming) {
            const nextDigits = [...digits];
            nextDigits[index] = '';
            updateValue(nextDigits.join(''));
            return;
        }

        // Вставка или автозаполнение OTP целиком в одну ячейку
        if (incoming.length > 1) {
            updateValue(incoming);
            focusIndex(Math.min(incoming.length, length) - 1);
            return;
        }

        const nextDigits = [...digits];
        nextDigits[index] = incoming;
        const nextValue = nextDigits.join('').slice(0, length);
        updateValue(nextValue);

        if (index < length - 1) {
            focusIndex(index + 1);
        }
    };

    const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Backspace') {
            event.preventDefault();

            if (digits[index]) {
                const nextDigits = [...digits];
                nextDigits[index] = '';
                updateValue(nextDigits.join(''));
                return;
            }

            if (index > 0) {
                const nextDigits = [...digits];
                nextDigits[index - 1] = '';
                updateValue(nextDigits.join(''));
                focusIndex(index - 1);
            }

            return;
        }

        if (event.key === 'ArrowLeft') {
            event.preventDefault();
            focusIndex(index - 1);
            return;
        }

        if (event.key === 'ArrowRight') {
            event.preventDefault();
            focusIndex(index + 1);
        }
    };

    const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
        event.preventDefault();
        const pasted = sanitizeDigits(event.clipboardData.getData('text'), length);

        if (!pasted) {
            return;
        }

        updateValue(pasted);
        focusIndex(Math.min(pasted.length, length) - 1);
    };

    return (
        <div className={styles.root} role="group" aria-label={label}>
            <input type="hidden" name={name} value={value} readOnly />
            <div className={styles.cells}>
                {digits.map((digit, index) => (
                    <label
                        key={`${id}-cell-${index}`}
                        className={styles.cell}
                        htmlFor={index === 0 ? id : `${id}-${index}`}
                    >
                        {digit ? (
                            <Text key={digit} className={styles.digit} aria-hidden>
                                {digit}
                            </Text>
                        ) : null}
                        <input
                            ref={(element) => {
                                inputsRef.current[index] = element;
                            }}
                            id={index === 0 ? id : `${id}-${index}`}
                            className={styles.input}
                            type="text"
                            inputMode="numeric"
                            autoComplete={index === 0 ? 'one-time-code' : 'off'}
                            pattern="\d*"
                            maxLength={index === 0 ? length : 1}
                            value={digit}
                            disabled={disabled}
                            aria-label={`${label} ${index + 1}`}
                            onChange={(event) => handleChange(index, event.target.value)}
                            onKeyDown={(event) => handleKeyDown(index, event)}
                            onPaste={handlePaste}
                            onFocus={(event) => event.currentTarget.select()}
                        />
                    </label>
                ))}
            </div>
        </div>
    );
});
