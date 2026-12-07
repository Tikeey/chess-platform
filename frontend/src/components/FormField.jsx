export default function FormField({ id, label, errors = [], hint, ...inputProps }) {
  const describedBy = [hint && `${id}-hint`, errors.length && `${id}-error`]
    .filter(Boolean)
    .join(" ");
  const Input = inputProps.rows ? "textarea" : "input";

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <Input
        id={id}
        name={id}
        aria-invalid={errors.length > 0}
        aria-describedby={describedBy || undefined}
        {...inputProps}
      />
      {hint && (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      )}
      {errors.length > 0 && (
        <p id={`${id}-error`} className="field-error">
          {errors.join(" ")}
        </p>
      )}
    </div>
  );
}
