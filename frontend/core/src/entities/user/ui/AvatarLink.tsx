import { Link } from 'react-router';
import { Avatar } from '@unison-messanger/ui-kit';
import { type FC } from 'react';

interface AvatarLinkProps {
    id: string;
    src?: string | null;
    alt: string;
    size?: number;
    /** @deprecated Prefer `size`. Kept for existing call sites. */
    width?: number;
    /** @deprecated Prefer `size`. Kept for existing call sites. */
    height?: number;
}

export const AvatarLink: FC<AvatarLinkProps> = ({
    id,
    src,
    alt,
    size,
    width,
    height,
}) => {
    const resolvedSize = size ?? width ?? height ?? 32;

    return (
        <Link to={`/user/${id}`}>
            <Avatar src={src} alt={alt} name={alt} size={resolvedSize} />
        </Link>
    );
};
