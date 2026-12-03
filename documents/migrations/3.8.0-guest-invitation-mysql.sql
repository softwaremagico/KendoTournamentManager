-- Back up the database before upgrading. Existing guest QR codes must be regenerated.
SET @guest_version_exists := (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'tournaments' AND column_name = 'guest_invitation_version'
);
SET @guest_version_sql := IF(@guest_version_exists = 0,
    'ALTER TABLE tournaments ADD COLUMN guest_invitation_version INT NOT NULL DEFAULT 1',
    'SELECT 1');
PREPARE guest_version_migration FROM @guest_version_sql;
EXECUTE guest_version_migration;
DEALLOCATE PREPARE guest_version_migration;
