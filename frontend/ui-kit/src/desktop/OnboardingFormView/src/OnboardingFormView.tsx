import { type FC, type ReactNode } from 'react';
import { Button } from '../../../common/Button/src';
import { Field } from '../../../common/Field/src';
import { Form } from '../../../common/Form/src';
import { TextArea } from '../../../common/TextArea/src';
import { Text } from '../../../common/Text/src';
import styles from './OnboardingFormView.module.css';

export interface DesktopOnboardingFormViewProps {
    hint: string;
    labels: { firstName: string; lastName: string; username: string; bio: string; submit: string };
    avatarPicker: ReactNode;
    firstName: string;
    lastName: string;
    username: string;
    bio: string;
    maxNameLength: number;
    maxUsernameLength: number;
    maxBioLength: number;
    isComplete: boolean;
    isSubmitting?: boolean;
    error?: string | null;
    onFirstNameChange: (value: string) => void;
    onLastNameChange: (value: string) => void;
    onUsernameChange: (value: string) => void;
    onBioChange: (value: string) => void;
    onSubmit: () => void;
}

export const DesktopOnboardingFormView: FC<DesktopOnboardingFormViewProps> = ({
    hint, labels, avatarPicker, firstName, lastName, username, bio,
    maxNameLength, maxUsernameLength, maxBioLength, isComplete, isSubmitting = false,
    error, onFirstNameChange, onLastNameChange, onUsernameChange, onBioChange, onSubmit,
}) => {
    return (
        <div className={styles.root}>
            <Text as="p" className={styles.subtitle}>{hint}</Text>
            <Form
                className={styles.form}
                onSubmit={() => {
                    if (isComplete && !isSubmitting) { onSubmit(); }
                }}
            >
                <div className={styles.layout}>
                    <div className={styles.avatarColumn}>
                        {avatarPicker}
                    </div>
                    <div className={styles.fieldsColumn}>
                        <Field
                            label={labels.firstName}
                            name="firstName"
                            id="firstName"
                            autoComplete="given-name"
                            autoFocus
                            maxLength={maxNameLength}
                            value={firstName}
                            onChange={onFirstNameChange}
                        />
                        <Field
                            label={labels.lastName}
                            name="lastName"
                            id="lastName"
                            autoComplete="family-name"
                            maxLength={maxNameLength}
                            value={lastName}
                            onChange={onLastNameChange}
                        />
                        <Field
                            label={labels.username}
                            name="username"
                            id="username"
                            autoComplete="username"
                            maxLength={maxUsernameLength}
                            value={username}
                            onChange={onUsernameChange}
                        />
                        <TextArea
                            label={labels.bio}
                            name="bio"
                            id="bio"
                            autoComplete="off"
                            maxLength={maxBioLength}
                            showCounter
                            value={bio}
                            onChange={onBioChange}
                        />
                        {error ? <Text as="p" className={styles.error}>{error}</Text> : null}
                    </div>
                </div>
                {isComplete ? (
                    <Button type="submit" variant="primary" fullWidth disabled={isSubmitting}>
                        <Text>{labels.submit}</Text>
                    </Button>
                ) : null}
            </Form>
        </div>
    );
};
