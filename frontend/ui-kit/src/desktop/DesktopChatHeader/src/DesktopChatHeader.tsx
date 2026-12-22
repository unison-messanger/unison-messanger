import type { FC, ReactNode } from 'react';
import { Button } from '../../../common/Button/src';
import { More } from '../../../common/More/src';
import { Search } from '../../../common/Search/src';
import { Avatar } from '../../../common/Avatar/src';
import { Text } from '../../../common/Text/src';
import styles from './DesktopChatHeader.module.css';
import type { ProfileOrigin } from '../../../common/lib/profileTransition';

export interface DesktopChatHeaderProps {
    title: string;
    avatarUrl?: string | null;
    indicator?: ReactNode;
    onSearchHistory?: () => void;
    searchHistoryLabel?: string;
    onOpenDetails?: () => void;
    detailsLabel?: string;
    onOpenProfile?: (origin: ProfileOrigin) => void;
    profileLabel?: string;
}

export const DesktopChatHeader: FC<DesktopChatHeaderProps> = ({ title, avatarUrl, indicator, onSearchHistory, searchHistoryLabel, onOpenDetails, detailsLabel, onOpenProfile, profileLabel }) => (
    <header className={styles.header} data-chat-header="">
        {onOpenProfile ? <button type="button" className={styles.avatarButton} aria-label={profileLabel ?? title}
            onClick={event => onOpenProfile(event.currentTarget.getBoundingClientRect())}>
            <Avatar src={avatarUrl} name={title} size={44} />
        </button> : <Avatar src={avatarUrl} name={title} size={44} />}
        <div className={styles.headerMeta}>
            <Text as="h2" rows={1} className={styles.headerTitle}>{title}</Text>
            {indicator}
        </div>
        {onSearchHistory ? <Button variant="icon" className={styles.headerAction}
            aria-label={searchHistoryLabel} title={searchHistoryLabel} onClick={onSearchHistory}><Search width={24} height={24} /></Button> : null}
        {onOpenDetails ? <Button variant="icon" className={styles.headerAction}
            aria-label={detailsLabel} title={detailsLabel} onClick={onOpenDetails}><More className={styles.moreIcon} width={24} height={24} /></Button> : null}
    </header>
);
