import { describe, it, expect } from 'vitest';
import { validateGeo, parseCoords, mapsUrl, validateDistanceKm } from './geo.js';

describe('validateGeo', () => {
    it('acepta coma decimal y redondea a 6 decimales', () => {
        expect(validateGeo('-31,4201234', '-64.1888889')).toEqual({ value: { lat: -31.420123, lng: -64.188889 }, errors: {}, ok: true });
    });
    it('vacío es válido (sin coordenadas)', () => {
        expect(validateGeo('', '')).toMatchObject({ value: null, ok: true });
    });
    it('rechaza fuera de rango o a medias', () => {
        expect(validateGeo('95', '10').errors.lat).toBeTruthy();
        expect(validateGeo('-31', '-190').errors.lng).toBeTruthy();
        expect(validateGeo('-31', '').ok).toBe(false);
    });
});

describe('parseCoords', () => {
    it('par de números', () => expect(parseCoords('-31.42, -64.18')).toEqual({ lat: -31.42, lng: -64.18 }));
    it('link con @lat,lng', () => {
        expect(parseCoords('https://www.google.com/maps/place/Tambo/@-31.4201,-64.1888,15z/data=x'))
            .toEqual({ lat: -31.4201, lng: -64.1888 });
    });
    it('link con !3d!4d (prioridad sobre @, es el punto marcado)', () => {
        expect(parseCoords('https://www.google.com/maps/place/X/@-31.5,-64.5,12z/data=!3m1!4b1!4m6!3d-31.4201!4d-64.1888'))
            .toEqual({ lat: -31.4201, lng: -64.1888 });
    });
    it('link con ?q= o ?query=', () => {
        expect(parseCoords('https://maps.google.com/?q=-31.42,-64.18')).toEqual({ lat: -31.42, lng: -64.18 });
        expect(parseCoords('https://www.google.com/maps/search/?api=1&query=-31.42%2C-64.18')).toEqual({ lat: -31.42, lng: -64.18 });
    });
    it('link corto o texto sin coordenadas: null', () => {
        expect(parseCoords('https://maps.app.goo.gl/abc123')).toBeNull();
        expect(parseCoords('Villa María')).toBeNull();
        expect(parseCoords('')).toBeNull();
    });
});

describe('mapsUrl', () => {
    it('por coordenadas', () => {
        expect(mapsUrl({ geo: { lat: -31.42, lng: -64.18 } })).toBe('https://www.google.com/maps/search/?api=1&query=-31.42,-64.18');
    });
    it('sin coordenadas busca por localidad', () => {
        expect(mapsUrl({ locality: 'Villa María', province: 'Córdoba' }))
            .toBe('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Villa María, Córdoba, Argentina'));
    });
    it('tambo viejo con solo `location`', () => {
        expect(mapsUrl({ location: 'Rafaela' })).toContain(encodeURIComponent('Rafaela, Argentina'));
    });
    it('sin nada: null', () => expect(mapsUrl({})).toBeNull());
});

describe('validateDistanceKm', () => {
    it('acepta y redondea a un decimal', () => expect(validateDistanceKm('213,46')).toEqual({ value: 213.5, ok: true }));
    it('vacío es null', () => expect(validateDistanceKm('')).toEqual({ value: null, ok: true }));
    it('rechaza negativos y absurdos', () => {
        expect(validateDistanceKm('-1').ok).toBe(false);
        expect(validateDistanceKm('5000').ok).toBe(false);
        expect(validateDistanceKm('abc').ok).toBe(false);
    });
});
