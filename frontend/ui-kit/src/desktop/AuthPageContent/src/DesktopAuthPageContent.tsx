import type { FC, ReactNode } from 'react';
import { BrandHeader } from '../../../common/BrandHeader/src';
import styles from './DesktopAuthPageContent.module.css';

export interface DesktopAuthPageContentProps {
    children: ReactNode;
    brand?: ReactNode;
}

export const DesktopAuthPageContent: FC<DesktopAuthPageContentProps> = ({ children, brand }) => (
    <div className={styles.page}>
        {brand ?? <BrandHeader />}
        {children}
    </div>
);
