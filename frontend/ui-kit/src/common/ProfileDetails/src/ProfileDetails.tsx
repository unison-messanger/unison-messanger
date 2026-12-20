import { Copy } from '../../Copy/src';
import { Text } from '../../Text/src';
import styles from './ProfileDetails.module.css';

export interface ProfileDetail {
    label: string;
    value: string;
    onCopy?: () => void;
    copyLabel?: string;
}

export function ProfileDetails({ items }: { items: ProfileDetail[] }) {
    return <dl className={styles.details}>
        {items.map(item => <div key={item.label} className={styles.row}>
            <div className={styles.text}>
                <Text as="dt" className={styles.label}>{item.label}</Text>
                <Text as="dd" className={item.onCopy ? styles.link : styles.value}>{item.value}</Text>
            </div>
            {item.onCopy ? <button className={styles.copy} type="button" onClick={item.onCopy} aria-label={item.copyLabel}>
                <Copy width={20} height={20} />
            </button> : null}
        </div>)}
    </dl>;
}
