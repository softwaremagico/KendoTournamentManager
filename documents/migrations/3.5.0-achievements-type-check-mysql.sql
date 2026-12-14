-- Kendo Tournament Manager 3.5.0
-- Refresh achievements_achievement_type_check to include SWISS_WINNER and BUCHHOLZ_WHISPERER.
-- Run once, after taking a verified backup and before/after starting version 3.5.0.
-- MySQL 8.0.16+ (CHECK constraints are enforced).
-- MySQL commits DDL implicitly. Restore the backup rather than rerunning a partially completed script.
--
-- Hibernate ddl-auto=update does not refresh existing CHECK constraints, so databases upgraded
-- from 3.4.x may reject the new achievement types when achievements are generated.
--
-- The constraint name may differ on some installations. Inspect with:
-- SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS
-- WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'achievements' AND CONSTRAINT_TYPE = 'CHECK';

ALTER TABLE achievements DROP CHECK achievements_achievement_type_check;

ALTER TABLE achievements
    ADD CONSTRAINT achievements_achievement_type_check
        CHECK (achievement_type IN ('BILLY_THE_KID','LETHAL_WEAPON','TERMINATOR','JUGGERNAUT','THE_KING','LOOKS_GOOD_FROM_FAR_AWAY_BUT','I_LOVE_THE_FLAGS','THE_TOWER','THE_CASTLE','ENTRENCHED','A_LITTLE_OF_EVERYTHING','BONE_BREAKER','FLEXIBLE_AS_BAMBOO','SWEATY_TENUGUI','THE_WINNER','THE_WINNER_TEAM','SWISS_WINNER','BUCHHOLZ_WHISPERER','WOODCUTTER','HEAD_SHOT','YOU_ARE_UNDER_ARREST','THE_NEVER_ENDING_STORY','LOVE_SHARING','MASTER_THE_LOOP','TIS_BUT_A_SCRATCH','FIRST_BLOOD','DARUMA','STORMTROOPER_SYNDROME','V_FOR_VENDETTA','SITH_APPRENTICES_ALWAYS_KILL_THEIR_MASTER','DETHRONE_THE_KING','CLIMB_THE_LADDER','LONG_PATH'));
