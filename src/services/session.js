// Sesión de usuario sobre Firebase Auth (fase S0, paso A).
//
// - El login usa Firebase Auth con un email sintético derivado del usuario (src/domain/usernames.js),
//   así la pantalla sigue pidiendo "usuario + contraseña" como hoy.
// - `df_user` en localStorage queda solo como CACHÉ visual (nombre, rol para el menú). Nunca autoriza:
//   eso lo hacen las reglas de Firestore/Storage con el token de Auth.
// - Paso A: si el usuario todavía no tiene cuenta en Auth, se permite el login viejo (LEGACY_LOGIN)
//   y las sesiones viejas no se cortan (un técnico offline no puede volver a loguearse sin señal).
// - Paso B (VITE_AUTH_STEP=B en el .env del ambiente): sin login viejo y la sesión de Auth es obligatoria.
//   Va junto con las reglas estrictas (firestore.rules, legacyMode() = false). Se decide por ambiente
//   para no pasar producción al paso B sin el OK explícito (plan 0.6).
import { signInWithEmailAndPassword, signOut, onAuthStateChanged } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { auth, db } from './firebase';
import { usernameToEmail } from '../domain/usernames';

export const AUTH_STEP = (import.meta.env?.VITE_AUTH_STEP || 'A').toUpperCase() === 'B' ? 'B' : 'A';
export const LEGACY_LOGIN = AUTH_STEP === 'A';
export const REQUIRE_AUTH_SESSION = AUTH_STEP === 'B';
export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';

const CACHE_KEY = 'df_user';
const LEGACY_FALLBACK_CODES = ['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password', 'auth/invalid-email', 'auth/user-disabled'];

export const getCachedUser = () => {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; }
};
const setCachedUser = (u) => localStorage.setItem(CACHE_KEY, JSON.stringify(u));
export const clearCachedUser = () => localStorage.removeItem(CACHE_KEY);

const toCache = (id, data, extra = {}) => ({
    id,
    name: data.name,
    lastName: data.lastName || '',
    username: data.username || data.name, // fallback para usuarios viejos
    role: data.role || 'operator',
    img: data.img || '',
    ...extra,
});

export class LoginError extends Error {}

const legacyLogin = async (username, password) => {
    const usernameLower = username.toLowerCase().trim();
    let snap = await getDocs(query(collection(db, 'users'), where('username', '==', usernameLower), where('password', '==', password)));
    if (snap.empty) {
        const nameNormal = username.trim();
        const nameCapitalized = nameNormal.charAt(0).toUpperCase() + nameNormal.slice(1).toLowerCase();
        snap = await getDocs(query(collection(db, 'users'), where('name', 'in', [nameNormal, nameCapitalized]), where('password', '==', password)));
    }
    if (snap.empty) return null;
    const d = snap.docs[0];
    if (d.data().active === false) return null;
    return toCache(d.id, d.data(), { legacy: true });
};

/** Inicia sesión. Devuelve el usuario cacheado o lanza LoginError con un mensaje para mostrar. */
export const login = async (username, password) => {
    let email;
    try { email = usernameToEmail(username); } catch { throw new LoginError('Ingresá tu usuario.'); }

    try {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        const snap = await getDoc(doc(db, 'users', cred.user.uid));
        const data = snap.exists() ? snap.data() : {};
        if (data.active === false) {
            await signOut(auth);
            throw new LoginError('Tu usuario está dado de baja. Hablá con un administrador.');
        }
        const user = toCache(cred.user.uid, data);
        setCachedUser(user);
        reportAppVersion(cred.user.uid);
        return user;
    } catch (err) {
        if (err instanceof LoginError) throw err;
        if (err.code === 'auth/network-request-failed') throw new LoginError('Sin conexión. El primer ingreso necesita internet.');
        if (err.code === 'auth/too-many-requests') throw new LoginError('Demasiados intentos. Esperá unos minutos.');
        if (!LEGACY_LOGIN || !LEGACY_FALLBACK_CODES.includes(err.code)) {
            console.error('Login error:', err);
            throw new LoginError(LEGACY_FALLBACK_CODES.includes(err.code)
                ? 'Credenciales incorrectas. Verifica tu usuario y contraseña.'
                : 'Error de conexión. Intente de nuevo.');
        }
    }

    // Paso A: usuario todavía sin cuenta en Auth.
    const user = await legacyLogin(username, password);
    if (!user) throw new LoginError('Credenciales incorrectas. Verifica tu usuario y contraseña.');
    setCachedUser(user);
    return user;
};

export const logout = async () => {
    try { await signOut(auth); } finally { clearCachedUser(); }
};

/** Registra qué versión de la app usa cada uno (para saber cuándo se puede pasar al paso B). */
const reportAppVersion = (uid) => {
    updateDoc(doc(db, 'users', uid), { appVersion: APP_VERSION, lastSeenAt: new Date().toISOString() })
        .catch((e) => console.warn('No se pudo registrar appVersion', e));
};

/**
 * Mantiene la caché sincronizada con Auth y con users/{uid} (rol, baja).
 * `onSignedOut` se llama cuando hay que mandar al usuario al login.
 */
export const watchSession = (onSignedOut) => {
    let unsubUser = null;
    let reported = false;
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
        unsubUser?.();
        unsubUser = null;
        if (!fbUser) {
            const cached = getCachedUser();
            // Paso B: sin sesión de Auth no hay acceso (también las sesiones del login viejo).
            if (cached && REQUIRE_AUTH_SESSION && navigator.onLine) {
                clearCachedUser();
                onSignedOut();
            }
            return;
        }
        if (!reported) { reportAppVersion(fbUser.uid); reported = true; }
        unsubUser = onSnapshot(doc(db, 'users', fbUser.uid), (snap) => {
            if (!snap.exists()) return;
            const data = snap.data();
            if (data.active === false) {
                logout().finally(onSignedOut);
                return;
            }
            setCachedUser(toCache(fbUser.uid, data));
        }, (e) => console.warn('users/{uid} listener', e));
    });
    return () => { unsubUser?.(); unsubAuth(); };
};
