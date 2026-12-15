// Info de los ítems "según tambo" (M5). Decisión de Bruno (15/12/2026): el (i) muestra sobre todo la marca y
// el modelo del componente cargado en Instalaciones del tambo; no hay textos genéricos de "qué mirar".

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

/**
 * Texto del recuadro amarillo de un ítem "según tambo": marca y modelo de lo instalado (componentes del
 * establecimiento). Si hay varios, se separan con " / ". '' si no hay nada cargado.
 */
export const brandModelText = (item, parts = []) => [...new Set(matchingParts(item, parts)
    .map((p) => [p.brand, p.model].map((v) => String(v ?? '').trim()).filter(Boolean).join(' · '))
    .filter(Boolean))].join(' / ');
