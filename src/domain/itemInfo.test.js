import { describe, it, expect } from 'vitest';
import { isPerTamboItem, baseItemName, itemInfoKey, ITEM_TYPE_SPECS, matchingParts } from './itemInfo.js';

describe('ítems según tambo', () => {
    it('detecta "(según tambo)" con o sin tilde y mayúsculas, y los de la planilla', () => {
        expect(isPerTamboItem('Bomba de vacio (según tambo)')).toBe(true);
        expect(isPerTamboItem('PAQUETE DE FILTROS (SEGUN TAMBO)')).toBe(true);
        expect(isPerTamboItem('Motor electrico (según bomba de vacio)')).toBe(true);
        expect(isPerTamboItem({ name: 'PEZONERAS', specKey: 'PEZONERAS' })).toBe(true);
        expect(isPerTamboItem('VACUOMETRO')).toBe(false);
        expect(isPerTamboItem(null)).toBe(false);
    });
    it('nombre base y clave', () => {
        expect(baseItemName('Bomba centrifiga (según tambo)')).toBe('bomba centrifiga');
        expect(itemInfoKey('Filtro molecular (segun tambo)')).toBe('filtro-molecular');
        expect(itemInfoKey({ name: 'X', infoKey: 'custom' })).toBe('custom');
    });
    it('todos los "según tambo" del checklist actual tienen texto', () => {
        const items = ['PAQUETE DE FILTROS (SEGUN TAMBO)', 'Reductora de dosificacion (según tambo)', 'Agitador completo (según tambo)',
            'Forzador (según tambo)', 'Gas refrigerante (según tambo)', 'Filtro molecular (segun tambo)', 'Bomba de vacio (según tambo)',
            'Motor electrico (según bomba de vacio)', 'Bomba de agua sumergible (según tambo)', 'Bomba de lavado (según tambo)',
            'Bomba centrifiga (según tambo)', 'Resistencias (según tambo)'];
        for (const it of items) expect(ITEM_TYPE_SPECS[itemInfoKey(it)], it).toBeTruthy();
    });
    it('encuentra los repuestos del tambo que coinciden', () => {
        const parts = [{ name: 'Bomba de vacío', model: 'DeLaval DVP 1250' }, { name: 'Pezonera', model: 'Silicona' }];
        expect(matchingParts('Bomba de vacio (según tambo)', parts)).toEqual([parts[0]]);
        expect(matchingParts('Forzador (según tambo)', parts)).toEqual([]);
    });
});
