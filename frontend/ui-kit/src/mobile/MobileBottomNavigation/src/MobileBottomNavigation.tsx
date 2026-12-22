import { useCallback, useId, useRef, type AnchorHTMLAttributes, type CSSProperties, type FC, type ReactNode } from 'react';
import { useSlidingIndicator } from './sliding-indicator/useSlidingIndicator';
import { Text } from '../../../common/Text/src';
import styles from './MobileBottomNavigation.module.css';
import { useColorScheme } from '../../../common/lib/useColorScheme';

export interface MobileBottomNavigationItem {
    id: string;
    label: string;
    href: string;
    lightIconSrc: string;
    darkIconSrc: string;
    lightLabelColor?: string;
    darkLabelColor?: string;
}

export type MobileBottomNavigationLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

export interface MobileBottomNavigationProps {
    items: MobileBottomNavigationItem[];
    activeIndex: number;
    onActiveIndexChange: (index: number) => void;
    /** Supply a router link without coupling the UI kit to a routing library. */
    renderLink?: (props: MobileBottomNavigationLinkProps) => ReactNode;
    label?: string;
}

export const MobileBottomNavigation: FC<MobileBottomNavigationProps> = ({ items, activeIndex, onActiveIndexChange, renderLink, label }) => {
    const theme = useColorScheme();
    const id = `bottom-navigation-${useId().replace(/:/g, '')}`;
    const filterId = `${id}-filter`;
    const maskId = `${id}-inactive-mask`;
    const inactiveMask = `url(#${maskId})`;
    const containerRef = useRef<HTMLElement>(null);
    const indicatorRef = useRef<HTMLDivElement>(null);
    const maskRef = useRef<HTMLDivElement>(null);
    const maskInnerRef = useRef<HTMLUListElement>(null);
    const maskHoleRef = useRef<SVGRectElement>(null);
    const itemRefs = useRef<Array<HTMLLIElement | null>>([]);
    itemRefs.current.length = items.length;

    const onCommitIndex = useCallback((index: number) => {
        if (items[index] && index !== activeIndex) onActiveIndexChange(index);
    }, [items, activeIndex, onActiveIndexChange]);

    useSlidingIndicator({ containerRef, indicatorRef, maskRef, maskInnerRef, maskHoleRef, itemRefs, activeIndex, itemCount: items.length, onCommitIndex });

    const renderOption = (item: MobileBottomNavigationItem, index: number, interactive: boolean) => {
        const content = <>
            {item.lightIconSrc && <picture className={styles.icon}>
                <img src={(theme === 'dark' ? item.darkIconSrc || item.lightIconSrc : item.lightIconSrc) || undefined} alt="" aria-hidden="true" />
            </picture>}
            <Text>{item.label}</Text>
        </>;
        const colorVars = { '--option-label-light': item.lightLabelColor, '--option-label-dark': item.darkLabelColor,
            '--option-label-current': theme === 'dark' ? item.darkLabelColor : item.lightLabelColor } as CSSProperties;
        const linkProps: MobileBottomNavigationLinkProps = {
            href: item.href,
            className: styles.option,
            'aria-current': activeIndex === index ? 'page' : undefined,
            style: colorVars,
            children: content,
        };
        return <li key={item.id} ref={interactive ? (element) => { itemRefs.current[index] = element; } : undefined}>
            {interactive ? (renderLink ? renderLink(linkProps) : <a {...linkProps} />) : <div className={styles.option} style={colorVars}>{content}</div>}
        </li>;
    };

    return <>
        <svg className={styles.iconRecolorFilter} aria-hidden="true" focusable="false" width="0" height="0" style={{ color: 'var(--option-label-active)' }}>
            <filter id={filterId} colorInterpolationFilters="sRGB">
                <feFlood floodColor="currentColor" result="flood" />
                <feComposite in="flood" in2="SourceAlpha" operator="in" />
            </filter>
            <mask id={maskId} maskContentUnits="objectBoundingBox" x="0" y="0" width="1" height="1">
                <rect width="1" height="1" fill="white" />
                <rect ref={maskHoleRef} fill="black" />
            </mask>
        </svg>
        <nav ref={containerRef} className={`${styles.bottomOptions} liquidglass`} aria-label={label} style={{ '--active-icon-filter': `url(#${filterId})` } as CSSProperties}>
            <div ref={indicatorRef} className={styles.indicator} aria-hidden="true" />
            <ul className={styles.list} style={{ maskImage: inactiveMask, WebkitMaskImage: inactiveMask }}>{items.map((item, index) => renderOption(item, index, true))}</ul>
            <div ref={maskRef} className={styles.activeMask} aria-hidden="true">
                <ul ref={maskInnerRef} className={`${styles.list} ${styles.listActive}`}>{items.map((item, index) => renderOption(item, index, false))}</ul>
            </div>
        </nav>
    </>;
};
