import { useRef, type CSSProperties, type MouseEvent, type FC } from 'react';
import { Button } from '../../Button/src';
import { Text } from '../../Text/src';
import styles from './AvatarPicker.module.css';

export interface AvatarPickerProps {
    value: string | null;
    initials: string;
    gradient: { from: string; to: string };
    chooseLabel: string;
    removeLabel: string;
    onFileSelect: (file: File) => void;
    onClear: () => void;
    disabled?: boolean;
}

export const AvatarPicker: FC<AvatarPickerProps> = ({
    value,
    initials,
    gradient,
    chooseLabel,
    removeLabel,
    onFileSelect,
    onClear,
    disabled = false,
}) => {
    const inputRef = useRef<HTMLInputElement>(null);

    const handleClear = (event: MouseEvent<HTMLButtonElement>) => {
        event.preventDefault();
        event.stopPropagation();
        onClear();
    };

    const letterAvatarStyle = {
        '--avatar-from': gradient.from,
        '--avatar-to': gradient.to,
    } as CSSProperties;

    return (
        <div className={styles.root}>
            <div className={styles.picker}>
                <Button
                    type="button"
                    variant="secondary"
                    className={styles.trigger}
                    disabled={disabled}
                    aria-label={chooseLabel}
                    onClick={() => inputRef.current?.click()}
                >
                    {value ? (
                        <img
                            src={value}
                            alt=""
                            width={96}
                            height={96}
                            className={styles.image}
                        />
                    ) : initials ? (
                        <Text
                            className={[
                                styles.letterAvatar,
                                initials.length > 1 ? styles.letterAvatarWide : '',
                            ]
                                .filter(Boolean)
                                .join(' ')}
                            style={letterAvatarStyle}
                            aria-hidden
                        >
                            {initials}
                        </Text>
                    ) : (
                        <Text className={styles.placeholder} aria-hidden>
                            +
                        </Text>
                    )}
                </Button>
                {value ? (
                    <button
                        type="button"
                        className={styles.clear}
                        disabled={disabled}
                        aria-label={removeLabel}
                        onClick={handleClear}
                    >
                        <Text aria-hidden>×</Text>
                    </button>
                ) : null}
            </div>
            <input
                ref={inputRef}
                className={styles.input}
                type="file"
                accept="image/*"
                disabled={disabled}
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) {
                        onFileSelect(file);
                    }
                }}
            />
        </div>
    );
};
