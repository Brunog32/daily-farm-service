import { describe, it, expect } from 'vitest';
import { toCents, fromCents, formatARS, percentOf } from './money.js';
import { signedAmount } from './kinds.js';
import { buildMovement, buildAccount, reversalInput } from './ledger.js';

describe('money', () => {
    it('convierte a centavos sin floats', () => {
        expect(toCents(1234.5)).toBe(123450);
        expect(toCents(0.1 + 0.2)).toBe(30);
        expect(toCents('1.234,50')).toBe(123450);
        expect(toCents('1234.50')).toBe(123450);
        expect(toCents('$ 1.234.567')).toBe(123456700);
        expect(toCents('1.234')).toBe(123400);
        expect(toCents('-10,05')).toBe(-1005);
        expect(() => toCents('abc')).toThrow();
        expect(() => toCents('')).toThrow();
    });
    it('formatea y calcula porcentajes', () => {
        expect(fromCents(123450)).toBe(1234.5);
        expect(formatARS(123450).replace(/\s/g, ' ')).toMatch(/1\.234,50/);
        expect(percentOf(100000, 21)).toBe(21000);
        expect(() => fromCents(1.5)).toThrow();
    });
});

describe('ledger', () => {
    const account = buildAccount({ type: 'client', partyId: 'c1', name: 'Cliente' });

    it('signos por tipo', () => {
        expect(signedAmount('invoice', 100)).toBe(100);
        expect(signedAmount('payment', 100)).toBe(-100);
        expect(signedAmount('payment', -100)).toBe(-100);
        expect(signedAmount('withholding', 5)).toBe(-5);
        expect(signedAmount('adjustment', -7)).toBe(-7);
        expect(() => signedAmount('nada', 1)).toThrow();
        expect(() => signedAmount('invoice', 1.5)).toThrow();
        expect(() => signedAmount('invoice', 0)).toThrow();
    });

    it('arma el movimiento', () => {
        const m = buildMovement({ account, accountId: 'acc1', kind: 'payment', amountCents: 5000, tamboId: 't1', uid: 'u1' });
        expect(m).toMatchObject({ accountId: 'acc1', partyType: 'client', amount: -5000, tamboId: 't1', createdBy: 'u1' });
    });

    it('valida datos obligatorios', () => {
        expect(() => buildMovement({ account, kind: 'invoice', amountCents: 1, uid: 'u' })).toThrow();
        expect(() => buildMovement({ account, accountId: 'a', kind: 'invoice', amountCents: 1 })).toThrow();
        const supplier = buildAccount({ type: 'supplier', partyId: 's1' });
        expect(() => buildMovement({ account: supplier, accountId: 'a', kind: 'invoice', amountCents: 1, tamboId: 't', uid: 'u' })).toThrow();
    });

    it('la anulación es el contramovimiento exacto', () => {
        const orig = buildMovement({ account, accountId: 'acc1', kind: 'invoice', amountCents: 9999, uid: 'u1' });
        const rev = reversalInput(orig, 'm1', 'u2');
        const m = buildMovement({ ...rev, account });
        expect(m.amount + orig.amount).toBe(0);
        expect(m.reversalOf).toBe('m1');
    });

    it('cuenta nueva en 0', () => {
        expect(account.balance).toBe(0);
        expect(() => buildAccount({ type: 'x', partyId: 'p' })).toThrow();
    });
});
