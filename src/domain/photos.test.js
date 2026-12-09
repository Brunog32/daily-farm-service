import { describe, it, expect } from 'vitest';
import { fitWithin } from './photos.js';

describe('fitWithin', () => {
    it('achica respetando proporción', () => {
        expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
        expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
    });
    it('no agranda', () => {
        expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
    });
    it('rechaza dimensiones inválidas', () => {
        expect(() => fitWithin(0, 10, 100)).toThrow();
    });
});
