// ABM de usuarios. Crear cuentas y cambiar contraseñas de otros requiere Admin SDK,
// por eso pasa por Cloud Functions (functions/index.js).
import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';

const call = async (name, data) => {
    try {
        const res = await httpsCallable(functions, name)(data);
        return res.data;
    } catch (err) {
        // Mensajes de HttpsError ya vienen en español desde la Function.
        throw new Error(err.message || 'Error al llamar al servidor');
    }
};

export const createUser = (data) => call('adminCreateUser', data);
export const setUserPassword = (uid, password) => call('adminUpdateUser', { uid, password });
export const setUserActive = (uid, active) => call('adminUpdateUser', { uid, active });
export const setUserRole = (uid, role) => call('adminUpdateUser', { uid, role });
