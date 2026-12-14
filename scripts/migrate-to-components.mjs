#!/usr/bin/env node
/**
 * Instalaciones unificadas (M1): pasa lo ya cargado a tambos/{id}/components.
 *
 *   node scripts/migrate-to-components.mjs --project dairy-farm-service-dev            (simulación, no escribe)
 *   node scripts/migrate-to-components.mjs --project dairy-farm-service-dev --apply    (escribe)
 *
 * - Cada renglón de tambo_templates.specs → un componente (mismo id estable que usa la app al subir la planilla,
 *   así una subida posterior actualiza en vez de duplicar). Tipo "dato", sin fotos.
 * - Cada repuesto/insumo de tambos/{id}/parts → un componente "parte-<id>" en el sistema OTROS, con sus fotos
 *   (las fotos siguen en Storage donde estaban; solo se copia la referencia).
 * - No borra nada (ni tambo_templates ni parts). Idempotente: se puede correr de nuevo.
 * - Producción: exige --allow-prod (y hacer backup antes: npm run db:dump:prod).
 *
 * Credenciales: Application Default Credentials (gcloud auth application-default login).
 */
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { parsePlanillaSheets, planillaSync, specsToSheets, partToComponent } from '../src/domain/components.js';

const PROD_PROJECTS = ['dairy-farm-service'];
const args = process.argv.slice(2);
const has = (n) => args.includes(`--${n}`);
const projectId = args[args.indexOf('--project') + 1];
if (!has('project') || !projectId || projectId.startsWith('--')) {
    console.error('Uso: node scripts/migrate-to-components.mjs --project <id> [--apply] [--allow-prod]');
    process.exit(1);
}
if (PROD_PROJECTS.includes(projectId) && !has('allow-prod')) {
    console.error(`"${projectId}" es PRODUCCIÓN. Agregá --allow-prod (después de un backup) si de verdad querés correrlo ahí.`);
    process.exit(1);
}
const apply = has('apply');

initializeApp(process.env.FIRESTORE_EMULATOR_HOST ? { projectId } : { credential: applicationDefault(), projectId });
const db = getFirestore();
const now = new Date().toISOString();

const [tambos, templates] = await Promise.all([db.collection('tambos').get(), db.collection('tambo_templates').get()]);
const templateByTambo = new Map();
templates.docs.forEach((d) => {
    const t = d.data();
    const prev = templateByTambo.get(t.tamboId);
    if (!prev || String(t.uploadedAt) > String(prev.uploadedAt)) templateByTambo.set(t.tamboId, { id: d.id, ...t });
});

let totals = { tambos: 0, fromPlanilla: 0, fromParts: 0, writes: 0 };
for (const tambo of tambos.docs) {
    const tid = tambo.id;
    const [existingSnap, partsSnap] = await Promise.all([
        db.collection(`tambos/${tid}/components`).get(),
        db.collection(`tambos/${tid}/parts`).get(),
    ]);
    const existing = existingSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const existingIds = new Set(existing.map((c) => c.id));
    const ops = [];

    const tpl = templateByTambo.get(tid);
    if (tpl?.specs) {
        const { rows } = parsePlanillaSheets(specsToSheets(tpl.specs));
        // Solo lo que falta: si ya se migró o se subió la planilla nueva, no se pisan valores editados.
        const { writes } = planillaSync(rows.filter((r) => !existingIds.has(r.id)), [], { planillaId: null, now, user: 'migración' });
        writes.forEach((w) => ops.push({ id: w.id, data: { ...w.data, templateId: tpl.id } }));
        totals.fromPlanilla += writes.length;
    }
    partsSnap.docs.forEach((d, i) => {
        const c = partToComponent({ id: d.id, ...d.data() }, 100000 + i);
        if (existingIds.has(c.id)) return;
        ops.push(c);
        totals.fromParts += 1;
    });

    if (!ops.length) continue;
    totals.tambos += 1;
    totals.writes += ops.length;
    console.log(`${tambo.data().name || tid}: ${ops.length} componentes nuevos`);
    if (!apply) continue;
    for (let i = 0; i < ops.length; i += 400) {
        const b = db.batch();
        ops.slice(i, i + 400).forEach((o) => b.set(db.doc(`tambos/${tid}/components/${o.id}`), o.data, { merge: true }));
        await b.commit();
    }
}

console.log(`\n${apply ? 'Escrito' : 'Simulación (agregá --apply para escribir)'} en ${projectId}:`, totals);
process.exit(0);
