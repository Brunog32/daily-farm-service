// Datos del establecimiento (M1/M9): tambo, repuestos e insumos con fotos, y pendientes.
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

// ---------- Repuestos e insumos del tambo ----------

export const watchParts = (tamboId, cb) =>
    onSnapshot(collection(db, 'tambos', tamboId, 'parts'), (s) => {
        cb(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.name).localeCompare(String(b.name), 'es')));
    }, (e) => { console.warn('parts', e); cb([]); });

export const newPartId = (tamboId) => doc(collection(db, 'tambos', tamboId, 'parts')).id;

export const savePart = (tamboId, partId, data, user) => {
    const clean = {
        name: String(data.name || '').trim(),
        kind: data.kind === 'insumo' ? 'insumo' : 'repuesto',
        brand: String(data.brand || '').trim(),
        model: String(data.model || '').trim(),
        quantity: data.quantity === '' || data.quantity == null ? null : Number(data.quantity),
        notes: String(data.notes || '').trim(),
        updatedAt: new Date().toISOString(),
        updatedBy: user || '',
    };
    return setDoc(doc(db, 'tambos', tamboId, 'parts', partId), clean, { merge: true });
};

export const addPartPhotos = (tamboId, partId, refs) =>
    setDoc(doc(db, 'tambos', tamboId, 'parts', partId), { photos: arrayUnion(...refs), updatedAt: new Date().toISOString() }, { merge: true });

export const removePartPhoto = (tamboId, partId, photo) =>
    updateDoc(doc(db, 'tambos', tamboId, 'parts', partId), { photos: arrayRemove(photo) });

export const deletePart = (tamboId, partId) => deleteDoc(doc(db, 'tambos', tamboId, 'parts', partId));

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
