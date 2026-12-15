import { ClipboardList, Camera, Users, AlertTriangle, CheckCircle2 } from 'lucide-react';
import NumberStepper from './NumberStepper';
import PendingList from './PendingList';
import PhotoCapture from './PhotoCapture';
import PhotoGallery from './PhotoGallery';
import { HOURS_MAX, HOURS_MIN, HOURS_STEP, laborHours, newPending } from '../domain/serviceClosing';

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('es-AR') : '');

/**
 * Etapa "Cierre" del service (M9). El técnico carga movilidad, horas y personas; no ve tarifas ni importes.
 * - closing: estado actual del cierre del borrador
 * - onChange(patch): mezcla `patch` en el cierre
 * - tamboPendings: pendientes abiertos del establecimiento (de services anteriores)
 */
const ServiceClosing = ({ serviceId, closing, onChange, errors = {}, tamboPendings = [], user, isAdmin, onDeletePhoto, kind = 'service' }) => {
    const noun = kind === 'urgencia' ? 'la urgencia' : 'el service';
    const resolved = new Set(closing.resolvedPendingIds || []);
    const hh = laborHours(closing);

    const togglePrevious = (id) => {
        const next = new Set(resolved);
        if (next.has(id)) next.delete(id); else next.add(id);
        onChange({ resolvedPendingIds: [...next] });
    };

    return (
        <div className="s1-closing animate-fade-in">
            {tamboPendings.length > 0 && (
                <section className="s1-card accent">
                    <header>
                        <AlertTriangle size={18} />
                        <h3>Pendientes anteriores</h3>
                        <span className="s1-chip warn">{tamboPendings.length - tamboPendings.filter((p) => resolved.has(p.id)).length} abiertos</span>
                    </header>
                    <p className="s1-muted">Marcá los que resolviste hoy. {`Se cierran al finalizar ${noun}.`}</p>
                    <PendingList
                        items={tamboPendings.map((p) => ({
                            id: p.id,
                            text: p.text,
                            status: resolved.has(p.id) ? 'done' : 'open',
                            meta: p.createdAt ? ` · desde ${fmtDate(p.createdAt)}` : '',
                        }))}
                        onToggle={togglePrevious}
                    />
                </section>
            )}

            <section className="s1-card">
                <header><Users size={18} /><h3>Trabajo realizado</h3></header>
                <div className="s1-grid-3">
                    <NumberStepper
                        id="closing-trips" label="Movilidad (viajes)" hint="Viajes al establecimiento. Normalmente 1."
                        value={closing.trips} min={0} max={20} step={1} error={errors.trips}
                        onChange={(v) => onChange({ trips: v })}
                    />
                    <NumberStepper
                        id="closing-hours" label="Horas" hint={`De ${String(HOURS_MIN).replace('.', ',')} a ${HOURS_MAX}, en medias horas.`}
                        value={closing.hours} min={HOURS_MIN} max={HOURS_MAX} step={HOURS_STEP} error={errors.hours}
                        onChange={(v) => onChange({ hours: v })}
                    />
                    <NumberStepper
                        id="closing-people" label="Personas" hint={hh ? `${String(hh).replace('.', ',')} horas-hombre` : 'Cuántos trabajaron.'}
                        value={closing.peopleCount} min={1} max={50} step={1} error={errors.peopleCount}
                        onChange={(v) => onChange({ peopleCount: v })}
                    />
                </div>
            </section>

            <section className="s1-card">
                <header><ClipboardList size={18} /><h3>Pendientes para la próxima visita</h3></header>
                {errors.pendings && <p className="s1-error">{errors.pendings}</p>}
                <PendingList
                    items={closing.pendings || []}
                    emptyText="Sin pendientes. Si quedó algo por hacer, anotalo acá y aparece en la próxima visita (service o urgencia)."
                    onAdd={(text) => onChange({ pendings: [...(closing.pendings || []), newPending(text, user)] })}
                    onEdit={(id, text) => onChange({ pendings: closing.pendings.map((p) => (p.id === id ? { ...p, text } : p)) })}
                    onRemove={(id) => onChange({ pendings: closing.pendings.filter((p) => p.id !== id) })}
                />
            </section>

            <section className="s1-card">
                <header>
                    <Camera size={18} /><h3>Fotos del trabajo</h3>
                    <span className="s1-chip">{(closing.photos || []).length}</span>
                </header>
                <p className="s1-muted">Sin señal se guardan en el celular y se suben solas después. Podés finalizar igual.</p>
                <PhotoGallery
                    photos={closing.photos || []}
                    emptyText="Todavía no hay fotos."
                    onDelete={(photo) => {
                        onChange({ photos: closing.photos.filter((p) => p.id !== photo.id) });
                        if (isAdmin) onDeletePhoto?.(photo);
                    }}
                />
                <PhotoCapture
                    entity={kind === 'urgencia' ? 'urgencias' : 'services'}
                    entityId={serviceId}
                    uploadedBy={user}
                    onAdded={(refs) => onChange({ photos: [...(closing.photos || []), ...refs] })}
                />
            </section>

            <section className="s1-card">
                <header><CheckCircle2 size={18} /><h3>Observaciones</h3></header>
                <textarea
                    className="s1-textarea"
                    rows={3}
                    placeholder="Opcional"
                    value={closing.notes || ''}
                    onChange={(e) => onChange({ notes: e.target.value })}
                    aria-label={`Observaciones de ${noun}`}
                />
            </section>
        </div>
    );
};

export default ServiceClosing;
