import { useId } from 'react';
import { Text } from '../../Text/src';
import styles from './SettingsChoice.module.css';

export interface SettingsChoiceProps {
    label: string;
    hint?: string;
    options: Array<{ value: string; label: string }>;
    value: string;
    pending?: boolean;
    error?: string;
    onChange: (value: string) => void;
}

export function SettingsChoice({ label, hint, options, value, pending, error, onChange }: SettingsChoiceProps) {
    const id = useId();
    return <fieldset className={styles.root} disabled={pending} aria-busy={pending} aria-describedby={hint ? `${id}-hint` : undefined}>
        <Text as="legend" className={styles.title}>{label}</Text>
        <div className={styles.options}>{options.map(option => <Text as="label" key={option.value} className={styles.option}>
            <Text>{option.label}</Text><input type="radio" name={id} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} />
        </Text>)}</div>
        {hint ? <Text as="p" id={`${id}-hint`} className={styles.hint}>{hint}</Text> : null}
        {error ? <Text as="p" role="alert" className={styles.hint}>{error}</Text> : null}
    </fieldset>;
}
