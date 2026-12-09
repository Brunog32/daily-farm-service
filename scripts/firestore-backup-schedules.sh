#!/usr/bin/env bash
# Backups programados de Firestore (fase S0). Los hace Google, sin Functions ni código propio.
#   Diario, retención 7 días (máximo para diarios) + semanal (lunes), retención 14 semanas.
#   Junto con PITR (7 días, ya activo en prod) cubre errores humanos y borrados.
#
#   bash scripts/firestore-backup-schedules.sh dairy-farm-service-dev          # muestra qué haría
#   bash scripts/firestore-backup-schedules.sh dairy-farm-service-dev --apply  # crea los schedules
#
# Requiere Blaze en el proyecto y gcloud logueado con un usuario Owner/Datastore Owner.
# Costo: se cobra el almacenamiento de los backups (con ~1 MB de datos, centavos de USD por mes).
# Restaurar: gcloud firestore databases restore --source-backup=<backup> --destination-database=<nueva-db>
#   (restaura a una base NUEVA; después se copia lo necesario).
set -euo pipefail
PROJECT="${1:?Uso: $0 <project-id> [--apply]}"
APPLY="${2:-}"

run() {
  echo "+ $*"
  if [[ "$APPLY" == "--apply" ]]; then "$@"; fi
}

echo "Schedules actuales en $PROJECT:"
gcloud firestore backups schedules list --project="$PROJECT" --database='(default)' || true
echo

run gcloud firestore backups schedules create --project="$PROJECT" --database='(default)' \
  --recurrence=daily --retention=7d
run gcloud firestore backups schedules create --project="$PROJECT" --database='(default)' \
  --recurrence=weekly --day-of-week=MON --retention=14w

[[ "$APPLY" == "--apply" ]] || echo -e "\nSimulación: agregá --apply para crearlos."
