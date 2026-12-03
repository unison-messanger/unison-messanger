#!/usr/bin/env bash

set -Eeuo pipefail
umask 077

backup_once() (
    root=/backups
    index=0
    day=$(date -u +%F)
    destination="$root/$day"
    if [[ -f "$destination/.complete" ]]; then
        exit 0
    fi

    staging=$(mktemp -d "$root/.in-progress-$day.XXXXXXXX")
    trap 'rm -rf -- "$staging"' EXIT

    psql --dbname=postgres --no-psqlrc --set=ON_ERROR_STOP=1 --tuples-only --no-align \
        --record-separator-zero \
        --command='SELECT datname FROM pg_database WHERE datallowconn AND NOT datistemplate ORDER BY datname' \
        > "$staging/.database-names"
    pg_dumpall --globals-only --no-role-passwords --database=postgres > "$staging/globals.sql"
    while IFS= read -r -d '' database; do
        ((++index))
        printf -v filename '%04d.dump' "$index"
        PGDATABASE="$database" pg_dump --format=custom --create --file="$staging/$filename"
        pg_restore --list "$staging/$filename" >/dev/null
        printf '%s\t%q\n' "$filename" "$database" >> "$staging/databases.tsv"
    done < "$staging/.database-names"
    if ((index == 0)); then
        printf >&2 'No PostgreSQL databases found for backup\n'
        exit 1
    fi
    rm -- "$staging/.database-names"

    (
        cd "$staging"
        sha256sum -- ./*.dump globals.sql databases.tsv > SHA256SUMS
        touch .complete
    )
    mv -T -- "$staging" "$destination"
    printf 'PostgreSQL backup completed for %s UTC (%s databases)\n' "$day" "$index"
)

if [[ "${1:-}" == "--once" ]]; then
    backup_once
    exit
fi

# Check hourly and immediately after restart. An unsuccessful run retries sooner.
while true; do
    if bash "$0" --once; then
        sleep 3600
    else
        sleep 300
    fi
done
