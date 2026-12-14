import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
    Building2, MapPin, FileSpreadsheet, Package, ClipboardList, ExternalLink, Crosshair, Pencil, Save, X, Link2, Factory, Lock,
} from 'lucide-react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../services/firebase';
import { getCachedUser } from '../services/session';
import { watchTambo, updateTambo, watchPendings, resolvePending, reopenPending } from '../services/tambosData';
import { watchClients, assignTambos } from '../services/clientsData';
import { useTambos } from '../hooks/useTambos';
import { useDeviceClass } from '../hooks/useDeviceClass';
import { mapsUrl, parseCoords, validateDistanceKm, validateGeo } from '../domain/geo';
import { tamboClientLabel } from '../domain/clients';
import PartsSection from '../components/PartsSection';
import PendingList from '../components/PendingList';
import TamboSettings from './TamboSettings';

const TABS = [
    { id: 'datos', label: 'Datos', icon: Building2 },
    { id: 'ubicacion', label: 'Ubicación', icon: MapPin },
    { id: 'instalaciones', label: 'Instalaciones', icon: FileSpreadsheet },
    { id: 'repuestos', label: 'Repuestos e insumos', icon: Package },
    { id: 'pendientes', label: 'Pendientes', icon: ClipboardList },
];

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('es-AR') : '—');
/** Por qué no se puede editar acá (rol o pantalla), para que no quede un botón "que falta". */
const editBlockReason = (isAdmin, device) => {
    if (!isAdmin) return 'Solo un usuario administrador puede editar esto.';
    if (device !== 'desktop') {
        return `Se edita desde una computadora con la ventana a más de 1366 px de ancho (ahora mide ${window.innerWidth} px). Si estás en una compu, maximizá la ventana o achicá el zoom del navegador.`;
    }
    return null;
};
const EditBlocked = ({ reason }) => (reason ? <p className="s1-hint s1-edit-blocked"><Lock size={14} /> {reason}</p> : null);

const Value = ({ children }) => <dd>{children === undefined || children === null || children === '' ? '—' : children}</dd>;

// ---------- Datos ----------
const DatosTab = ({ tambo, canEdit, isAdmin, blockReason }) => {
    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState({});
    const [clients, setClients] = useState([]);
    const [error, setError] = useState('');
    const { tambos } = useTambos();
    useEffect(() => (isAdmin ? watchClients(setClients, () => setClients([])) : undefined), [isAdmin]);

    const siblings = tambo.clientId ? tambos.filter((t) => t.clientId === tambo.clientId && t.id !== tambo.id) : [];

    const start = () => {
        setForm({
            name: tambo.name || '', owner: tambo.owner || '', clientId: tambo.clientId || '',
            managerName: tambo.manager?.name || '', managerPhone: tambo.manager?.phone || '',
        });
        setError('');
        setEditing(true);
    };
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
    const save = async (e) => {
        e.preventDefault();
        if (!form.name.trim()) return setError('El nombre es obligatorio');
        try {
            await updateTambo(tambo.id, {
                name: form.name.trim(), owner: form.owner.trim(),
                manager: { name: form.managerName.trim(), phone: form.managerPhone.trim() },
            });
            if ((form.clientId || null) !== (tambo.clientId || null)) {
                await assignTambos(clients.find((c) => c.id === form.clientId) || null, [tambo.id]);
            }
            setEditing(false);
        } catch (err) {
            setError(`No se pudo guardar (${err.code || err.message})`);
        }
    };

    if (editing) {
        return (
            <form className="s1-form s1-card" onSubmit={save}>
                <div className="s1-grid-2">
                    <div className="s1-field"><label htmlFor="t-name">Nombre</label><input id="t-name" value={form.name} onChange={set('name')} /></div>
                    <div className="s1-field">
                        <label htmlFor="t-client">Cliente (a quién se factura)</label>
                        <select id="t-client" value={form.clientId} onChange={set('clientId')}>
                            <option value="">Sin cliente asignado</option>
                            {clients.map((c) => <option key={c.id} value={c.id}>{c.legalName}</option>)}
                        </select>
                        <p className="s1-hint">El cambio vale hacia adelante: el histórico queda con el cliente anterior.</p>
                    </div>
                    <div className="s1-field"><label htmlFor="t-mn">Encargado</label><input id="t-mn" value={form.managerName} onChange={set('managerName')} /></div>
                    <div className="s1-field"><label htmlFor="t-mp">Teléfono del encargado</label><input id="t-mp" inputMode="tel" value={form.managerPhone} onChange={set('managerPhone')} /></div>
                    <div className="s1-field"><label htmlFor="t-owner">Dueño (texto anterior)</label><input id="t-owner" value={form.owner} onChange={set('owner')} /></div>
                </div>
                {error && <p className="s1-error">{error}</p>}
                <div className="s1-actions">
                    <button type="button" className="btn-secondary-jm btn-sm" onClick={() => setEditing(false)}><X size={16} /> Cancelar</button>
                    <button type="submit" className="btn-primary-jm btn-sm"><Save size={16} /> Guardar</button>
                </div>
            </form>
        );
    }

    return (
        <div className="s1-stack">
            <section className="s1-card">
                <header>
                    <Building2 size={18} /><h3>Datos generales</h3><span className="s1-spacer" />
                    {canEdit && <button type="button" className="btn-secondary-jm btn-sm" onClick={start}><Pencil size={14} /> Editar</button>}
                </header>
                <EditBlocked reason={blockReason} />
                <dl className="s1-dl">
                    <dt>Cliente</dt>
                    <dd>{isAdmin && tambo.clientId ? <Link to={`/clientes/${tambo.clientId}`}>{tamboClientLabel(tambo)}</Link> : tamboClientLabel(tambo)}</dd>
                    <dt>Encargado</dt><Value>{[tambo.manager?.name, tambo.manager?.phone].filter(Boolean).join(' · ')}</Value>
                    <dt>Dueño (texto anterior)</dt><Value>{tambo.owner}</Value>
                </dl>
            </section>
            {siblings.length > 0 && (
                <section className="s1-card">
                    <header><Factory size={18} /><h3>Otros establecimientos de {tambo.clientName}</h3></header>
                    <div className="s1-tambo-cards">
                        {siblings.map((t) => (
                            <Link key={t.id} to={`/tambos/${t.id}`} className="s1-tambo-card">
                                <strong>{t.name}</strong><span>{t.locality || t.location || 'Sin localidad'}</span>
                            </Link>
                        ))}
                    </div>
                </section>
            )}
        </div>
    );
};

// ---------- Ubicación ----------
const UbicacionTab = ({ tambo, canEdit, isAdmin, userName }) => {
    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState({});
    const [errors, setErrors] = useState({});
    const [locating, setLocating] = useState(false);
    const [paste, setPaste] = useState('');
    const url = mapsUrl(tambo);

    const start = () => {
        setForm({
            locality: tambo.locality || tambo.location || '', province: tambo.province || '',
            lat: tambo.geo?.lat ?? '', lng: tambo.geo?.lng ?? '', distanceKm: tambo.distanceKm ?? '',
        });
        setErrors({});
        setPaste('');
        setEditing(true);
    };
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
    const useMyLocation = () => {
        if (!navigator.geolocation) return setErrors({ geo: 'Este dispositivo no da la ubicación.' });
        setLocating(true);
        navigator.geolocation.getCurrentPosition(
            (pos) => { setForm((f) => ({ ...f, lat: pos.coords.latitude.toFixed(6), lng: pos.coords.longitude.toFixed(6) })); setLocating(false); },
            () => { setErrors({ geo: 'No se pudo obtener la ubicación (¿permiso denegado?).' }); setLocating(false); },
            { enableHighAccuracy: true, timeout: 15000 },
        );
    };
    const applyPaste = () => {
        const c = parseCoords(paste);
        if (!c) return setErrors({ paste: 'No encontré coordenadas. Con links cortos (maps.app.goo.gl) abrilo y copiá el link largo, o copiá las coordenadas.' });
        setForm((f) => ({ ...f, lat: String(c.lat), lng: String(c.lng) }));
        setErrors({});
        setPaste('');
    };
    const save = async (e) => {
        e.preventDefault();
        const geo = validateGeo(form.lat, form.lng);
        const dist = validateDistanceKm(form.distanceKm);
        const errs = { ...geo.errors, ...(dist.ok ? {} : { distanceKm: dist.error }) };
        if (Object.keys(errs).length) return setErrors(errs);
        // Sin await: en el campo puede no haber señal; Firestore lo guarda local y lo sube al volver.
        updateTambo(tambo.id, {
            locality: form.locality.trim(), province: form.province.trim(), geo: geo.value,
            geoUpdatedBy: userName, geoUpdatedAt: new Date().toISOString(),
            ...(isAdmin ? { distanceKm: dist.value } : {}),
            ...(form.locality.trim() ? { location: form.locality.trim() } : {}),
        }).catch((err) => alert(`No se pudo guardar la ubicación (${err.code || err.message})`));
        setEditing(false);
    };

    if (editing) {
        return (
            <form className="s1-form s1-card" onSubmit={save}>
                <div className="s1-grid-2">
                    <div className="s1-field"><label htmlFor="u-loc">Localidad</label><input id="u-loc" value={form.locality} onChange={set('locality')} /></div>
                    <div className="s1-field"><label htmlFor="u-prov">Provincia</label><input id="u-prov" value={form.province} onChange={set('province')} /></div>
                    <div className={`s1-field ${errors.lat ? 'has-error' : ''}`}>
                        <label htmlFor="u-lat">Latitud</label>
                        <input id="u-lat" inputMode="decimal" value={form.lat} onChange={set('lat')} placeholder="-31.420000" />
                        {errors.lat && <p className="s1-error">{errors.lat}</p>}
                    </div>
                    <div className={`s1-field ${errors.lng ? 'has-error' : ''}`}>
                        <label htmlFor="u-lng">Longitud</label>
                        <input id="u-lng" inputMode="decimal" value={form.lng} onChange={set('lng')} placeholder="-64.180000" />
                        {errors.lng && <p className="s1-error">{errors.lng}</p>}
                    </div>
                </div>
                <div className="s1-inline-tools">
                    <button type="button" className="btn-secondary-jm btn-sm" onClick={useMyLocation} disabled={locating}>
                        <Crosshair size={14} /> {locating ? 'Buscando…' : 'Usar mi ubicación'}
                    </button>
                    <input aria-label="Pegar link de Google Maps" placeholder="Pegar link de Google Maps o coordenadas" value={paste} onChange={(e) => setPaste(e.target.value)} />
                    <button type="button" className="btn-secondary-jm btn-sm" onClick={applyPaste} disabled={!paste.trim()}><Link2 size={14} /> Usar link</button>
                </div>
                {(errors.geo || errors.paste) && <p className="s1-error">{errors.geo || errors.paste}</p>}
                {isAdmin && (
                    <div className={`s1-field narrow ${errors.distanceKm ? 'has-error' : ''}`}>
                        <label htmlFor="u-dist">Distancia (km)</label>
                        <input id="u-dist" inputMode="decimal" value={form.distanceKm} onChange={set('distanceKm')} />
                        <p className="s1-hint">Desde la base. Se usa para cobrar la movilidad.</p>
                        {errors.distanceKm && <p className="s1-error">{errors.distanceKm}</p>}
                    </div>
                )}
                {errors.save && <p className="s1-error">{errors.save}</p>}
                <div className="s1-actions">
                    <button type="button" className="btn-secondary-jm btn-sm" onClick={() => setEditing(false)}><X size={16} /> Cancelar</button>
                    <button type="submit" className="btn-primary-jm btn-sm"><Save size={16} /> Guardar</button>
                </div>
            </form>
        );
    }

    return (
        <section className="s1-card">
            <header>
                <MapPin size={18} /><h3>Ubicación</h3><span className="s1-spacer" />
                {canEdit && <button type="button" className="btn-secondary-jm btn-sm" onClick={start}><Pencil size={14} /> Editar ubicación</button>}
            </header>
            <dl className="s1-dl">
                <dt>Localidad</dt><Value>{tambo.locality || tambo.location}</Value>
                <dt>Provincia</dt><Value>{tambo.province}</Value>
                <dt>Coordenadas</dt><Value>{tambo.geo ? `${tambo.geo.lat}, ${tambo.geo.lng}` : null}</Value>
                <dt>Distancia</dt><Value>{tambo.distanceKm != null ? `${String(tambo.distanceKm).replace('.', ',')} km` : null}</Value>
                {tambo.geoUpdatedBy && <><dt>Cargada por</dt><Value>{`${tambo.geoUpdatedBy} · ${fmtDate(tambo.geoUpdatedAt)}`}</Value></>}
            </dl>
            {!tambo.geo && (canEdit ? (
                <div className="s1-inline-tools">
                    <p className="s1-muted">Sin coordenadas todavía.</p>
                    <button type="button" className="btn-primary-jm btn-sm" onClick={start}><Crosshair size={14} /> Cargar coordenadas</button>
                </div>
            ) : (
                <p className="s1-muted">Sin coordenadas todavía.</p>
            ))}
            {url && (
                <a className="btn-primary-jm btn-sm s1-maps-btn" href={url} target="_blank" rel="noreferrer">
                    <ExternalLink size={14} /> {tambo.geo ? 'Abrir en Google Maps' : 'Buscar la localidad en Google Maps'}
                </a>
            )}
        </section>
    );
};

// ---------- Instalaciones (planilla xlsx actual) ----------
const InstalacionesTab = ({ tambo, canEdit, blockReason }) => {
    const [template, setTemplate] = useState(undefined);
    const [modal, setModal] = useState(false);
    const [reload, setReload] = useState(0);
    useEffect(() => {
        let alive = true;
        getDocs(query(collection(db, 'tambo_templates'), where('tamboId', '==', tambo.id)))
            .then((s) => { if (alive) setTemplate(s.empty ? null : { id: s.docs[0].id, ...s.docs[0].data() }); })
            .catch(() => { if (alive) setTemplate(null); });
        return () => { alive = false; };
    }, [tambo.id, reload]);
    const sheets = template?.specs ? Object.entries(template.specs) : [];
    return (
        <div className="s1-stack">
            <section className="s1-card">
                <header>
                    <FileSpreadsheet size={18} /><h3>Planilla de instalaciones</h3><span className="s1-spacer" />
                    {canEdit && <button type="button" className="btn-secondary-jm btn-sm" onClick={() => setModal(true)}><Pencil size={14} /> {template ? 'Reemplazar planilla' : 'Subir planilla'}</button>}
                </header>
                <EditBlocked reason={blockReason && `Subir o reemplazar la planilla: ${blockReason.charAt(0).toLowerCase()}${blockReason.slice(1)}`} />
                {template === undefined ? <div className="s1-skeleton-block" /> : template === null ? (
                    <p className="s1-muted">Este tambo todavía no tiene planilla cargada.</p>
                ) : (
                    <p className="s1-muted">{template.fileName} · {template.totalFields} campos · cargada el {fmtDate(template.uploadedAt)}</p>
                )}
            </section>
            {sheets.map(([sheet, rows]) => (
                <details key={sheet} className="s1-card s1-details">
                    <summary>{sheet} <span className="s1-chip">{Array.isArray(rows) ? rows.length : Object.keys(rows).length}</span></summary>
                    <dl className="s1-dl">
                        {(Array.isArray(rows) ? rows : Object.entries(rows).map(([label, value]) => ({ label, value }))).map((r, i) => (
                            <div key={i} className="s1-dl-row"><dt>{r.label}</dt><Value>{r.value}</Value></div>
                        ))}
                    </dl>
                </details>
            ))}
            {modal && <TamboSettings id={tambo.id} onClose={() => { setModal(false); setReload((n) => n + 1); }} />}
        </div>
    );
};

// ---------- Pendientes ----------
const PendientesTab = ({ tambo }) => {
    const [all, setAll] = useState(null);
    useEffect(() => watchPendings(tambo.id, setAll), [tambo.id]);
    if (all === null) return <div className="s1-skeleton-block" />;
    const open = all.filter((p) => p.status === 'open');
    const done = all.filter((p) => p.status === 'done').slice(0, 30);
    return (
        <div className="s1-stack">
            <section className="s1-card">
                <header><ClipboardList size={18} /><h3>Pendientes abiertos</h3><span className="s1-chip warn">{open.length}</span></header>
                <p className="s1-muted">Los dejan los services al finalizar. Aparecen en el próximo service para marcarlos como resueltos.</p>
                <PendingList
                    items={open.map((p) => ({ id: p.id, text: p.text, status: 'open', meta: ` · desde ${fmtDate(p.createdAt)}` }))}
                    emptyText="No hay pendientes abiertos."
                    onToggle={(id) => resolvePending(tambo.id, id).catch((e) => alert(e.code || e.message))}
                />
            </section>
            {done.length > 0 && (
                <details className="s1-card s1-details">
                    <summary>Resueltos <span className="s1-chip ok">{done.length}</span></summary>
                    <PendingList
                        items={done.map((p) => ({ id: p.id, text: p.text, status: 'done', meta: ` · resuelto el ${fmtDate(p.resolvedAt)}` }))}
                        onToggle={(id) => reopenPending(tambo.id, id).catch((e) => alert(e.code || e.message))}
                    />
                </details>
            )}
        </div>
    );
};

const TamboDetail = () => {
    const { id, tab = 'datos' } = useParams();
    const navigate = useNavigate();
    const user = getCachedUser();
    const isAdmin = user?.role === 'admin';
    const device = useDeviceClass();
    const canEdit = isAdmin && device === 'desktop'; // plan 5.1: editar el establecimiento es de escritorio
    const blockReason = editBlockReason(isAdmin, device);
    const [tambo, setTambo] = useState(undefined);

    useEffect(() => watchTambo(id, setTambo, () => setTambo(null)), [id]);
    const current = useMemo(() => TABS.find((t) => t.id === tab) || TABS[0], [tab]);

    if (tambo === undefined) return <div className="s1-page"><div className="s1-skeleton-block" /><div className="s1-skeleton-block" /></div>;
    if (tambo === null) return (
        <div className="s1-page"><div className="s1-empty"><Factory size={32} /><p>No encontramos este establecimiento.</p>
            <Link className="btn-secondary-jm btn-sm" to="/tambos">Volver a establecimientos</Link></div></div>
    );

    return (
        <div className="s1-page animate-fade-in">
            <div className="s1-page-head">
                <div>
                    <h2>{tambo.name}</h2>
                    <p className="s1-subtitle">
                        {isAdmin && tambo.clientId ? <Link to={`/clientes/${tambo.clientId}`}>{tamboClientLabel(tambo)}</Link> : tamboClientLabel(tambo)}
                        {(tambo.locality || tambo.location) && <> · {tambo.locality || tambo.location}</>}
                    </p>
                </div>
            </div>
            {isAdmin && device !== 'desktop' && (
                <div className="s1-banner info" role="note">Vista de consulta: los datos del establecimiento y la planilla se editan desde el escritorio. Ubicación, repuestos, fotos y pendientes se cargan desde acá.</div>
            )}
            <div className="s1-tabs" role="tablist" aria-label="Secciones del establecimiento">
                {TABS.map((t) => (
                    <button
                        key={t.id} type="button" role="tab" aria-selected={current.id === t.id}
                        className={current.id === t.id ? 'active' : ''}
                        onClick={() => navigate(`/tambos/${id}/${t.id}`, { replace: true })}
                    >
                        <t.icon size={16} /><span>{t.label}</span>
                    </button>
                ))}
            </div>
            <div role="tabpanel">
                {current.id === 'datos' && <DatosTab tambo={tambo} canEdit={canEdit} isAdmin={isAdmin} blockReason={blockReason} />}
                {current.id === 'ubicacion' && <UbicacionTab tambo={tambo} canEdit={!!user} isAdmin={isAdmin} userName={user?.username || ''} />}
                {current.id === 'instalaciones' && <InstalacionesTab tambo={tambo} canEdit={canEdit} blockReason={blockReason} />}
                {current.id === 'repuestos' && <PartsSection tamboId={tambo.id} user={user?.username || ''} isAdmin={isAdmin} />}
                {current.id === 'pendientes' && <PendientesTab tambo={tambo} />}
            </div>
        </div>
    );
};

export default TamboDetail;
