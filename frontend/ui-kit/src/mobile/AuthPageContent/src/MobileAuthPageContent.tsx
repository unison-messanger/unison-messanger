import type { FC, ReactNode } from 'react';
import { BrandHeader } from '../../../common/BrandHeader/src';
import styles from './MobileAuthPageContent.module.css';

export interface MobileAuthPageContentProps {
    children: ReactNode;
    brand?: ReactNode;
}

export const MobileAuthPageContent: FC<MobileAuthPageContentProps> = ({ children, brand }) => (
    <div className={styles.page}>
        {brand ?? <BrandHeader />}
        {children}
    </div>
);
