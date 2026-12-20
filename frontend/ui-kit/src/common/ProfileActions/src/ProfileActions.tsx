import { Bookmark } from '../../Bookmark/src';
import { More } from '../../More/src';
import { PaperPlane } from '../../PaperPlane/src';
import { Search } from '../../Search/src';
import { Text } from '../../Text/src';
import styles from './ProfileActions.module.css';

export interface ProfileAction {
    id: 'message' | 'contact' | 'search' | 'more';
    label: string;
    onClick: () => void;
    disabled?: boolean;
    active?: boolean;
}

const icons = { message: PaperPlane, contact: Bookmark, search: Search, more: More };

export function ProfileActions({ actions, label }: { actions: ProfileAction[]; label: string }) {
    return <div className={styles.actions} role="group" aria-label={label}>
        {actions.map(action => {
            const Icon = icons[action.id];
            return <button key={action.id} type="button" className={styles.action} disabled={action.disabled}
                aria-label={action.label} title={action.label}
                aria-pressed={action.id === 'contact' ? action.active : undefined} onClick={action.onClick}>
                <Icon width={24} height={24} /><Text rows={1}>{action.label}</Text>
            </button>;
        })}
    </div>;
}
