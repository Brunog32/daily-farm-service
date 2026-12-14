# OJ Service (daily-farm-service)

PWA (React + Vite) para services de tambos, sobre Firebase (Auth, Firestore, Storage, Functions, Hosting).

## Ambientes

| Alias | Proyecto | Uso |
|---|---|---|
| `dev` (default) | `dairy-farm-service-dev` | pruebas, copia de prod (passwords `dev1234`) |
| `prod` | `dairy-farm-service` | producción |

Config web en `.env.development` / `.env.production` (no se suben; plantilla en `.env.example`).

## Comandos

```bash
npm install                # instala también functions/
npm run dev                # app contra dev
npm test                   # tests unitarios (dominio: CUIT, ledger, fotos)
npm run test:rules         # tests de reglas Firestore/Storage en emulador (necesita Java)
npm run emulators          # Auth/Firestore/Storage/Functions locales; con `npm run dev:emulators`
npm run deploy:dev         # hosting + reglas + índices + storage + functions a dev
npm run deploy:prod        # SOLO hosting a prod (reglas/functions en prod: a mano, ver abajo)
```

## Fase S0: autenticación en dos pasos

**Paso A (esta versión).** Login con Firebase Auth (email sintético `<usuario>@dfs.local`, la pantalla sigue
pidiendo usuario y contraseña). Las reglas (`firestore.rules`, `legacyMode() = true`) siguen aceptando la app
vieja en las colecciones existentes; las colecciones nuevas (`clients`, `accounts`, `movements`, `config`…)
ya son estrictas. Alta/baja/contraseña de usuarios pasa por Functions (`functions/index.js`).

Orden para un ambiente:

1. Backup (`npm run db:dump:prod` en prod).
2. Deploy de Functions y reglas: `firebase deploy --only functions,firestore,storage -P <alias>`
   y la limpieza de imágenes viejas de Functions: `npx firebase functions:artifacts:setpolicy -P <alias>`.
3. Migrar cuentas: `npm run users:migrate -- --project <id>` (simulación) y luego con `--apply`.
   Usa la misma contraseña de cada uno; si tiene menos de 6 caracteres genera una temporal
   (queda en `~/dfs-backups/temp-passwords-<id>.txt`). Es idempotente.
   Si falla por "quota project" de Identity Toolkit, anteponé `GOOGLE_CLOUD_QUOTA_PROJECT=<id>` al comando.
4. Deploy de hosting. Smoke test: login, service **sin conexión** y sincronizarlo, checklist y materiales,
   finalizar, exportar Excel, editar tambo y planilla, ABM de usuarios.
5. Esperar a que todos tengan la versión nueva (`users.appVersion`) y sin borradores pendientes.

**Paso B (más adelante, fuera de horario).** `legacyMode()` → `false` en `firestore.rules`,
`LEGACY_LOGIN = false` y `REQUIRE_AUTH_SESSION = true` en `src/services/session.js`, deploy, y
`npm run users:migrate -- --project <id> --purge-passwords --apply` para borrar las contraseñas en texto plano.

## Backups

`bash scripts/firestore-backup-schedules.sh <project-id> [--apply]`: backup diario (7 días) + semanal (14 semanas).
