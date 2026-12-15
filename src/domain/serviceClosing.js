// Cierre del service (M9): movilidad (viajes), horas, personas, pendientes y fotos.
// Las tarifas e importes NO se guardan en el service (lo leen los técnicos): los calcula el admin
// con computeLaborPrice cuando arme la factura (M3) o el movimiento de cuenta corriente.

export const HOURS_MIN = 0.5;
export const HOURS_MAX = 24;
export const HOURS_STEP = 0.5;

export const emptyClosing = () => ({
    trips: 1,
    hours: null,
    peopleCount: null,
    pendings: [],
    resolvedPendingIds: [],
    photos: [],
    notes: '',
});

const isHalfStep = (n) => Number.isFinite(n) && Math.abs(n * 2 - Math.round(n * 2)) < 1e-9;

/** Valida el cierre para poder Finalizar. Devuelve { ok, errors } con mensajes para mostrar. */
export const validateClosing = (closing) => {
    const c = closing || {};
    const errors = {};
    const hours = Number(c.hours);
    if (c.hours === null || c.hours === undefined || c.hours === '' || !Number.isFinite(hours)) errors.hours = 'Cargá las horas trabajadas';
    else if (hours < HOURS_MIN || hours > HOURS_MAX) errors.hours = `Horas entre ${HOURS_MIN} y ${HOURS_MAX}`;
    else if (!isHalfStep(hours)) errors.hours = 'Horas en pasos de media hora';

    const people = Number(c.peopleCount);
    if (c.peopleCount === null || c.peopleCount === undefined || c.peopleCount === '' || !Number.isInteger(people)) errors.peopleCount = 'Cargá cuántas personas trabajaron';
    else if (people < 1 || people > 50) errors.peopleCount = 'Personas entre 1 y 50';

    const trips = Number(c.trips);
    if (c.trips === null || c.trips === undefined || c.trips === '' || !Number.isInteger(trips)) errors.trips = 'Cargá la movilidad (viajes)';
    else if (trips < 0 || trips > 20) errors.trips = 'Movilidad entre 0 y 20 viajes';

    const badPending = (c.pendings || []).some((p) => !String(p?.text ?? '').trim());
    if (badPending) errors.pendings = 'Hay un pendiente vacío';

    return { ok: Object.keys(errors).length === 0, errors };
};

/** Horas-hombre (para reportes internos): horas × personas. */
export const laborHours = (closing) => {
    const h = Number(closing?.hours);
    const p = Number(closing?.peopleCount);
    return Number.isFinite(h) && Number.isFinite(p) ? Math.round(h * p * 10) / 10 : null;
};

/**
 * Precio del trabajo según la planilla del cliente (todo en centavos enteros):
 *   horas × precio hora + viajes × distancia km × precio km.
 * Personas NO entra: el precio hora ya es el de la tarifa.
 */
export const computeLaborPrice = ({ hours, trips, distanceKm, hourlyRateCents, kmRateCents }) => {
    for (const [k, v] of Object.entries({ hours, trips, distanceKm, hourlyRateCents, kmRateCents })) {
        if (!Number.isFinite(v) || v < 0) throw new Error(`Valor inválido: ${k}`);
    }
    if (!Number.isInteger(hourlyRateCents) || !Number.isInteger(kmRateCents)) throw new Error('Las tarifas van en centavos enteros');
    const laborAmount = Math.round(hours * hourlyRateCents);
    const travelAmount = Math.round(trips * distanceKm * kmRateCents);
    return { laborAmount, travelAmount, total: laborAmount + travelAmount };
};

const newId = () => `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

export const newPending = (text, user, now = new Date()) => ({
    id: newId(),
    text: String(text ?? '').trim(),
    priority: 'normal',
    status: 'open',
    createdAt: now.toISOString(),
    createdBy: user || '',
});

/**
 * Arma lo que hay que escribir en tambos/{id}/pendings al finalizar:
 * - `create`: los pendientes nuevos de este service (abiertos), con su origen.
 * - `resolve`: ids de pendientes anteriores marcados como resueltos en este service.
 */
export const pendingsToPersist = (closing, serviceId, now = new Date()) => {
    const create = (closing?.pendings || [])
        .filter((p) => p.status !== 'done' && String(p.text ?? '').trim())
        .map((p) => ({
            id: p.id,
            data: {
                text: String(p.text).trim(),
                priority: p.priority || 'normal',
                status: 'open',
                originServiceId: serviceId,
                createdAt: p.createdAt || now.toISOString(),
                createdBy: p.createdBy || '',
            },
        }));
    const resolve = [...new Set(closing?.resolvedPendingIds || [])].map((id) => ({
        id,
        data: { status: 'done', resolvedAt: now.toISOString(), resolvedInServiceId: serviceId },
    }));
    return { create, resolve };
};

/** Resumen corto para el historial: "3 h · 2 personas · 1 viaje". Services viejos: null. */
export const closingSummary = (closing) => {
    if (!closing) return null;
    const parts = [];
    if (closing.hours != null) parts.push(`${String(closing.hours).replace('.', ',')} h`);
    if (closing.peopleCount != null) parts.push(`${closing.peopleCount} ${closing.peopleCount === 1 ? 'persona' : 'personas'}`);
    if (closing.trips != null) parts.push(`${closing.trips} ${closing.trips === 1 ? 'viaje' : 'viajes'}`);
    return parts.join(' · ') || null;
};

/** Lo que se guarda del cierre en el service/urgencia finalizado (sin tarifas ni importes). */
export const closingRecord = (closingState, tamboDoc = null) => ({
    trips: closingState.trips,
    hours: closingState.hours,
    peopleCount: closingState.peopleCount,
    laborHours: laborHours(closingState),
    distanceKmUsed: typeof tamboDoc?.distanceKm === 'number' ? tamboDoc.distanceKm : null,
    pendings: (closingState.pendings || []).map((p) => ({ ...p, text: String(p.text).trim() })),
    resolvedPendingIds: closingState.resolvedPendingIds || [],
    photos: closingState.photos || [],
    notes: String(closingState.notes || '').trim(),
});
