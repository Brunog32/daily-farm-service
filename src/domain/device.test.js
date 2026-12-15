import { describe, it, expect } from 'vitest';
import { deviceClassForWidth } from './device.js';

describe('deviceClassForWidth', () => {
    it('cortes del prototipo', () => {
        expect(deviceClassForWidth(1920)).toBe('desktop');
        expect(deviceClassForWidth(1367)).toBe('desktop');
        expect(deviceClassForWidth(1366)).toBe('tablet');
        expect(deviceClassForWidth(1025)).toBe('tablet');
        expect(deviceClassForWidth(1024)).toBe('mobile');
        expect(deviceClassForWidth(375)).toBe('mobile');
    });
});
