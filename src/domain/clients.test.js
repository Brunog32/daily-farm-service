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
