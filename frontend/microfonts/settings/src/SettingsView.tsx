import { useId, type FC } from 'react';
import { Button, ChevronLeft, Text } from '@unison-messanger/ui-kit';
import styles from './SettingsView.module.css';

export interface SettingsViewProps {
    title: string;
    backLabel: string;
    languageLabel: string;
    languageHint: string;
    languageOptions: { value: string; label: string }[];
    languageChangePending?: boolean;
    languageChangeError?: string;
    locale: string;
    onLocaleChange: (locale: string) => void;
    onBack: () => void;
}

export const SettingsView: FC<SettingsViewProps> = ({
    title, backLabel, languageLabel, languageHint, languageOptions,
    languageChangePending, languageChangeError, locale, onLocaleChange, onBack,
}) => {
    const id = useId();

    return (
        <div className={styles.root}>
            <header className={styles.header}>
                <Button variant="icon" onClick={onBack} aria-label={backLabel}>
                    <ChevronLeft width={24} height={24} />
                </Button>
                <Text as="h1" className={styles.title}>{title}</Text>
            </header>
            <div className={styles.content}>
                <fieldset
                    className={styles.section}
                    aria-describedby={`${id}-hint`}
                    aria-busy={languageChangePending}
                    disabled={languageChangePending}
                >
                    <Text as="legend" className={styles.sectionTitle}>{languageLabel}</Text>
                    <div className={styles.options}>
                        {languageOptions.map((option) => (
                            <Text as="label" key={option.value} className={styles.option}>
                                <Text>{option.label}</Text>
                                <input
                                    type="radio"
                                    name={`${id}-locale`}
                                    value={option.value}
                                    checked={locale === option.value}
                                    onChange={() => onLocaleChange(option.value)}
                                />
                            </Text>
                        ))}
                    </div>
                    <Text as="p" id={`${id}-hint`} className={styles.hint}>{languageHint}</Text>
                    {languageChangeError && (
                        <Text as="p" role="alert" className={styles.hint}>{languageChangeError}</Text>
                    )}
                </fieldset>
            </div>
        </div>
    );
};
