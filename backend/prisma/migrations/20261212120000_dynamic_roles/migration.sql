ALTER TABLE `Role` ADD COLUMN `active` BOOLEAN NOT NULL DEFAULT true;
CREATE TABLE `RoleGrant` (
  `id` VARCHAR(30) NOT NULL,
  `roleId` VARCHAR(30) NOT NULL,
  `moduleKey` VARCHAR(100) NOT NULL,
  `actions` JSON NOT NULL,
  `scope` VARCHAR(10) NOT NULL DEFAULT 'OWN',
  PRIMARY KEY (`id`),
  UNIQUE INDEX `RoleGrant_roleId_moduleKey_key` (`roleId`, `moduleKey`),
  CONSTRAINT `RoleGrant_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `Role` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
