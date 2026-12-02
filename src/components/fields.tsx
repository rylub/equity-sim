import { useEffect, useState, type ReactNode } from 'react';
import { fmtMoneyInput, parseMoney } from '../engine/format';

interface FieldProps<T> {
  label: ReactNode;
  value: T;
  onChange: (v: T) => void;
  hint?: string;
}

/** Text input that accepts "2.5M", "$500k", "1,000,000". Commits on every valid keystroke. */
export function MoneyField({
  label,
  value,
  onChange,
  allowEmpty = false,
  hint,
}: FieldProps<number | null> & { allowEmpty?: boolean }) {
  const show = (v: number | null) => (v == null ? '' : fmtMoneyInput(v));
  const [text, setText] = useState(show(value));
  const [focused, setFocused] = useState(false);
  const parsed = text.trim() === '' ? null : parseMoney(text);
  const invalid = text.trim() === '' ? !allowEmpty : parsed == null;

  useEffect(() => {
    if (!focused) setText(show(value));
  }, [value, focused]);

  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <span className={`input-wrap money ${invalid ? 'invalid' : ''}`}>
        <span className="affix">$</span>
        <input
          inputMode="decimal"
          value={text}
          placeholder={allowEmpty ? 'none' : ''}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            const t = e.target.value;
            setText(t);
            if (t.trim() === '' && allowEmpty) onChange(null);
            else {
              const n = parseMoney(t);
              if (n != null) onChange(n);
            }
          }}
        />
      </span>
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

/** Percentage input; value is a fraction (0.1 = 10%). */
export function PctField({ label, value, onChange, hint, max = 99 }: FieldProps<number> & { max?: number }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <span className="input-wrap">
        <input
          type="number"
          min={0}
          max={max}
          step={0.5}
          value={+(value * 100).toFixed(2)}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n)) onChange(Math.min(Math.max(n, 0), max) / 100);
          }}
        />
        <span className="affix">%</span>
      </span>
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function TextField({ label, value, onChange }: FieldProps<string>) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <span className="input-wrap">
        <input value={value} onChange={(e) => onChange(e.target.value)} />
      </span>
    </label>
  );
}
