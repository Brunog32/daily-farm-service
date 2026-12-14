import fs from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';

export const PROJECT_ID = 'demo-dfs-rules';

/** Reglas del repo en modo estricto (paso B) o de compatibilidad (paso A), reemplazando legacyMode(). */
export const firestoreRules = ({ strict }) => {
    const src = fs.readFileSync('firestore.rules', 'utf8');
    const re = /function legacyMode\(\) \{ return (true|false); \}/;
    if (!re.test(src)) throw new Error('No encontré legacyMode() en firestore.rules');
    return src.replace(re, `function legacyMode() { return ${strict ? 'false' : 'true'}; }`);
};

// emulators:exec define estas variables; por defecto, los puertos de firebase.json.
const hostPort = (envVar, port) => {
    const [host, p] = (process.env[envVar] || `127.0.0.1:${port}`).split(':');
    return { host, port: Number(p) };
};

export const makeEnv = async ({ strict = false, storage = false } = {}) => {
    const cfg = {
        projectId: PROJECT_ID,
        firestore: { rules: firestoreRules({ strict }), ...hostPort('FIRESTORE_EMULATOR_HOST', 8080) },
    };
    if (storage) cfg.storage = { rules: fs.readFileSync('storage.rules', 'utf8'), ...hostPort('FIREBASE_STORAGE_EMULATOR_HOST', 9199) };
    return initializeTestEnvironment(cfg);
};

/** Carga usuarios de prueba sin pasar por las reglas. */
export const seedUsers = async (env) => {
    await env.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        await db.doc('users/admin1').set({ username: 'admin', role: 'admin', active: true });
        await db.doc('users/tec1').set({ username: 'tecnico', role: 'operator', active: true });
        await db.doc('users/old1').set({ username: 'viejo', role: 'operator' }); // doc viejo sin `active`
        await db.doc('users/off1').set({ username: 'baja', role: 'admin', active: false });
        await db.doc('accounts/acc1').set({ type: 'client', partyId: 'c1', name: 'Cliente 1', balance: 0, currency: 'ARS' });
        await db.doc('tambos/t1').set({ name: 'Tambo 1' });
    });
};
