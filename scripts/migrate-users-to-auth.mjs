#!/usr/bin/env node
/**
 * Fase S0, paso A: crea una cuenta de Firebase Auth por cada documento de `users`.
 *
 *   node scripts/migrate-users-to-auth.mjs --project dairy-farm-service-dev            (simulación, no escribe)
 *   node scripts/migrate-users-to-auth.mjs --project dairy-farm-service-dev --apply    (escribe)
 *   node scripts/migrate-users-to-auth.mjs --project dairy-farm-service-dev --status   (solo lee: ¿listos para el paso B?)
 *
 * - uid de Auth = id del documento users/{id}: no cambia ninguna referencia.
 * - Email sintético <usuario>@dfs.local (mismo criterio que la app, src/domain/usernames.js).
 * - Contraseña: la actual, así nadie tiene que hacer nada distinto. Si tiene menos de 6 caracteres
 *   (mínimo de Firebase), se genera una temporal y se guarda en ~/dfs-backups/temp-passwords-<proyecto>.txt.
 * - Custom claim `role` y users/{id}: authUid, email, active (si faltaba), authMigratedAt.
 * - NO borra `password` de Firestore: eso es el paso B (--purge-passwords, recién cuando todos actualizaron).
 * - Idempotente: si la cuenta ya existe, solo re-sincroniza rol y campos.
 * - Producción: exige --allow-prod (y hacer backup antes: npm run db:dump:prod).
 *
 * Credenciales: Application Default Credentials (gcloud auth application-default login).
 */
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { usernameToEmail, normalizeUsername } from '../src/domain/usernames.js';

const PROD_PROJECTS = ['dairy-farm-service'];
const args = process.argv.slice(2);
const opt = (name) => {
    const i = args.indexOf(`--${name}`);
    if (i === -1) return undefined;
    const v = args[i + 1];
    return v && !v.startsWith('--') ? v : true;
};

const projectId = opt('project');
const apply = !!opt('apply');
const purge = !!opt('purge-passwords');
const status = !!opt('status');
if (!projectId || projectId === true) {
    console.error('Uso: node scripts/migrate-users-to-auth.mjs --project <id> [--apply] [--purge-passwords] [--allow-prod]');
    process.exit(1);
}
if (PROD_PROJECTS.includes(projectId) && !opt('allow-prod') && !status) {
    console.error(`"${projectId}" es PRODUCCIÓN. Agregá --allow-prod (después de un backup) si de verdad querés correrlo ahí.`);
    process.exit(1);
}

initializeApp({ credential: applicationDefault(), projectId });
const auth = getAuth();
const db = getFirestore();

const tempPassword = () => crypto.randomBytes(9).toString('base64url').slice(0, 10);

const snap = await db.collection('users').get();

if (status) {
    // Solo lectura. Checklist del paso B (plan 0.6): todos migrados, todos con la versión nueva, sin borradores.
    const expected = opt('version');
    const rows = snap.docs.map((d) => {
        const u = d.data();
        return {
            usuario: u.username || u.name, activo: u.active !== false, migrado: !!u.authUid,
            version: u.appVersion || '—', ultimaVez: u.lastSeenAt ? u.lastSeenAt.slice(0, 16).replace('T', ' ') : '—',
            password: u.password !== undefined ? 'SÍ' : 'no',
        };
    });
    console.table(rows);
    const activos = rows.filter((r) => r.activo);
    const sinMigrar = activos.filter((r) => !r.migrado).map((r) => r.usuario);
    const viejos = expected ? activos.filter((r) => r.version !== expected).map((r) => r.usuario) : activos.filter((r) => r.version === '—').map((r) => r.usuario);
    const [srv, urg] = await Promise.all([db.collection('servicesTemp').count().get(), db.collection('urgenciasTemp').count().get()]);
    console.log(`\nSin migrar a Auth: ${sinMigrar.join(', ') || 'ninguno'}`);
    console.log(`${expected ? `Sin la versión ${expected}` : 'Nunca abrieron la versión con Auth'}: ${viejos.join(', ') || 'ninguno'}`);
    console.log(`Borradores en el servidor: ${srv.data().count} services, ${urg.data().count} urgencias (los que están solo en un celular sin señal no se ven acá)`);
    console.log(sinMigrar.length || viejos.length ? '\n=> Todavía NO conviene pasar al paso B.' : '\n=> Listo para el paso B (confirmá también que nadie tenga borradores offline).');
    process.exit(0);
}
console.log(`${apply ? 'APLICANDO' : 'SIMULACIÓN (agregá --apply para escribir)'} en ${projectId}: ${snap.size} usuarios\n`);

const seenEmails = new Map();
const temps = [];
const rows = [];

for (const d of snap.docs) {
    const u = d.data();
    const rawUsername = u.username || u.name;
    const row = { id: d.id, usuario: rawUsername, email: '', rol: u.role || 'operator', accion: '' };
    rows.push(row);

    let email;
    try { email = usernameToEmail(rawUsername); } catch { row.accion = 'SALTEADO: sin usuario ni nombre'; continue; }
    row.email = email;
    if (seenEmails.has(email)) { row.accion = `SALTEADO: mismo usuario que ${seenEmails.get(email)}`; continue; }
    seenEmails.set(email, d.id);

    if (purge) {
        if (!u.authUid) { row.accion = 'SALTEADO: no migrado, no se borra su password'; continue; }
        row.accion = u.password !== undefined ? 'borrar password' : 'sin password';
        if (apply && u.password !== undefined) await d.ref.update({ password: FieldValue.delete() });
        continue;
    }

    let exists = true;
    try { await auth.getUser(d.id); } catch (e) { if (e.code === 'auth/user-not-found') exists = false; else throw e; }

    let password = typeof u.password === 'string' ? u.password : '';
    let temp = false;
    if (!exists && password.length < 6) { password = tempPassword(); temp = true; }

    row.accion = exists ? 'ya existe: re-sincroniza rol' : temp ? 'crear (contraseña TEMPORAL)' : 'crear (misma contraseña)';
    if (!apply) continue;

    if (!exists) {
        try {
            await auth.createUser({
                uid: d.id, email, password,
                displayName: `${u.name || ''} ${u.lastName || ''}`.trim() || rawUsername,
                disabled: u.active === false,
            });
        } catch (e) {
            row.accion = `ERROR: ${e.code || e.message}`;
            continue;
        }
        if (temp) temps.push(`${normalizeUsername(rawUsername)}\t${password}`);
    }
    await auth.setCustomUserClaims(d.id, { role: row.rol });
    await d.ref.set({
        authUid: d.id, email,
        username: u.username || normalizeUsername(rawUsername),
        active: u.active !== false,
        authMigratedAt: new Date().toISOString(),
        ...(temp ? { password: FieldValue.delete() } : {}),
    }, { merge: true });
}

console.table(rows);

if (temps.length) {
    const dir = path.join(os.homedir(), 'dfs-backups');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `temp-passwords-${projectId}.txt`);
    fs.writeFileSync(file, `usuario\tcontraseña temporal\n${temps.join('\n')}\n`, { mode: 0o600 });
    console.log(`\n${temps.length} contraseñas temporales en ${file} (pasáselas a cada uno y borrá el archivo).`);
}
