import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from '../../Button/src';
import { Text } from '../../Text/src';
import styles from './ChatDialog.module.css';

export interface ChatDialogProps {
    title: string;
    closeLabel: string;
    onClose: () => void;
    children: ReactNode;
}

export function ChatDialog({ title, closeLabel, onClose, children }: ChatDialogProps) {
    const ref = useRef<HTMLDialogElement>(null);
    const titleId = useId();

    useEffect(() => {
        const dialog = ref.current;
        if (!dialog) return;
        dialog.showModal();
        return () => dialog.close();
    }, []);

    return (
        <dialog ref={ref} className={styles.dialog} aria-labelledby={titleId}
            onCancel={(event) => { event.preventDefault(); onClose(); }}>
            <header className={styles.header}>
                <Text as="h2" id={titleId}>{title}</Text>
                <Button variant="ghost" onClick={onClose}>{closeLabel}</Button>
            </header>
            <div className={styles.content}>{children}</div>
        </dialog>
    );
}

export interface ChatDialogSectionProps {
    title?: string;
    children: ReactNode;
}

export function ChatDialogSection({ title, children }: ChatDialogSectionProps) {
    return (
        <section className={styles.section}>
            {title ? <Text as="h3" className={styles.sectionTitle}>{title}</Text> : null}
            {children}
        </section>
    );
}

export interface ChatDialogRowProps {
    title: string;
    detail?: string;
    children?: ReactNode;
}

export function ChatDialogRow({ title, detail, children }: ChatDialogRowProps) {
    return (
        <div className={styles.row}>
            <div className={styles.rowText}>
                <Text className={styles.rowTitle}>{title}</Text>
                {detail ? <Text className={styles.detail}>{detail}</Text> : null}
            </div>
            {children}
        </div>
    );
}

export interface ChatDialogChoiceProps {
    label: string;
    value: string;
    options: Array<{ value: string; label: string }>;
    disabled?: boolean;
    onChange: (value: string) => void;
}

export function ChatDialogChoice({ label, value, options, disabled, onChange }: ChatDialogChoiceProps) {
    const id = useId();
    return (
        <div className={styles.choice}>
            <Text as="label" htmlFor={id}>{label}</Text>
            <select id={id} value={value} disabled={disabled}
                onChange={(event) => onChange(event.target.value)}>
                {options.map((item) => <Text as="option" key={item.value} value={item.value}>{item.label}</Text>)}
            </select>
        </div>
    );
}
