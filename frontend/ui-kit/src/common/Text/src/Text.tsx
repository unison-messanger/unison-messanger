import { createElement, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import styles from './Text.module.css';

/** HTML typography and SVG text elements supported by Text. */
export type TextTag =
    | 'span'
    | 'div'
    | 'p'
    | 'h1'
    | 'h2'
    | 'h3'
    | 'h4'
    | 'h5'
    | 'h6'
    | 'label'
    | 'option'
    | 'strong'
    | 'em'
    | 'small'
    | 'code'
    | 'pre'
    | 'blockquote'
    | 'q'
    | 'cite'
    | 'abbr'
    | 'time'
    | 'sub'
    | 'sup'
    | 'kbd'
    | 'samp'
    | 'output'
    | 'address'
    | 'b'
    | 'bdi'
    | 'bdo'
    | 'data'
    | 'dd'
    | 'del'
    | 'dfn'
    | 'dt'
    | 'figcaption'
    | 'i'
    | 'ins'
    | 'legend'
    | 'mark'
    | 'rp'
    | 'rt'
    | 'ruby'
    | 's'
    | 'u'
    | 'var'
    | 'text'
    | 'title'
    | 'tspan';

export type TextProps<Tag extends TextTag = 'span'> = {
    as?: Tag;
    /** Maximum visible lines; omitted or non-positive values leave text untruncated. */
    rows?: number;
    children?: ReactNode;
    className?: string;
} & Omit<ComponentPropsWithoutRef<Tag>, 'as' | 'children' | 'className'>;

/** Renders semantic text while inheriting typography from its container. */
export function Text<Tag extends TextTag = 'span'>({
    as,
    rows,
    children,
    className,
    style,
    ...props
}: TextProps<Tag>) {
    const lineCount = rows !== undefined && Number.isFinite(rows) && rows > 0
        ? Math.max(1, Math.floor(rows))
        : undefined;

    return createElement(
        as ?? 'span',
        {
            ...props,
            className: [styles.text, lineCount ? styles.clamped : '', className].filter(Boolean).join(' '),
            style: lineCount ? { ...style, WebkitLineClamp: lineCount } : style,
        },
        children,
    );
}
