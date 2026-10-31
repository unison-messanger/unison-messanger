import { forwardRef, type ReactNode } from 'react';
import styles from './DesktopMessageList.module.css';

export interface DesktopMessageListItem {
    id: string;
    isMine: boolean;
    content: ReactNode;
}

export interface DesktopMessageListProps {
    items: readonly DesktopMessageListItem[];
    onItemRef?: (id: string, node: HTMLDivElement | null) => void;
}

export const DesktopMessageList = forwardRef<HTMLDivElement, DesktopMessageListProps>(function DesktopMessageList({ items, onItemRef }, ref) {
    return <div className={styles.messages} ref={ref} data-message-list="">
        {items.map(item => <div key={item.id} data-message-id={item.id} ref={node => onItemRef?.(item.id, node)} className={[styles.bubbleWrap, item.isMine ? styles.bubbleWrapMine : styles.bubbleWrapTheirs].join(' ')}>
            {item.content}
        </div>)}
    </div>;
});
