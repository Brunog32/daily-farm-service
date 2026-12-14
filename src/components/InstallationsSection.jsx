import { useEffect, useMemo, useRef, useState } from 'react';
import {
    Camera, ChevronDown, ChevronRight, Download, FileSpreadsheet, Loader2, Lock, Pencil, Plus, Save, Search, Trash2, Upload, X,
} from 'lucide-react';
import PhotoCapture from './PhotoCapture';
import PhotoGallery from './PhotoGallery';
import {
    addComponentPhotos, deleteComponent, newComponentId, removeComponentPhoto, saveComponent, watchComponents,
} from '../services/tambosData';
import { planillaDownloadUrl, uploadPlanilla, watchPlanillas } from '../services/planillas';
import { deletePhoto } from '../services/photos';
import {
    COMPONENT_KINDS, OTHER_SYSTEM, cleanComponentEdit, filterComponents, groupBySystem, systemsOf, validateComponentEdit,
} from '../domain/components';
import { useOnline } from '../hooks/useOnline';

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('es-AR') : '—');
const kindLabel = (k) => COMPONENT_KINDS.find((x) => x.id === k)?.label || 'Dato';

const ComponentForm = ({ initial, systems, onCancel, onSave }) => {
    const [form, setForm] = useState({
        system: initial?.system || '', label: initial?.label || '', value: initial?.value || '', kind: initial?.kind || 'dato',
        brand: initial?.brand || '', model: initial?.model || '', quantity: initial?.quantity ?? '', notes: initial?.notes || '',
    });
    const [errors, setErrors] = useState({});
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
    const id = initial?.id || 'nuevo';
    const submit = (e) => {
        e.preventDefault();
        const errs = validateComponentEdit(form);
        if (Object.keys(errs).length) return setErrors(errs);
        onSave(cleanComponentEdit(form));
    };
    return (
        <form className="s1-form s1-comp-form" onSubmit={submit}>
            <div className="s1-grid-2">
                <div className={`s1-field ${errors.label ? 'has-error' : ''}`}>
                    <label htmlFor={`c-label-${id}`}>Componente</label>
                    <input id={`c-label-${id}`} value={form.label} onChange={set('label')} placeholder="Ej.: Bomba de vacío" autoFocus={!initial} />
                    {errors.label && <p className="s1-error">{errors.label}</p>}
                </div>
                <div className="s1-field">
                    <label htmlFor={`c-value-${id}`}>Valor / descripción</label>
                    <input id={`c-value-${id}`} value={form.value} onChange={set('value')} />
                </div>
                <div className="s1-field">
                    <label htmlFor={`c-system-${id}`}>Sistema</label>
                    <input id={`c-system-${id}`} list={`c-systems-${id}`} value={form.system} onChange={set('system')} placeholder={OTHER_SYSTEM} />
                    <datalist id={`c-systems-${id}`}>{systems.map((s) => <option key={s} value={s} />)}</datalist>
                </div>
                <div className="s1-field">
                    <label htmlFor={`c-kind-${id}`}>Tipo</label>
                    <select id={`c-kind-${id}`} value={form.kind} onChange={set('kind')}>
                        {COMPONENT_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
                    </select>
                </div>
                <div className="s1-field">
                    <label htmlFor={`c-brand-${id}`}>Marca</label>
                    <input id={`c-brand-${id}`} value={form.brand} onChange={set('brand')} />
                </div>
                <div className="s1-field">
                    <label htmlFor={`c-model-${id}`}>Modelo / medida</label>
                    <input id={`c-model-${id}`} value={form.model} onChange={set('model')} />
                </div>
                <div className={`s1-field ${errors.quantity ? 'has-error' : ''}`}>
                    <label htmlFor={`c-qty-${id}`}>Cantidad</label>
                    <input id={`c-qty-${id}`} inputMode="numeric" value={form.quantity} onChange={set('quantity')} placeholder="Opcional" />
                    {errors.quantity && <p className="s1-error">{errors.quantity}</p>}
                </div>
                <div className="s1-field">
                    <label htmlFor={`c-notes-${id}`}>Notas</label>
                    <input id={`c-notes-${id}`} value={form.notes} onChange={set('notes')} placeholder="Opcional" />
                </div>
            </div>
            <div className="s1-actions">
                <button type="button" className="btn-secondary-jm btn-sm" onClick={onCancel}><X size={16} /> Cancelar</button>
                <button type="submit" className="btn-primary-jm btn-sm"><Save size={16} /> Guardar</button>
            </div>
        </form>
    );
};

const ComponentRow = ({ c, tamboId, user, isAdmin, systems, open, onToggle }) => {
    const [editing, setEditing] = useState(false);
    const photos = c.photos || [];
    const details = [['Marca', c.brand], ['Modelo', c.model], ['Cantidad', c.quantity ?? ''], ['Notas', c.notes]].filter(([, v]) => v !== '' && v != null);
    return (
        <li className={`s1-comp ${open ? 'open' : ''}`}>
            <button type="button" className="s1-comp-row" aria-expanded={open} onClick={onToggle}>
                {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                <span className="s1-comp-label">{c.label}</span>
                <span className="s1-comp-value">{c.value || (c.brand || c.model ? [c.brand, c.model].filter(Boolean).join(' · ') : '—')}</span>
                {c.kind && c.kind !== 'dato' && <span className={`s1-chip ${c.kind === 'insumo' ? 'teal' : 'info'}`}>{kindLabel(c.kind)}</span>}
                {c.missingFromPlanilla && <span className="s1-chip warn">No está en la planilla nueva</span>}
                {photos.length > 0 && <span className="s1-comp-photos" aria-label={`${photos.length} fotos`}><Camera size={14} /> {photos.length}</span>}
            </button>
            {open && (
                <div className="s1-comp-body">
                    {editing ? (
                        <ComponentForm
                            initial={c} systems={systems}
                            onCancel={() => setEditing(false)}
                            onSave={(clean) => {
                                saveComponent(tamboId, c.id, clean, user).catch((e) => alert(`No se pudo guardar (${e.code || e.message})`));
                                setEditing(false);
                            }}
                        />
                    ) : (
                        <>
                            {details.length > 0 && (
                                <dl className="s1-dl">{details.map(([k, v]) => <div key={k} className="s1-dl-row"><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
                            )}
                            <PhotoGallery
                                photos={photos}
                                onDelete={isAdmin ? (photo) => {
                                    removeComponentPhoto(tamboId, c.id, photo).catch(() => {});
                                    deletePhoto(photo).catch((e) => console.warn('foto', e));
                                } : undefined}
                            />
                            <div className="s1-inline-tools">
                                <PhotoCapture
                                    entity="components" entityId={`${tamboId}--${c.id}`} uploadedBy={user}
                                    onAdded={(refs) => addComponentPhotos(tamboId, c.id, refs).catch((e) => console.error('fotos', e))}
                                />
                                <button type="button" className="btn-secondary-jm btn-sm" onClick={() => setEditing(true)}><Pencil size={14} /> Editar</button>
                                {isAdmin && (
                                    <button
                                        type="button" className="btn-secondary-jm btn-sm s1-danger-btn"
                                        onClick={() => {
                                            if (!window.confirm(`¿Borrar "${c.label}" y sus fotos?${c.source === 'planilla' ? ' Si sigue en la planilla, vuelve a aparecer al subirla de nuevo.' : ''}`)) return;
                                            photos.forEach((ph) => deletePhoto(ph).catch(() => {}));
                                            deleteComponent(tamboId, c.id).catch((e) => alert(`No se pudo borrar: ${e.code || e.message}`));
                                        }}
                                    ><Trash2 size={14} /> Borrar</button>
                                )}
                            </div>
                            {c.updatedBy && <p className="s1-hint">Última modificación: {c.updatedBy} · {fmtDate(c.updatedAt)}</p>}
                        </>
                    )}
                </div>
            )}
        </li>
    );
};

const PlanillaCard = ({ tamboId, user, canUpload, blockReason, planillas, componentsCount }) => {
    const input = useRef(null);
    const online = useOnline();
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState(null);
    const last = planillas?.[0];

    const onFile = async (file) => {
        if (!file) return;
        setBusy(true);
        setMsg(null);
        try {
            const r = await uploadPlanilla(tamboId, file, user);
            setMsg({ ok: true, text: `Planilla cargada: ${r.added} componentes nuevos, ${r.updated} actualizados${r.missing ? `, ${r.missing} ya no figuran (quedan marcados, no se borran)` : ''}.` });
        } catch (e) {
            setMsg({ ok: false, text: `No se pudo cargar la planilla: ${e.message || e.code}` });
        } finally {
            setBusy(false);
            if (input.current) input.current.value = '';
        }
    };
    const download = async (p) => {
        try { window.open(await planillaDownloadUrl(p.storagePath), '_blank', 'noopener'); } catch (e) { alert(`No se pudo descargar (${e.code || e.message})`); }
    };

    return (
        <section className="s1-card">
            <header>
                <FileSpreadsheet size={18} /><h3>Planilla de instalaciones</h3><span className="s1-spacer" />
                {canUpload && (
                    <>
                        <input ref={input} type="file" accept=".xlsx" hidden onChange={(e) => onFile(e.target.files?.[0])} />
                        <button type="button" className="btn-secondary-jm btn-sm" disabled={busy || !online} onClick={() => input.current?.click()}>
                            {busy ? <Loader2 size={14} className="s1-spin" /> : <Upload size={14} />} {last || componentsCount ? 'Reemplazar planilla' : 'Subir planilla'}
                        </button>
                    </>
                )}
            </header>
            {canUpload && !online && <p className="s1-hint">Para subir la planilla hace falta conexión.</p>}
            {!canUpload && blockReason && (
                <p className="s1-hint s1-edit-blocked"><Lock size={14} /> Subir o reemplazar la planilla: {blockReason.charAt(0).toLowerCase()}{blockReason.slice(1)}</p>
            )}
            {last ? (
                <p className="s1-muted">
                    {last.fileName} · {last.totalFields} campos · cargada el {fmtDate(last.uploadedAt)}{last.uploadedBy ? ` por ${last.uploadedBy}` : ''}
                    {' '}<button type="button" className="s1-link-btn" onClick={() => download(last)}><Download size={13} /> Original</button>
                </p>
            ) : (
                <p className="s1-muted">
                    {componentsCount ? 'Los componentes vienen de una planilla anterior o se cargaron a mano.' : 'Este tambo todavía no tiene planilla. Se pueden cargar componentes a mano.'}
                </p>
            )}
            {planillas?.length > 1 && (
                <details className="s1-details s1-planilla-history">
                    <summary>Versiones anteriores ({planillas.length - 1})</summary>
                    <ul>
                        {planillas.slice(1).map((p) => (
                            <li key={p.id}>{p.fileName} · {fmtDate(p.uploadedAt)}{p.uploadedBy ? ` · ${p.uploadedBy}` : ''} <button type="button" className="s1-link-btn" onClick={() => download(p)}><Download size={13} /> Descargar</button></li>
                        ))}
                    </ul>
                </details>
            )}
            {msg && <p className={msg.ok ? 's1-hint' : 's1-error'} role="status">{msg.text}</p>}
            <p className="s1-hint">La planilla trae solo texto. Las fotos se cargan desde la app en cada componente, y reemplazar la planilla no borra componentes ni fotos.</p>
        </section>
    );
};

/** Instalaciones del tambo (M1): planilla + repuestos e insumos en una sola lista por sistema, con fotos. */
const InstallationsSection = ({ tamboId, user, isAdmin, canUploadPlanilla, blockReason }) => {
    const [components, setComponents] = useState(null);
    const [planillas, setPlanillas] = useState(null);
    const [term, setTerm] = useState('');
    const [openId, setOpenId] = useState(null);
    const [adding, setAdding] = useState(false);
    const [closed, setClosed] = useState(() => new Set());

    useEffect(() => watchComponents(tamboId, setComponents), [tamboId]);
    useEffect(() => watchPlanillas(tamboId, setPlanillas), [tamboId]);

    const systems = useMemo(() => systemsOf(components || []), [components]);
    const groups = useMemo(() => groupBySystem(filterComponents(components || [], term)), [components, term]);

    if (components === null) return <div className="s1-skeleton-block" />;

    const toggleGroup = (s) => setClosed((prev) => { const n = new Set(prev); if (n.has(s)) n.delete(s); else n.add(s); return n; });

    return (
        <div className="s1-stack">
            <PlanillaCard
                tamboId={tamboId} user={user} canUpload={canUploadPlanilla} blockReason={blockReason}
                planillas={planillas} componentsCount={components.length}
            />

            <div className="s1-section-head s1-comp-toolbar">
                <div className="s1-search"><Search size={18} /><input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Buscar componente, marca, modelo…" aria-label="Buscar componente" /></div>
                {!adding && <button type="button" className="btn-primary-jm btn-sm" onClick={() => setAdding(true)}><Plus size={16} /> Agregar componente</button>}
            </div>

            {adding && (
                <section className="s1-card">
                    <header><Plus size={18} /><h3>Nuevo componente</h3></header>
                    <ComponentForm
                        systems={systems}
                        onCancel={() => setAdding(false)}
                        onSave={(clean) => {
                            const id = newComponentId(tamboId);
                            saveComponent(tamboId, id, clean, user, { isNew: true }).catch((e) => alert(`No se pudo guardar (${e.code || e.message})`));
                            setAdding(false);
                            setOpenId(id);
                        }}
                    />
                </section>
            )}

            {components.length === 0 && !adding && (
                <div className="s1-empty"><FileSpreadsheet size={32} /><p>Todavía no hay componentes. Subí la planilla o agregalos a mano.</p></div>
            )}
            {components.length > 0 && groups.length === 0 && <p className="s1-muted">Ningún componente coincide con la búsqueda.</p>}

            {groups.map((g) => {
                const isOpen = term ? true : !closed.has(g.system);
                return (
                    <section key={g.system} className="s1-card s1-comp-group">
                        <button type="button" className="s1-comp-group-head" aria-expanded={isOpen} onClick={() => toggleGroup(g.system)}>
                            {isOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                            <h3>{g.system === OTHER_SYSTEM ? 'Otros (repuestos e insumos sueltos)' : g.system}</h3>
                            <span className="s1-chip">{g.items.length}</span>
                        </button>
                        {isOpen && (
                            <ul className="s1-comp-list">
                                {g.items.map((c) => (
                                    <ComponentRow
                                        key={c.id} c={c} tamboId={tamboId} user={user} isAdmin={isAdmin} systems={systems}
                                        open={openId === c.id} onToggle={() => setOpenId((o) => (o === c.id ? null : c.id))}
                                    />
                                ))}
                            </ul>
                        )}
                    </section>
                );
            })}
        </div>
    );
};

export default InstallationsSection;
