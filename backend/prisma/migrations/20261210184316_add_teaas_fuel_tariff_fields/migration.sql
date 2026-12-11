/*
  Warnings:

  - You are about to drop the column `suppliedFuelId` on the `teaaslead` table. All the data in the column will be lost.
  - You are about to drop the column `tariff` on the `teaaslead` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE `teaaslead` DROP COLUMN `suppliedFuelId`,
    DROP COLUMN `tariff`,
    ADD COLUMN `bioType` VARCHAR(100) NULL,
    ADD COLUMN `currentFuelPrice` DECIMAL(16, 4) NULL,
    ADD COLUMN `currentFuelQty` DECIMAL(16, 3) NULL,
    ADD COLUMN `currentFuelType` VARCHAR(100) NULL,
    ADD COLUMN `currentFuelUnit` VARCHAR(30) NULL,
    ADD COLUMN `suppliesBio` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `suppliesGas` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `tariffKcal` DECIMAL(16, 4) NULL,
    ADD COLUMN `tariffSteam` DECIMAL(16, 4) NULL;
