import styles from './FloatingLabel.module.css';

interface FloatingLabelProps {
    children: string;
    htmlFor?: string;
    isFloating: boolean;
}

export const FloatingLabel = ({ children, htmlFor, isFloating }: FloatingLabelProps) => {
    return (
        <label
            htmlFor={htmlFor}
            className={`${styles.label} ${isFloating ? styles.labelFloating : ''}`}
        >
            {children}
        </label>
    );
};
