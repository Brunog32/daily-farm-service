import { describe, it, expect } from 'vitest';
import fs from 'node:fs';

describe('functions/usernames.js', () => {
    it('es igual a src/domain/usernames.js (salvo el comentario de cabecera)', () => {
        const body = (p) => fs.readFileSync(p, 'utf8').split('\n').filter((l) => !l.startsWith('//')).join('\n').trim();
        expect(body('functions/usernames.js')).toBe(body('src/domain/usernames.js'));
    });
});
