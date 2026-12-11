-- Align all configured office geofences with the signed Phase 1 contract.
-- This updates office configuration only; attendance and location records are untouched.
UPDATE `Office` SET `checkInRadiusMeters` = 200;

ALTER TABLE `Office`
  MODIFY `checkInRadiusMeters` INTEGER NOT NULL DEFAULT 200;
