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
import styles from './Dropdown.module.css';

type DropdownAlign = 'start' | 'end';
type DropdownSide = 'bottom' | 'top';

const VIEWPORT_PADDING = 8;
const PANEL_GAP = 8;

interface DropdownProps {
    trigger: ReactElement<ButtonHTMLAttributes<HTMLButtonElement>>;
    children: ReactNode;
    align?: DropdownAlign;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    className?: string;
}

interface DropdownItemProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    children: ReactNode;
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

    const setOpen = (next: boolean) => {
        if (!isControlled) {
            setUncontrolledOpen(next);
        }
        onOpenChange?.(next);
    };

    const toggle = () => setOpen(!isOpen);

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
                close();
            }
        };

        document.addEventListener('pointerdown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.removeEventListener('pointerdown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen, isControlled, onOpenChange]);

    const triggerNode = cloneElement(trigger, {
        'aria-expanded': isOpen,
        'aria-haspopup': 'menu',
        'aria-controls': menuId,
        onClick: (event: MouseEvent<HTMLButtonElement>) => {
            trigger.props.onClick?.(event);
            if (!event.defaultPrevented) {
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
                    setOpen(false);
                }
            },
        });
    });

    return (
        <div
            ref={rootRef}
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
                >
                    {items}
                </div>
            )}
        </div>
    );
}

export const DropdownItem: FC<DropdownItemProps> = ({
    children,
    className,
    type = 'button',
    ...props
}) => {
    return (
        <button
            type={type}
            role="menuitem"
            className={[styles.item, className].filter(Boolean).join(' ')}
            {...props}
        >
            {children}
        </button>
    );
}
