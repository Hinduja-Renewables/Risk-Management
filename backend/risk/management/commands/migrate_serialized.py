"""
Management command: migrate_serialized

Wraps `migrate --noinput` in a Postgres advisory lock so multiple app
containers starting up at once (each running docker-entrypoint.sh) don't
race to apply the same migration concurrently. Postgres DDL isn't isolated
across concurrent sessions the way row writes are -- two containers running
`CREATE TABLE` for the same new model at once can both get past Django's
"already applied?" check before either commits, and the loser crashes with
a duplicate-key error against the internal pg_type catalog instead of a
normal "already applied, skipping" no-op.

SQLite has no such multi-process race (docker-entrypoint.sh only ever runs
against one process at a time there in practice), so this only locks for
Postgres and just delegates straight to `migrate` otherwise.
"""
from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import connection


class Command(BaseCommand):
    help = "Run migrate, serialized across concurrently-starting containers via a Postgres advisory lock."

    # Arbitrary constant, just needs to be the same across every process
    # taking this lock.
    LOCK_ID = 872234501

    def handle(self, *args, **options):
        if connection.vendor != 'postgresql':
            call_command('migrate', '--noinput')
            return

        with connection.cursor() as cursor:
            self.stdout.write("Waiting for migration lock...")
            cursor.execute('SELECT pg_advisory_lock(%s)', [self.LOCK_ID])
            try:
                call_command('migrate', '--noinput')
            finally:
                cursor.execute('SELECT pg_advisory_unlock(%s)', [self.LOCK_ID])
