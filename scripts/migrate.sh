#!/bin/sh
# Applies database migrations, including on databases whose migration history is missing
# (created with `prisma db push`) or stuck on the old duplicate "init" migration.
PRISMA="node node_modules/prisma/build/index.js"

LOG=$($PRISMA migrate deploy 2>&1)
STATUS=$?
echo "$LOG"
[ $STATUS -eq 0 ] && exit 0

case "$LOG" in
  # P3005: tables exist but no history. The others: one of these migrations failed half way.
  *P3005*|*20260513000000_init*|*20260912000000_add_contact_inquiry*) ;;
  *) exit $STATUS ;;
esac

echo "Repairing migration history..."
# These two describe the tables that already exist. "Already applied" errors are expected.
$PRISMA migrate resolve --applied 20260414210732_add_compliance_models >/dev/null 2>&1
$PRISMA migrate resolve --applied 20260513000000_init >/dev/null 2>&1
# Safe to run again: it only creates what is missing.
$PRISMA migrate resolve --rolled-back 20260912000000_add_contact_inquiry >/dev/null 2>&1
exec $PRISMA migrate deploy
