import { useId } from 'react';
import { RemoteIcon } from '../../RemoteIcon/src';
import styles from './ContactSearch.module.css';
export interface ContactSearchProps { value: string; placeholder: string; onChange: (value: string) => void; disabled?: boolean }
export function ContactSearch({ value, placeholder, onChange, disabled }: ContactSearchProps) {
    const id = useId();
    return <div className={styles.root}><RemoteIcon name="search" width={19} height={19} />
        <input id={id} type="search" value={value} onChange={event => onChange(event.target.value)} disabled={disabled}
            aria-label={placeholder} placeholder={placeholder} autoComplete="off" />
    </div>;
}
