-- Trash retention is not defined in the signed Phase 1 contract. Keep records
-- until an authorized Admin permanently deletes them; do not infer auto-expiry.
ALTER TABLE `TrashEntry`
  MODIFY `expiresAt` DATETIME(3) NULL;
