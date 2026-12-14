import { describe, it, expect } from 'vitest';
import { validateClient, groupTambosByOwner, tamboClientLabel } from './clients.js';

describe('clientes', () => {
    it('valida y normaliza', () => {
        const r = validateClient({ legalName: ' Don Jacinto SA ', cuit: '33-69345023-9', taxCondition: 'RI' });
        expect(r.ok).toBe(true);
        expect(r.value.cuit).toBe('33693450239');
        expect(r.value.legalName).toBe('Don Jacinto SA');
        expect(r.value.active).toBe(true);
    });
    it('marca errores', () => {
        const r = validateClient({ legalName: '', cuit: '1', taxCondition: 'X' });
        expect(r.ok).toBe(false);
        expect(Object.keys(r.errors).sort()).toEqual(['cuit', 'legalName', 'taxCondition']);
    });
    it('agrupa tambos por dueño (texto libre)', () => {
        const g = groupTambosByOwner([
            { id: 'a', owner: 'Don Jacinto' }, { id: 'b', owner: 'don  jacinto ' }, { id: 'c', owner: 'Otro' }, { id: 'd' },
        ]);
        expect(g[0]).toEqual({ owner: 'Don Jacinto', tamboIds: ['a', 'b'] });
        expect(g).toHaveLength(3);
    });
    it('tambo sin cliente sigue mostrándose', () => {
        expect(tamboClientLabel({ name: 'T' })).toBe('Sin cliente asignado');
        expect(tamboClientLabel({ clientId: 'c', clientName: 'X SA' })).toBe('X SA');
    });
});

import { tamboClientPatch, filterClients, pendingMigrationGroups } from './clients.js';

describe('helpers de clientes (S1)', () => {
    it('tamboClientPatch denormaliza id y razón social; null desasigna', () => {
        expect(tamboClientPatch({ id: 'c1', legalName: 'Lechería SA', cuit: '1' })).toEqual({ clientId: 'c1', clientName: 'Lechería SA' });
        expect(tamboClientPatch(null)).toEqual({ clientId: null, clientName: null });
    });
    it('filterClients busca por nombre o CUIT con guiones', () => {
        const list = [{ legalName: 'Don Jacinto SRL', cuit: '30712345678' }, { legalName: 'La Esperanza', cuit: '20111222333' }];
        expect(filterClients(list, 'jacinto')).toEqual([list[0]]);
        expect(filterClients(list, '20-111')).toEqual([list[1]]);
        expect(filterClients(list, '')).toEqual(list);
    });
    it('pendingMigrationGroups ignora los tambos ya asignados', () => {
        const tambos = [{ id: 't1', owner: 'Pérez' }, { id: 't2', owner: 'perez ' }, { id: 't3', owner: 'Pérez', clientId: 'c1' }];
        expect(pendingMigrationGroups(tambos)).toEqual([{ owner: 'Pérez', tamboIds: ['t1', 't2'] }]);
    });
});
