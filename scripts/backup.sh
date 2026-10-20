#!/usr/bin/env bash
# Encrypted logical backup of the UMMABot database.
#
# Supabase also provides managed daily backups (Pro plan) and Point-in-Time
# Recovery (PITR add-on) — enable both for production. This script adds an
# independent, encrypted, off-platform copy.
#
# Requirements: pg_dump (PostgreSQL 17 client), gpg
# Env:
#   SUPABASE_DB_URL       Session-mode pooler URL (port 5432), e.g.
#                         postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
#   BACKUP_GPG_RECIPIENT  Public-key recipient used to encrypt the dump
#   BACKUP_DIR            Output directory (default ./backups)
#   BACKUP_RETENTION_DAYS Local retention (default 30)
set -euo pipefail

: "${SUPABASE_DB_URL:?SUPABASE_DB_URL is required}"
: "${BACKUP_GPG_RECIPIENT:?BACKUP_GPG_RECIPIENT is required}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION="${BACKUP_RETENTION_DAYS:-30}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"

OUT="$BACKUP_DIR/ummabot-$STAMP.dump.gpg"
echo "→ Dumping database (schemas: public, auth)…"
pg_dump "$SUPABASE_DB_URL" \
  --format=custom --no-owner --no-privileges \
  --schema=public --schema=auth \
  | gpg --batch --yes --trust-model always --encrypt --recipient "$BACKUP_GPG_RECIPIENT" --output "$OUT"

sha256sum "$OUT" > "$OUT.sha256"
echo "✓ Wrote $OUT ($(du -h "$OUT" | cut -f1))"

find "$BACKUP_DIR" -name 'ummabot-*.dump.gpg*' -mtime +"$RETENTION" -delete
echo "✓ Pruned backups older than $RETENTION days"

# Restore (into an empty database):
#   gpg --decrypt ummabot-<stamp>.dump.gpg | pg_restore --no-owner --dbname "$TARGET_DB_URL"
