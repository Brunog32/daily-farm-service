import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, writeBatch, collection, getDocs } from 'firebase/firestore';
import { makeEnv, seedUsers } from './helpers.js';

const movement = (uid, extra = {}) => ({
    accountId: 'acc1', partyType: 'client', kind: 'invoice', amount: 150000, description: 'F A 0001-00000001',
    createdBy: uid, ...extra,
});

const postMovement = (db, id, mv, newBalance) => {
    const b = writeBatch(db);
    b.set(doc(db, 'movements', id), mv);
    b.update(doc(db, 'accounts', 'acc1'), { balance: newBalance, lastMovementId: id });
    return b.commit();
};

for (const strict of [false, true]) {
    describe(`firestore.rules (${strict ? 'paso B, estricto' : 'paso A, compatibilidad'})`, () => {
        let env;
        beforeAll(async () => { env = await makeEnv({ strict }); });
        afterAll(async () => { await env.cleanup(); });
        beforeEach(async () => { await env.clearFirestore(); await seedUsers(env); });

        const anon = () => env.unauthenticatedContext().firestore();
        const as = (uid, claims) => env.authenticatedContext(uid, claims).firestore();

        // ---------- lo que funciona hoy no se rompe ----------
        it('técnico autenticado lee y escribe tambos, services y borradores', async () => {
            const db = as('tec1');
            await assertSucceeds(getDoc(doc(db, 'tambos/t1')));
            await assertSucceeds(setDoc(doc(db, 'servicesTemp/srv_1'), { tamboId: 't1', status: 'draft' }));
            await assertSucceeds(setDoc(doc(db, 'services/s1'), { tamboId: 't1' }));
            await assertSucceeds(setDoc(doc(db, 'urgenciasTemp/u1'), { tamboId: 't1' }));
            await assertSucceeds(setDoc(doc(db, 'tambo_templates/tt1'), { tamboId: 't1' }));
            await assertSucceeds(getDocs(collection(db, 'users')));
        });

        it('usuario viejo sin campo active cuenta como activo', async () => {
            await assertSucceeds(getDoc(doc(as('old1'), 'tambos/t1')));
        });

        it('la app vieja (sin auth) ' + (strict ? 'queda afuera' : 'sigue funcionando'), async () => {
            const check = strict ? assertFails : assertSucceeds;
            await check(getDoc(doc(anon(), 'tambos/t1')));
            await check(setDoc(doc(anon(), 'servicesTemp/srv_2'), { status: 'draft' }));
            await check(getDocs(collection(anon(), 'users')));
        });

        // ---------- colecciones nuevas: estrictas siempre ----------
        it('sin auth no se toca nada nuevo (clientes, ledger, config)', async () => {
            await assertFails(getDoc(doc(anon(), 'clients/c1')));
            await assertFails(setDoc(doc(anon(), 'clients/c1'), { legalName: 'X', cuit: '33693450239', taxCondition: 'RI' }));
            await assertFails(getDoc(doc(anon(), 'accounts/acc1')));
            await assertFails(setDoc(doc(anon(), 'movements/m1'), movement('x')));
            await assertFails(setDoc(doc(anon(), 'config/features'), { m1: true }));
        });

        it('usuario dado de baja no accede', async () => {
            await assertFails(getDoc(doc(as('off1'), 'clients/c1')));
            if (strict) await assertFails(getDoc(doc(as('off1'), 'tambos/t1')));
        });

        it('técnico no ve datos financieros ni clientes', async () => {
            const db = as('tec1');
            await assertFails(getDoc(doc(db, 'clients/c1')));
            await assertFails(getDoc(doc(db, 'accounts/acc1')));
            await assertFails(getDocs(collection(db, 'movements')));
            await assertFails(setDoc(doc(db, 'config/features'), { m1: true }));
            await assertSucceeds(getDoc(doc(db, 'config/features')));
        });

        it('admin crea clientes con CUIT de 11 dígitos y condición válida', async () => {
            const db = as('admin1');
            await assertSucceeds(setDoc(doc(db, 'clients/c1'), { legalName: 'Don Jacinto SA', cuit: '33693450239', taxCondition: 'RI' }));
            await assertFails(setDoc(doc(db, 'clients/c2'), { legalName: 'Mal', cuit: '33-69345023-9', taxCondition: 'RI' }));
            await assertFails(setDoc(doc(db, 'clients/c3'), { legalName: '', cuit: '33693450239', taxCondition: 'RI' }));
            await assertFails(setDoc(doc(db, 'clients/c4'), { legalName: 'X', cuit: '33693450239', taxCondition: 'ZZ' }));
        });

        it('el rol admin también puede venir del custom claim', async () => {
            await assertSucceeds(getDoc(doc(as('tec1', { role: 'admin' }), 'clients/c1')));
        });

        // ---------- ledger ----------
        it('admin registra movimiento + saldo en el mismo batch', async () => {
            await assertSucceeds(postMovement(as('admin1'), 'm1', movement('admin1'), 150000));
        });

        it('saldo que no cuadra con el importe se rechaza', async () => {
            await assertFails(postMovement(as('admin1'), 'm1', movement('admin1'), 999));
        });

        it('movimiento sin actualizar la cuenta se rechaza', async () => {
            await assertFails(setDoc(doc(as('admin1'), 'movements/m1'), movement('admin1')));
        });

        it('importe en float o createdBy ajeno se rechaza', async () => {
            await assertFails(postMovement(as('admin1'), 'm1', movement('admin1', { amount: 1500.5 }), 1500.5));
            await assertFails(postMovement(as('admin1'), 'm2', movement('otro'), 150000));
        });

        it('movimientos son append-only y el saldo no se edita a mano', async () => {
            const db = as('admin1');
            await postMovement(db, 'm1', movement('admin1'), 150000);
            await assertFails(updateDoc(doc(db, 'movements/m1'), { amount: 1 }));
            await assertFails(deleteDoc(doc(db, 'movements/m1')));
            await assertFails(updateDoc(doc(db, 'accounts/acc1'), { balance: 0 }));
            await assertFails(updateDoc(doc(db, 'accounts/acc1'), { balance: 300000, lastMovementId: 'm1' }));
            await assertFails(deleteDoc(doc(db, 'accounts/acc1')));
            await assertSucceeds(postMovement(db, 'm2', movement('admin1', { kind: 'payment', amount: -50000 }), 100000));
        });

        it('cuenta nueva arranca en saldo 0', async () => {
            const db = as('admin1');
            await assertSucceeds(setDoc(doc(db, 'accounts/acc2'), { type: 'client', partyId: 'c2', balance: 0 }));
            await assertFails(setDoc(doc(db, 'accounts/acc3'), { type: 'client', partyId: 'c3', balance: 5 }));
        });

        // ---------- usuarios ----------
        it('cada usuario solo actualiza appVersion/lastSeenAt de su propio doc', async () => {
            const db = as('tec1');
            await assertSucceeds(updateDoc(doc(db, 'users/tec1'), { appVersion: '1.0.0', lastSeenAt: 'x' }));
            if (strict) {
                await assertFails(updateDoc(doc(db, 'users/tec1'), { role: 'admin' }));
                await assertFails(updateDoc(doc(db, 'users/admin1'), { appVersion: '1' }));
                await assertFails(setDoc(doc(db, 'users/nuevo'), { role: 'admin' }));
            }
        });

        // ---------- S1: repuestos y pendientes del tambo ----------
        it('repuestos del tambo: todos cargan y editan, solo admin borra', async () => {
            const tec = as('tec1');
            await assertSucceeds(setDoc(doc(tec, 'tambos/t1/parts/p1'), { name: 'Pezonera', kind: 'repuesto', photos: [] }));
            await assertSucceeds(updateDoc(doc(tec, 'tambos/t1/parts/p1'), { model: 'Silicona' }));
            await assertSucceeds(getDocs(collection(tec, 'tambos/t1/parts')));
            if (strict) {
                await assertFails(deleteDoc(doc(tec, 'tambos/t1/parts/p1')));
                await assertFails(getDocs(collection(anon(), 'tambos/t1/parts')));
            }
            await assertSucceeds(deleteDoc(doc(as('admin1'), 'tambos/t1/parts/p1')));
        });

        it('componentes de instalaciones: técnico carga y edita valor/marca/modelo, solo admin borra', async () => {
            const tec = as('tec1');
            const path = 'tambos/t1/components/equipo-de-frio--gas';
            await assertSucceeds(setDoc(doc(tec, path), { system: 'EQUIPO DE FRIO', label: 'Gas', value: 'R22', photos: [] }));
            await assertSucceeds(updateDoc(doc(tec, path), { value: 'R404A', brand: 'X', model: 'Y' }));
            await assertSucceeds(getDocs(collection(tec, 'tambos/t1/components')));
            if (strict) {
                await assertFails(deleteDoc(doc(tec, path)));
                await assertFails(getDocs(collection(anon(), 'tambos/t1/components')));
            }
            await assertSucceeds(deleteDoc(doc(as('admin1'), path)));
        });

        it('historial de planillas: solo admin crea, nadie edita ni borra', async () => {
            const path = 'tambos/t1/planillas/p1';
            if (strict) await assertFails(setDoc(doc(as('tec1'), path), { fileName: 'a.xlsx' }));
            await assertSucceeds(setDoc(doc(as('admin1'), path), { fileName: 'a.xlsx' }));
            await assertSucceeds(getDocs(collection(as('tec1'), 'tambos/t1/planillas')));
            if (strict) {
                await assertFails(updateDoc(doc(as('admin1'), path), { fileName: 'b.xlsx' }));
                await assertFails(deleteDoc(doc(as('admin1'), path)));
            }
        });

        it('pendientes: se crean y resuelven, pero no se reescribe el texto ni el origen', async () => {
            const tec = as('tec1');
            const ref = doc(tec, 'tambos/t1/pendings/pe1');
            await assertSucceeds(setDoc(ref, { text: 'Cambiar sello', status: 'open', originServiceId: 's1' }));
            await assertSucceeds(updateDoc(ref, { status: 'done', resolvedAt: 'x', resolvedInServiceId: 's2' }));
            if (strict) {
                await assertFails(updateDoc(ref, { text: 'otro' }));
                await assertFails(updateDoc(ref, { originServiceId: 'zz' }));
                await assertFails(deleteDoc(ref));
            }
            await assertSucceeds(deleteDoc(doc(as('admin1'), 'tambos/t1/pendings/pe1')));
        });

        it('facturas con CAE no se escriben desde el cliente, ni siendo admin', async () => {
            await assertFails(setDoc(doc(as('admin1'), 'invoices/i1'), { cae: '123' }));
        });
    });
}
