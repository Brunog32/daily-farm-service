// Firebase Auth necesita un email. Para no cambiar la UX de "usuario + contraseña",
// cada usuario tiene un email sintético derivado de su nombre de usuario.
// Lo usan la app (login) y los scripts de migración: no cambiar sin migrar las cuentas.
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
