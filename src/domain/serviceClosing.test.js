import { describe, it, expect } from 'vitest';
import { emptyClosing, validateClosing, laborHours, computeLaborPrice, newPending, pendingsToPersist, closingSummary } from './serviceClosing.js';

describe('validateClosing', () => {
    const ok = { trips: 1, hours: 3.5, peopleCount: 2, pendings: [] };
    it('cierre completo es válido', () => expect(validateClosing(ok)).toEqual({ ok: true, errors: {} }));
    it('el cierre vacío pide horas y personas (movilidad arranca en 1)', () => {
        const r = validateClosing(emptyClosing());
        expect(r.ok).toBe(false);
        expect(Object.keys(r.errors).sort()).toEqual(['hours', 'peopleCount']);
    });
    it('horas: 0,5 a 24 en pasos de media hora', () => {
        expect(validateClosing({ ...ok, hours: 0 }).errors.hours).toBeTruthy();
        expect(validateClosing({ ...ok, hours: 24.5 }).errors.hours).toBeTruthy();
        expect(validateClosing({ ...ok, hours: 1.25 }).errors.hours).toBeTruthy();
        expect(validateClosing({ ...ok, hours: 24 }).ok).toBe(true);
    });
    it('personas ≥ 1 y entero; movilidad ≥ 0', () => {
        expect(validateClosing({ ...ok, peopleCount: 0 }).errors.peopleCount).toBeTruthy();
        expect(validateClosing({ ...ok, peopleCount: 1.5 }).errors.peopleCount).toBeTruthy();
        expect(validateClosing({ ...ok, trips: 0 }).ok).toBe(true);
        expect(validateClosing({ ...ok, trips: -1 }).errors.trips).toBeTruthy();
    });
    it('no deja pendientes vacíos', () => {
        expect(validateClosing({ ...ok, pendings: [{ text: '  ' }] }).errors.pendings).toBeTruthy();
    });
});

describe('cálculos', () => {
    it('horas-hombre', () => {
        expect(laborHours({ hours: 3.5, peopleCount: 2 })).toBe(7);
        expect(laborHours({})).toBeNull();
    });
    it('precio del trabajo de la planilla de Don Jacinto (enero y mayo)', () => {
        // 12 h × $74.000 + 1 × 213 km × $2.000 = $1.314.000
        expect(computeLaborPrice({ hours: 12, trips: 1, distanceKm: 213, hourlyRateCents: 7_400_000, kmRateCents: 200_000 }).total)
            .toBe(131_400_000);
        // 22 h × $84.000 + 1 × 213 × $2.400 = $2.359.200
        expect(computeLaborPrice({ hours: 22, trips: 1, distanceKm: 213, hourlyRateCents: 8_400_000, kmRateCents: 240_000 }))
            .toEqual({ laborAmount: 184_800_000, travelAmount: 51_120_000, total: 235_920_000 });
    });
    it('tarifas en float o valores negativos: error', () => {
        expect(() => computeLaborPrice({ hours: 1, trips: 1, distanceKm: 1, hourlyRateCents: 10.5, kmRateCents: 1 })).toThrow();
        expect(() => computeLaborPrice({ hours: -1, trips: 1, distanceKm: 1, hourlyRateCents: 1, kmRateCents: 1 })).toThrow();
    });
});

describe('pendientes', () => {
    const now = new Date('2026-12-14T12:00:00Z');
    it('newPending recorta el texto y arranca abierto', () => {
        const p = newPending('  Cambiar pezoneras ', 'juan', now);
        expect(p).toMatchObject({ text: 'Cambiar pezoneras', status: 'open', createdBy: 'juan', createdAt: now.toISOString() });
        expect(p.id).toMatch(/^p_/);
    });
    it('pendingsToPersist: crea los abiertos y resuelve los anteriores marcados', () => {
        const closing = {
            pendings: [
                { id: 'a', text: 'Revisar bomba', status: 'open', createdAt: 'x', createdBy: 'juan' },
                { id: 'b', text: 'Ya hecho', status: 'done' },
                { id: 'c', text: '   ' },
            ],
            resolvedPendingIds: ['old1', 'old1', 'old2'],
        };
        const r = pendingsToPersist(closing, 'srv_1', now);
        expect(r.create).toEqual([{ id: 'a', data: { text: 'Revisar bomba', priority: 'normal', status: 'open', originServiceId: 'srv_1', createdAt: 'x', createdBy: 'juan' } }]);
        expect(r.resolve.map((x) => x.id)).toEqual(['old1', 'old2']);
        expect(r.resolve[0].data).toEqual({ status: 'done', resolvedAt: now.toISOString(), resolvedInServiceId: 'srv_1' });
    });
    it('service viejo sin cierre: nada que persistir', () => {
        expect(pendingsToPersist(undefined, 's')).toEqual({ create: [], resolve: [] });
    });
});

describe('closingSummary', () => {
    it('resume con coma decimal y singular/plural', () => {
        expect(closingSummary({ hours: 2.5, peopleCount: 1, trips: 2 })).toBe('2,5 h · 1 persona · 2 viajes');
    });
    it('service viejo: null', () => expect(closingSummary(undefined)).toBeNull());
});

describe('closingRecord', () => {
    it('arma lo que se guarda, con la distancia del tambo y textos limpios', async () => {
        const { closingRecord } = await import('./serviceClosing');
        const r = closingRecord({ trips: 1, hours: 2.5, peopleCount: 2, pendings: [{ id: 'a', text: ' x ' }], notes: ' n ' }, { distanceKm: 120 });
        expect(r).toMatchObject({ trips: 1, hours: 2.5, peopleCount: 2, laborHours: 5, distanceKmUsed: 120, notes: 'n', photos: [], resolvedPendingIds: [] });
        expect(r.pendings[0].text).toBe('x');
        expect(closingRecord({ trips: 0, hours: 1, peopleCount: 1 }).distanceKmUsed).toBe(null);
    });
});
