import { RemoteIcon, type RemoteIconName } from '../../RemoteIcon/src/RemoteIcon';
import type { IconProps } from './types';
import { type FC } from 'react';

export function createIcon(
    name: RemoteIconName,
    iconClassName: string,
    defaultSize = 24,
) {
    const Icon: FC<IconProps> = ({
        className,
        width = defaultSize,
        height = defaultSize,
    }) => {
        return (
            <RemoteIcon
                name={name}
                className={[iconClassName, className].filter(Boolean).join(' ')}
                width={width}
                height={height}
            />
        );
    }

    Icon.displayName = toDisplayName(name);
    return Icon;
}

function toDisplayName(name: RemoteIconName) {
    return name
        .split('-')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join('');
}
