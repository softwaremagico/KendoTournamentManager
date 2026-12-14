-- Kendo Tournament Manager 3.5.0
-- Refresh achievements_achievement_type_check to include SWISS_WINNER and BUCHHOLZ_WHISPERER.
-- Run once, after taking a verified backup and before/after starting version 3.5.0.
-- PostgreSQL 14+
--
-- Hibernate ddl-auto=update does not refresh existing CHECK constraints, so databases upgraded
-- from 3.4.x may reject the new achievement types when achievements are generated.

BEGIN;

ALTER TABLE achievements DROP CONSTRAINT IF EXISTS achievements_achievement_type_check;

ALTER TABLE achievements
    ADD CONSTRAINT achievements_achievement_type_check
        CHECK ((achievement_type)::text = ANY
               (ARRAY [('BILLY_THE_KID'::character varying)::text, ('LETHAL_WEAPON'::character varying)::text, ('TERMINATOR'::character varying)::text, ('JUGGERNAUT'::character varying)::text, ('THE_KING'::character varying)::text, ('LOOKS_GOOD_FROM_FAR_AWAY_BUT'::character varying)::text, ('I_LOVE_THE_FLAGS'::character varying)::text, ('THE_TOWER'::character varying)::text, ('THE_CASTLE'::character varying)::text, ('ENTRENCHED'::character varying)::text, ('A_LITTLE_OF_EVERYTHING'::character varying)::text, ('BONE_BREAKER'::character varying)::text, ('FLEXIBLE_AS_BAMBOO'::character varying)::text, ('SWEATY_TENUGUI'::character varying)::text, ('THE_WINNER'::character varying)::text, ('THE_WINNER_TEAM'::character varying)::text, ('SWISS_WINNER'::character varying)::text, ('BUCHHOLZ_WHISPERER'::character varying)::text, ('WOODCUTTER'::character varying)::text, ('HEAD_SHOT'::character varying)::text, ('YOU_ARE_UNDER_ARREST'::character varying)::text, ('THE_NEVER_ENDING_STORY'::character varying)::text, ('LOVE_SHARING'::character varying)::text, ('MASTER_THE_LOOP'::character varying)::text, ('TIS_BUT_A_SCRATCH'::character varying)::text, ('FIRST_BLOOD'::character varying)::text, ('DARUMA'::character varying)::text, ('STORMTROOPER_SYNDROME'::character varying)::text, ('V_FOR_VENDETTA'::character varying)::text, ('SITH_APPRENTICES_ALWAYS_KILL_THEIR_MASTER'::character varying)::text, ('DETHRONE_THE_KING'::character varying)::text, ('CLIMB_THE_LADDER'::character varying)::text, ('LONG_PATH'::character varying)::text]));

COMMIT;
