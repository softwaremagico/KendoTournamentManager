-- Existing encrypted IDs are backfilled on a write path by the application.
ALTER TABLE participants ADD COLUMN IF NOT EXISTS id_card_hash VARCHAR(128);
CREATE INDEX IF NOT EXISTS ind_participant_id_hash ON participants (tenant_id, id_card_hash);
