// Cloud Functions (fase S0): administración de usuarios sobre Firebase Auth.
// El rol se guarda como custom claim (`role`) y como copia en users/{uid}.role para mostrar.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { normalizeUsername, usernameToEmail } from './usernames.js';

initializeApp();
setGlobalOptions({ region: 'us-central1', maxInstances: 5 });

const ROLES = ['admin', 'operator'];

const assertAdmin = async (request) => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Tenés que iniciar sesión.');
    const snap = await getFirestore().doc(`users/${uid}`).get();
    const me = snap.data() || {};
    const isAdmin = me.active !== false && (request.auth.token.role === 'admin' || me.role === 'admin');
    if (!isAdmin) throw new HttpsError('permission-denied', 'Solo un administrador puede hacer esto.');
    return uid;
};

const assertPassword = (password) => {
    if (typeof password !== 'string' || password.length < 6) {
        throw new HttpsError('invalid-argument', 'La contraseña debe tener al menos 6 caracteres.');
    }
};

export const adminCreateUser = onCall(async (request) => {
    const by = await assertAdmin(request);
    const { name, lastName = '', username, password, role = 'operator' } = request.data || {};
    const user = normalizeUsername(username);
    if (!name || !user) throw new HttpsError('invalid-argument', 'Nombre y usuario son obligatorios.');
    if (!ROLES.includes(role)) throw new HttpsError('invalid-argument', 'Rol inválido.');
    assertPassword(password);

    const db = getFirestore();
    const taken = await db.collection('users').where('username', '==', user).limit(1).get();
    if (!taken.empty && taken.docs[0].data().active !== false) {
        throw new HttpsError('already-exists', 'Ya existe un usuario con ese nombre.');
    }

    let record;
    try {
        record = await getAuth().createUser({
            email: usernameToEmail(user),
            password,
            displayName: `${name} ${lastName}`.trim(),
        });
    } catch (e) {
        if (e.code === 'auth/email-already-exists') throw new HttpsError('already-exists', 'Ya existe un usuario con ese nombre.');
        throw new HttpsError('internal', 'No se pudo crear el usuario.');
    }
    await getAuth().setCustomUserClaims(record.uid, { role });
    await db.doc(`users/${record.uid}`).set({
        name, lastName, username: user, role, active: true,
        email: record.email, authUid: record.uid,
        createdAt: new Date().toISOString(), createdBy: by,
    });
    return { uid: record.uid };
});

export const adminUpdateUser = onCall(async (request) => {
    const by = await assertAdmin(request);
    const { uid, password, role, active } = request.data || {};
    if (!uid || typeof uid !== 'string') throw new HttpsError('invalid-argument', 'Falta el usuario.');
    if (uid === by && (active === false || (role && role !== 'admin'))) {
        throw new HttpsError('failed-precondition', 'No podés darte de baja ni quitarte el rol de administrador a vos mismo.');
    }

    const auth = getAuth();
    const updates = {};
    const authUpdates = {};
    if (password !== undefined) {
        assertPassword(password);
        authUpdates.password = password;
        updates.password = FieldValue.delete(); // paso A: ya no queda en texto plano para este usuario
    }
    if (active !== undefined) {
        authUpdates.disabled = !active;
        updates.active = !!active;
    }
    if (role !== undefined) {
        if (!ROLES.includes(role)) throw new HttpsError('invalid-argument', 'Rol inválido.');
        updates.role = role;
    }
    try {
        if (Object.keys(authUpdates).length) await auth.updateUser(uid, authUpdates);
        if (role !== undefined) await auth.setCustomUserClaims(uid, { role });
        if (active === false) await auth.revokeRefreshTokens(uid);
    } catch (e) {
        if (e.code === 'auth/user-not-found') {
            throw new HttpsError('not-found', 'Ese usuario todavía no tiene cuenta. Corré la migración de usuarios.');
        }
        throw new HttpsError('internal', 'No se pudo actualizar el usuario.');
    }
    await getFirestore().doc(`users/${uid}`).set({ ...updates, updatedAt: new Date().toISOString(), updatedBy: by }, { merge: true });
    return { ok: true };
});
