import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Package, Save, X } from 'lucide-react';
import PhotoCapture from './PhotoCapture';
import PhotoGallery from './PhotoGallery';
import { addPartPhotos, deletePart, newPartId, removePartPhoto, savePart, watchParts } from '../services/tambosData';
import { deletePhoto } from '../services/photos';

const EMPTY = { name: '', kind: 'repuesto', brand: '', model: '', quantity: '', notes: '' };

const PartForm = ({ initial, onCancel, onSave }) => {
    const [form, setForm] = useState({ ...EMPTY, ...initial, quantity: initial?.quantity ?? '' });
    const [error, setError] = useState('');
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
    const submit = (e) => {
        e.preventDefault();
        if (!form.name.trim()) return setError('Poné el nombre del repuesto o insumo');
        if (form.quantity !== '' && !(Number(form.quantity) >= 0)) return setError('Cantidad inválida');
        onSave(form);
    };
    return (
        <form className="s1-form s1-card" onSubmit={submit}>
            <div className="s1-grid-2">
                <div className="s1-field">
                    <label htmlFor="part-name">Nombre</label>
                    <input id="part-name" value={form.name} onChange={set('name')} placeholder="Ej.: Pezonera" autoFocus />
                </div>
                <div className="s1-field">
                    <label htmlFor="part-kind">Tipo</label>
                    <select id="part-kind" value={form.kind} onChange={set('kind')}>
                        <option value="repuesto">Repuesto</option>
                        <option value="insumo">Insumo</option>
                    </select>
                </div>
                <div className="s1-field">
                    <label htmlFor="part-brand">Marca</label>
                    <input id="part-brand" value={form.brand} onChange={set('brand')} />
                </div>
                <div className="s1-field">
                    <label htmlFor="part-model">Modelo / medida</label>
                    <input id="part-model" value={form.model} onChange={set('model')} />
                </div>
                <div className="s1-field">
                    <label htmlFor="part-qty">Cantidad en el tambo</label>
                    <input id="part-qty" inputMode="numeric" value={form.quantity} onChange={set('quantity')} placeholder="Opcional" />
                </div>
                <div className="s1-field">
                    <label htmlFor="part-notes">Notas</label>
                    <input id="part-notes" value={form.notes} onChange={set('notes')} placeholder="Opcional" />
                </div>
            </div>
            {error && <p className="s1-error">{error}</p>}
            <div className="s1-actions">
                <button type="button" className="btn-secondary-jm btn-sm" onClick={onCancel}><X size={16} /> Cancelar</button>
                <button type="submit" className="btn-primary-jm btn-sm"><Save size={16} /> Guardar</button>
            </div>
        </form>
    );
};

/** Repuestos e insumos propios del tambo, con fotos (M1). Tarea de campo: todos cargan; borrar es de admin. */
const PartsSection = ({ tamboId, user, isAdmin }) => {
    const [parts, setParts] = useState(null);
    const [editing, setEditing] = useState(null); // 'new' | partId
    useEffect(() => watchParts(tamboId, setParts), [tamboId]);

    const save = (partId) => (form) => {
        savePart(tamboId, partId, form, user).catch((e) => console.error('repuesto', e));
        setEditing(null);
    };

    if (parts === null) return <div className="s1-skeleton-block" />;

    return (
        <div className="s1-stack">
            <div className="s1-section-head">
                <p className="s1-muted">Qué repuesto o insumo usa este tambo puntual, con fotos, para llevar el correcto.</p>
                {editing !== 'new' && (
                    <button type="button" className="btn-primary-jm btn-sm" onClick={() => setEditing('new')}><Plus size={16} /> Agregar</button>
                )}
            </div>
            {editing === 'new' && <PartForm onCancel={() => setEditing(null)} onSave={save(newPartId(tamboId))} />}
            {parts.length === 0 && editing !== 'new' && (
                <div className="s1-empty"><Package size={32} /><p>Todavía no hay repuestos ni insumos cargados para este tambo.</p></div>
            )}
            {parts.map((p) => (editing === p.id ? (
                <PartForm key={p.id} initial={p} onCancel={() => setEditing(null)} onSave={save(p.id)} />
            ) : (
                <article key={p.id} className="s1-card">
                    <header>
                        <Package size={18} />
                        <h3>{p.name}</h3>
                        <span className={`s1-chip ${p.kind === 'insumo' ? 'teal' : 'info'}`}>{p.kind === 'insumo' ? 'Insumo' : 'Repuesto'}</span>
                        <span className="s1-spacer" />
                        <button type="button" className="s1-icon-btn" onClick={() => setEditing(p.id)} aria-label={`Editar ${p.name}`}><Pencil size={16} /></button>
                        {isAdmin && (
                            <button
                                type="button" className="s1-icon-btn danger" aria-label={`Borrar ${p.name}`}
                                onClick={() => {
                                    if (!window.confirm(`¿Borrar "${p.name}" y sus fotos?`)) return;
                                    (p.photos || []).forEach((ph) => deletePhoto(ph).catch(() => {}));
                                    deletePart(tamboId, p.id).catch((e) => alert(`No se pudo borrar: ${e.code || e.message}`));
                                }}
                            ><Trash2 size={16} /></button>
                        )}
                    </header>
                    <dl className="s1-dl">
                        {p.brand && <><dt>Marca</dt><dd>{p.brand}</dd></>}
                        {p.model && <><dt>Modelo</dt><dd>{p.model}</dd></>}
                        {p.quantity != null && <><dt>Cantidad</dt><dd>{p.quantity}</dd></>}
                        {p.notes && <><dt>Notas</dt><dd>{p.notes}</dd></>}
                    </dl>
                    <PhotoGallery
                        photos={p.photos || []}
                        onDelete={isAdmin ? (photo) => {
                            removePartPhoto(tamboId, p.id, photo).catch(() => {});
                            deletePhoto(photo).catch((e) => console.warn('foto', e));
                        } : undefined}
                    />
                    <PhotoCapture
                        entity="parts" entityId={p.id} uploadedBy={user}
                        onAdded={(refs) => addPartPhotos(tamboId, p.id, refs).catch((e) => console.error('fotos', e))}
                    />
                </article>
            )))}
        </div>
    );
};

export default PartsSection;
