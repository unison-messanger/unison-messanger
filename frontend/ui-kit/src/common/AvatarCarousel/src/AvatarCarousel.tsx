import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Avatar } from '../../Avatar/src';
import { ChevronLeft } from '../../ChevronLeft/src';
import { Text } from '../../Text/src';
import styles from './AvatarCarousel.module.css';

export interface AvatarCarouselProps {
    avatars: Array<{ id: string; src: string }>;
    name: string;
    label: string;
    previousLabel: string;
    nextLabel: string;
    photoLabel: string;
    compact?: boolean;
    expandLabel?: string;
    onExpand?: () => void;
    onCollapse?: () => void;
    children?: ReactNode;
}

export function AvatarCarousel({ avatars, name, label, previousLabel, nextLabel, photoLabel, compact, expandLabel, onExpand, onCollapse, children }: AvatarCarouselProps) {
    const [active, setActive] = useState(0);
    const [failed, setFailed] = useState<Record<string, boolean>>({});
    const track = useRef<HTMLDivElement>(null);
    const activeRef = useRef(0);
    const touch = useRef<{ x: number; y: number } | null>(null);
    const id = useId();
    const count = avatars.length;
    useLayoutEffect(() => {
        const element = track.current;
        if (!element) return;
        const observer = new ResizeObserver(() => {
            element.scrollLeft = activeRef.current * element.clientWidth;
        });
        observer.observe(element);
        return () => observer.disconnect();
    }, []);
    const go = (index: number) => {
        const element = track.current;
        if (!element) return;
        element.scrollTo({ left: index * element.clientWidth, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    };
    const position = photoLabel.replace('{position}', String(active + 1)).replace('{count}', String(count));

    return <section className={styles.root} data-compact={compact || undefined} aria-label={label} aria-roledescription="carousel"
        onTouchStart={event => { touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }; }}
        onTouchEnd={event => {
            const start = touch.current;
            const end = event.changedTouches[0];
            touch.current = null;
            if (start && end && Math.abs(start.x - end.clientX) < 40) {
                if (!compact && start.y - end.clientY > 50) onCollapse?.();
                if (compact && end.clientY - start.y > 50) onExpand?.();
            }
        }}
        onKeyDown={event => {
            if (event.key === 'ArrowLeft' && active > 0) { event.preventDefault(); go(active - 1); }
            if (event.key === 'ArrowRight' && active < count - 1) { event.preventDefault(); go(active + 1); }
        }}>
        <div ref={track} id={id} className={styles.track} inert={compact} tabIndex={!compact && count > 1 ? 0 : undefined}
            onClick={event => {
                if (compact || count < 2) return;
                const rect = event.currentTarget.getBoundingClientRect();
                const step = event.clientX - rect.left < rect.width / 2 ? -1 : 1;
                go(Math.min(Math.max(0, active + step), count - 1));
            }}
            onScroll={event => {
                const element = event.currentTarget;
                const index = Math.min(Math.max(0, Math.round(element.scrollLeft / (element.clientWidth || 1))), Math.max(0, count - 1));
                activeRef.current = index;
                setActive(index);
            }}>
            {count ? avatars.map((avatar, index) => <div key={avatar.id} className={styles.slide}
                role="group" aria-roledescription="slide" aria-label={photoLabel.replace('{position}', String(index + 1)).replace('{count}', String(count))}>
                {!failed[avatar.id] ? <img src={avatar.src} alt={name} draggable={false}
                    loading={index === 0 ? 'eager' : 'lazy'} onError={() => setFailed(current => ({ ...current, [avatar.id]: true }))} />
                    : <Avatar name={name} alt={name} size={112} />}
            </div>) : <div className={styles.slide}><Avatar name={name} alt={name} size={112} /></div>}
        </div>
        <div className={styles.shade} />
        {!compact && count > 1 ? <>
            <div className={styles.pagination}>
                {avatars.map((avatar, index) => <button key={avatar.id} type="button" className={styles.segment}
                    aria-label={photoLabel.replace('{position}', String(index + 1)).replace('{count}', String(count))}
                    aria-current={index === active ? 'true' : undefined} aria-controls={id} onClick={() => go(index)} />)}
            </div>
            <button type="button" className={`${styles.arrow} ${styles.previous}`} aria-label={previousLabel}
                disabled={active === 0} onClick={() => go(active - 1)}><ChevronLeft width={22} height={22} /></button>
            <button type="button" className={`${styles.arrow} ${styles.next}`} aria-label={nextLabel}
                disabled={active === count - 1} onClick={() => go(active + 1)}><ChevronLeft width={22} height={22} /></button>
            <Text className={styles.counter} aria-live="polite" aria-atomic="true">{position}</Text>
        </> : null}
        <div className={styles.caption} aria-hidden={compact}>{children}</div>
        {compact && count > 0 ? <button type="button" className={styles.expand} onClick={onExpand} aria-label={expandLabel} /> : null}
    </section>;
}
