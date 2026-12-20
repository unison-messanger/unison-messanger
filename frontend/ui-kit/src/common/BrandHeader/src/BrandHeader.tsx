import { Text } from '../../Text/src';
import type { FC, ReactNode } from 'react';
import { UnisonLogo } from '../../UnisonLogo/src';
import styles from './BrandHeader.module.css';

export interface BrandHeaderProps {
    title?: string;
    logo?: ReactNode;
}

export const BrandHeader: FC<BrandHeaderProps> = ({ title = 'STREAM', logo }) => (
    <div className={styles.brand}>
        {logo ?? <UnisonLogo size={72} />}
        <Text as="h1" className={styles.title}>{title}</Text>
    </div>
);
