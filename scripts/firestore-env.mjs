#!/usr/bin/env node
/**
 * Copia de Firestore entre ambientes (prod -> dev), en dos pasos separados:
 *
 *   1) dump: LEE un proyecto y guarda todo (colecciones y subcolecciones) en JSON.
 *      No escribe nada en el proyecto de origen.
 *        node scripts/firestore-env.mjs dump --project dairy-farm-service --out ~/dfs-backups/2026-12-09
 *
 *   2) load: lee el JSON y lo ESCRIBE en el proyecto destino, anonimizando según --mode.
 *      Se niega a escribir en producción.
 *        node scripts/firestore-env.mjs load --project dairy-farm-service-dev --in ~/dfs-backups/2026-12-09 --mode anon
 *
 *   Modos de load:
 *      anon      nombres, usuarios, teléfonos, emails y contraseñas se reemplazan por datos ficticios (default)
 *      real      todo igual, salvo contraseñas de users (se reemplazan por DEV_PASSWORD)
 *
 *   Opciones: --dry-run (load sin escribir, muestra el resumen), --wipe (borra el destino antes de cargar).
 *   Credenciales: Application Default Credentials (gcloud auth application-default login).
 */
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore, Timestamp, GeoPoint } from 'firebase-admin/firestore';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const PROD_PROJECTS = ['dairy-farm-service'];
const DEV_PASSWORD = process.env.DEV_PASSWORD || 'dev1234';

const args = process.argv.slice(2);
const cmd = args[0];
const opt = (name, def) => {
    const i = args.indexOf(`--${name}`);
    if (i === -1) return def;
    const v = args[i + 1];
    return v && !v.startsWith('--') ? v : true;
};
const expand = (p) => (p && p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p);

function db(projectId) {
    const app = initializeApp({ credential: applicationDefault(), projectId }, projectId);
    return getFirestore(app);
}

/* ---------- serialización con tipos ---------- */
function enc(v) {
    if (v === null || v === undefined) return v;
    if (v instanceof Timestamp) return { __t: 'ts', s: v.seconds, n: v.nanoseconds };
    if (v instanceof GeoPoint) return { __t: 'geo', lat: v.latitude, lng: v.longitude };
    if (v && typeof v === 'object' && v.constructor?.name === 'DocumentReference') return { __t: 'ref', p: v.path };
    if (Buffer.isBuffer(v)) return { __t: 'bytes', b: v.toString('base64') };
    if (Array.isArray(v)) return v.map(enc);
    if (typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)]));
    return v;
}
function dec(v, target) {
    if (v === null || v === undefined) return v;
    if (Array.isArray(v)) return v.map((x) => dec(x, target));
    if (typeof v === 'object') {
        if (v.__t === 'ts') return new Timestamp(v.s, v.n);
        if (v.__t === 'geo') return new GeoPoint(v.lat, v.lng);
        if (v.__t === 'ref') return target.doc(v.p);
        if (v.__t === 'bytes') return Buffer.from(v.b, 'base64');
        return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, dec(x, target)]));
    }
    return v;
}

/* ---------- dump ---------- */
async function dumpCollection(col, out) {
    const snap = await col.get();
    for (const d of snap.docs) {
        out.push({ path: d.ref.path, data: enc(d.data()) });
        for (const sub of await d.ref.listCollections()) await dumpCollection(sub, out);
    }
}
async function dump() {
    const project = opt('project');
    const outDir = expand(opt('out'));
    if (!project || !outDir) throw new Error('Uso: dump --project <id> --out <carpeta>');
    const fs_ = db(project);
    fs.mkdirSync(outDir, { recursive: true });
    const docs = [];
    const cols = await fs_.listCollections();
    for (const c of cols) await dumpCollection(c, docs);
    const file = path.join(outDir, `firestore-${project}.json`);
    fs.writeFileSync(file, JSON.stringify({ project, exportedAt: new Date().toISOString(), docs }, null, 1));
    console.log(`OK: ${docs.length} documentos de ${project} -> ${file}`);
    printSchema(docs);
}

/* ---------- inventario de estructura ---------- */
function printSchema(docs) {
    const byCol = {};
    const walk = (o, prefix, set) => {
        if (!o || typeof o !== 'object' || o.__t) return;
        for (const [k, v] of Object.entries(o)) {
            const key = prefix ? `${prefix}.${k}` : k;
            set.add(key);
            if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, key, set);
        }
    };
    for (const d of docs) {
        const col = d.path.split('/').filter((_, i) => i % 2 === 0).join('/*/');
        byCol[col] ??= { n: 0, fields: new Set() };
        byCol[col].n++;
        walk(d.data, '', byCol[col].fields);
    }
    console.log('\nEstructura encontrada:');
    for (const [c, { n, fields }] of Object.entries(byCol).sort()) {
        console.log(`  ${c} (${n} docs): ${[...fields].sort().join(', ')}`);
    }
}

/* ---------- anonimización ---------- */
const PERSON_KEYS = /^(name|nombre|lastName|apellido|fullName|owner|propietario|duenio|dueño|encargado|responsable|contacto|contactName|tecnico|technician|technicianName|operator|operario|createdByName|userName)$/i;
const USER_KEYS = /^(username|usuario)$/i;
const PASS_KEYS = /^(password|pass|clave|contrasena|contraseña)$/i;
const PHONE_KEYS = /^(phone|telefono|teléfono|tel|celular|whatsapp|mobile)$/i;
const EMAIL_KEYS = /^(email|mail|correo)$/i;
const ADDRESS_KEYS = /^(address|direccion|dirección|domicilio)$/i;
const DOC_KEYS = /^(cuit|cuil|dni|documento)$/i;
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.]+/g;
const PHONE_RE = /\+?\d[\d\s-]{7,}\d/g;

function makeAnonymizer(docs) {
    const map = new Map(); // valor original -> reemplazo, para mantener consistencia entre colecciones
    const counters = {};
    const fake = (kind, orig) => {
        if (typeof orig !== 'string' || !orig.trim()) return orig;
        const key = `${kind}:${orig.trim().toLowerCase()}`;
        if (!map.has(key)) {
            counters[kind] = (counters[kind] || 0) + 1;
            const n = counters[kind];
            const v = {
                tambo: `Tambo ${n}`,
                person: `Persona ${n}`,
                user: `usuario${n}`,
                phone: `11-0000-${String(n).padStart(4, '0')}`,
                email: `usuario${n}@ejemplo.test`,
                address: `Calle Falsa ${100 + n}`,
                doc: `20-${String(10000000 + n).padStart(8, '0')}-0`,
            }[kind];
            map.set(key, v);
            map.set(`any:${orig.trim().toLowerCase()}`, v);
        }
        return map.get(key);
    };

    // Primera pasada: nombres de tambos y personas, para reemplazarlos también donde estén copiados (denormalizados)
    for (const d of docs) {
        const col = d.path.split('/')[0];
        const x = d.data || {};
        if (col === 'tambos' || col === 'tambo_templates') {
            if (typeof x.name === 'string') fake('tambo', x.name);
        }
        if (col === 'users') {
            if (x.name) fake('person', x.name);
            if (x.lastName) fake('person', x.lastName);
            if (x.name && x.lastName) fake('person', `${x.name} ${x.lastName}`);
        }
    }

    const scrubString = (s) => {
        let out = map.get(`any:${s.trim().toLowerCase()}`) ?? s;
        out = out.replace(EMAIL_RE, (m) => fake('email', m)).replace(PHONE_RE, (m) => fake('phone', m));
        return out;
    };

    const walk = (o, col) => {
        if (Array.isArray(o)) return o.map((x) => walk(x, col));
        if (!o || typeof o !== 'object' || o.__t) return typeof o === 'string' ? scrubString(o) : o;
        const r = {};
        for (const [k, v] of Object.entries(o)) {
            if (typeof v !== 'string') { r[k] = walk(v, col); continue; }
            if (PASS_KEYS.test(k)) r[k] = DEV_PASSWORD;
            else if (USER_KEYS.test(k)) r[k] = fake('user', v);
            else if (PHONE_KEYS.test(k)) r[k] = fake('phone', v);
            else if (EMAIL_KEYS.test(k)) r[k] = fake('email', v);
            else if (ADDRESS_KEYS.test(k)) r[k] = fake('address', v);
            else if (DOC_KEYS.test(k)) r[k] = fake('doc', v);
            else if (k === 'name' && (col === 'tambos' || col === 'tambo_templates')) r[k] = fake('tambo', v);
            else if (PERSON_KEYS.test(k)) r[k] = map.get(`any:${v.trim().toLowerCase()}`) ?? fake('person', v);
            else r[k] = scrubString(v);
        }
        return r;
    };
    return { apply: (d) => ({ ...d, data: walk(d.data, d.path.split('/')[0]) }), map };
}

function onlyPasswords(d) {
    const walk = (o) => {
        if (Array.isArray(o)) return o.map(walk);
        if (!o || typeof o !== 'object' || o.__t) return o;
        return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, PASS_KEYS.test(k) && typeof v === 'string' ? DEV_PASSWORD : walk(v)]));
    };
    return { ...d, data: walk(d.data) };
}

/* ---------- load ---------- */
async function load() {
    const project = opt('project');
    const inDir = expand(opt('in'));
    const mode = opt('mode', 'anon');
    const dry = !!opt('dry-run', false);
    if (!project || !inDir) throw new Error('Uso: load --project <id-dev> --in <carpeta> [--mode anon|real] [--dry-run] [--wipe]');
    if (PROD_PROJECTS.includes(project) || !/-dev$/.test(project)) {
        throw new Error(`Me niego a escribir en "${project}": el destino tiene que ser un proyecto *-dev.`);
    }
    const file = fs.readdirSync(inDir).find((f) => /^firestore-.*\.json$/.test(f));
    if (!file) throw new Error(`No encontré firestore-*.json en ${inDir}`);
    const dumpData = JSON.parse(fs.readFileSync(path.join(inDir, file), 'utf8'));

    let docs = dumpData.docs;
    let anon;
    if (mode === 'anon') { anon = makeAnonymizer(docs); docs = docs.map(anon.apply); }
    else if (mode === 'real') docs = docs.map(onlyPasswords);
    else throw new Error(`Modo desconocido: ${mode}`);

    // Accesos de prueba (usuario -> rol), guardados junto al dump, fuera del repo
    const logins = docs.filter((d) => d.path.split('/').length === 2 && d.path.startsWith('users/'))
        .map((d) => `${d.data.username ?? '(sin username)'}\t${d.data.role ?? ''}\t${DEV_PASSWORD}`);
    fs.writeFileSync(path.join(inDir, `accesos-${project}.txt`), `usuario\trol\tcontraseña\n${logins.join('\n')}\n`);

    console.log(`${dry ? '[dry-run] ' : ''}${docs.length} documentos -> ${project} (modo ${mode})`);
    if (dry) {
        printSchema(docs);
        console.log('\nEjemplo (primeros 5 documentos):');
        docs.slice(0, 5).forEach((d) => console.log(' ', d.path, JSON.stringify(d.data)));
        return;
    }

    const target = db(project);
    if (opt('wipe', false)) {
        for (const c of await target.listCollections()) await target.recursiveDelete(c);
        console.log('Destino vaciado.');
    }
    const writer = target.bulkWriter();
    for (const d of docs) writer.set(target.doc(d.path), dec(d.data, target));
    await writer.close();
    console.log(`OK. Accesos de prueba en ${path.join(inDir, `accesos-${project}.txt`)}`);
}

const run = { dump, load }[cmd];
if (!run) {
    console.log('Uso: node scripts/firestore-env.mjs dump|load ... (ver encabezado del archivo)');
    process.exit(1);
}
run().catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
