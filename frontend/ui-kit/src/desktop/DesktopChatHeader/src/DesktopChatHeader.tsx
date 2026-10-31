import type { FC, ReactNode } from 'react';
import { Avatar } from '../../../common/Avatar/src';
import { Text } from '../../../common/Text/src';
import styles from './DesktopChatHeader.module.css';

export interface DesktopChatHeaderProps {
    title: string;
    avatarUrl?: string | null;
    indicator?: ReactNode;
}

export const DesktopChatHeader: FC<DesktopChatHeaderProps> = ({ title, avatarUrl, indicator }) => (
    <header className={styles.header} data-chat-header="">
        <Avatar src={avatarUrl} name={title} size={40} />
        <div className={styles.headerMeta}>
            <Text as="h2" rows={1} className={styles.headerTitle}>{title}</Text>
            {indicator}
        </div>
    </header>
);
