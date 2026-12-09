// Validación de CUIT/CUIL argentino (dígito verificador módulo 11).
const WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
const VALID_PREFIXES = ['20', '23', '24', '25', '26', '27', '30', '33', '34'];

/** Deja solo los dígitos: "30-12345678-9" -> "30123456789". */
export const normalizeCuit = (value) => String(value ?? '').replace(/\D/g, '');

export const cuitCheckDigit = (first10) => {
    const sum = WEIGHTS.reduce((acc, w, i) => acc + w * Number(first10[i]), 0);
    const mod = 11 - (sum % 11);
    if (mod === 11) return 0;
    if (mod === 10) return null; // combinación inválida: ARCA nunca la asigna
    return mod;
};

export const isValidCuit = (value) => {
    const cuit = normalizeCuit(value);
    if (!/^\d{11}$/.test(cuit)) return false;
    if (!VALID_PREFIXES.includes(cuit.slice(0, 2))) return false;
    const dv = cuitCheckDigit(cuit.slice(0, 10));
    return dv !== null && dv === Number(cuit[10]);
};

/** "30123456789" -> "30-12345678-9" (si no tiene 11 dígitos, lo devuelve tal cual). */
export const formatCuit = (value) => {
    const c = normalizeCuit(value);
    return c.length === 11 ? `${c.slice(0, 2)}-${c.slice(2, 10)}-${c.slice(10)}` : String(value ?? '');
};
