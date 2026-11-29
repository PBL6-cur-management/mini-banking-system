import clsx from 'clsx';
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
  /** Rendered inside the input's right edge, e.g. a show/hide button. */
  trailing?: ReactNode;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, hint, error, trailing, className, id, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const describedBy = error || hint ? `${inputId}-desc` : undefined;
  return (
    <div className={className}>
      <label htmlFor={inputId} className="mb-1 block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          {...rest}
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={clsx(
            'h-12 w-full rounded-lg border bg-gray-50 px-3.5 text-sm text-ink outline-none transition-colors focus:border-brand-600 focus:bg-white focus:ring-1 focus:ring-brand-600 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500',
            error ? 'border-debit' : 'border-gray-300',
            trailing && 'pr-11',
          )}
        />
        {trailing && <div className="absolute inset-y-0 right-0 flex items-center pr-2">{trailing}</div>}
      </div>
      {(error || hint) && (
        <p id={describedBy} className={clsx('mt-1 text-sm', error ? 'text-debit' : 'text-gray-500')}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
});
