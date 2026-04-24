import clsx from 'clsx';

const FormField = ({
  id,
  label,
  type = 'text',
  value,
  onChange,
  placeholder,
  options = [],
  rows = 4,
  required,
  error,
  helperText,
  disabled,
}) => {
  const baseProps = {
    id,
    value,
    onChange,
    placeholder,
    disabled,
    'aria-invalid': Boolean(error),
    'aria-describedby': error ? `${id}-error` : helperText ? `${id}-hint` : undefined,
    className: clsx('field-input', error && 'border-red-400 focus:border-red-500 focus:ring-red-100', disabled && 'bg-slate-100'),
  };

  const renderField = () => {
    if (type === 'select') {
      return (
        <select {...baseProps}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
    }

    if (type === 'textarea') {
      return <textarea {...baseProps} rows={rows} />;
    }

    return <input {...baseProps} type={type} />;
  };

  return (
    <label className="block">
      <span className="field-label">
        {label}
        {required ? ' *' : ''}
      </span>
      {renderField()}
      {helperText && !error ? (
        <span id={`${id}-hint`} className="mt-1 block text-[11px] text-enterprise-muted">
          {helperText}
        </span>
      ) : null}
      {error ? (
        <span id={`${id}-error`} role="alert" className="mt-1 block text-[11px] font-medium text-red-600">
          {error}
        </span>
      ) : null}
    </label>
  );
};

export default FormField;
