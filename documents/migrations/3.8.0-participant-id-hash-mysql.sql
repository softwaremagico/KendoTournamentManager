-- Run once after backing up the database. Existing encrypted IDs are backfilled
-- when encountered on a write path; they cannot be decrypted by this script.
ALTER TABLE participants ADD COLUMN id_card_hash VARCHAR(128) NULL;
CREATE INDEX ind_participant_id_hash ON participants (tenant_id, id_card_hash);
