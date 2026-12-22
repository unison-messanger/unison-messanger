import { ChevronLeft } from '../../ChevronLeft/src';
import { SettingsIcon, type SettingsIconName } from '../../SettingsIcon/src';
import { Text } from '../../Text/src';
import styles from './SettingsMenu.module.css';

export interface SettingsMenuItem {
    id: string;
    label: string;
    icon: SettingsIconName;
    value?: string;
}

export function SettingsMenu({ items, onSelect }: { items: SettingsMenuItem[]; onSelect: (id: string) => void }) {
    return <div className={styles.group}>
        {items.map(item => <button type="button" className={styles.row} key={item.id} onClick={() => onSelect(item.id)}>
            <span className={styles.icon} data-icon={item.icon}><SettingsIcon name={item.icon} /></span>
            <span className={styles.body}>
                <Text className={styles.label}>{item.label}</Text>
                {item.value ? <Text rows={1} className={styles.value}>{item.value}</Text> : null}
                <ChevronLeft className={styles.chevron} width={18} height={18} />
            </span>
        </button>)}
    </div>;
}
