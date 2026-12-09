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
        const key = String(t.owner ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
        if (!groups.has(key)) groups.set(key, { owner: String(t.owner ?? '').trim() || '(sin dueño)', tamboIds: [] });
        groups.get(key).tamboIds.push(t.id);
    }
    return [...groups.values()].sort((a, b) => b.tamboIds.length - a.tamboIds.length);
};
