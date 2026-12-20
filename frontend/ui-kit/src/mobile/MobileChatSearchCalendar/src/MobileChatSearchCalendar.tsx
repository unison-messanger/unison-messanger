import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../common/Button/src';
import { ChevronLeft } from '../../../common/ChevronLeft/src';
import { Cross } from '../../../common/Cross/src';
import { Text } from '../../../common/Text/src';
import styles from './MobileChatSearchCalendar.module.css';

export interface MobileChatSearchCalendarProps {
    locale: string;
    initialDate?: string;
    minDate?: string;
    maxDate?: string;
    title: string;
    closeLabel: string;
    doneLabel: string;
    monthLabel: string;
    yearLabel: string;
    previousMonthLabel: string;
    nextMonthLabel: string;
    errorLabel: string;
    onClose: () => void;
    onSelect: (date: string) => void | Promise<void>;
}

function dateKey(date: Date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function MobileChatSearchCalendar({
    locale, initialDate, minDate, maxDate, title, closeLabel, doneLabel, monthLabel, yearLabel,
    previousMonthLabel, nextMonthLabel, errorLabel, onClose, onSelect,
}: MobileChatSearchCalendarProps) {
    const initial = new Date(initialDate ?? maxDate ?? Date.now());
    const [month, setMonth] = useState(new Date(initial.getFullYear(), initial.getMonth(), 1));
    const [selected, setSelected] = useState(dateKey(initial));
    const [showSelectors, setShowSelectors] = useState(false);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState(false);
    const ref = useRef<HTMLDialogElement>(null);
    const min = minDate ? dateKey(new Date(minDate)) : '1970-01-01';
    const max = dateKey(new Date(maxDate ?? Date.now()));
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const days = new Date(year, monthIndex + 1, 0).getDate();
    const offset = (month.getDay() + 6) % 7;
    const monthFormat = new Intl.DateTimeFormat(locale, { month: 'long' });
    const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: 'full' });
    const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' });
    const minYear = Number(min.slice(0, 4));
    const maxYear = Number(max.slice(0, 4));

    useEffect(() => {
        const dialog = ref.current;
        dialog?.showModal();
        return () => dialog?.close();
    }, []);

    const confirm = async () => {
        if (pending) return;
        setPending(true);
        setError(false);
        try { await onSelect(selected); onClose(); }
        catch { setError(true); }
        finally { setPending(false); }
    };

    return (
        <dialog ref={ref} className={styles.sheet} aria-label={title} onCancel={event => { event.preventDefault(); if (!pending) onClose(); }}>
            <header className={styles.header}>
                <Button variant="icon" className={`${styles.close} liquidglass`} aria-label={closeLabel} disabled={pending} onClick={onClose}><Cross width={25} height={25} /></Button>
                <Text as="h2" className={styles.title}>{title}</Text>
                <div />
            </header>
            <div className={styles.monthControls}>
                <Button variant="ghost" className={styles.monthTitle} onClick={() => setShowSelectors(value => !value)} aria-expanded={showSelectors}>
                    <Text>{new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(month)}</Text>
                    <ChevronLeft className={styles.nextIcon} width={18} height={18} />
                </Button>
                <Button variant="icon" aria-label={previousMonthLabel} disabled={dateKey(new Date(year, monthIndex, 0)) < min}
                    onClick={() => setMonth(new Date(year, monthIndex - 1, 1))}><ChevronLeft width={24} height={24} /></Button>
                <Button variant="icon" aria-label={nextMonthLabel} disabled={dateKey(new Date(year, monthIndex + 1, 1)) > max}
                    onClick={() => setMonth(new Date(year, monthIndex + 1, 1))}><ChevronLeft className={styles.nextIcon} width={24} height={24} /></Button>
            </div>
            {showSelectors ? <div className={styles.selectors}>
                <select aria-label={monthLabel} value={monthIndex} onChange={event => setMonth(new Date(year, Number(event.target.value), 1))}>
                    {Array.from({ length: 12 }, (_, index) => <Text as="option" key={index} value={index}>{monthFormat.format(new Date(year, index, 1))}</Text>)}
                </select>
                <select aria-label={yearLabel} value={year} onChange={event => setMonth(new Date(Number(event.target.value), monthIndex, 1))}>
                    {Array.from({ length: maxYear - minYear + 1 }, (_, index) => <Text as="option" key={index} value={minYear + index}>{minYear + index}</Text>)}
                </select>
            </div> : null}
            <div className={styles.grid}>
                {Array.from({ length: 7 }, (_, index) => <Text key={`weekday-${index}`} className={styles.weekday}>{weekday.format(new Date(2026, 0, 5 + index))}</Text>)}
                {Array.from({ length: offset }, (_, index) => <div key={`empty-${index}`} />)}
                {Array.from({ length: days }, (_, index) => {
                    const date = new Date(year, monthIndex, index + 1);
                    const key = dateKey(date);
                    return <Button key={key} variant="ghost" className={styles.day} aria-label={fullDate.format(date)}
                        aria-pressed={selected === key} disabled={pending || key < min || key > max}
                        onClick={() => setSelected(key)}>{index + 1}</Button>;
                })}
            </div>
            {error ? <Text as="p" role="alert" className={styles.error}>{errorLabel}</Text> : null}
            <Button className={styles.done} fullWidth disabled={pending || selected < min || selected > max} onClick={() => { void confirm(); }}>{doneLabel}</Button>
        </dialog>
    );
}
