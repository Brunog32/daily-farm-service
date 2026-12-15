// Datos del establecimiento (M1/M9): tambo, instalaciones (componentes con fotos) y pendientes.
// Las escrituras no se esperan cuando no hace falta, así funcionan sin señal (Firestore las encola).
import {
    arrayRemove, arrayUnion, collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, updateDoc, writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { pendingsToPersist } from '../domain/serviceClosing';

const byCreatedDesc = (a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''));

export const watchTambo = (id, cb, onError) =>
    onSnapshot(doc(db, 'tambos', id), (s) => cb(s.exists() ? { id: s.id, ...s.data() } : null), onError);

export const updateTambo = (id, patch) =>
    updateDoc(doc(db, 'tambos', id), { ...patch, updatedAt: new Date().toISOString() });

// ---------- Instalaciones: componentes del tambo (planilla + repuestos/insumos, con fotos) ----------

export const watchComponents = (tamboId, cb) =>
    onSnapshot(collection(db, 'tambos', tamboId, 'components'), (s) => {
        cb(s.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, (e) => { console.warn('components', e); cb([]); });

export const newComponentId = (tamboId) => `manual-${doc(collection(db, 'tambos', tamboId, 'components')).id}`;

/** Alta o edición a mano (técnico o admin). Sin await en la UI: funciona sin señal. */
export const saveComponent = (tamboId, componentId, clean, user, { isNew = false } = {}) => {
    const now = new Date().toISOString();
    const data = { ...clean, updatedAt: now, updatedBy: user || '' };
    if (isNew) Object.assign(data, { source: 'manual', photos: [], missingFromPlanilla: false, order: 1e6, createdAt: now });
    return setDoc(doc(db, 'tambos', tamboId, 'components', componentId), data, { merge: true });
};

export const addComponentPhotos = (tamboId, componentId, refs) =>
    setDoc(doc(db, 'tambos', tamboId, 'components', componentId), { photos: arrayUnion(...refs), updatedAt: new Date().toISOString() }, { merge: true });

export const removeComponentPhoto = (tamboId, componentId, photo) =>
    updateDoc(doc(db, 'tambos', tamboId, 'components', componentId), { photos: arrayRemove(photo) });

export const deleteComponent = (tamboId, componentId) => deleteDoc(doc(db, 'tambos', tamboId, 'components', componentId));

// ---------- Pendientes del tambo ----------

/** Todos los pendientes del tambo (abiertos primero, después los resueltos más recientes). */
export const watchPendings = (tamboId, cb) =>
    onSnapshot(collection(db, 'tambos', tamboId, 'pendings'), (s) => {
        const all = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byCreatedDesc);
        cb(all);
    }, (e) => { console.warn('pendings', e); cb([]); });

export const resolvePending = (tamboId, pendingId, serviceId = null) =>
    updateDoc(doc(db, 'tambos', tamboId, 'pendings', pendingId), {
        status: 'done', resolvedAt: new Date().toISOString(), resolvedInServiceId: serviceId,
    });

export const reopenPending = (tamboId, pendingId) =>
    updateDoc(doc(db, 'tambos', tamboId, 'pendings', pendingId), { status: 'open', resolvedAt: null, resolvedInServiceId: null });

/** Al finalizar un service: crea sus pendientes abiertos y resuelve los anteriores marcados. */
export const persistServicePendings = (tamboId, serviceId, closing) => {
    const { create, resolve } = pendingsToPersist(closing, serviceId);
    if (!tamboId || (!create.length && !resolve.length)) return Promise.resolve();
    const b = writeBatch(db);
    create.forEach(({ id, data }) => b.set(doc(db, 'tambos', tamboId, 'pendings', id), { ...data, syncedAt: serverTimestamp() }));
    resolve.forEach(({ id, data }) => b.update(doc(db, 'tambos', tamboId, 'pendings', id), data));
    return b.commit();
};
