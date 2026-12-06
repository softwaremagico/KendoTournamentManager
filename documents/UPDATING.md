# From version 2.11.1 to 2.12.0

Duels duration column on database, has been changed. If you have a running database, execute on the database:

Postgresql:

```
alter table duels
    alter column duration type int using duration::bigint;
    
alter table duels
    alter column competitor_1_fault_time type bigint using competitor_1_fault_time::bigint;

alter table duels
    alter column competitor_2_fault_time type bigint using competitor_2_fault_time::bigint;
    
alter table competitor_1_score_time
    alter column competitor1scoretime type int using competitor1scoretime::bigint;
    
alter table competitor_2_score_time
    alter column competitor2scoretime type int using competitor2scoretime::bigint;
```

# From version 2.14.X to 2.15.0

```               
alter table public.tournament_extra_properties
    drop constraint tournament_extra_properties_property_key_check;

alter table public.tournament_extra_properties
    add constraint tournament_extra_properties_property_key_check
        check ((property_key)::text = ANY
               (ARRAY [('MAXIMIZE_FIGHTS'::character varying)::text, ('AVOID_DUPLICATES'::character varying)::text, ('KING_INDEX'::character varying)::text, ('KING_DRAW_RESOLUTION'::character varying)::text, ('DIPLOMA_NAME_HEIGHT'::character varying)::text, ('NUMBER_OF_WINNERS'::character varying)::text, ('LEAGUE_FIGHTS_ORDER_GENERATION'::character varying)::text, ('ODD_FIGHTS_RESOLVED_ASAP'::character varying)::text]));

```


# From version 2.15.X to 2.16.0

```
alter table public.tournaments
    drop constraint tournaments_tournament_type_check;

alter table public.tournaments
    add constraint tournaments_tournament_type_check
        check ((tournament_type)::text = ANY
               (ARRAY [('CHAMPIONSHIP'::character varying)::text, ('TREE'::character varying)::text, ('LEAGUE'::character varying)::text, ('LOOP'::character varying)::text, ('CUSTOM_CHAMPIONSHIP'::character varying)::text, ('KING_OF_THE_MOUNTAIN'::character varying)::text, ('CUSTOMIZED'::character varying)::text, ('BUBBLE_SORT'::character varying)::text]));

```

# From version 2.16.0 to 2.17.0


```
alter table public.tournaments
    drop constraint tournaments_tournament_type_check;

alter table public.tournaments
    add constraint tournaments_tournament_type_check
        check ((tournament_type)::text = ANY
               (ARRAY [('CHAMPIONSHIP'::character varying)::text, ('TREE'::character varying)::text, ('LEAGUE'::character varying)::text, ('LOOP'::character varying)::text, ('CUSTOM_CHAMPIONSHIP'::character varying)::text, ('KING_OF_THE_MOUNTAIN'::character varying)::text, ('CUSTOMIZED'::character varying)::text, ('SENBATSU'::character varying)::text, ('BUBBLE_SORT'::character varying)::text]));
               
               
alter table public.tournament_extra_properties
    drop constraint tournament_extra_properties_property_key_check;

alter table public.tournament_extra_properties
    add constraint tournament_extra_properties_property_key_check
        check ((property_key)::text = ANY
               (ARRAY [('MAXIMIZE_FIGHTS'::character varying)::text, ('AVOID_DUPLICATES'::character varying)::text, ('KING_INDEX'::character varying)::text, ('KING_DRAW_RESOLUTION'::character varying)::text, ('DIPLOMA_NAME_HEIGHT'::character varying)::text, ('NUMBER_OF_WINNERS'::character varying)::text, ('LEAGUE_FIGHTS_ORDER_GENERATION'::character varying)::text, ('ODD_FIGHTS_RESOLVED_ASAP'::character varying)::text, ('SENBATSU_CHALLENGE_DISTANCE'::character varying)::text]));

```

# From version 3.5.0 to 3.6.0

Version 3.6.0 introduces tenant isolation. Back up the database, stop the
application, run exactly one platform-specific script, then start 3.6.0:

| Database | Script |
|----------|--------|
| PostgreSQL 14+ | [`migrations/3.6.0-tenancy-postgresql.sql`](migrations/3.6.0-tenancy-postgresql.sql) |
| MySQL 8+ | [`migrations/3.6.0-tenancy-mysql.sql`](migrations/3.6.0-tenancy-mysql.sql) |

The migration creates `Default` with ID `1` and assigns all
existing records to it. The PostgreSQL script aborts when that invariant cannot
be established. MySQL prints the required ID check: stop immediately unless it
returns `1`. MySQL removes its prior global unique indexes automatically before
adding the tenant-local uniqueness constraints. They also create non-unique
indexes for the most frequent tenant-scoped queries; PostgreSQL creates them
concurrently after the main transaction and MySQL builds them with
`ALGORITHM=INPLACE, LOCK=NONE`. Existing `*_tenant_idx` indexes and tenant-local
uniqueness are unchanged.

The scripts are single-use migration scripts. MySQL DDL commits implicitly, so
restore the verified backup rather than rerunning a partially completed script.

On a new empty installation, the application creates `Default`
automatically. On an installation that already has users, clubs or tournaments,
startup fails until the manual 3.6.0 script has been executed.

After the first start, create the platform administrator by supplying both
properties once through the deployment environment, then remove them:

```
bootstrap.super-admin.username=platform-admin@example.com
bootstrap.super-admin.password=<strong-unique-password>
```

For the Docker Compose examples, set `BOOTSTRAP_SUPER_ADMIN_USERNAME` and
`BOOTSTRAP_SUPER_ADMIN_PASSWORD` in the Compose environment or `.env` before
starting the backend, then remove them and recreate that container.
Preserve the existing database encryption key during an upgrade: replacing it
does not migrate encrypted records. Back up and verify the database first.
Version 3.8.0 writes encrypted values in an authenticated `v2:` format while
still reading legacy AES-CBC values. Existing rows do not need a bulk migration;
each row is upgraded on its next write. The new representation uses a random
IV per value and a 16-byte authentication tag, so a value of up to 161 UTF-8
bytes fits the existing 255-character text columns, which covers everything the
legacy format could store. Longer values require widening the corresponding
encrypted column before they are written. Image columns keep the same
double-Base64 expansion as in 3.7.x.

Only `SUPER_ADMIN` users can create, edit, activate or deactivate tenants.
Tenant `ADMIN` users manage only their own organization and cannot assign the
platform role. Deactivating a tenant invalidates new logins, existing JWT
requests and new WebSocket subscriptions for that tenant.

# From version 3.7.1 to 3.8.0

Version 3.8.0 introduces credential-free tournament self-registration. Back up
and verify the database, stop the application, run both scripts for your database
in the listed order, then start 3.8.0 with `spring.kendo.datasource.jpa.hibernate.ddl-auto=update`:

| Database | Script |
|----------|--------|
| PostgreSQL 14+ | [`migrations/3.8.0-self-registration-postgresql.sql`](migrations/3.8.0-self-registration-postgresql.sql), then [`migrations/3.8.0-registration-review-postgresql.sql`](migrations/3.8.0-registration-review-postgresql.sql) |
| MySQL 8.0.29+ | [`migrations/3.8.0-self-registration-mysql.sql`](migrations/3.8.0-self-registration-mysql.sql), then [`migrations/3.8.0-registration-review-mysql.sql`](migrations/3.8.0-registration-review-mysql.sql) |

The scripts add the revocable invitation version, the public-registration role
metadata, and a uniqueness constraint for participants/roles. They remove
historical duplicate role rows before adding the constraint. The MySQL script
uses guarded statements and is safe to rerun after a partial failure; still
keep the verified backup until the upgraded application has been checked. The
repetition and partial-application cases for the self-registration script can be verified with
[`tests/test-mysql-self-registration.sh`](migrations/tests/test-mysql-self-registration.sh)
when Docker is available. The review script adds the request history and
reservation table. MySQL DDL commits implicitly; if the review script fails
partway through, restore the verified backup before retrying.

For details on generating invitations and on the participant form, see the
wiki page [Tournament self-registration](https://github.com/softwaremagico/KendoTournamentManager/wiki/Tournament-Self-Registration).

For indexed participant identity lookup, also run the matching
`3.8.0-participant-id-hash-mysql.sql` or `3.8.0-participant-id-hash-postgresql.sql`
script. Existing encrypted identity values are indexed lazily on the write path;
until then, lookups fall back to scanning only rows without a hash. The MySQL
script is not rerunnable; restore a verified backup after a partial failure.

Public registration is limited by default to 30 requests per minute per remote
address per backend instance. `registration.public.max-requests-per-minute`
must be positive if configured. For multiple instances, enforce a shared limit
at a trusted gateway as well.

After applying the participant hash migration, run the matching
`3.8.0-participant-id-unique-mysql.sql` or
`3.8.0-participant-id-unique-postgresql.sql` script. Back up the database and
resolve any duplicate non-null identity hashes before creating the unique index;
the migration fails rather than deleting or combining existing participants.
Legacy rows with null hashes require backfill before their database uniqueness
can be enforced. The MySQL script is guarded and safe to rerun after a partial
failure.

After those scripts, run `3.8.0-guest-invitation-mysql.sql` or
`3.8.0-guest-invitation-postgresql.sql` for your database. This adds an
independent guest invitation version. Existing guest QR codes lack an expiry
and version and will no longer work; generate and distribute new codes after
the upgrade. Guest links expire after 30 days. An editor or administrator can
revoke them using `POST /qr/guest/tournament/{tournamentId}/renew`; guest JWTs
already issued remain valid until their own expiry.
