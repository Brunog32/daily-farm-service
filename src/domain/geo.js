// Ubicación del establecimiento (M1): validación de coordenadas, lectura de links de Google Maps
// y armado del link para abrir el mapa.

export const isValidLat = (v) => typeof v === 'number' && Number.isFinite(v) && v >= -90 && v <= 90;
export const isValidLng = (v) => typeof v === 'number' && Number.isFinite(v) && v >= -180 && v <= 180;

const toNum = (s) => {
    if (s === null || s === undefined) return NaN;
    if (typeof s === 'number') return s;
    const t = String(s).trim().replace(',', '.');
    return t === '' ? NaN : Number(t);
};

/** Normaliza lat/lng (acepta coma decimal). Devuelve { value: {lat,lng} | null, errors }. */
export const validateGeo = (latInput, lngInput) => {
    const latEmpty = latInput === '' || latInput === null || latInput === undefined;
    const lngEmpty = lngInput === '' || lngInput === null || lngInput === undefined;
    if (latEmpty && lngEmpty) return { value: null, errors: {}, ok: true };
    const lat = toNum(latInput);
    const lng = toNum(lngInput);
    const errors = {};
    if (!isValidLat(lat)) errors.lat = 'Latitud entre -90 y 90';
    if (!isValidLng(lng)) errors.lng = 'Longitud entre -180 y 180';
    const ok = Object.keys(errors).length === 0;
    return { value: ok ? { lat: round6(lat), lng: round6(lng) } : null, errors, ok };
};

const round6 = (n) => Math.round(n * 1e6) / 1e6;

const PAIR = /(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/;

/**
 * Saca coordenadas de un texto pegado: "-31.42, -64.18", un link de Google Maps
 * (…/@-31.42,-64.18,15z, ?q=-31.42,-64.18, ?query=…, !3d-31.42!4d-64.18). Devuelve {lat,lng} o null.
 * Los links cortos (maps.app.goo.gl) no traen coordenadas: hay que abrirlos y copiar el link largo.
 */
export const parseCoords = (text) => {
    if (!text) return null;
    let s = String(text).trim();
    try { s = decodeURIComponent(s); } catch { /* texto con % suelto: se usa tal cual */ }
    const candidates = [];
    const d34 = s.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
    if (d34) candidates.push([d34[1], d34[2]]);
    const at = s.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
    if (at) candidates.push([at[1], at[2]]);
    const q = s.match(/[?&](?:q|query|ll|destination)=(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    if (q) candidates.push([q[1], q[2]]);
    if (!/^https?:/i.test(s)) {
        const pair = s.match(PAIR);
        if (pair) candidates.push([pair[1], pair[2]]);
    }
    for (const [a, b] of candidates) {
        const r = validateGeo(a, b);
        if (r.ok && r.value) return r.value;
    }
    return null;
};

/** Link a Google Maps: por coordenadas si hay; si no, búsqueda por localidad/provincia; si no, null. */
export const mapsUrl = ({ geo, locality, province, location } = {}) => {
    if (geo && isValidLat(geo.lat) && isValidLng(geo.lng)) {
        return `https://www.google.com/maps/search/?api=1&query=${geo.lat},${geo.lng}`;
    }
    const text = [locality, province].filter(Boolean).join(', ') || location;
    if (!text || !String(text).trim()) return null;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(String(text).trim() + ', Argentina')}`;
};

/** Distancia en km (entero o con un decimal, 0 a 2000). '' → null. */
export const validateDistanceKm = (input) => {
    if (input === '' || input === null || input === undefined) return { value: null, ok: true };
    const n = toNum(input);
    if (!Number.isFinite(n) || n < 0 || n > 2000) return { value: null, ok: false, error: 'Distancia entre 0 y 2000 km' };
    return { value: Math.round(n * 10) / 10, ok: true };
};
