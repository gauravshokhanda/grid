-- AlterTable
ALTER TABLE `taskreminder` ADD COLUMN `channel` VARCHAR(20) NOT NULL DEFAULT 'APP',
    ADD COLUMN `claimedAt` DATETIME(3) NULL,
    ADD COLUMN `createdBy` VARCHAR(30) NULL,
    ADD COLUMN `errorMsg` TEXT NULL,
    ADD COLUMN `lastAttemptAt` DATETIME(3) NULL,
    ADD COLUMN `recipientId` VARCHAR(30) NULL,
    ADD COLUMN `recurDays` INTEGER NULL,
    ADD COLUMN `retryCount` INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX `TaskReminder_claimedAt_remindAt_idx` ON `TaskReminder`(`claimedAt`, `remindAt`);

-- AddForeignKey
ALTER TABLE `TaskReminder` ADD CONSTRAINT `TaskReminder_recipientId_fkey` FOREIGN KEY (`recipientId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
