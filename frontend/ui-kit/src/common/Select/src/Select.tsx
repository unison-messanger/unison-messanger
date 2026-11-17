import {
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
    type CSSProperties, type FC,
} from 'react';
import { createPortal } from 'react-dom';
import { filterByLabel } from '../../lib/filterByLabel';
import { FloatingLabel } from '../../FloatingLabel/src';
import { ChevronDown } from '../../ChevronDown/src';
import styles from './Select.module.css';
import { Text } from '../../Text/src';

const MENU_GAP = 8;
const VIEWPORT_PADDING = 8;
const MENU_MAX_HEIGHT = 240;

export interface SelectOption {
    value: string;
    label: string;
    icon?: string;
    meta?: string;
}

function getFixedMenuStyle(trigger: HTMLElement): CSSProperties {
    const rect = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - MENU_GAP - VIEWPORT_PADDING;
    const spaceAbove = rect.top - MENU_GAP - VIEWPORT_PADDING;
    const openUpward =
        spaceBelow < Math.min(MENU_MAX_HEIGHT, 120) && spaceAbove > spaceBelow;
    const available = Math.max(80, openUpward ? spaceAbove : spaceBelow);
    const maxHeight = Math.min(MENU_MAX_HEIGHT, available);

    if (openUpward) {
        return {
            left: rect.left,
            width: rect.width,
            top: 'auto',
            bottom: window.innerHeight - rect.top + MENU_GAP,
            maxHeight,
        };
    }

    return {
        left: rect.left,
        width: rect.width,
        top: rect.bottom + MENU_GAP,
        bottom: 'auto',
        maxHeight,
    };
}

export interface SelectProps {
    options: SelectOption[];
    value: string;
    onChange: (value: string) => void;
    name?: string;
    label?: string;
    emptyMessage?: string;
    openListLabel?: string;
    closeListLabel?: string;
}

export const Select: FC<SelectProps> = ({
    options,
    value,
    onChange,
    name,
    label,
    emptyMessage,
    openListLabel,
    closeListLabel,
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [isFocused, setIsFocused] = useState(false);
    const [searchText, setSearchText] = useState('');
    const [isEditing, setIsEditing] = useState(false);

    const containerRef = useRef<HTMLDivElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const listboxId = useId();
    const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null);

    const selectedOption = options.find((option) => option.value === value);
    const selectedLabel = selectedOption?.label ?? '';
    const hasValue = value !== '';
    const filterQuery = isOpen && isEditing ? searchText : '';
    const filteredOptions = filterByLabel(options, filterQuery);
    const displayValue = isOpen ? (isEditing ? searchText : selectedLabel) : selectedLabel;
    const isFloating =
        isFocused || isOpen || hasValue || (isEditing && searchText.length > 0);

    const selectInputText = () => {
        if (!displayValue) {
            return;
        }

        requestAnimationFrame(() => {
            inputRef.current?.select();
        });
    };

    const openMenu = () => {
        setIsOpen(true);
        setIsEditing(false);
        setSearchText('');
        selectInputText();
    };

    const closeMenu = () => {
        setIsOpen(false);
        setIsEditing(false);
        setSearchText('');
    };

    const handleSelect = (option: SelectOption) => {
        onChange(option.value);
        closeMenu();
    };

    const handleInputChange = (nextValue: string) => {
        setIsEditing(true);
        setSearchText(nextValue);

        if (nextValue === '') {
            onChange('');
        }

        if (!isOpen) {
            setIsOpen(true);
        }
    };

    const handleInputFocus = () => {
        setIsFocused(true);

        if (!isOpen) {
            openMenu();
        }
    };

    const handleInputBlur = () => {
        setIsFocused(false);
    };

    const handleInputClick = () => {
        if (!isOpen) {
            openMenu();
            return;
        }

        selectInputText();
    };

    const handleToggle = () => {
        if (isOpen) {
            closeMenu();
            return;
        }

        openMenu();
        inputRef.current?.focus();
    };

    useLayoutEffect(() => {
        if (!isOpen) {
            return;
        }

        const updatePosition = () => {
            const trigger = containerRef.current;

            if (!trigger) {
                return;
            }

            setMenuStyle(getFixedMenuStyle(trigger));
        };

        updatePosition();
        window.addEventListener('resize', updatePosition);
        window.addEventListener('scroll', updatePosition, true);

        return () => {
            window.removeEventListener('resize', updatePosition);
            window.removeEventListener('scroll', updatePosition, true);
        };
    }, [isOpen, filterQuery, filteredOptions.length]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Node;

            if (
                containerRef.current?.contains(target) ||
                listRef.current?.contains(target)
            ) {
                return;
            }

            closeMenu();
        };

        document.addEventListener('mousedown', handleClickOutside);

        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
        <div className={styles.select} ref={containerRef}>
            {name && <input type="hidden" name={name} value={value} readOnly />}
            <div
                className={`${styles.selectContainer} ${isFocused || isOpen ? styles.selectContainerFocused : ''}`}
            >
                <input
                    ref={inputRef}
                    className={styles.selectInput}
                    type="text"
                    value={displayValue}
                    onChange={(event) => handleInputChange(event.target.value)}
                    onFocus={handleInputFocus}
                    onBlur={handleInputBlur}
                    onClick={handleInputClick}
                    aria-expanded={isOpen}
                    aria-controls={listboxId}
                    aria-haspopup="listbox"
                    aria-label={label}
                    role="combobox"
                />
                {label && (
                    <FloatingLabel isFloating={isFloating}>{label}</FloatingLabel>
                )}
                <button
                    type="button"
                    className={styles.selectButton}
                    onClick={handleToggle}
                    aria-label={(isOpen ? closeListLabel : openListLabel) ?? label}
                    aria-expanded={isOpen}
                    aria-controls={listboxId}
                >
                    <ChevronDown
                        className={`${styles.selectIcon} ${isOpen ? styles.selectIconOpen : ''}`}
                    />
                </button>
            </div>

            {isOpen &&
                createPortal(
                    <div
                        ref={listRef}
                        className={styles.selectOptions}
                        id={listboxId}
                        role="listbox"
                        style={menuStyle ?? { visibility: 'hidden' }}
                    >
                        {filteredOptions.length > 0 ? (
                            filteredOptions.map((option) => (
                                <button
                                    key={option.value}
                                    type="button"
                                    className={styles.selectOption}
                                    onClick={() => handleSelect(option)}
                                    role="option"
                                    aria-selected={option.value === value}
                                >
                                    {option.icon && (
                                        <span
                                            className={styles.selectOptionIcon}
                                            aria-hidden="true"
                                        >
                                            {typeof option.icon === 'string' || typeof option.icon === 'number' ? <Text>{option.icon}</Text> : option.icon}
                                        </span>
                                    )}
                                    <Text rows={1} className={styles.selectOptionLabel}>
                                        {option.label}
                                    </Text>
                                    {option.meta && (
                                        <Text className={styles.selectOptionMeta}>
                                            {option.meta}
                                        </Text>
                                    )}
                                </button>
                            ))
                        ) : emptyMessage && (
                            <Text as="p" className={styles.selectEmpty}>{emptyMessage}</Text>
                        )}
                    </div>,
                    document.body,
                )}
        </div>
    );
};
