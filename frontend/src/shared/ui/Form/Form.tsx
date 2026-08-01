import type { FormEvent, ReactNode } from 'react';

interface FormProps {
    onSubmit: (event: FormEvent<HTMLFormElement>) => void;
    className?: string;
    children: ReactNode;
}

export const Form = ({ onSubmit, className, children }: FormProps) => {
    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        onSubmit(event);
    };

    return (
        <form onSubmit={handleSubmit} className={className}>
            {children}
        </form>
    );
};
