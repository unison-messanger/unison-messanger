import styles from './FloatingLabel.module.css';

interface FloatingLabelProps {
    children: string;
    htmlFor?: string;
    isFloating: boolean;
    className?: string;
}

export const FloatingLabel = ({
    children,
    htmlFor,
    isFloating,
    className,
}: FloatingLabelProps) => {
    return (
        <label
            htmlFor={htmlFor}
            className={[styles.label, isFloating ? styles.labelFloating : '', className]
                .filter(Boolean)
                .join(' ')}
        >
            {children}
        </label>
    );
};
