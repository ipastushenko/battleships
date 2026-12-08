import { useId, useState, type SyntheticEvent } from 'react';

import { Button } from './Button';
import { ErrorMessage } from './ErrorMessage';
import styles from './name-form.module.css';

export const NICKNAME_MAX_LENGTH = 20;

interface NameFormProps {
  label?: string;
  initialName?: string;
  submitLabel: string;
  pending?: boolean;
  error?: string | null;
  onSubmit: (nickname: string) => void;
}

/** "Your name" input used on the home and join screens. */
export function NameForm({
  label = 'Your name',
  initialName = '',
  submitLabel,
  pending,
  error,
  onSubmit,
}: NameFormProps) {
  const [name, setName] = useState(initialName);
  const inputId = useId();
  const trimmed = name.trim();

  function handleSubmit(event: SyntheticEvent): void {
    event.preventDefault();
    if (trimmed) onSubmit(trimmed);
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <label htmlFor={inputId}>{label}</label>
      <div className={styles.row}>
        <input
          id={inputId}
          className={styles.input}
          value={name}
          maxLength={NICKNAME_MAX_LENGTH}
          autoComplete="nickname"
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
        <Button type="submit" variant="primary" disabled={!trimmed || pending}>
          {submitLabel}
        </Button>
      </div>
      <ErrorMessage message={error ?? null} />
    </form>
  );
}
