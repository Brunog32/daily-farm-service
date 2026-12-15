// Fotos (fase S0): compresión en el dispositivo + subida a Cloud Storage con cola offline.
//
// La subida a Storage NO se encola sola sin conexión (a diferencia de Firestore). Por eso:
//   1. queuePhoto() comprime la foto, genera la miniatura y la guarda en IndexedDB. Devuelve
//      una referencia { id, path, thumbPath, status: 'pending' } para guardar en el documento
//      de Firestore (service, tambo, etc.), que sí se sincroniza solo.
//   2. processPhotoQueue() sube lo pendiente. Corre al iniciar la app y cada vez que vuelve la señal
//      (startPhotoSync). Si falla, la foto queda en la cola y se reintenta.
// Mientras tanto, la pantalla puede mostrar la foto local con getLocalPhotoUrl(id).
import { ref, uploadBytes, getMetadata, getDownloadURL, deleteObject } from 'firebase/storage';
import { storage } from './firebase';
import { fitWithin } from '../domain/photos';

const DB_NAME = 'dfs-photos';
const STORE = 'queue';
const MAX_SIDE = 1600;
const THUMB_SIDE = 320;
const QUALITY = 0.7;

const openDb = () => new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
});

const tx = async (mode, fn) => {
    const db = await openDb();
    return new Promise((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const result = fn(t.objectStore(STORE));
        t.oncomplete = () => resolve(result?.result ?? result);
        t.onerror = () => reject(t.error);
    });
};

const resize = async (file, maxSide) => {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const { width, height } = fitWithin(bitmap.width, bitmap.height, maxSide);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();
    return new Promise((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo comprimir la foto'))), 'image/jpeg', QUALITY));
};

/**
 * Comprime y encola una foto. `entity`: 'services' | 'urgencias' | 'tambos' | 'parts' | 'earthworks'.
 * Devuelve la referencia para guardar en Firestore.
 */
export const queuePhoto = async (file, { entity, entityId, caption = '' }) => {
    if (!entity || !entityId) throw new Error('Falta entity/entityId');
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const [blob, thumb] = await Promise.all([resize(file, MAX_SIDE), resize(file, THUMB_SIDE)]);
    const base = `photos/${entity}/${entityId}/${id}`;
    const item = {
        id, path: `${base}.jpg`, thumbPath: `${base}_thumb.jpg`, blob, thumb, caption,
        createdAt: new Date().toISOString(), attempts: 0,
    };
    await tx('readwrite', (s) => s.put(item));
    notifyQueue();
    processPhotoQueue(); // si hay señal, sube ya; si no, queda en la cola
    return { id, path: item.path, thumbPath: item.thumbPath, caption, status: 'pending', takenAt: item.createdAt };
};

export const getPendingPhotos = () => tx('readonly', (s) => s.getAll());

/** URL local (blob:) de una foto todavía no subida, para mostrarla offline. Liberar con URL.revokeObjectURL. */
export const getLocalPhotoUrl = async (id, { thumb = true } = {}) => {
    const item = await tx('readonly', (s) => s.get(id));
    if (!item) return null;
    return URL.createObjectURL(thumb ? item.thumb : item.blob);
};

const alreadyUploaded = async (path) => {
    try { await getMetadata(ref(storage, path)); return true; } catch { return false; }
};

const upload = async (path, blob) => {
    try {
        await uploadBytes(ref(storage, path), blob, { contentType: 'image/jpeg' });
    } catch (err) {
        // Las reglas no permiten pisar una foto: si ya está arriba (subida anterior que no llegó a marcarse), está OK.
        if (err.code === 'storage/unauthorized' && (await alreadyUploaded(path))) return;
        throw err;
    }
};

let running = null;
const listeners = new Set();
/** Avisa cuando una foto termina de subir: cb({ id, path }). Devuelve la función para desuscribirse. */
export const onPhotoUploaded = (cb) => { listeners.add(cb); return () => listeners.delete(cb); };

/** Sube todo lo pendiente (una sola corrida a la vez). Devuelve cuántas subió. */
export const processPhotoQueue = () => {
    if (running) return running;
    running = (async () => {
        let done = 0;
        if (typeof navigator !== 'undefined' && !navigator.onLine) return done;
        const items = await getPendingPhotos();
        for (const item of items) {
            try {
                await upload(item.path, item.blob);
                await upload(item.thumbPath, item.thumb);
                await tx('readwrite', (s) => s.delete(item.id));
                done++;
                listeners.forEach((cb) => cb({ id: item.id, path: item.path }));
                notifyQueue();
            } catch (err) {
                console.warn('Foto pendiente, se reintenta luego:', item.id, err.code || err.message);
                await tx('readwrite', (s) => s.put({ ...item, attempts: item.attempts + 1, lastError: String(err.code || err.message) }));
                if (err.code === 'storage/retry-limit-exceeded' || !navigator.onLine) break;
            }
        }
        return done;
    })().finally(() => { running = null; });
    return running;
};

/** Arranca la sincronización: al iniciar, al volver la señal y cada 2 minutos. Devuelve cleanup. */
export const startPhotoSync = () => {
    const run = () => processPhotoQueue().catch((e) => console.warn('photo sync', e));
    run();
    window.addEventListener('online', run);
    const timer = setInterval(run, 120000);
    return () => { window.removeEventListener('online', run); clearInterval(timer); };
};

// ---------- S1: estado de la cola, URLs y borrado ----------

const queueListeners = new Set();
const notifyQueue = () => {
    if (!queueListeners.size) return;
    getPendingPhotos()
        .then((items) => queueListeners.forEach((cb) => cb(items.map(({ id, path, createdAt, attempts, lastError }) => ({ id, path, createdAt, attempts, lastError })))))
        .catch(() => {});
};

/** Escucha la cola de fotos pendientes de subir (sin los blobs). Devuelve la función para desuscribirse. */
export const watchPhotoQueue = (cb) => {
    queueListeners.add(cb);
    notifyQueue();
    return () => queueListeners.delete(cb);
};

const urlCache = new Map();
/** URL para mostrar una foto ya subida (se cachea en memoria). */
export const getPhotoUrl = (path) => {
    if (!urlCache.has(path)) {
        urlCache.set(path, getDownloadURL(ref(storage, path)).catch((e) => { urlCache.delete(path); throw e; }));
    }
    return urlCache.get(path);
};

/** Borra una foto (solo admin, lo controlan las reglas de Storage). Si todavía no subió, la saca de la cola. */
export const deletePhoto = async (photo) => {
    await tx('readwrite', (s) => s.delete(photo.id));
    notifyQueue();
    for (const path of [photo.path, photo.thumbPath].filter(Boolean)) {
        try { await deleteObject(ref(storage, path)); } catch (e) { if (e.code !== 'storage/object-not-found') throw e; }
        urlCache.delete(path);
    }
};
