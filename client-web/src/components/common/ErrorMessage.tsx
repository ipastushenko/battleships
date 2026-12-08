import styles from './error-message.module.css';

/** Shows an error text (or nothing). Announced by screen readers. */
export function ErrorMessage({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className={styles.error} role="alert">
      {message}
    </p>
  );
}
