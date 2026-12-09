import { describe, it, expect } from 'vitest';
import { usernameToEmail, normalizeUsername } from './usernames.js';

describe('usernames', () => {
    it('arma el email sintético', () => {
        expect(usernameToEmail('Octavio')).toBe('octavio@dfs.local');
        expect(usernameToEmail('  José María ')).toBe('jose-maria@dfs.local');
        expect(normalizeUsername('juan.perez_2')).toBe('juan.perez_2');
    });
    it('no acepta vacío', () => {
        expect(() => usernameToEmail('  ')).toThrow();
    });
});
