-- Back up the database first. Resolve duplicate non-null hashes manually before
-- running this script; the unique index creation fails rather than deleting data.
-- Null legacy hashes are still backfilled by the application on a write path.
-- The guarded statement makes the script safe to rerun after a partial failure.
SET @identity_unique_index_exists := (
    SELECT COUNT(*)
    FROM information_schema.statistics
    WHERE table_schema = DATABASE()
      AND table_name = 'participants'
      AND index_name = 'uq_participant_identity_hash'
);
SET @identity_unique_index_sql := IF(
    @identity_unique_index_exists = 0,
    'CREATE UNIQUE INDEX uq_participant_identity_hash ON participants (tenant_id, id_card_hash)',
    'SELECT 1'
);
PREPARE identity_unique_index_statement FROM @identity_unique_index_sql;
EXECUTE identity_unique_index_statement;
DEALLOCATE PREPARE identity_unique_index_statement;
