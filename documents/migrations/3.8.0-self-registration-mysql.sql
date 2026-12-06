-- Kendo Tournament Manager 3.8.0
-- Manual migration for credential-free self-registration.
-- Run after taking a verified backup, before starting 3.8.0 with
-- spring.kendo.datasource.jpa.hibernate.ddl-auto=update.
-- MySQL 8.0+ (window functions; verified on 8.0.46 and 9.7.4). The script is
-- idempotent and can be rerun after a partially applied migration.

-- 1. Revocable invitation version. Existing tournaments keep version 1, so
--    links generated after the upgrade remain valid until explicitly renewed.
SET @ktm_statement = IF(
    EXISTS (SELECT 1
            FROM information_schema.columns
            WHERE table_schema = DATABASE()
              AND table_name = 'tournaments'
              AND column_name = 'registration_version'),
    'SELECT 1',
    'ALTER TABLE tournaments ADD COLUMN registration_version INT NOT NULL DEFAULT 1');
PREPARE ktm_migration FROM @ktm_statement;
EXECUTE ktm_migration;
DEALLOCATE PREPARE ktm_migration;

-- 2. Public registration metadata on roles.
SET @ktm_statement = IF(
    EXISTS (SELECT 1
            FROM information_schema.columns
            WHERE table_schema = DATABASE()
              AND table_name = 'roles'
              AND column_name = 'team_preference'),
    'SELECT 1',
    'ALTER TABLE roles ADD COLUMN team_preference VARCHAR(255) NULL');
PREPARE ktm_migration FROM @ktm_statement;
EXECUTE ktm_migration;
DEALLOCATE PREPARE ktm_migration;

SET @ktm_statement = IF(
    EXISTS (SELECT 1
            FROM information_schema.columns
            WHERE table_schema = DATABASE()
              AND table_name = 'roles'
              AND column_name = 'pending_review'),
    'SELECT 1',
    'ALTER TABLE roles ADD COLUMN pending_review BIT NOT NULL DEFAULT b''0''');
PREPARE ktm_migration FROM @ktm_statement;
EXECUTE ktm_migration;
DEALLOCATE PREPARE ktm_migration;

-- 3. A participant can hold several roles in the same tournament (for example
--    COMPETITOR and REFEREE). Remove historical duplicates before adding the
--    unique constraint; keep the oldest role row in each group.
DELETE r FROM roles r
JOIN (
    SELECT id,
           ROW_NUMBER() OVER (
               PARTITION BY tenant_id, tournament, participant, role_type
               ORDER BY id
           ) AS duplicate_number
    FROM roles
) ranked ON ranked.id = r.id
WHERE ranked.duplicate_number > 1;

-- MySQL does not support ADD CONSTRAINT IF NOT EXISTS. Look for an existing
-- unique index with the target columns (or with the target name) before adding
-- the constraint, so repeated and partially applied runs are safe.
SET @role_unique_name = (
    SELECT index_name
    FROM (
        SELECT index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS columns_in_index
        FROM information_schema.statistics
        WHERE table_schema = DATABASE()
          AND table_name = 'roles'
          AND non_unique = 0
          AND index_name <> 'PRIMARY'
        GROUP BY index_name
    ) indexes
    WHERE columns_in_index = 'tenant_id,tournament,participant,role_type'
       OR index_name = 'uk_roles_tenant_tournament_participant_type'
    LIMIT 1
);

SET @ktm_statement = IF(@role_unique_name IS NULL,
    'ALTER TABLE roles ADD CONSTRAINT uk_roles_tenant_tournament_participant_type UNIQUE (tenant_id, tournament, participant, role_type)',
    'SELECT 1');
PREPARE ktm_migration FROM @ktm_statement;
EXECUTE ktm_migration;
DEALLOCATE PREPARE ktm_migration;
