// COPIA de src/domain/usernames.js (las Functions se despliegan solas, sin acceso a src/).
// Un test (functions/test/usernames.test.js) verifica que sean iguales.
export const AUTH_EMAIL_DOMAIN = 'dfs.local';

export const normalizeUsername = (value) =>
    String(value ?? '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '') // saca tildes
        .replace(/[^a-z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '');

export const usernameToEmail = (value) => {
    const username = normalizeUsername(value);
    if (!username) throw new Error('Usuario vacío');
    return `${username}@${AUTH_EMAIL_DOMAIN}`;
};
