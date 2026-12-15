import {
  cloneElement,
  forwardRef,
  isValidElement,
  useId,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react";
import { cn } from "./cn";

const control =
  "w-full rounded-md border border-border-strong bg-surface px-3 text-base text-fg sm:text-sm " +
  "placeholder:text-fg-subtle transition-colors duration-150 " +
  "hover:border-fg-muted focus-visible:border-focus " +
  "aria-[invalid=true]:border-danger-text disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-fg-muted";

export const Input = forwardRef<HTMLInputElement, ComponentProps<"input">>(function Input(
  { className, ...props },
  ref,
) {
  return <input ref={ref} className={cn(control, "min-h-11", className)} {...props} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, ComponentProps<"textarea">>(function Textarea(
  { className, rows = 4, ...props },
  ref,
) {
  return <textarea ref={ref} rows={rows} className={cn(control, "py-2.5 leading-relaxed", className)} {...props} />;
});

export const Select = forwardRef<HTMLSelectElement, ComponentProps<"select">>(function Select(
  { className, ...props },
  ref,
) {
  return <select ref={ref} className={cn(control, "min-h-11 pr-8", className)} {...props} />;
});

type ControlProps = {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  required?: boolean;
};

/**
 * Labels a single form control and wires hint and error text to it with
 * aria-describedby / aria-invalid, so assistive technology reads them with the field.
 */
export function Field({
  label,
  hint,
  error,
  required,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  className?: string;
  children: ReactElement<ControlProps>;
}) {
  const generated = useId();
  const id = (isValidElement(children) && children.props.id) || generated;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [children.props["aria-describedby"], hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-semibold text-fg">
        {label}
        {required && (
          <span className="ml-1 font-normal text-fg-muted">(required)</span>
        )}
      </label>
      {hint && (
        <p id={hintId} className="m-0 text-sm text-fg-muted">
          {hint}
        </p>
      )}
      {cloneElement(children, {
        id,
        required: required ?? children.props.required,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : children.props["aria-invalid"],
      })}
      {error && (
        <p id={errorId} className="m-0 text-sm font-medium text-danger-text">
          {error}
        </p>
      )}
    </div>
  );
}
