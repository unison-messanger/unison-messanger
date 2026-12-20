import {
    Children,
    cloneElement,
    isValidElement,
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
    type ButtonHTMLAttributes,
    type MouseEvent,
    type ReactElement,
    type ReactNode, type FC,
} from 'react';
import type { DropdownItemProps } from '../../DropdownItem/src';
import styles from './Dropdown.module.css';

type DropdownAlign = 'start' | 'end';
type DropdownSide = 'bottom' | 'top';

const VIEWPORT_PADDING = 8;
const PANEL_GAP = 8;

const enabledItems = (panel: HTMLDivElement) =>
    Array.from(panel.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'));

export interface DropdownProps {
    trigger: ReactElement<ButtonHTMLAttributes<HTMLButtonElement>>;
    children: ReactNode;
    align?: DropdownAlign;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    className?: string;
}

export const Dropdown: FC<DropdownProps> = ({
    trigger,
    children,
    align = 'start',
    open: controlledOpen,
    onOpenChange,
    className,
}) => {
    const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
    const [side, setSide] = useState<DropdownSide>('bottom');
    const [resolvedAlign, setResolvedAlign] = useState<DropdownAlign>(align);
    const isControlled = controlledOpen !== undefined;
    const isOpen = isControlled ? controlledOpen : uncontrolledOpen;
    const rootRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const menuId = useId();
    const triggerId = trigger.props.id ?? `${menuId}-trigger`;
    const openAtEnd = useRef(false);

    const setOpen = (next: boolean) => {
        if (!isControlled) {
            setUncontrolledOpen(next);
        }
        onOpenChange?.(next);
    };

    const toggle = () => setOpen(!isOpen);

    useLayoutEffect(() => {
        if (!isOpen || !panelRef.current) return;
        const items = enabledItems(panelRef.current);
        (items[openAtEnd.current ? items.length - 1 : 0] ?? panelRef.current).focus();
    }, [isOpen]);

    useLayoutEffect(() => {
        if (!isOpen) {
            setSide('bottom');
            setResolvedAlign(align);
            return;
        }

        const root = rootRef.current;
        const panel = panelRef.current;
        if (!root || !panel) {
            return;
        }

        const updatePosition = () => {
            const triggerRect = root.getBoundingClientRect();
            const panelRect = panel.getBoundingClientRect();

            const spaceBelow =
                window.innerHeight - triggerRect.bottom - VIEWPORT_PADDING;
            const spaceAbove = triggerRect.top - VIEWPORT_PADDING;
            const needed = panelRect.height + PANEL_GAP;

            const nextSide: DropdownSide =
                spaceBelow < needed && spaceAbove > spaceBelow ? 'top' : 'bottom';
            setSide(nextSide);

            let nextAlign = align;
            if (align === 'start') {
                const overflowsRight =
                    triggerRect.left + panelRect.width >
                    window.innerWidth - VIEWPORT_PADDING;
                if (
                    overflowsRight &&
                    triggerRect.right - panelRect.width >= VIEWPORT_PADDING
                ) {
                    nextAlign = 'end';
                }
            } else {
                const overflowsLeft =
                    triggerRect.right - panelRect.width < VIEWPORT_PADDING;
                if (
                    overflowsLeft &&
                    triggerRect.left + panelRect.width <=
                        window.innerWidth - VIEWPORT_PADDING
                ) {
                    nextAlign = 'start';
                }
            }
            setResolvedAlign(nextAlign);
        };

        updatePosition();

        window.addEventListener('resize', updatePosition);
        window.addEventListener('scroll', updatePosition, true);

        return () => {
            window.removeEventListener('resize', updatePosition);
            window.removeEventListener('scroll', updatePosition, true);
        };
    }, [isOpen, align, children]);

    useEffect(() => {
        if (!isOpen) {
            return;
        }

        const close = () => {
            if (!isControlled) {
                setUncontrolledOpen(false);
            }
            onOpenChange?.(false);
        };

        const handlePointerDown = (event: PointerEvent) => {
            if (!rootRef.current?.contains(event.target as Node)) {
                close();
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                document.getElementById(triggerId)?.focus();
                close();
            }
        };

        document.addEventListener('pointerdown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.removeEventListener('pointerdown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen, isControlled, onOpenChange, triggerId]);

    const triggerNode = cloneElement(trigger, {
        id: triggerId,
        'aria-expanded': isOpen,
        'aria-haspopup': 'menu',
        'aria-controls': isOpen ? menuId : undefined,
        onKeyDown: event => {
            trigger.props.onKeyDown?.(event);
            if (event.defaultPrevented || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
            event.preventDefault();
            openAtEnd.current = event.key === 'ArrowUp';
            setOpen(true);
        },
        onClick: (event: MouseEvent<HTMLButtonElement>) => {
            trigger.props.onClick?.(event);
            if (!event.defaultPrevented) {
                openAtEnd.current = false;
                toggle();
            }
        },
    });

    const items = Children.map(children, (child) => {
        if (!isValidElement<DropdownItemProps>(child)) {
            return child;
        }

        return cloneElement(child, {
            onClick: (event: MouseEvent<HTMLButtonElement>) => {
                child.props.onClick?.(event);
                if (!event.defaultPrevented) {
                    if (panelRef.current?.contains(document.activeElement)) {
                        document.getElementById(triggerId)?.focus();
                    }
                    setOpen(false);
                }
            },
        });
    });

    return (
        <div
            ref={rootRef}
            onBlur={event => {
                if (isOpen && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
                    setOpen(false);
                }
            }}
            className={[styles.root, className].filter(Boolean).join(' ')}
        >
            {triggerNode}
            {isOpen && (
                <div
                    ref={panelRef}
                    id={menuId}
                    className={[
                        styles.panel,
                        side === 'top' ? styles.sideTop : styles.sideBottom,
                        resolvedAlign === 'end'
                            ? styles.alignEnd
                            : styles.alignStart,
                    ].join(' ')}
                    role="menu"
                    aria-labelledby={triggerId}
                    tabIndex={-1}
                    onKeyDown={event => {
                        const { key } = event;
                        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) return;
                        event.preventDefault();
                        const items = enabledItems(event.currentTarget);
                        const current = items.findIndex(item => item === document.activeElement);
                        const next = key === 'Home' ? 0 : key === 'End' ? items.length - 1
                            : (current + (key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
                        items[next]?.focus();
                    }}
                >
                    {items}
                </div>
            )}
        </div>
    );
}
