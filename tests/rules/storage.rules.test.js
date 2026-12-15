import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { ref, uploadBytes, getBytes, deleteObject } from 'firebase/storage';
import { makeEnv, seedUsers } from './helpers.js';

const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

describe('storage.rules', () => {
    let env;
    beforeAll(async () => { env = await makeEnv({ storage: true, strict: true }); });
    afterAll(async () => { await env.cleanup(); });
    beforeEach(async () => { await env.clearStorage(); await env.clearFirestore(); await seedUsers(env); });

    const st = (uid) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).storage();

    it('técnico activo sube y lee fotos de un service', async () => {
        const r = ref(st('tec1'), 'photos/services/srv_1/a.jpg');
        await assertSucceeds(uploadBytes(r, jpg, { contentType: 'image/jpeg' }));
        await assertSucceeds(getBytes(r));
    });

    it('sin auth o dado de baja: nada', async () => {
        await assertFails(uploadBytes(ref(st(null), 'photos/services/srv_1/b.jpg'), jpg, { contentType: 'image/jpeg' }));
        await assertFails(uploadBytes(ref(st('off1'), 'photos/services/srv_1/c.jpg'), jpg, { contentType: 'image/jpeg' }));
    });

    it('solo imágenes, en entidades conocidas, sin pisar', async () => {
        await assertFails(uploadBytes(ref(st('tec1'), 'photos/services/srv_1/x.pdf'), jpg, { contentType: 'application/pdf' }));
        await assertFails(uploadBytes(ref(st('tec1'), 'photos/otra/1/x.jpg'), jpg, { contentType: 'image/jpeg' }));
        await assertFails(uploadBytes(ref(st('tec1'), 'otra-carpeta/x.jpg'), jpg, { contentType: 'image/jpeg' }));
        const r = ref(st('tec1'), 'photos/services/srv_1/d.jpg');
        await uploadBytes(r, jpg, { contentType: 'image/jpeg' });
        await assertFails(uploadBytes(r, jpg, { contentType: 'image/jpeg' }));
    });

    it('borrar fotos: solo admin', async () => {
        const path = 'photos/tambos/t1/e.jpg';
        await uploadBytes(ref(st('tec1'), path), jpg, { contentType: 'image/jpeg' });
        await assertFails(deleteObject(ref(st('tec1'), path)));
        await assertSucceeds(deleteObject(ref(st('admin1'), path)));
    });

    it('fotos de componentes de instalaciones: las sube el técnico', async () => {
        await assertSucceeds(uploadBytes(ref(st('tec1'), 'photos/components/t1--gas/a.jpg'), jpg, { contentType: 'image/jpeg' }));
    });

    it('planilla original (.xlsx): solo admin sube, no se pisa ni se borra', async () => {
        const xlsx = new Uint8Array([0x50, 0x4b, 3, 4]);
        const type = { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
        await assertFails(uploadBytes(ref(st('tec1'), 'planillas/t1/p1.xlsx'), xlsx, type));
        const r = ref(st('admin1'), 'planillas/t1/p1.xlsx');
        await assertSucceeds(uploadBytes(r, xlsx, type));
        await assertSucceeds(getBytes(ref(st('tec1'), 'planillas/t1/p1.xlsx')));
        await assertFails(uploadBytes(r, xlsx, type));
        await assertFails(deleteObject(r));
        await assertFails(uploadBytes(ref(st('admin1'), 'planillas/t1/x.exe'), xlsx, type));
    });
});
