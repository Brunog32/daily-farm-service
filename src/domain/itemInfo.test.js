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

describe('componentValueText', () => {
    it('valor / descripción de lo instalado, sin repetir; vacío si no hay nada cargado', async () => {
        const { componentValueText } = await import('./itemInfo.js');
        const parts = [
            { label: 'Bomba de vacío', value: '1250 l/min', brand: 'DeLaval' },
            { label: 'Bomba de vacio', value: '1250 l/min' },
            { label: 'Forzador', value: '', brand: 'X' },
            { label: 'Resistencias', value: '2 x 3000 W' },
        ];
        expect(componentValueText('Bomba de vacio (según tambo)', parts)).toBe('1250 l/min');
        expect(componentValueText('Forzador (según tambo)', parts)).toBe('');
        expect(componentValueText('Resistencias (según tambo)', parts)).toBe('2 x 3000 W');
        expect(componentValueText('Bomba de lavado (según tambo)', parts)).toBe('');
    });
});
