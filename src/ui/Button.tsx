import type { ButtonHTMLAttributes } from 'react';
import { cx } from './cx';

const VARIANTS = {
  primary: 'bg-primary text-on-primary',
  soft: 'bg-sage-soft text-ink',
  plain: 'bg-sunken text-ink',
  danger: 'bg-danger-soft text-danger',
} as const;

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  size?: 'md' | 'sm';
}

export function Button({ variant = 'primary', size = 'md', className, ...props }: Props) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition active:scale-[0.97] disabled:opacity-40',
        size === 'md' ? 'min-h-12 px-5' : 'min-h-11 px-4 text-sm',
        VARIANTS[variant],
        className,
      )}
    />
  );
}

export function IconButton({
  label,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      {...props}
      className={cx(
        'grid size-11 shrink-0 place-items-center rounded-full text-primary transition active:scale-95 disabled:opacity-30',
        className,
      )}
    />
  );
}
