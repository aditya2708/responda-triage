-- CreateTable
CREATE TABLE `incidents` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `message_id` VARCHAR(100) NOT NULL,
    `sender_phone` VARCHAR(20) NOT NULL,
    `customer_name` VARCHAR(100) NOT NULL,
    `message_text` TEXT NOT NULL,
    `received_at` DATETIME(3) NOT NULL,
    `category` ENUM('BUG_TECHNICAL', 'BILLING', 'FEATURE_REQUEST', 'GENERAL_INQUIRY') NULL,
    `sentiment` ENUM('POSITIVE', 'NEUTRAL', 'NEGATIVE') NULL,
    `urgency` ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL') NULL,
    `summary` VARCHAR(500) NULL,
    `ai_status` ENUM('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `ai_is_fallback` BOOLEAN NOT NULL DEFAULT false,
    `notion_status` ENUM('SKIPPED', 'PENDING', 'SUCCESS', 'FAILED') NOT NULL DEFAULT 'SKIPPED',
    `whatsapp_status` ENUM('SKIPPED', 'PENDING', 'SUCCESS', 'FAILED') NOT NULL DEFAULT 'SKIPPED',
    `notion_attempts` INTEGER NOT NULL DEFAULT 0,
    `whatsapp_attempts` INTEGER NOT NULL DEFAULT 0,
    `last_error` TEXT NULL,
    `is_manual_override` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `incidents_message_id_key`(`message_id`),
    INDEX `incidents_urgency_idx`(`urgency`),
    INDEX `incidents_category_idx`(`category`),
    INDEX `incidents_ai_status_idx`(`ai_status`),
    INDEX `incidents_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sync_logs` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `incident_id` BIGINT NOT NULL,
    `channel` ENUM('NOTION', 'WHATSAPP') NOT NULL,
    `attempt` INTEGER NOT NULL,
    `status` ENUM('SUCCESS', 'FAILED') NOT NULL,
    `error_message` TEXT NULL,
    `duration_ms` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `sync_logs_incident_id_channel_idx`(`incident_id`, `channel`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `sync_logs` ADD CONSTRAINT `sync_logs_incident_id_fkey` FOREIGN KEY (`incident_id`) REFERENCES `incidents`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
