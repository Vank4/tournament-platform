# Local database role initialization

001-runtime-role.sql runs only for a NEW local volume. Do not delete an existing database volume to apply it. For an existing local database, have its administrator execute this reviewed role provisioning script once before applying migrations. Never run it unchanged in Production.

DATABASE_URL uses the non-superuser runtime role. MIGRATION_DATABASE_URL uses the migration account. Migration 0002 grants only named infrastructure tables, no general schema creation or immutable-record deletion. Future modules must grant specific privileges in their own migration. Readiness rejects a superuser connection.
