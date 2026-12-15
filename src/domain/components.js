// Instalaciones del tambo (M1, unificado): cada renglón de la planilla y cada repuesto o insumo cargado
// a mano es un "componente" en tambos/{id}/components/{componentId}. Las fotos se cargan desde la app.
// La planilla (.xlsx) solo trae texto: al subirla se actualizan valores, nunca se borran componentes ni fotos.

export const COMPONENT_KINDS = [
    { id: 'dato', label: 'Dato' },
    { id: 'repuesto', label: 'Repuesto' },
    { id: 'insumo', label: 'Insumo' },
];
export const OTHER_SYSTEM = 'OTROS';

const strip = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const slug = (s) => strip(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

/** Texto de una celda de ExcelJS (string, número, rich text, fórmula o link). */
export const cellText = (v) => {
    if (v === null || v === undefined) return '';
    if (typeof v === 'string') return v.trim();
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    if (typeof v === 'object') {
        if (v.richText) return v.richText.map((r) => r.text || '').join('').trim();
        if (v.text !== undefined) return cellText(v.text);
        if (v.result !== undefined) return cellText(v.result);
    }
    return String(v).trim();
};

/**
 * Lee la planilla: una hoja por sistema, columna B = campo, columna C = valor (desde la fila 2).
 * `sheets` es [{ name, rows: [[colA, colB, colC], ...] }] para no depender de ExcelJS en los tests.
 * Devuelve las filas con un id estable (sistema + campo), y `specs` en el formato viejo de tambo_templates.
 */
export const parsePlanillaSheets = (sheets) => {
    const rows = [];
    const specs = {};
    let order = 0;
    for (const sheet of sheets) {
        const system = String(sheet.name || '').trim() || OTHER_SYSTEM;
        const seen = new Map();
        const sheetData = [];
        sheet.rows.forEach((cells, i) => {
            if (i === 0) return;
            const label = cellText(cells[1]).replace(/:$/, '').trim();
            const value = cellText(cells[2]);
            if (!label || value.toUpperCase() === 'DESCRIPCION') return;
            const base = `${slug(system) || 'hoja'}--${slug(label) || `fila-${order}`}`;
            const n = (seen.get(base) || 0) + 1;
            seen.set(base, n);
            rows.push({ id: n === 1 ? base : `${base}-${n}`, system, label, value, order: order++ });
            sheetData.push({ label, value });
        });
        if (sheetData.length) specs[system] = sheetData;
    }
    return { rows, specs, totalFields: rows.length };
};

/** Convierte un workbook de ExcelJS al formato de parsePlanillaSheets. */
export const workbookToSheets = (workbook) => {
    const sheets = [];
    workbook.eachSheet((ws) => {
        const rows = [];
        ws.eachRow({ includeEmpty: true }, (row, n) => { rows[n - 1] = [1, 2, 3].map((c) => row.getCell(c).value); });
        sheets.push({ name: ws.name, rows: Array.from(rows, (r) => r || []) });
    });
    return sheets;
};

/** Las especificaciones viejas (tambo_templates.specs) como filas, para migrar lo ya cargado. */
export const specsToSheets = (specs = {}) => Object.entries(specs).map(([name, fields]) => {
    const list = Array.isArray(fields) ? fields : Object.entries(fields).map(([label, value]) => ({ label, value }));
    return { name, rows: [[], ...list.map((f) => [null, f.label, f.value])] };
});

/**
 * Qué escribir al subir o reemplazar la planilla. Nunca borra:
 * - fila nueva → componente nuevo (tipo "dato");
 * - fila existente → actualiza sistema, campo, valor y orden; conserva tipo, marca, modelo, notas y fotos.
 *   Si el valor se corrigió en la app y la planilla no cambió esa fila, queda el de la app; si cambió, gana la planilla;
 * - componente que vino de una planilla anterior y ya no está → missingFromPlanilla: true.
 */
export const planillaSync = (rows, existing = [], { planillaId, now, user }) => {
    const byId = new Map(existing.map((c) => [c.id, c]));
    const inPlanilla = new Set(rows.map((r) => r.id));
    const writes = rows.map((r) => {
        const prev = byId.get(r.id);
        // Si en la app se corrigió el valor y esa fila de la planilla no cambió, se respeta lo de la app.
        const editedInApp = prev && prev.planillaValue !== undefined && prev.value !== prev.planillaValue;
        const keepAppValue = editedInApp && r.value === prev.planillaValue;
        const data = {
            system: r.system, label: r.label, value: keepAppValue ? prev.value : r.value, planillaValue: r.value, order: r.order,
            source: prev?.source === 'manual' ? 'manual' : 'planilla',
            planillaId, missingFromPlanilla: false, updatedAt: now, updatedBy: user,
        };
        if (!prev) Object.assign(data, { kind: 'dato', brand: '', model: '', quantity: null, notes: '', photos: [], createdAt: now });
        return { id: r.id, data, isNew: !prev };
    });
    const missing = existing
        .filter((c) => c.source === 'planilla' && !inPlanilla.has(c.id) && !c.missingFromPlanilla)
        .map((c) => ({ id: c.id, data: { missingFromPlanilla: true, updatedAt: now } }));
    return {
        writes, missing,
        stats: { added: writes.filter((w) => w.isNew).length, updated: writes.filter((w) => !w.isNew).length, missing: missing.length },
    };
};

/** Un repuesto/insumo de la versión anterior (tambos/{id}/parts) como componente. Las fotos se conservan. */
export const partToComponent = (part, order = 100000) => ({
    id: `parte-${part.id}`,
    data: {
        system: OTHER_SYSTEM, label: part.name || 'Sin nombre', value: '', order,
        kind: part.kind === 'insumo' ? 'insumo' : 'repuesto',
        brand: part.brand || '', model: part.model || '', quantity: part.quantity ?? null, notes: part.notes || '',
        photos: part.photos || [], source: 'manual', missingFromPlanilla: false,
        createdAt: part.updatedAt || null, updatedAt: part.updatedAt || null, updatedBy: part.updatedBy || '',
    },
});

/** Limpia lo que se edita a mano (cualquier usuario activo, también el técnico). */
export const cleanComponentEdit = (form) => {
    const qty = form.quantity === '' || form.quantity == null ? null : Number(form.quantity);
    return {
        system: String(form.system || '').trim().toUpperCase() || OTHER_SYSTEM,
        label: String(form.label || '').trim(),
        value: String(form.value || '').trim(),
        kind: COMPONENT_KINDS.some((k) => k.id === form.kind) ? form.kind : 'dato',
        brand: String(form.brand || '').trim(),
        model: String(form.model || '').trim(),
        quantity: Number.isFinite(qty) ? qty : null,
        notes: String(form.notes || '').trim(),
    };
};

export const validateComponentEdit = (form) => {
    const errors = {};
    if (!String(form.label || '').trim()) errors.label = 'Poné el nombre del componente';
    if (form.quantity !== '' && form.quantity != null && !(Number(form.quantity) >= 0)) errors.quantity = 'Cantidad inválida';
    return errors;
};

/** Agrupa por sistema, en el orden de la planilla; OTROS al final. */
export const groupBySystem = (components = []) => {
    const groups = new Map();
    [...components]
        .sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9) || String(a.label).localeCompare(String(b.label), 'es'))
        .forEach((c) => {
            const key = c.system || OTHER_SYSTEM;
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(c);
        });
    const list = [...groups.entries()].map(([system, items]) => ({ system, items }));
    return [...list.filter((g) => g.system !== OTHER_SYSTEM), ...list.filter((g) => g.system === OTHER_SYSTEM)];
};

/** Filtro de la búsqueda: campo, valor, notas o sistema (marca y modelo no se muestran por ahora). */
export const filterComponents = (components = [], q = '') => {
    const t = strip(q).trim();
    if (!t) return components;
    return components.filter((c) => strip([c.system, c.label, c.value, c.notes].join(' ')).includes(t));
};

/** Sistemas existentes, para elegir al agregar un componente a mano. */
export const systemsOf = (components = []) => groupBySystem(components).map((g) => g.system);

/** Valores por campo ({ "BOMBA DE VACIO": "…" }) para los ítems "según tambo" del service. Lo editado en la app gana. */
export const componentsToSpecs = (components = [], base = null) => {
    const out = { ...(base || {}) };
    components.forEach((c) => {
        if (c.label && c.value !== undefined && c.value !== '') out[c.label] = c.value;
    });
    return Object.keys(out).length ? out : base;
};
