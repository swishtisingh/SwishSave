import { ChevronDown } from 'lucide-react';
import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { isISODate, type ISODate } from '@/domain/dates';
import { parseRupees, type Paise } from '@/domain/money';
import { cx } from './cx';

/** Thrown by a form's submit handler to show a message without closing the sheet. */
export class FormError extends Error {}

export function requireAmount(
  input: string,
  label = 'an amount',
  { allowZero = false, allowNegative = false } = {},
): Paise {
  const value = parseRupees(input);
  if (value === null) throw new FormError(`Enter ${label} in rupees, such as 1,250 or 99.50.`);
  if (!allowNegative && value < 0) throw new FormError('Amounts cannot be negative.');
  if (!allowZero && value === 0) throw new FormError(`Enter ${label} above zero.`);
  return value;
}

export function requireDate(input: string, label = 'a date'): ISODate {
  if (!isISODate(input)) throw new FormError(`Choose ${label}.`);
  return input;
}

export function requireText(input: string, label: string): string {
  const value = input.trim();
  if (!value) throw new FormError(`Enter ${label}.`);
  return value.slice(0, 120);
}

export function requireDay(input: string, label: string): number {
  const value = Number(input);
  if (!Number.isInteger(value) || value < 1 || value > 31) {
    throw new FormError(`${label} must be a day from 1 to 31.`);
  }
  return value;
}

const control =
  'min-h-12 w-full rounded-2xl border border-line bg-bg px-4 text-ink placeholder:text-muted/70 focus:border-primary focus:outline-none';

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {children(id)}
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  label: string;
  hint?: ReactNode;
  value: string;
  onChange: (value: string) => void;
}

export function TextField({ label, hint, onChange, className, ...props }: InputProps) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <input
          id={id}
          autoComplete="off"
          maxLength={120}
          {...props}
          onChange={(event) => onChange(event.target.value)}
          className={cx(control, 'appearance-none', className)}
        />
      )}
    </Field>
  );
}

export function MoneyField({ label, hint, onChange, ...props }: InputProps) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="relative">
          <span
            aria-hidden
            className="absolute inset-y-0 left-4 grid place-items-center text-muted"
          >
            ₹
          </span>
          <input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            {...props}
            onChange={(event) => onChange(event.target.value)}
            className={cx(control, 'pl-9 tabular-nums')}
          />
        </div>
      )}
    </Field>
  );
}

export const DateField = (props: InputProps) => <TextField type="date" {...props} />;

interface SelectProps<T extends string> extends Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'onChange' | 'value'
> {
  label: string;
  hint?: ReactNode;
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
}

export function SelectField<T extends string>({
  label,
  hint,
  options,
  onChange,
  ...props
}: SelectProps<T>) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="relative">
          <select
            id={id}
            {...props}
            onChange={(event) => onChange(event.target.value as T)}
            className={cx(control, 'appearance-none truncate pr-10')}
          >
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown
            size={18}
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-4 my-auto text-muted"
          />
        </div>
      )}
    </Field>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
}) {
  const name = useId();
  return (
    <fieldset className="flex rounded-full bg-sunken p-1">
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className={cx(
            'grid min-h-10 flex-1 place-items-center rounded-full px-2 text-center text-sm font-semibold transition has-focus-visible:outline-2 has-focus-visible:outline-primary',
            option.value === value ? 'bg-surface text-ink shadow-sm' : 'text-muted',
          )}
        >
          <input
            type="radio"
            name={name}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
            className="sr-only"
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}

export function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cx(
        'min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium transition active:scale-95',
        selected ? 'border-primary bg-primary text-on-primary' : 'border-line bg-bg text-ink',
      )}
    >
      {children}
    </button>
  );
}

export function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-12 items-center justify-between gap-4">
      <span>
        <span className="text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="relative h-8 w-13 shrink-0 rounded-full bg-sunken transition peer-checked:bg-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary after:absolute after:top-1 after:left-1 after:size-6 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5"
      />
    </label>
  );
}
