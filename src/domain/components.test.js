import { describe, expect, it } from 'vitest';
import {
    cellText, parsePlanillaSheets, specsToSheets, planillaSync, partToComponent, cleanComponentEdit,
    validateComponentEdit, groupBySystem, filterComponents, componentsToSpecs, OTHER_SYSTEM,
} from './components';

const sheets = [
    { name: 'EQUIPO DE ORDEÑE', rows: [['', 'TITULO', ''], [null, 'Bomba de vacío:', 'DeLaval 1600'], [null, 'Pezoneras', ''], [null, 'Pezoneras', 'Silicona'], [null, 'x', 'DESCRIPCION']] },
    { name: 'EQUIPO DE FRIO', rows: [[], [null, { richText: [{ text: 'Gas ' }, { text: 'refrigerante' }] }, { result: 'R404A' }]] },
    { name: 'VACIA', rows: [[], [null, '', 'algo']] },
];

describe('parsePlanillaSheets', () => {
    const { rows, specs, totalFields } = parsePlanillaSheets(sheets);
    it('lee campo (B) y valor (C), saltea encabezado y filas DESCRIPCION', () => {
        expect(totalFields).toBe(4);
        expect(rows[0]).toMatchObject({ id: 'equipo-de-ordene--bomba-de-vacio', system: 'EQUIPO DE ORDEÑE', label: 'Bomba de vacío', value: 'DeLaval 1600', order: 0 });
    });
    it('ids estables y únicos aunque se repita el campo', () => {
        expect(rows[1].id).toBe('equipo-de-ordene--pezoneras');
        expect(rows[2].id).toBe('equipo-de-ordene--pezoneras-2');
    });
    it('rich text y fórmulas', () => {
        expect(rows[3]).toMatchObject({ label: 'Gas refrigerante', value: 'R404A' });
    });
    it('specs en el formato viejo, sin hojas vacías', () => {
        expect(Object.keys(specs)).toEqual(['EQUIPO DE ORDEÑE', 'EQUIPO DE FRIO']);
    });
    it('las specs viejas vuelven a dar las mismas filas (migración)', () => {
        expect(parsePlanillaSheets(specsToSheets(specs)).rows.map((r) => r.id)).toEqual(rows.map((r) => r.id));
    });
});

describe('cellText', () => {
    it('vacíos, números y links', () => {
        expect(cellText(null)).toBe('');
        expect(cellText(3.5)).toBe('3.5');
        expect(cellText({ text: 'link', hyperlink: 'http://x' })).toBe('link');
    });
});

describe('planillaSync', () => {
    const meta = { planillaId: 'p2', now: '2026-12-14T10:00:00Z', user: 'admin' };
    const rows = parsePlanillaSheets(sheets).rows;
    it('primera vez: todo nuevo, tipo dato, sin fotos', () => {
        const r = planillaSync(rows, [], meta);
        expect(r.stats).toEqual({ added: 4, updated: 0, missing: 0 });
        expect(r.writes[0].data).toMatchObject({ kind: 'dato', photos: [], source: 'planilla', planillaId: 'p2' });
    });
    it('al reemplazar: actualiza valores, conserva fotos/marca y marca lo que falta sin borrar', () => {
        const existing = [
            { id: 'equipo-de-ordene--bomba-de-vacio', source: 'planilla', value: 'viejo', brand: 'DeLaval', photos: [{ id: 'f1' }] },
            { id: 'equipo-de-frio--compresor', source: 'planilla', value: 'X' },
            { id: 'parte-1', source: 'manual', label: 'Filtro' },
        ];
        const r = planillaSync(rows, existing, meta);
        const bomba = r.writes.find((w) => w.id === 'equipo-de-ordene--bomba-de-vacio');
        expect(bomba.isNew).toBe(false);
        expect(bomba.data.value).toBe('DeLaval 1600');
        expect(bomba.data).not.toHaveProperty('photos');
        expect(bomba.data).not.toHaveProperty('brand');
        expect(r.missing).toEqual([{ id: 'equipo-de-frio--compresor', data: { missingFromPlanilla: true, updatedAt: meta.now } }]);
        expect(r.stats).toEqual({ added: 3, updated: 1, missing: 1 });
    });
    it('valor corregido en la app: se respeta si la planilla no cambió esa fila; si cambió, gana la planilla', () => {
        const id = 'equipo-de-ordene--bomba-de-vacio';
        const same = planillaSync(rows, [{ id, source: 'planilla', value: 'Corregido', planillaValue: 'DeLaval 1600' }], meta);
        expect(same.writes[0].data).toMatchObject({ value: 'Corregido', planillaValue: 'DeLaval 1600' });
        const changed = planillaSync(rows, [{ id, source: 'planilla', value: 'Corregido', planillaValue: 'Viejo' }], meta);
        expect(changed.writes[0].data).toMatchObject({ value: 'DeLaval 1600', planillaValue: 'DeLaval 1600' });
    });

    it('lo que reaparece deja de estar marcado como faltante', () => {
        const r = planillaSync(rows, [{ id: rows[0].id, source: 'planilla', missingFromPlanilla: true }], meta);
        expect(r.writes[0].data.missingFromPlanilla).toBe(false);
    });
});

describe('edición y vistas', () => {
    it('partToComponent conserva fotos y tipo', () => {
        const c = partToComponent({ id: 'a1', name: 'Pezonera', kind: 'repuesto', brand: 'X', photos: [{ id: 'f' }] });
        expect(c.id).toBe('parte-a1');
        expect(c.data).toMatchObject({ system: OTHER_SYSTEM, label: 'Pezonera', kind: 'repuesto', photos: [{ id: 'f' }], source: 'manual' });
    });
    it('cleanComponentEdit y validate', () => {
        expect(cleanComponentEdit({ label: ' A ', kind: 'raro', quantity: '2', system: 'frio' })).toMatchObject({ label: 'A', kind: 'dato', quantity: 2, system: 'FRIO' });
        expect(validateComponentEdit({ label: '', quantity: '-1' })).toEqual({ label: expect.any(String), quantity: expect.any(String) });
    });
    it('groupBySystem respeta el orden de la planilla y deja OTROS al final', () => {
        const g = groupBySystem([
            { id: 'o', system: OTHER_SYSTEM, label: 'z' }, { id: 'b', system: 'FRIO', order: 5 }, { id: 'a', system: 'ORDEÑE', order: 1 },
        ]);
        expect(g.map((x) => x.system)).toEqual(['ORDEÑE', 'FRIO', OTHER_SYSTEM]);
    });
    it('filterComponents busca sin acentos en campo y valor (no en la marca, que no se muestra)', () => {
        const list = [{ label: 'Bomba', value: 'vacío', brand: '' }, { label: 'Gas', value: 'R22', brand: 'Freón' }];
        expect(filterComponents(list, 'vacio')).toHaveLength(1);
        expect(filterComponents(list, 'r22')[0].label).toBe('Gas');
        expect(filterComponents(list, 'freon')).toHaveLength(0);
    });
    it('componentsToSpecs: lo editado en la app gana sobre la planilla', () => {
        expect(componentsToSpecs([{ label: 'Gas', value: 'R404A' }], { Gas: 'R22', Otro: '1' })).toEqual({ Gas: 'R404A', Otro: '1' });
        expect(componentsToSpecs([], null)).toBe(null);
    });
});
