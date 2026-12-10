-- CreateTable
CREATE TABLE `User` (
    `id` VARCHAR(30) NOT NULL,
    `email` VARCHAR(255) NULL,
    `phone` VARCHAR(30) NULL,
    `passwordHash` VARCHAR(255) NULL,
    `displayName` VARCHAR(180) NOT NULL,
    `status` ENUM('ACTIVE', 'INACTIVE', 'INVITED') NOT NULL DEFAULT 'INVITED',
    `roleId` VARCHAR(30) NOT NULL,
    `officeId` VARCHAR(30) NULL,
    `managerId` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `User_email_key`(`email`),
    UNIQUE INDEX `User_phone_key`(`phone`),
    INDEX `User_officeId_status_idx`(`officeId`, `status`),
    INDEX `User_managerId_status_idx`(`managerId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Role` (
    `id` VARCHAR(30) NOT NULL,
    `key` VARCHAR(80) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `description` VARCHAR(500) NULL,
    `isSystem` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Role_key_key`(`key`),
    UNIQUE INDEX `Role_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Permission` (
    `id` VARCHAR(30) NOT NULL,
    `pageKey` VARCHAR(100) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `description` VARCHAR(500) NULL,

    UNIQUE INDEX `Permission_pageKey_key`(`pageKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RolePermission` (
    `id` VARCHAR(30) NOT NULL,
    `roleId` VARCHAR(30) NOT NULL,
    `permissionId` VARCHAR(30) NOT NULL,
    `accessLevel` INTEGER NOT NULL,

    INDEX `RolePermission_permissionId_accessLevel_idx`(`permissionId`, `accessLevel`),
    UNIQUE INDEX `RolePermission_roleId_permissionId_key`(`roleId`, `permissionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `UserSession` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `userAgent` VARCHAR(500) NULL,
    `ipAddress` VARCHAR(45) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,

    INDEX `UserSession_userId_revokedAt_expiresAt_idx`(`userId`, `revokedAt`, `expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RefreshToken` (
    `id` VARCHAR(30) NOT NULL,
    `sessionId` VARCHAR(30) NOT NULL,
    `tokenHash` VARCHAR(255) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `replacedBy` VARCHAR(30) NULL,

    UNIQUE INDEX `RefreshToken_tokenHash_key`(`tokenHash`),
    INDEX `RefreshToken_sessionId_revokedAt_expiresAt_idx`(`sessionId`, `revokedAt`, `expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OtpChallenge` (
    `id` VARCHAR(30) NOT NULL,
    `phone` VARCHAR(30) NOT NULL,
    `codeHash` VARCHAR(255) NOT NULL,
    `purpose` ENUM('LOGIN', 'PHONE_VERIFICATION') NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `expiresAt` DATETIME(3) NOT NULL,
    `consumedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `OtpChallenge_phone_purpose_consumedAt_expiresAt_idx`(`phone`, `purpose`, `consumedAt`, `expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PasswordResetToken` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `tokenHash` VARCHAR(255) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `usedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `PasswordResetToken_tokenHash_key`(`tokenHash`),
    INDEX `PasswordResetToken_userId_usedAt_expiresAt_idx`(`userId`, `usedAt`, `expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Office` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `address` VARCHAR(500) NULL,
    `latitude` DECIMAL(10, 7) NULL,
    `longitude` DECIMAL(10, 7) NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Office_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReportingSchedule` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `officeCheckIn` VARCHAR(5) NULL,
    `workStart` VARCHAR(5) NULL,
    `workEnd` VARCHAR(5) NULL,
    `reportDue` VARCHAR(5) NULL,
    `activeDaysMask` INTEGER NOT NULL DEFAULT 31,
    `timezone` VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ReportingSchedule_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ApplicationSetting` (
    `id` VARCHAR(30) NOT NULL,
    `key` VARCHAR(120) NOT NULL,
    `value` JSON NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ApplicationSetting_key_key`(`key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PlantType` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(180) NOT NULL,
    `extended` BOOLEAN NOT NULL DEFAULT false,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `PlantType_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Equipment` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(200) NOT NULL,
    `category` VARCHAR(120) NULL,
    `typicalCurrentFuel` VARCHAR(255) NULL,
    `gasSideChange` TEXT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Equipment_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PlantEquipmentMapping` (
    `id` VARCHAR(30) NOT NULL,
    `plantTypeId` VARCHAR(30) NOT NULL,
    `equipmentId` VARCHAR(30) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    INDEX `PlantEquipmentMapping_plantTypeId_sortOrder_idx`(`plantTypeId`, `sortOrder`),
    UNIQUE INDEX `PlantEquipmentMapping_plantTypeId_equipmentId_key`(`plantTypeId`, `equipmentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Fuel` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(180) NOT NULL,
    `group` ENUM('LIQUID', 'SOLID', 'ELECTRICITY', 'GASEOUS', 'OTHER') NOT NULL,
    `unit` VARCHAR(30) NOT NULL,
    `description` VARCHAR(500) NULL,
    `estimated` BOOLEAN NOT NULL DEFAULT false,
    `ncvKcalPerUnit` DECIMAL(16, 5) NULL,
    `density` DECIMAL(12, 6) NULL,
    `combustionEfficiency` DECIMAL(8, 6) NULL,
    `kgLpgPerUnit` DECIMAL(16, 8) NULL,
    `co2KgPerUnit` DECIMAL(16, 8) NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Fuel_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `FuelConversionFactor` (
    `id` VARCHAR(30) NOT NULL,
    `fuelId` VARCHAR(30) NOT NULL,
    `equipmentId` VARCHAR(30) NULL,
    `factor` DECIMAL(16, 8) NOT NULL,
    `unit` VARCHAR(30) NOT NULL,
    `source` VARCHAR(255) NULL,

    INDEX `FuelConversionFactor_fuelId_idx`(`fuelId`),
    UNIQUE INDEX `FuelConversionFactor_fuelId_equipmentId_unit_key`(`fuelId`, `equipmentId`, `unit`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `FuelPriceHistory` (
    `id` VARCHAR(30) NOT NULL,
    `fuelId` VARCHAR(30) NOT NULL,
    `effectiveFrom` DATE NOT NULL,
    `effectiveTo` DATE NULL,
    `price` DECIMAL(16, 4) NOT NULL,
    `adder` DECIMAL(16, 4) NOT NULL DEFAULT 0,
    `currency` CHAR(3) NOT NULL DEFAULT 'INR',
    `source` VARCHAR(255) NULL,

    INDEX `FuelPriceHistory_fuelId_effectiveFrom_effectiveTo_idx`(`fuelId`, `effectiveFrom`, `effectiveTo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PricingParameter` (
    `id` VARCHAR(30) NOT NULL,
    `effectiveFrom` DATE NOT NULL,
    `effectiveTo` DATE NULL,
    `lpgPricePerKg` DECIMAL(16, 4) NOT NULL,
    `netOffPerKg` DECIMAL(16, 4) NOT NULL DEFAULT 0,
    `transportPerKg` DECIMAL(16, 4) NOT NULL DEFAULT 0,
    `maintenancePercent` DECIMAL(8, 4) NOT NULL DEFAULT 0,
    `preHeatPerUnit` DECIMAL(16, 4) NOT NULL DEFAULT 0,
    `lpgCo2KgPerKg` DECIMAL(12, 6) NOT NULL DEFAULT 2.9816,
    `reason` VARCHAR(500) NULL,
    `createdBy` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PricingParameter_effectiveFrom_effectiveTo_idx`(`effectiveFrom`, `effectiveTo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `IndustryType` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(180) NOT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `IndustryType_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `IndustryEquipmentMapping` (
    `id` VARCHAR(30) NOT NULL,
    `industryTypeId` VARCHAR(30) NOT NULL,
    `equipmentId` VARCHAR(30) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    INDEX `IndustryEquipmentMapping_industryTypeId_sortOrder_idx`(`industryTypeId`, `sortOrder`),
    UNIQUE INDEX `IndustryEquipmentMapping_industryTypeId_equipmentId_key`(`industryTypeId`, `equipmentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EquipmentSpecification` (
    `id` VARCHAR(30) NOT NULL,
    `equipmentId` VARCHAR(30) NOT NULL,
    `key` VARCHAR(100) NOT NULL,
    `label` VARCHAR(150) NOT NULL,
    `unit` VARCHAR(40) NULL,
    `required` BOOLEAN NOT NULL DEFAULT false,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    INDEX `EquipmentSpecification_equipmentId_sortOrder_idx`(`equipmentId`, `sortOrder`),
    UNIQUE INDEX `EquipmentSpecification_equipmentId_key_key`(`equipmentId`, `key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RetailPriceList` (
    `id` VARCHAR(30) NOT NULL,
    `businessType` VARCHAR(100) NOT NULL,
    `cylinderType` VARCHAR(100) NOT NULL,
    `brand` VARCHAR(100) NULL,
    `effectiveFrom` DATE NOT NULL,
    `effectiveTo` DATE NULL,
    `priceInclGst` DECIMAL(16, 4) NOT NULL,
    `discount` DECIMAL(9, 4) NOT NULL DEFAULT 0,
    `margin` DECIMAL(16, 4) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `RetailPriceList_businessType_cylinderType_effectiveFrom_idx`(`businessType`, `cylinderType`, `effectiveFrom`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ScoringParameter` (
    `id` VARCHAR(30) NOT NULL,
    `leadType` ENUM('INDUSTRIAL', 'RETAIL', 'TEAAS') NOT NULL DEFAULT 'INDUSTRIAL',
    `factorKey` VARCHAR(80) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `maxPoints` INTEGER NOT NULL,
    `rulesText` TEXT NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ScoringParameter_leadType_factorKey_key`(`leadType`, `factorKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `FollowUpParameter` (
    `id` VARCHAR(30) NOT NULL,
    `leadType` ENUM('INDUSTRIAL', 'RETAIL', 'TEAAS') NOT NULL DEFAULT 'INDUSTRIAL',
    `stage` ENUM('NEW', 'CONTACTED', 'QUALIFIED', 'SITE_SURVEY', 'PROPOSAL_SENT', 'NEGOTIATION', 'ON_HOLD', 'WON', 'LOST') NOT NULL,
    `offsetDays` INTEGER NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `FollowUpParameter_leadType_stage_key`(`leadType`, `stage`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Lead` (
    `id` VARCHAR(30) NOT NULL,
    `leadType` ENUM('INDUSTRIAL', 'RETAIL', 'TEAAS') NOT NULL,
    `stage` ENUM('NEW', 'CONTACTED', 'QUALIFIED', 'SITE_SURVEY', 'PROPOSAL_SENT', 'NEGOTIATION', 'ON_HOLD', 'WON', 'LOST') NOT NULL DEFAULT 'NEW',
    `companyName` VARCHAR(200) NOT NULL,
    `gstin` VARCHAR(15) NULL,
    `pan` VARCHAR(10) NULL,
    `cin` VARCHAR(21) NULL,
    `udyam` VARCHAR(30) NULL,
    `city` VARCHAR(120) NULL,
    `state` VARCHAR(120) NULL,
    `address` VARCHAR(500) NULL,
    `latitude` DECIMAL(10, 7) NULL,
    `longitude` DECIMAL(10, 7) NULL,
    `ownerId` VARCHAR(30) NULL,
    `source` VARCHAR(100) NULL,
    `remarks` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    INDEX `Lead_leadType_stage_deletedAt_idx`(`leadType`, `stage`, `deletedAt`),
    INDEX `Lead_ownerId_createdAt_idx`(`ownerId`, `createdAt`),
    INDEX `Lead_companyName_idx`(`companyName`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `IndustrialLead` (
    `id` VARCHAR(30) NOT NULL,
    `leadId` VARCHAR(30) NOT NULL,
    `plantTypeId` VARCHAR(30) NULL,
    `fuelId` VARCHAR(30) NULL,
    `plantMobility` VARCHAR(40) NULL,
    `equipmentJson` JSON NULL,
    `dailyMin` DECIMAL(16, 4) NULL,
    `dailyMax` DECIMAL(16, 4) NULL,
    `dailyUnit` VARCHAR(30) NULL,
    `monthlyQuantity` DECIMAL(16, 4) NULL,
    `hoursPerDay` DECIMAL(8, 3) NULL,
    `workingDays` INTEGER NULL,
    `currentFuelPrice` DECIMAL(16, 4) NULL,
    `contactTitle` VARCHAR(120) NULL,
    `fuelNotes` TEXT NULL,

    UNIQUE INDEX `IndustrialLead_leadId_key`(`leadId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RetailLead` (
    `id` VARCHAR(30) NOT NULL,
    `leadId` VARCHAR(30) NOT NULL,
    `businessType` VARCHAR(120) NULL,
    `vendorName` VARCHAR(180) NULL,
    `dealValue` DECIMAL(16, 4) NULL,
    `discountOffered` DECIMAL(9, 4) NULL,
    `marginAmount` DECIMAL(16, 4) NULL,

    UNIQUE INDEX `RetailLead_leadId_key`(`leadId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RetailCylinderLine` (
    `id` VARCHAR(30) NOT NULL,
    `retailLeadId` VARCHAR(30) NOT NULL,
    `brand` VARCHAR(100) NULL,
    `cylinderType` VARCHAR(100) NOT NULL,
    `quantityPerMonth` DECIMAL(14, 3) NOT NULL,
    `priceIncludingGst` DECIMAL(16, 4) NOT NULL,
    `discount` DECIMAL(9, 4) NOT NULL DEFAULT 0,
    `ourPrice` DECIMAL(16, 4) NULL,
    `discountWeOffer` DECIMAL(9, 4) NULL,

    INDEX `RetailCylinderLine_retailLeadId_idx`(`retailLeadId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TeaasLead` (
    `id` VARCHAR(30) NOT NULL,
    `leadId` VARCHAR(30) NOT NULL,
    `industryTypeId` VARCHAR(30) NULL,
    `equipmentJson` JSON NULL,
    `suppliedFuelId` VARCHAR(30) NULL,
    `currentFuelBill` DECIMAL(16, 4) NULL,
    `tariff` DECIMAL(16, 4) NULL,
    `tenureMonths` INTEGER NULL,
    `estimateJson` JSON NULL,

    UNIQUE INDEX `TeaasLead_leadId_key`(`leadId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LeadContact` (
    `id` VARCHAR(30) NOT NULL,
    `leadId` VARCHAR(30) NOT NULL,
    `name` VARCHAR(180) NOT NULL,
    `designation` VARCHAR(120) NULL,
    `phone` VARCHAR(30) NULL,
    `email` VARCHAR(255) NULL,
    `isPrimary` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LeadContact_leadId_isPrimary_idx`(`leadId`, `isPrimary`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LeadStageHistory` (
    `id` VARCHAR(30) NOT NULL,
    `leadId` VARCHAR(30) NOT NULL,
    `fromStage` ENUM('NEW', 'CONTACTED', 'QUALIFIED', 'SITE_SURVEY', 'PROPOSAL_SENT', 'NEGOTIATION', 'ON_HOLD', 'WON', 'LOST') NULL,
    `toStage` ENUM('NEW', 'CONTACTED', 'QUALIFIED', 'SITE_SURVEY', 'PROPOSAL_SENT', 'NEGOTIATION', 'ON_HOLD', 'WON', 'LOST') NOT NULL,
    `changedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `changedBy` VARCHAR(30) NULL,

    INDEX `LeadStageHistory_leadId_changedAt_idx`(`leadId`, `changedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LeadActivity` (
    `id` VARCHAR(30) NOT NULL,
    `leadId` VARCHAR(30) NOT NULL,
    `kind` VARCHAR(80) NOT NULL,
    `summary` VARCHAR(500) NOT NULL,
    `details` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LeadActivity_leadId_createdAt_idx`(`leadId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LeadNote` (
    `id` VARCHAR(30) NOT NULL,
    `leadId` VARCHAR(30) NOT NULL,
    `body` TEXT NOT NULL,
    `visibility` VARCHAR(30) NOT NULL DEFAULT 'TEAM',
    `createdBy` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LeadNote_leadId_createdAt_idx`(`leadId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LeadFollowUp` (
    `id` VARCHAR(30) NOT NULL,
    `leadId` VARCHAR(30) NOT NULL,
    `dueAt` DATETIME(3) NOT NULL,
    `description` VARCHAR(500) NULL,
    `completedAt` DATETIME(3) NULL,
    `taskId` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `LeadFollowUp_taskId_key`(`taskId`),
    INDEX `LeadFollowUp_leadId_dueAt_completedAt_idx`(`leadId`, `dueAt`, `completedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LeadCalculation` (
    `id` VARCHAR(30) NOT NULL,
    `leadId` VARCHAR(30) NOT NULL,
    `calculatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `fuelKgPerHour` DECIMAL(16, 6) NULL,
    `fuelKgPerDay` DECIMAL(16, 6) NULL,
    `fuelKgPerMonth` DECIMAL(16, 6) NULL,
    `savingPerHour` DECIMAL(16, 4) NULL,
    `savingPerDay` DECIMAL(16, 4) NULL,
    `savingPerMonth` DECIMAL(16, 4) NULL,
    `savingPerYear` DECIMAL(16, 4) NULL,
    `savingPercent` DECIMAL(9, 4) NULL,
    `co2KgPerMonth` DECIMAL(16, 4) NULL,
    `score` INTEGER NULL,
    `priority` VARCHAR(30) NULL,
    `retailMarginAmount` DECIMAL(16, 4) NULL,
    `priceBasisSnapshot` JSON NULL,
    `scoreBreakdown` JSON NULL,

    INDEX `LeadCalculation_leadId_calculatedAt_idx`(`leadId`, `calculatedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LeadAttachment` (
    `id` VARCHAR(30) NOT NULL,
    `leadId` VARCHAR(30) NOT NULL,
    `fileName` VARCHAR(255) NOT NULL,
    `storageKey` VARCHAR(500) NOT NULL,
    `mimeType` VARCHAR(150) NOT NULL,
    `sizeBytes` BIGINT NOT NULL,
    `uploadedBy` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LeadAttachment_leadId_createdAt_idx`(`leadId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Task` (
    `id` VARCHAR(30) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `description` TEXT NULL,
    `status` ENUM('OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'OPEN',
    `priority` ENUM('LOW', 'NORMAL', 'HIGH', 'URGENT') NOT NULL DEFAULT 'NORMAL',
    `dueAt` DATETIME(3) NULL,
    `createdBy` VARCHAR(30) NULL,
    `leadId` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    INDEX `Task_status_dueAt_deletedAt_idx`(`status`, `dueAt`, `deletedAt`),
    INDEX `Task_leadId_idx`(`leadId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TaskAssignment` (
    `id` VARCHAR(30) NOT NULL,
    `taskId` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `assignedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TaskAssignment_userId_assignedAt_idx`(`userId`, `assignedAt`),
    UNIQUE INDEX `TaskAssignment_taskId_userId_key`(`taskId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TaskComment` (
    `id` VARCHAR(30) NOT NULL,
    `taskId` VARCHAR(30) NOT NULL,
    `authorId` VARCHAR(30) NULL,
    `body` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TaskComment_taskId_createdAt_idx`(`taskId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TaskAttachment` (
    `id` VARCHAR(30) NOT NULL,
    `taskId` VARCHAR(30) NOT NULL,
    `fileName` VARCHAR(255) NOT NULL,
    `storageKey` VARCHAR(500) NOT NULL,
    `mimeType` VARCHAR(150) NOT NULL,
    `sizeBytes` BIGINT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TaskAttachment_taskId_idx`(`taskId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TaskReminder` (
    `id` VARCHAR(30) NOT NULL,
    `taskId` VARCHAR(30) NOT NULL,
    `remindAt` DATETIME(3) NOT NULL,
    `sentAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TaskReminder_sentAt_remindAt_idx`(`sentAt`, `remindAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TaskActivity` (
    `id` VARCHAR(30) NOT NULL,
    `taskId` VARCHAR(30) NOT NULL,
    `actorId` VARCHAR(30) NULL,
    `action` VARCHAR(80) NOT NULL,
    `details` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TaskActivity_taskId_createdAt_idx`(`taskId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Attendance` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `officeId` VARCHAR(30) NULL,
    `workDate` DATE NOT NULL,
    `status` ENUM('PRESENT', 'LATE', 'ABSENT', 'ON_LEAVE') NOT NULL DEFAULT 'PRESENT',
    `checkInAt` DATETIME(3) NULL,
    `checkInLat` DECIMAL(10, 7) NULL,
    `checkInLng` DECIMAL(10, 7) NULL,
    `checkOutAt` DATETIME(3) NULL,
    `checkOutLat` DECIMAL(10, 7) NULL,
    `checkOutLng` DECIMAL(10, 7) NULL,
    `checkInNote` VARCHAR(500) NULL,

    INDEX `Attendance_officeId_workDate_idx`(`officeId`, `workDate`),
    UNIQUE INDEX `Attendance_userId_workDate_key`(`userId`, `workDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `FieldSession` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `status` ENUM('ACTIVE', 'PAUSED', 'ENDED') NOT NULL DEFAULT 'ACTIVE',
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `endedAt` DATETIME(3) NULL,
    `lastSyncAt` DATETIME(3) NULL,

    INDEX `FieldSession_userId_status_startedAt_idx`(`userId`, `status`, `startedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `FieldVisit` (
    `id` VARCHAR(30) NOT NULL,
    `sessionId` VARCHAR(30) NOT NULL,
    `leadId` VARCHAR(30) NULL,
    `memberId` VARCHAR(30) NOT NULL,
    `checkInAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `checkInLat` DECIMAL(10, 7) NULL,
    `checkInLng` DECIMAL(10, 7) NULL,
    `accuracyMeters` DECIMAL(9, 2) NULL,
    `distanceFromPin` DECIMAL(10, 2) NULL,
    `offsiteReason` VARCHAR(500) NULL,
    `outcome` ENUM('TECHNICAL_AGREEMENT', 'READY_FOR_PROPOSAL', 'NEUTRAL', 'CUSTOMER_UNAVAILABLE', 'NEGATIVE', 'OTHER') NULL,
    `objectiveMet` VARCHAR(30) NULL,
    `nextStep` VARCHAR(500) NULL,
    `followUpAt` DATETIME(3) NULL,
    `checkOutAt` DATETIME(3) NULL,
    `checkOutLat` DECIMAL(10, 7) NULL,
    `checkOutLng` DECIMAL(10, 7) NULL,
    `notes` TEXT NULL,

    INDEX `FieldVisit_memberId_checkInAt_idx`(`memberId`, `checkInAt`),
    INDEX `FieldVisit_leadId_checkInAt_idx`(`leadId`, `checkInAt`),
    INDEX `FieldVisit_sessionId_checkInAt_idx`(`sessionId`, `checkInAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GpsPoint` (
    `id` VARCHAR(30) NOT NULL,
    `sessionId` VARCHAR(30) NOT NULL,
    `capturedAt` DATETIME(3) NOT NULL,
    `latitude` DECIMAL(10, 7) NOT NULL,
    `longitude` DECIMAL(10, 7) NOT NULL,
    `accuracy` DECIMAL(9, 2) NULL,
    `speed` DECIMAL(9, 2) NULL,
    `sequenceNo` INTEGER NOT NULL,
    `syncKey` VARCHAR(100) NOT NULL,

    UNIQUE INDEX `GpsPoint_syncKey_key`(`syncKey`),
    INDEX `GpsPoint_sessionId_capturedAt_idx`(`sessionId`, `capturedAt`),
    UNIQUE INDEX `GpsPoint_sessionId_sequenceNo_key`(`sessionId`, `sequenceNo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `FieldStop` (
    `id` VARCHAR(30) NOT NULL,
    `sessionId` VARCHAR(30) NOT NULL,
    `startedAt` DATETIME(3) NOT NULL,
    `endedAt` DATETIME(3) NULL,
    `latitude` DECIMAL(10, 7) NULL,
    `longitude` DECIMAL(10, 7) NULL,
    `stopType` VARCHAR(40) NOT NULL,

    INDEX `FieldStop_sessionId_startedAt_idx`(`sessionId`, `startedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `VisitAttachment` (
    `id` VARCHAR(30) NOT NULL,
    `visitId` VARCHAR(30) NOT NULL,
    `fileName` VARCHAR(255) NOT NULL,
    `storageKey` VARCHAR(500) NOT NULL,
    `mimeType` VARCHAR(150) NOT NULL,
    `sizeBytes` BIGINT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `VisitAttachment_visitId_idx`(`visitId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OfflineSyncRecord` (
    `id` VARCHAR(30) NOT NULL,
    `clientKey` VARCHAR(100) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `entityType` VARCHAR(80) NOT NULL,
    `entityId` VARCHAR(30) NULL,
    `payload` JSON NOT NULL,
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `processedAt` DATETIME(3) NULL,
    `error` TEXT NULL,

    UNIQUE INDEX `OfflineSyncRecord_clientKey_key`(`clientKey`),
    INDEX `OfflineSyncRecord_userId_processedAt_receivedAt_idx`(`userId`, `processedAt`, `receivedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AuditEvent` (
    `id` VARCHAR(30) NOT NULL,
    `actorId` VARCHAR(30) NULL,
    `action` VARCHAR(100) NOT NULL,
    `entityType` VARCHAR(100) NOT NULL,
    `entityId` VARCHAR(30) NULL,
    `details` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AuditEvent_entityType_entityId_createdAt_idx`(`entityType`, `entityId`, `createdAt`),
    INDEX `AuditEvent_actorId_createdAt_idx`(`actorId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TrashEntry` (
    `id` VARCHAR(30) NOT NULL,
    `entityType` VARCHAR(80) NOT NULL,
    `entityId` VARCHAR(30) NOT NULL,
    `deletedById` VARCHAR(30) NULL,
    `deletedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,
    `restoredAt` DATETIME(3) NULL,

    INDEX `TrashEntry_restoredAt_expiresAt_idx`(`restoredAt`, `expiresAt`),
    UNIQUE INDEX `TrashEntry_entityType_entityId_key`(`entityType`, `entityId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ImportBatch` (
    `id` VARCHAR(30) NOT NULL,
    `entityType` VARCHAR(80) NOT NULL,
    `fileName` VARCHAR(255) NOT NULL,
    `startedBy` VARCHAR(30) NULL,
    `status` VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    `totalRows` INTEGER NOT NULL DEFAULT 0,
    `successRows` INTEGER NOT NULL DEFAULT 0,
    `errorRows` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ImportBatch_entityType_createdAt_idx`(`entityType`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ImportError` (
    `id` VARCHAR(30) NOT NULL,
    `batchId` VARCHAR(30) NOT NULL,
    `rowNumber` INTEGER NOT NULL,
    `field` VARCHAR(100) NULL,
    `message` TEXT NOT NULL,
    `rowPayload` JSON NULL,

    INDEX `ImportError_batchId_rowNumber_idx`(`batchId`, `rowNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `Role`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_officeId_fkey` FOREIGN KEY (`officeId`) REFERENCES `Office`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_managerId_fkey` FOREIGN KEY (`managerId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RolePermission` ADD CONSTRAINT `RolePermission_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `Role`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RolePermission` ADD CONSTRAINT `RolePermission_permissionId_fkey` FOREIGN KEY (`permissionId`) REFERENCES `Permission`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `UserSession` ADD CONSTRAINT `UserSession_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RefreshToken` ADD CONSTRAINT `RefreshToken_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `UserSession`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PasswordResetToken` ADD CONSTRAINT `PasswordResetToken_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReportingSchedule` ADD CONSTRAINT `ReportingSchedule_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PlantEquipmentMapping` ADD CONSTRAINT `PlantEquipmentMapping_plantTypeId_fkey` FOREIGN KEY (`plantTypeId`) REFERENCES `PlantType`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PlantEquipmentMapping` ADD CONSTRAINT `PlantEquipmentMapping_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `Equipment`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FuelConversionFactor` ADD CONSTRAINT `FuelConversionFactor_fuelId_fkey` FOREIGN KEY (`fuelId`) REFERENCES `Fuel`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FuelConversionFactor` ADD CONSTRAINT `FuelConversionFactor_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `Equipment`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FuelPriceHistory` ADD CONSTRAINT `FuelPriceHistory_fuelId_fkey` FOREIGN KEY (`fuelId`) REFERENCES `Fuel`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `IndustryEquipmentMapping` ADD CONSTRAINT `IndustryEquipmentMapping_industryTypeId_fkey` FOREIGN KEY (`industryTypeId`) REFERENCES `IndustryType`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `IndustryEquipmentMapping` ADD CONSTRAINT `IndustryEquipmentMapping_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `Equipment`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EquipmentSpecification` ADD CONSTRAINT `EquipmentSpecification_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `Equipment`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Lead` ADD CONSTRAINT `Lead_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `IndustrialLead` ADD CONSTRAINT `IndustrialLead_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `Lead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `IndustrialLead` ADD CONSTRAINT `IndustrialLead_plantTypeId_fkey` FOREIGN KEY (`plantTypeId`) REFERENCES `PlantType`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `IndustrialLead` ADD CONSTRAINT `IndustrialLead_fuelId_fkey` FOREIGN KEY (`fuelId`) REFERENCES `Fuel`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RetailLead` ADD CONSTRAINT `RetailLead_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `Lead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RetailCylinderLine` ADD CONSTRAINT `RetailCylinderLine_retailLeadId_fkey` FOREIGN KEY (`retailLeadId`) REFERENCES `RetailLead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TeaasLead` ADD CONSTRAINT `TeaasLead_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `Lead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TeaasLead` ADD CONSTRAINT `TeaasLead_industryTypeId_fkey` FOREIGN KEY (`industryTypeId`) REFERENCES `IndustryType`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeadContact` ADD CONSTRAINT `LeadContact_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `Lead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeadStageHistory` ADD CONSTRAINT `LeadStageHistory_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `Lead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeadActivity` ADD CONSTRAINT `LeadActivity_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `Lead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeadNote` ADD CONSTRAINT `LeadNote_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `Lead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeadFollowUp` ADD CONSTRAINT `LeadFollowUp_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `Lead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeadFollowUp` ADD CONSTRAINT `LeadFollowUp_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeadCalculation` ADD CONSTRAINT `LeadCalculation_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `Lead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeadAttachment` ADD CONSTRAINT `LeadAttachment_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `Lead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Task` ADD CONSTRAINT `Task_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `Lead`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TaskAssignment` ADD CONSTRAINT `TaskAssignment_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TaskAssignment` ADD CONSTRAINT `TaskAssignment_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TaskComment` ADD CONSTRAINT `TaskComment_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TaskComment` ADD CONSTRAINT `TaskComment_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TaskAttachment` ADD CONSTRAINT `TaskAttachment_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TaskReminder` ADD CONSTRAINT `TaskReminder_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TaskActivity` ADD CONSTRAINT `TaskActivity_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TaskActivity` ADD CONSTRAINT `TaskActivity_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Attendance` ADD CONSTRAINT `Attendance_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Attendance` ADD CONSTRAINT `Attendance_officeId_fkey` FOREIGN KEY (`officeId`) REFERENCES `Office`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FieldSession` ADD CONSTRAINT `FieldSession_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FieldVisit` ADD CONSTRAINT `FieldVisit_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `FieldSession`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FieldVisit` ADD CONSTRAINT `FieldVisit_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `Lead`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FieldVisit` ADD CONSTRAINT `FieldVisit_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GpsPoint` ADD CONSTRAINT `GpsPoint_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `FieldSession`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FieldStop` ADD CONSTRAINT `FieldStop_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `FieldSession`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `VisitAttachment` ADD CONSTRAINT `VisitAttachment_visitId_fkey` FOREIGN KEY (`visitId`) REFERENCES `FieldVisit`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AuditEvent` ADD CONSTRAINT `AuditEvent_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TrashEntry` ADD CONSTRAINT `TrashEntry_deletedById_fkey` FOREIGN KEY (`deletedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ImportError` ADD CONSTRAINT `ImportError_batchId_fkey` FOREIGN KEY (`batchId`) REFERENCES `ImportBatch`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

