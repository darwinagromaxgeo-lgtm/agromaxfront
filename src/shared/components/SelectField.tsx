import { Children, isValidElement, useId, useRef, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { PickerSelect, type PickerOption } from './PickerSelect';

type SelectFieldProps = Omit<ComponentPropsWithoutRef<'select'>, 'multiple' | 'size' | 'defaultValue' | 'value'> & {
  value?: string | number;
};

function getOptions(children: ReactNode): PickerOption[] {
  return Children.toArray(children).flatMap(child => {
    if (!isValidElement<ComponentPropsWithoutRef<'option'>>(child)) return [];
    if (child.type !== 'option') return getOptions(child.props.children);
    const label = child.props.label || Children.toArray(child.props.children).join('');
    return [{ value: String(child.props.value ?? label), label, disabled: child.props.disabled }];
  });
}

/** The backing select retains native form submission, change events and required validation. */
export function SelectField({
  value, children, onChange, onInvalid, className, title, id, disabled, required, autoFocus,
  'aria-label': label, 'aria-labelledby': labelledBy, 'aria-describedby': describedBy, 'aria-invalid': invalid,
  ...nativeProps
}: SelectFieldProps) {
  const native = useRef<HTMLSelectElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [showRequired, setShowRequired] = useState(false);
  const errorId = useId();
  const options = getOptions(children);
  const selected = options.find(option => option.value === String(value ?? '')) ?? options.find(option => !option.disabled);
  const missing = required && !selected?.value;
  const invalidRequired = showRequired && missing && !disabled;
  const description = [describedBy, invalidRequired ? errorId : undefined].filter(Boolean).join(' ') || undefined;

  return (
    <>
      <PickerSelect
        ref={trigger} id={id} value={selected?.value ?? ''} options={options}
        label={label} labelledBy={labelledBy} describedBy={description}
        className={className} title={title} disabled={disabled} required={required} autoFocus={autoFocus}
        invalid={invalid === true || invalid === 'true' || invalidRequired}
        onChange={next => {
          if (!native.current) return;
          native.current.value = next;
          native.current.dispatchEvent(new Event('change', { bubbles: true }));
          setShowRequired(false);
        }}
      />
      <select
        {...nativeProps}
        ref={native} value={value ?? ''} disabled={disabled} required={required}
        tabIndex={-1} className="sr-only" aria-hidden="true"
        onChange={onChange}
        onInvalid={event => {
          onInvalid?.(event);
          if (event.defaultPrevented) return;
          event.preventDefault();
          setShowRequired(true);
          const firstInvalid = event.currentTarget.form?.querySelector('input:invalid, select:invalid, textarea:invalid');
          if (!firstInvalid || firstInvalid === event.currentTarget) {
            requestAnimationFrame(() => trigger.current?.focus());
          }
        }}
      >
        {children}
      </select>
      {invalidRequired && <span id={errorId} role="alert" className="sr-only">Selecciona una opción para continuar.</span>}
    </>
  );
}
