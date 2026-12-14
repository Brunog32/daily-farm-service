// Clientes (M1, solo admin): ABM y asignación de establecimientos.
// Cada tambo guarda clientId + clientName denormalizados: el técnico no puede leer `clients`.
import {
    addDoc, collection, doc, getDocs, onSnapshot, orderBy, query, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { tamboClientPatch } from '../domain/clients';

export const watchClients = (cb, onError) =>
    onSnapshot(query(collection(db, 'clients'), orderBy('legalName')), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), onError);

export const watchClient = (id, cb, onError) =>
    onSnapshot(doc(db, 'clients', id), (s) => cb(s.exists() ? { id: s.id, ...s.data() } : null), onError);

export class DuplicateCuitError extends Error {}

const assertCuitFree = async (cuit, exceptId = null) => {
    const snap = await getDocs(query(collection(db, 'clients'), where('cuit', '==', cuit)));
    const other = snap.docs.find((d) => d.id !== exceptId);
    if (other) throw new DuplicateCuitError(`Ese CUIT ya es de ${other.data().legalName}`);
};

/** Crea el cliente (valor ya validado con validateClient). Devuelve el id. */
export const createClient = async (value, user) => {
    await assertCuitFree(value.cuit);
    const now = new Date().toISOString();
    const ref = await addDoc(collection(db, 'clients'), { ...value, createdAt: now, updatedAt: now, createdBy: user || '' });
    return ref.id;
};

/** Actualiza el cliente y, si cambió la razón social, el nombre denormalizado en sus tambos. */
export const updateClient = async (id, value, tambosOfClient = []) => {
    await assertCuitFree(value.cuit, id);
    const b = writeBatch(db);
    b.update(doc(db, 'clients', id), { ...value, updatedAt: new Date().toISOString() });
    tambosOfClient.filter((t) => t.clientName !== value.legalName)
        .forEach((t) => b.update(doc(db, 'tambos', t.id), { clientName: value.legalName }));
    await b.commit();
};

/** Asigna tambos a un cliente (o los desasigna con client = null). Hacia adelante: el histórico no cambia. */
export const assignTambos = async (client, tamboIds) => {
    const patch = { ...tamboClientPatch(client), updatedAt: new Date().toISOString() };
    for (let i = 0; i < tamboIds.length; i += 400) {
        const b = writeBatch(db);
        tamboIds.slice(i, i + 400).forEach((id) => b.update(doc(db, 'tambos', id), patch));
        await b.commit();
    }
};

export const setClientActive = (id, active) => updateDoc(doc(db, 'clients', id), { active, updatedAt: new Date().toISOString() });
