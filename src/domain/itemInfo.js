// Info de los ítems "según tambo" (M5). Los textos de especificación son PLACEHOLDER hasta que el
// cliente los pase (plan M5); se editan acá sin tocar componentes.

const strip = (s) => String(s ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** ¿El ítem depende del tambo? ("(según tambo)", "(segun bomba de vacio)", o con specKey de la planilla). */
export const isPerTamboItem = (item) => {
    if (item && typeof item === 'object' && item.specKey) return true;
    const name = typeof item === 'string' ? item : item?.name;
    return /\(\s*segun\b[^)]*\)/.test(strip(name));
};

/** Nombre base sin el "(según …)" ni los ":" finales: "Bomba de vacio (según tambo)" → "bomba de vacio". */
export const baseItemName = (name) => strip(name)
    .replace(/\(\s*segun\b[^)]*\)/g, '')
    .replace(/:+\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Clave estable para buscar la especificación del tipo de ítem. */
export const itemInfoKey = (item) => {
    if (item && typeof item === 'object' && item.infoKey) return item.infoKey;
    const name = typeof item === 'string' ? item : item?.name;
    return baseItemName(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
};

// Placeholder: qué mirar para elegir el repuesto correcto en cada tambo. A completar con el cliente.
export const ITEM_TYPE_SPECS = {
    'paquete-de-filtros': 'Medida y tipo de filtro según la línea de leche del tambo (largo y diámetro).',
    'reductora-de-dosificacion': 'Relación y marca del motorreductor de los comederos de este tambo.',
    'agitador-completo': 'Modelo del agitador según el tanque de frío (marca y capacidad del tanque).',
    'forzador': 'Diámetro y tensión del forzador del equipo de frío.',
    'gas-refrigerante': 'Tipo de gas del equipo de frío (por ejemplo R22 o R404A) y carga aproximada.',
    'filtro-molecular': 'Medida de conexión del filtro deshidratador del equipo de frío.',
    'bomba-de-vacio': 'Marca, modelo y caudal de la bomba de vacío instalada.',
    'motor-electrico': 'Potencia (HP), RPM y tensión del motor según la bomba de vacío.',
    'bomba-de-agua-sumergible': 'Potencia y profundidad de la bomba sumergible del pozo.',
    'bomba-de-lavado': 'Modelo de la bomba del equipo de lavado.',
    'bomba-centrifiga': 'Potencia y conexiones de la bomba centrífuga.',
    'resistencias': 'Potencia y rosca de las resistencias del termotanque.',
};

/** Componentes del tambo (M1: planilla + repuestos/insumos) cuyo nombre coincide con el ítem. */
export const matchingParts = (item, parts = []) => {
    const base = baseItemName(typeof item === 'string' ? item : item?.name);
    if (!base) return [];
    const words = base.split(' ').filter((w) => w.length > 2);
    return parts.filter((p) => {
        const name = strip(`${p.label || p.name || ''} ${p.model || ''}`);
        return name.includes(base) || (words.length > 0 && words.every((w) => name.includes(w)));
    });
};
