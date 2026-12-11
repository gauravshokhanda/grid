CREATE TABLE `PlannedVisit` (
  `id` VARCHAR(30) NOT NULL,
  `leadId` VARCHAR(30) NOT NULL,
  `memberId` VARCHAR(30) NOT NULL,
  `createdById` VARCHAR(30) NOT NULL,
  `scheduledAt` DATETIME(3) NOT NULL,
  `status` ENUM('PLANNED','IN_PROGRESS','COMPLETED','CANCELLED') NOT NULL DEFAULT 'PLANNED',
  `notes` VARCHAR(500) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `PlannedVisit_memberId_scheduledAt_status_idx` (`memberId`,`scheduledAt`,`status`),
  INDEX `PlannedVisit_leadId_scheduledAt_idx` (`leadId`,`scheduledAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `PlannedVisit_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `Lead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `PlannedVisit_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `FieldVisit`
  ADD COLUMN `plannedVisitId` VARCHAR(30) NULL,
  ADD INDEX `FieldVisit_plannedVisitId_idx` (`plannedVisitId`),
  ADD CONSTRAINT `FieldVisit_plannedVisitId_fkey` FOREIGN KEY (`plannedVisitId`) REFERENCES `PlannedVisit`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
