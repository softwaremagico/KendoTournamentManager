-- Back up the database first. Resolve duplicate non-null hashes manually before
-- running this script; the unique index creation fails rather than deleting data.
-- Null legacy hashes are still backfilled by the application on a write path.
CREATE UNIQUE INDEX IF NOT EXISTS uq_participant_identity_hash ON participants (tenant_id, id_card_hash);
