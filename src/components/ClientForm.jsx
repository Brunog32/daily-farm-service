import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Save, X } from 'lucide-react';
import { TAX_CONDITIONS, validateClient } from '../domain/clients';
import { formatCuit } from '../domain/cuit';

/**
 * Alta/edición de cliente (solo escritorio). `tambos` opcional: checkboxes para asignar establecimientos
 * en el alta (migración asistida). onSubmit(value, selectedTamboIds) debe devolver una promesa.
 */
const ClientForm = ({ initial, title, tambos = [], preselected = [], onCancel, onSubmit }) => {
    const [form, setForm] = useState({
        legalName: initial?.legalName || '', cuit: initial?.cuit ? formatCuit(initial.cuit) : '', taxCondition: initial?.taxCondition || 'RI',
        fiscalAddress: initial?.fiscalAddress || '',
        contactName: initial?.contact?.name || '', contactPhone: initial?.contact?.phone || '', contactEmail: initial?.contact?.email || '',
    });
    const [selected, setSelected] = useState(new Set(preselected));
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

    const submit = async (e) => {
        e.preventDefault();
        const { value, errors: errs, ok } = validateClient({
            ...form, contact: { name: form.contactName, phone: form.contactPhone, email: form.contactEmail }, active: initial?.active,
        });
        if (!ok) return setErrors(errs);
        setSaving(true);
        try {
            await onSubmit(value, [...selected]);
        } catch (err) {
            setErrors({ save: err.message || 'No se pudo guardar' });
            setSaving(false);
        }
    };

    return createPortal(
        <div className="s1-modal-bg" onClick={onCancel}>
            <form className="s1-modal s1-form" onSubmit={submit} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
                <header><h3>{title}</h3><button type="button" className="s1-icon-btn" onClick={onCancel} aria-label="Cerrar"><X size={18} /></button></header>
                <div className="s1-grid-2">
                    <div className={`s1-field ${errors.legalName ? 'has-error' : ''}`}>
                        <label htmlFor="c-name">Razón social</label>
                        <input id="c-name" value={form.legalName} onChange={set('legalName')} autoFocus />
                        {errors.legalName && <p className="s1-error">{errors.legalName}</p>}
                    </div>
                    <div className={`s1-field ${errors.cuit ? 'has-error' : ''}`}>
                        <label htmlFor="c-cuit">CUIT</label>
                        <input id="c-cuit" inputMode="numeric" value={form.cuit} onChange={set('cuit')} onBlur={() => setForm((f) => ({ ...f, cuit: formatCuit(f.cuit) || f.cuit }))} placeholder="30-71234567-8" />
                        {errors.cuit && <p className="s1-error">{errors.cuit}</p>}
                    </div>
                    <div className={`s1-field ${errors.taxCondition ? 'has-error' : ''}`}>
                        <label htmlFor="c-tax">Condición de IVA</label>
                        <select id="c-tax" value={form.taxCondition} onChange={set('taxCondition')}>
                            {Object.entries(TAX_CONDITIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                    </div>
                    <div className="s1-field"><label htmlFor="c-addr">Domicilio fiscal</label><input id="c-addr" value={form.fiscalAddress} onChange={set('fiscalAddress')} /></div>
                    <div className="s1-field"><label htmlFor="c-cn">Contacto</label><input id="c-cn" value={form.contactName} onChange={set('contactName')} /></div>
                    <div className="s1-field"><label htmlFor="c-cp">Teléfono</label><input id="c-cp" inputMode="tel" value={form.contactPhone} onChange={set('contactPhone')} /></div>
                    <div className="s1-field"><label htmlFor="c-ce">Email</label><input id="c-ce" type="email" value={form.contactEmail} onChange={set('contactEmail')} /></div>
                </div>
                {tambos.length > 0 && (
                    <fieldset className="s1-fieldset">
                        <legend>Establecimientos de este cliente</legend>
                        {tambos.map((t) => (
                            <label key={t.id} className="s1-checkrow">
                                <input
                                    type="checkbox" checked={selected.has(t.id)}
                                    onChange={() => setSelected((s) => { const n = new Set(s); if (n.has(t.id)) n.delete(t.id); else n.add(t.id); return n; })}
                                />
                                <span>{t.name}</span><small>{t.locality || t.location || ''}{t.owner ? ` · dueño: ${t.owner}` : ''}</small>
                            </label>
                        ))}
                    </fieldset>
                )}
                {errors.save && <p className="s1-error">{errors.save}</p>}
                <div className="s1-actions">
                    <button type="button" className="btn-secondary-jm btn-sm" onClick={onCancel}>Cancelar</button>
                    <button type="submit" className="btn-primary-jm btn-sm" disabled={saving}><Save size={16} /> {saving ? 'Guardando…' : 'Guardar'}</button>
                </div>
            </form>
        </div>,
        document.body,
    );
};

export default ClientForm;
