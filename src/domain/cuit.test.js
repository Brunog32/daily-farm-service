import { describe, it, expect } from 'vitest';
import { isValidCuit, normalizeCuit, formatCuit, cuitCheckDigit } from './cuit.js';

describe('CUIT', () => {
    it('valida dígito verificador', () => {
        expect(isValidCuit('33-69345023-9')).toBe(true); // CUIT de ARCA/AFIP
        expect(isValidCuit('33693450239')).toBe(true);
        expect(isValidCuit('33693450238')).toBe(false);
        expect(isValidCuit('20-12345678-6')).toBe(cuitCheckDigit('2012345678') === 6);
    });
    it('rechaza formatos y prefijos inválidos', () => {
        expect(isValidCuit('')).toBe(false);
        expect(isValidCuit('123')).toBe(false);
        expect(isValidCuit('99693450239')).toBe(false);
        expect(isValidCuit(null)).toBe(false);
    });
    it('normaliza y formatea', () => {
        expect(normalizeCuit(' 33-69345023-9 ')).toBe('33693450239');
        expect(formatCuit('33693450239')).toBe('33-69345023-9');
        expect(formatCuit('12')).toBe('12');
    });
});
