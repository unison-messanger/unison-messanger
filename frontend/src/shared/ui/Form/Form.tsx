import type { FormEvent, ReactNode } from 'react';
import { Button } from '@/shared/ui/Button';
import styles from './Form.module.css';

interface FormProps {
    onSubmit: (event: FormEvent<HTMLFormElement>) => void;
    className?: string;
    children: ReactNode;
    submitLabel?: string;
    showSubmit?: boolean;
    submitDisabled?: boolean;
}

export const Form = ({
    onSubmit,
    className,
    children,
    submitLabel = 'Submit',
    showSubmit = true,
    submitDisabled = false,
}: FormProps) => {
    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (submitDisabled) {
            return;
        }

        onSubmit(event);
    };

    return (
        <form onSubmit={handleSubmit} className={className}>
            {children}
            {showSubmit && (
                <Button
                    type="submit"
                    variant="primary"
                    fullWidth
                    disabled={submitDisabled}
                    className={styles.submit}
                >
                    {submitLabel}
                </Button>
            )}
        </form>
    );
};
