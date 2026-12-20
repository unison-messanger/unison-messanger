import { useState } from 'react';
import { Button } from '../../../common/Button/src';
import { ChevronLeft } from '../../../common/ChevronLeft/src';
import { Text } from '../../../common/Text/src';
import { MobileChatSearchCalendar, type MobileChatSearchCalendarProps } from '../../MobileChatSearchCalendar/src';
import styles from './MobileChatSearchToolbar.module.css';

export interface MobileChatSearchToolbarProps {
    searching: boolean;
    counterLabel?: string;
    busy?: boolean;
    busyLabel: string;
    listMode: boolean;
    toggleLabel: string;
    previousLabel: string;
    nextLabel: string;
    latestLabel: string;
    canPrevious: boolean;
    canNext: boolean;
    onPrevious: () => void;
    onNext: () => void;
    onToggleList?: () => void;
    onReturnLatest?: () => void;
    calendar: Omit<MobileChatSearchCalendarProps, 'onClose'>;
}

export function MobileChatSearchToolbar({
    searching, counterLabel, busy, busyLabel, listMode, toggleLabel, previousLabel, nextLabel, latestLabel,
    canPrevious, canNext, onPrevious, onNext, onToggleList, onReturnLatest, calendar,
}: MobileChatSearchToolbarProps) {
    const [showCalendar, setShowCalendar] = useState(false);
    if (!searching) return onReturnLatest ? <Button variant="icon" className={`${styles.latest} liquidglass`}
        aria-label={latestLabel} onClick={onReturnLatest}><ChevronLeft className={styles.down} width={25} height={25} /></Button> : null;

    return <>
        <aside className={styles.toolbar}>
            {!listMode && counterLabel ? <div className={styles.arrows}>
                <Button variant="icon" className={`${styles.arrow} liquidglass`} aria-label={previousLabel} disabled={!canPrevious} onClick={onPrevious}>
                    <ChevronLeft className={styles.down} width={25} height={25} />
                </Button>
                <Button variant="icon" className={`${styles.arrow} liquidglass`} aria-label={nextLabel} disabled={!canNext} onClick={onNext}>
                    <ChevronLeft className={styles.up} width={25} height={25} />
                </Button>
            </div> : null}
            <Button variant="ghost" className={`${styles.counter} liquidglass`} aria-label={calendar.title}
                onClick={() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); setShowCalendar(true); }}>
                <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                    <rect x="3" y="4" width="17" height="17" rx="4" /><path d="M7 2v5M16 2v5M3 10h17" />
                    <circle cx="14" cy="15" r="3" /><path d="m16.5 17.5 3.5 3.5" />
                </svg>
                {counterLabel ? <Text className={styles.count} role="status" aria-busy={busy} title={busy ? busyLabel : undefined}>{counterLabel}</Text> : null}
            </Button>
            {onToggleList && counterLabel ? <Button variant="ghost" className={`${styles.toggle} liquidglass`} onClick={onToggleList}>{toggleLabel}</Button> : null}
        </aside>
        {showCalendar ? <MobileChatSearchCalendar {...calendar} onClose={() => setShowCalendar(false)} /> : null}
    </>;
}
