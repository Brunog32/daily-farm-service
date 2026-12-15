import { Minus, Plus } from 'lucide-react';

const fmt = (v) => (v === null || v === undefined || v === '' ? '' : String(v).replace('.', ','));

/** Entero o pasos de 0,5 con botones de 44 px. `value` null = sin cargar. */
const NumberStepper = ({ id, label, hint, value, onChange, step = 1, min = 0, max = 999, error }) => {
    const num = value === null || value === undefined || value === '' ? null : Number(value);
    const clamp = (n) => Math.min(max, Math.max(min, Math.round(n / step) * step));
    const bump = (dir) => onChange(clamp((num ?? (dir > 0 ? min - step : min)) + dir * step));
    return (
        <div className={`s1-field ${error ? 'has-error' : ''}`}>
            <label htmlFor={id}>{label}</label>
            <div className="s1-stepper">
                <button type="button" aria-label={`Restar ${label}`} onClick={() => bump(-1)} disabled={num !== null && num <= min}>
                    <Minus size={18} strokeWidth={3} />
                </button>
                <input
                    id={id}
                    inputMode={step < 1 ? 'decimal' : 'numeric'}
                    value={fmt(num)}
                    placeholder="—"
                    aria-invalid={!!error}
                    aria-describedby={error ? `${id}-err` : undefined}
                    onChange={(e) => {
                        const t = e.target.value.replace(',', '.').trim();
                        if (t === '') return onChange(null);
                        const n = Number(t);
                        if (Number.isFinite(n)) onChange(n);
                    }}
                    onBlur={() => { if (num !== null) onChange(clamp(num)); }}
                />
                <button type="button" aria-label={`Sumar ${label}`} onClick={() => bump(1)} disabled={num !== null && num >= max}>
                    <Plus size={18} strokeWidth={3} />
                </button>
            </div>
            {error ? <p className="s1-error" id={`${id}-err`}>{error}</p> : hint ? <p className="s1-hint">{hint}</p> : null}
        </div>
    );
};

export default NumberStepper;
