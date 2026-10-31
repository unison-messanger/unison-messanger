import type { FormEvent, FormHTMLAttributes, ReactNode, FC } from 'react';

export interface FormProps extends Omit<FormHTMLAttributes<HTMLFormElement>, 'onSubmit'> {
    onSubmit: (event: FormEvent<HTMLFormElement>) => void;
    className?: string;
    children: ReactNode;
}

export const Form: FC<FormProps> = ({ onSubmit, className, children, ...props }) => {
    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        onSubmit(event);
    };

    return (
        <form {...props} onSubmit={handleSubmit} className={className}>
            {children}
        </form>
    );
};
