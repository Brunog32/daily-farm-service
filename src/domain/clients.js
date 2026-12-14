import { isValidCuit, normalizeCuit } from './cuit.js';

export const TAX_CONDITIONS = {
    RI: 'Responsable Inscripto',
    MT: 'Monotributista',
    CF: 'Consumidor Final',
    EX: 'Exento',
};

/** Valida y normaliza los datos de un cliente. Devuelve { value, errors }. */
export const validateClient = (input) => {
    const errors = {};
    const legalName = String(input?.legalName ?? '').trim();
    const cuit = normalizeCuit(input?.cuit);
    const taxCondition = input?.taxCondition;
    if (!legalName) errors.legalName = 'La razón social es obligatoria';
    if (!isValidCuit(cuit)) errors.cuit = 'CUIT inválido';
    if (!TAX_CONDITIONS[taxCondition]) errors.taxCondition = 'Condición de IVA inválida';
    const value = {
        legalName,
        cuit,
        taxCondition,
        fiscalAddress: String(input?.fiscalAddress ?? '').trim(),
        contact: {
            name: String(input?.contact?.name ?? '').trim(),
            phone: String(input?.contact?.phone ?? '').trim(),
            email: String(input?.contact?.email ?? '').trim(),
        },
        active: input?.active !== false,
    };
    return { value, errors, ok: Object.keys(errors).length === 0 };
};

/** Un tambo viejo sin clientId sigue funcionando: se muestra como "Sin cliente asignado". */
export const tamboClientLabel = (tambo) => tambo?.clientName || (tambo?.clientId ? 'Cliente' : 'Sin cliente asignado');

/**
 * Propone clientes agrupando tambos por el texto libre `owner` (migración asistida, la confirma un admin).
 * Devuelve [{ owner, tamboIds }].
 */
export const groupTambosByOwner = (tambos) => {
    const groups = new Map();
    for (const t of tambos) {
        const key = String(t.owner ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
        if (!groups.has(key)) groups.set(key, { owner: String(t.owner ?? '').trim() || '(sin dueño)', tamboIds: [] });
        groups.get(key).tamboIds.push(t.id);
    }
    return [...groups.values()].sort((a, b) => b.tamboIds.length - a.tamboIds.length);
};

/** Campos denormalizados que lleva cada tambo de un cliente (el técnico no puede leer `clients`). */
export const tamboClientPatch = (client) => (client
    ? { clientId: client.id, clientName: client.legalName }
    : { clientId: null, clientName: null });

/** Búsqueda por razón social o CUIT (con o sin guiones). */
export const filterClients = (clients, term) => {
    const t = String(term ?? '').trim().toLowerCase();
    if (!t) return clients;
    const digits = t.replace(/\D/g, '');
    return clients.filter((c) => String(c.legalName ?? '').toLowerCase().includes(t)
        || (digits.length >= 3 && String(c.cuit ?? '').includes(digits)));
};

/** Tambos todavía sin cliente, agrupados por `owner` para proponer clientes (migración asistida). */
export const pendingMigrationGroups = (tambos) => groupTambosByOwner(tambos.filter((t) => !t.clientId));
