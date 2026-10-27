import type { FormEvent, ReactNode, FC } from 'react';

interface FormProps {
    onSubmit: (event: FormEvent<HTMLFormElement>) => void;
    className?: string;
    children: ReactNode;
}

export const Form: FC<FormProps> = ({ onSubmit, className, children }) => {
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
