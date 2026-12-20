import {
    cloneElement, useCallback, useEffect, useRef, useState,
    type AnchorHTMLAttributes, type FC, type PointerEvent, type ReactElement, type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import { Button } from '../../../common/Button/src';
import { Search } from '../../../common/Search/src';
import { Cross } from '../../../common/Cross/src';
import { Input } from '../../../common/Input/src';
import { Avatar } from '../../../common/Avatar/src';
import { ChevronLeft } from '../../../common/ChevronLeft/src';
import { Text } from '../../../common/Text/src';
import styles from './MobileChatHeader.module.css';
import type { ProfileOrigin } from '../../../common/lib/profileTransition';

const SEARCH_HOLD_MS = 500;
const HOLD_MOVE_TOLERANCE = 10;

export interface MobileChatHeaderProps {
    title: string;
    avatarUrl?: string | null;
    indicator?: ReactNode;
    onSearchHistory?: () => void;
    searchHistoryLabel?: string;
    isSearching?: boolean;
    searchValue?: string;
    searchPlaceholder?: string;
    closeSearchLabel?: string;
    clearSearchLabel?: string;
    onSearchChange?: (value: string) => void;
    onCloseSearch?: () => void;
    onOpenDetails?: () => void;
    onOpenProfile?: (origin: ProfileOrigin) => void;
    profileLabel?: string;
    detailsLabel?: string;
    backLabel: string;
    onBack?: () => void;
    backLink?: ReactElement<AnchorHTMLAttributes<HTMLAnchorElement>>;
}

export const MobileChatHeader: FC<MobileChatHeaderProps> = ({
    title, avatarUrl, indicator, backLabel, onBack, backLink,
    onSearchHistory, searchHistoryLabel, isSearching = false, searchValue = '',
    searchPlaceholder = searchHistoryLabel, closeSearchLabel = backLabel,
    onSearchChange, onCloseSearch, onOpenDetails, onOpenProfile, profileLabel, detailsLabel, clearSearchLabel = closeSearchLabel,
}) => {
    const [isHolding, setIsHolding] = useState(false);
    const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const holdOrigin = useRef<{ id: number; x: number; y: number } | null>(null);
    const titleRef = useRef<HTMLButtonElement>(null);
    const searchRef = useRef<HTMLInputElement>(null);

    const cancelHold = useCallback(() => {
        if (holdTimer.current !== null) clearTimeout(holdTimer.current);
        holdTimer.current = null;
        holdOrigin.current = null;
        setIsHolding(false);
    }, []);

    useEffect(() => {
        const cancelWhenHidden = () => { if (document.hidden) cancelHold(); };
        window.addEventListener('blur', cancelHold);
        document.addEventListener('visibilitychange', cancelWhenHidden);
        return () => {
            window.removeEventListener('blur', cancelHold);
            document.removeEventListener('visibilitychange', cancelWhenHidden);
            if (holdTimer.current !== null) clearTimeout(holdTimer.current);
        };
    }, [cancelHold]);

    useEffect(() => {
        if (isSearching) searchRef.current?.focus({ preventScroll: true });
    }, [isSearching]);

    const openSearch = () => {
        cancelHold();
        // Commit the enabled input before focusing, including during an iOS hold.
        flushSync(() => onSearchHistory?.());
        searchRef.current?.focus({ preventScroll: true });
    };

    const closeSearch = () => {
        flushSync(() => onCloseSearch?.());
        titleRef.current?.focus({ preventScroll: true });
    };

    const startHold = (event: PointerEvent<HTMLButtonElement>) => {
        if (!event.isPrimary || event.button !== 0 || !onSearchHistory) return;
        cancelHold();
        holdOrigin.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
        event.currentTarget.setPointerCapture(event.pointerId);
        setIsHolding(true);
        holdTimer.current = setTimeout(openSearch, SEARCH_HOLD_MS);
    };

    const moveHold = (event: PointerEvent<HTMLButtonElement>) => {
        const origin = holdOrigin.current;
        if (origin?.id === event.pointerId &&
            Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > HOLD_MOVE_TOLERANCE) {
            cancelHold();
        }
    };

    return (
        <header onContextMenu={event => event.preventDefault()} className={styles.header}
            onPointerUp={event => {
                // iOS can require a touch event to bring up the software keyboard.
                if (isSearching && event.pointerType === 'touch') searchRef.current?.focus({ preventScroll: true });
            }}
            data-chat-header="" data-searching={isSearching ? 'true' : undefined}>
            <div className={styles.normal} inert={isSearching} aria-hidden={isSearching}>
                {backLink ? cloneElement(backLink, {
                    className: `${styles.headerBackLink} liquidglass ${backLink.props.className ?? ''}`,
                    'aria-label': backLabel,
                    children: <ChevronLeft width={28} height={28} />,
                }) : <button type="button" className={`${styles.headerBackLink} liquidglass`} aria-label={backLabel} onClick={onBack}>
                    <ChevronLeft width={28} height={28} />
                </button>}
                <button ref={titleRef} type="button" className={`${styles.headerMeta} liquidglass`}
                    disabled={!onSearchHistory} aria-label={searchHistoryLabel ? `${title}. ${searchHistoryLabel}` : title}
                    title={searchHistoryLabel} aria-expanded={isSearching} data-holding={isHolding ? 'true' : undefined}
                    onPointerDown={startHold} onPointerMove={moveHold} onPointerUp={cancelHold}
                    onPointerCancel={cancelHold} onLostPointerCapture={cancelHold}
                    onClick={event => { if (event.detail === 0) openSearch(); }}
                    onKeyDown={event => {
                        if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
                            event.preventDefault();
                            openSearch();
                        }
                    }}>
                    <Text rows={1} className={styles.headerTitle}>{title}</Text>
                    {indicator}
                </button>
                <button type="button" className={`${styles.headerAvatar} liquidglass`}
                    aria-label={onOpenProfile ? profileLabel ?? title : detailsLabel ?? title}
                    onClick={event => {
                        if (onOpenProfile) onOpenProfile(event.currentTarget.getBoundingClientRect());
                        else onOpenDetails?.();
                    }} disabled={!onOpenProfile && !onOpenDetails}>
                    <Avatar src={avatarUrl} name={title} size={42} />
                </button>
            </div>
            <div className={styles.searchControls} inert={!isSearching} aria-hidden={!isSearching}
                onKeyDown={event => {
                    if (event.key === 'Escape') { event.preventDefault(); closeSearch(); }
                }}>
                <form role="search" aria-label={searchHistoryLabel} className={`${styles.searchField} liquidglass`}
                    onSubmit={event => { event.preventDefault(); searchRef.current?.blur(); }}>
                    <Search width={22} height={22} />
                    <Input ref={searchRef} className={styles.searchInput} type="search" name="chat-history-search"
                        value={searchValue} onChange={value => onSearchChange?.(value)}
                        placeholder={searchPlaceholder} aria-label={searchHistoryLabel}
                        autoComplete="off" maxLength={256} disabled={!isSearching} />
                    {searchValue ? <Button variant="icon" className={styles.searchClear} aria-label={clearSearchLabel}
                        onClick={() => { onSearchChange?.(''); searchRef.current?.focus({ preventScroll: true }); }}><Cross width={17} height={17} /></Button> : null}
                </form>
                <Button variant="icon" className={`${styles.searchClose} liquidglass`}
                    aria-label={closeSearchLabel} onClick={closeSearch}>
                    <Cross width={26} height={26} />
                </Button>
            </div>
        </header>
    );
};
