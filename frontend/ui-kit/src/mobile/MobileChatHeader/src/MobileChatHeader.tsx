import { cloneElement, type AnchorHTMLAttributes, type FC, type ReactElement, type ReactNode } from 'react';
import { Button } from '../../../common/Button/src';
import { Menu } from '../../../common/Menu/src';
import { Search } from '../../../common/Search/src';
import { Avatar } from '../../../common/Avatar/src';
import { ChevronLeft } from '../../../common/ChevronLeft/src';
import { Text } from '../../../common/Text/src';
import styles from './MobileChatHeader.module.css';

export interface MobileChatHeaderProps {
    title: string;
    avatarUrl?: string | null;
    indicator?: ReactNode;
    onSearchHistory?: () => void;
    searchHistoryLabel?: string;
    onOpenDetails?: () => void;
    detailsLabel?: string;
    backLabel: string;
    onBack?: () => void;
    backLink?: ReactElement<AnchorHTMLAttributes<HTMLAnchorElement>>;
}

export const MobileChatHeader: FC<MobileChatHeaderProps> = ({ title, avatarUrl, indicator, onSearchHistory, searchHistoryLabel, onOpenDetails, detailsLabel, backLabel, onBack, backLink }) => (
    <header onContextMenu={event => event.preventDefault()} className={styles.header} data-chat-header="">
        {backLink ? cloneElement(backLink, {
            className: `${styles.headerBackLink} liquidglass ${backLink.props.className ?? ''}`,
            'aria-label': backLabel,
            children: <ChevronLeft width={28} height={28} />,
        }) : <button type="button" className={`${styles.headerBackLink} liquidglass`} aria-label={backLabel} onClick={onBack}>
            <ChevronLeft width={28} height={28} />
        </button>}
        <div className={`${styles.headerMeta} liquidglass`}>
            <Text as="h2" rows={1} className={styles.headerTitle}>{title}</Text>
            {indicator}
        </div>
        <div className={`${styles.headerAvatar} liquidglass`}>
            <Avatar src={avatarUrl} name={title} size={50} />
        </div>
        {onSearchHistory ? <Button variant="icon" className={styles.headerAction}
            aria-label={searchHistoryLabel} title={searchHistoryLabel} onClick={onSearchHistory}><Search width={20} height={20} /></Button> : null}
        {onOpenDetails ? <Button variant="icon" className={styles.headerAction}
            aria-label={detailsLabel} title={detailsLabel} onClick={onOpenDetails}><Menu width={20} height={20} /></Button> : null}
    </header>
);
