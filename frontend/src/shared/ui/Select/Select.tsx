'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { filterByLabel } from '@/shared/lib';
import { FloatingLabel } from '@/shared/ui/FloatingLabel';
import { ChevronDown } from '@/shared/ui/icons';
import styles from './Select.module.css';

export interface SelectOption {
    value: string;
    label: string;
    icon?: string;
    meta?: string;
}

interface SelectProps {
    options: SelectOption[];
    value: string;
    onChange: (value: string) => void;
    label?: string;
    emptyMessage?: string;
    openListLabel?: string;
    closeListLabel?: string;
}

export const Select = ({
    options,
    value,
    onChange,
    label,
    emptyMessage = 'Nothing found',
    openListLabel = 'Open list',
    closeListLabel = 'Close list',
}: SelectProps) => {
    const [isOpen, setIsOpen] = useState(false);
    const [isFocused, setIsFocused] = useState(false);
    const [searchText, setSearchText] = useState('');
    const [isEditing, setIsEditing] = useState(false);

    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const listboxId = useId();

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

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (!containerRef.current?.contains(event.target as Node)) {
                closeMenu();
            }
        };

        document.addEventListener('mousedown', handleClickOutside);

        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
        <div className={styles.select} ref={containerRef}>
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
                    aria-label={isOpen ? closeListLabel : openListLabel}
                >
                    <ChevronDown
                        className={`${styles.selectIcon} ${isOpen ? styles.selectIconOpen : ''}`}
                    />
                </button>
            </div>

            {isOpen && (
                <div className={styles.selectOptions} id={listboxId} role="listbox">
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
                                    <span className={styles.selectOptionIcon} aria-hidden="true">
                                        {option.icon}
                                    </span>
                                )}
                                <span className={styles.selectOptionLabel}>{option.label}</span>
                                {option.meta && (
                                    <span className={styles.selectOptionMeta}>{option.meta}</span>
                                )}
                            </button>
                        ))
                    ) : (
                        <div className={styles.selectEmpty}>{emptyMessage}</div>
                    )}
                </div>
            )}
        </div>
    );
};
