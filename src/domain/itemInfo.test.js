import { describe, it, expect } from 'vitest';
import { isPerTamboItem, baseItemName, matchingParts } from './itemInfo.js';

describe('ítems según tambo', () => {
    it('detecta "(según tambo)" con o sin tilde y mayúsculas, y los de la planilla', () => {
        expect(isPerTamboItem('Bomba de vacio (según tambo)')).toBe(true);
        expect(isPerTamboItem('PAQUETE DE FILTROS (SEGUN TAMBO)')).toBe(true);
        expect(isPerTamboItem('Motor electrico (según bomba de vacio)')).toBe(true);
        expect(isPerTamboItem({ name: 'PEZONERAS', specKey: 'PEZONERAS' })).toBe(true);
        expect(isPerTamboItem('VACUOMETRO')).toBe(false);
        expect(isPerTamboItem(null)).toBe(false);
    });
    it('nombre base', () => {
        expect(baseItemName('Bomba centrifiga (según tambo)')).toBe('bomba centrifiga');
        expect(baseItemName('Filtro molecular (segun tambo):')).toBe('filtro molecular');
    });
    it('encuentra los repuestos del tambo que coinciden', () => {
        const parts = [{ name: 'Bomba de vacío', model: 'DeLaval DVP 1250' }, { name: 'Pezonera', model: 'Silicona' }];
        expect(matchingParts('Bomba de vacio (según tambo)', parts)).toEqual([parts[0]]);
        expect(matchingParts('Forzador (según tambo)', parts)).toEqual([]);
    });
});
