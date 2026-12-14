// Montos siempre en centavos (enteros). Nunca floats en el ledger.

/**
 * Convierte un monto en pesos a centavos.
 * Acepta número (1234.5) o texto en formato argentino ("1.234,50") o con punto decimal ("1234.50").
 */
export const toCents = (value) => {
    if (typeof value === 'number') {
        if (!Number.isFinite(value)) throw new Error(`Monto inválido: ${value}`);
        return Math.round(value * 100);
    }
    let s = String(value ?? '').trim().replace(/\s|\$/g, '');
    if (!s) throw new Error('Monto vacío');
    const neg = s.startsWith('-');
    if (neg) s = s.slice(1);
    if (s.includes(',')) {
        s = s.replace(/\./g, '').replace(',', '.'); // 1.234,50 -> 1234.50
    } else if ((s.match(/\./g) || []).length > 1) {
        s = s.replace(/\./g, ''); // 1.234.567 -> 1234567
    } else if (/^\d{1,3}\.\d{3}$/.test(s)) {
        s = s.replace('.', ''); // 1.234 -> miles, no decimales
    }
    if (!/^\d+(\.\d+)?$/.test(s)) throw new Error(`Monto inválido: ${value}`);
    const [int, dec = ''] = s.split('.');
    const cents = Number(int) * 100 + Math.round(Number(`0.${dec || '0'}`) * 100);
    return neg ? -cents : cents;
};

export const fromCents = (cents) => {
    assertCents(cents);
    return cents / 100;
};

export const assertCents = (cents) => {
    if (!Number.isSafeInteger(cents)) throw new Error(`Se esperaban centavos enteros, llegó: ${cents}`);
    return cents;
};

const ARS = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2 });
export const formatARS = (cents) => ARS.format(fromCents(cents));

/** Porcentaje (ej. IVA 21) sobre centavos, redondeo bancario simple a centavo. */
export const percentOf = (cents, percent) => {
    assertCents(cents);
    return Math.round((cents * percent) / 100);
};
