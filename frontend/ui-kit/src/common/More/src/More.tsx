import type { IconProps } from '../../lib/icons/types';

export function More({ width = 24, height = 24, className }: IconProps) {
    return <svg width={width} height={height} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" />
    </svg>;
}
