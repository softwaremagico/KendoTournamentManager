-- Back up the database before upgrading. Existing guest QR codes must be regenerated.
ALTER TABLE tournaments ADD COLUMN IF NOT EXISTS guest_invitation_version INTEGER NOT NULL DEFAULT 1;
