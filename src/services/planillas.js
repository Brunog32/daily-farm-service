// Subida de la planilla de instalaciones (.xlsx, solo texto): guarda el archivo original en Storage,
// deja el historial en tambos/{id}/planillas, actualiza los componentes (sin borrar nada) y mantiene
// tambo_templates (formato viejo) para lo que todavía lo lee.
import ExcelJS from 'exceljs';
import { collection, deleteDoc, doc, getDocs, onSnapshot, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from './firebase';
import { parsePlanillaSheets, planillaSync, workbookToSheets } from '../domain/components';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export const watchPlanillas = (tamboId, cb) =>
    onSnapshot(collection(db, 'tambos', tamboId, 'planillas'), (s) => {
        cb(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.uploadedAt).localeCompare(String(a.uploadedAt))));
    }, (e) => { console.warn('planillas', e); cb([]); });

export const planillaDownloadUrl = (storagePath) => getDownloadURL(ref(storage, storagePath));

/** Lee el .xlsx (sin escribir nada). */
export const readPlanillaFile = async (file) => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    return parsePlanillaSheets(workbookToSheets(wb));
};

/** Requiere conexión (sube un archivo). Devuelve { added, updated, missing, totalFields }. */
export const uploadPlanilla = async (tamboId, file, user) => {
    if (!/\.xlsx$/i.test(file.name)) throw new Error('Solo se admiten archivos .xlsx');
    const parsed = await readPlanillaFile(file);
    if (!parsed.totalFields) throw new Error('La planilla no tiene campos (columna B) para leer');

    const planillaRef = doc(collection(db, 'tambos', tamboId, 'planillas'));
    const now = new Date().toISOString();
    const storagePath = `planillas/${tamboId}/${planillaRef.id}.xlsx`;
    await uploadBytes(ref(storage, storagePath), file, { contentType: XLSX_TYPE });

    const existingSnap = await getDocs(collection(db, 'tambos', tamboId, 'components'));
    const existing = existingSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const { writes, missing, stats } = planillaSync(parsed.rows, existing, { planillaId: planillaRef.id, now, user });

    // Lotes de hasta 450 escrituras.
    const ops = [
        ...writes.map((w) => (b) => b.set(doc(db, 'tambos', tamboId, 'components', w.id), w.data, { merge: true })),
        ...missing.map((m) => (b) => b.set(doc(db, 'tambos', tamboId, 'components', m.id), m.data, { merge: true })),
    ];
    for (let i = 0; i < ops.length; i += 450) {
        const b = writeBatch(db);
        ops.slice(i, i + 450).forEach((op) => op(b));
        await b.commit();
    }

    await setDoc(planillaRef, { fileName: file.name, uploadedAt: now, uploadedBy: user || '', storagePath, totalFields: parsed.totalFields, ...stats });

    // Compatibilidad: tambo_templates con el formato viejo (lo leen el service y el export a Excel).
    const old = await getDocs(query(collection(db, 'tambo_templates'), where('tamboId', '==', tamboId)));
    await Promise.all(old.docs.map((d) => deleteDoc(d.ref)));
    await setDoc(doc(collection(db, 'tambo_templates')), {
        tamboId, fileName: file.name, uploadedAt: now, totalFields: parsed.totalFields, specs: parsed.specs, planillaId: planillaRef.id,
    });

    return { ...stats, totalFields: parsed.totalFields };
};
