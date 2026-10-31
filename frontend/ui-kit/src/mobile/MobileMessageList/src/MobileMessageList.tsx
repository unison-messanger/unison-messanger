import { forwardRef, type ReactNode } from 'react';
import styles from './MobileMessageList.module.css';

export interface MobileMessageListItem {
    id: string;
    isMine: boolean;
    content: ReactNode;
}

export interface MobileMessageListProps {
    items: readonly MobileMessageListItem[];
    onItemRef?: (id: string, node: HTMLDivElement | null) => void;
}

export const MobileMessageList = forwardRef<HTMLDivElement, MobileMessageListProps>(function MobileMessageList({ items, onItemRef }, ref) {
    return <div className={styles.messages} ref={ref} data-message-list="">
        {items.map(item => <div key={item.id} data-message-id={item.id} ref={node => onItemRef?.(item.id, node)} className={[styles.bubbleWrap, item.isMine ? styles.bubbleWrapMine : styles.bubbleWrapTheirs].join(' ')}>
            {item.content}
        </div>)}
    </div>;
});
