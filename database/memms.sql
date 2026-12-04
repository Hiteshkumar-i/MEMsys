-- ============================================================
--  Military Equipment & Maintenance Management System (MEMs)
--  Database file  -  MySQL 8 / MariaDB 10.6+
--
--  How to use it in MySQL Workbench:
--    1. Open Workbench and connect to your local server.
--    2. File > Open SQL Script... and pick this file.
--    3. Click the lightning bolt (Execute) to run the whole script.
--    4. In the left "SCHEMAS" panel click the refresh icon; "memms"
--       and its 8 tables appear. Right-click a table > Select Rows.
-- ============================================================

CREATE DATABASE IF NOT EXISTS `memms`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `memms`;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `maintenance_parts`;
DROP TABLE IF EXISTS `maintenance_records`;
DROP TABLE IF EXISTS `allocations`;
DROP TABLE IF EXISTS `spare_parts`;
DROP TABLE IF EXISTS `technicians`;
DROP TABLE IF EXISTS `equipment`;
DROP TABLE IF EXISTS `personnel`;
DROP TABLE IF EXISTS `units`;

SET FOREIGN_KEY_CHECKS = 1;

-- ------------------------------------------------------------
-- 1. units
-- ------------------------------------------------------------
CREATE TABLE `units` (
  `id`        INT AUTO_INCREMENT PRIMARY KEY,
  `unit_id`   VARCHAR(50)  NOT NULL UNIQUE,
  `unit_name` VARCHAR(120) NOT NULL,
  `location`  VARCHAR(120) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `units` (`id`, `unit_id`, `unit_name`, `location`) VALUES
  (1, 'UNIT-01', '1st Armoured Battalion',      'Alpha Base'),
  (2, 'UNIT-02', '2nd Signals Company',         'Bravo Base'),
  (3, 'UNIT-03', '3rd Logistics Support Unit',  'Charlie Depot');

-- ------------------------------------------------------------
-- 2. personnel
-- ------------------------------------------------------------
CREATE TABLE `personnel` (
  `id`           INT AUTO_INCREMENT PRIMARY KEY,
  `personnel_id` VARCHAR(50)  NOT NULL UNIQUE,
  `name`         VARCHAR(120) NOT NULL,
  `rank`         VARCHAR(50)  NOT NULL,
  `contact`      VARCHAR(60)  NOT NULL,
  `unit_id`      INT NULL,
  CONSTRAINT `fk_personnel_unit` FOREIGN KEY (`unit_id`)
    REFERENCES `units` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `personnel` (`id`, `personnel_id`, `name`, `rank`, `contact`, `unit_id`) VALUES
  (1, 'P-1001', 'Maj. Ali Raza',    'Major',      '+92-300-1112233', 1),
  (2, 'P-1002', 'Capt. Sara Khan',  'Captain',    '+92-300-4445566', 1),
  (3, 'P-1003', 'Sgt. Bilal Ahmed', 'Sergeant',   '+92-301-7778899', 2),
  (4, 'P-1004', 'Lt. Hina Malik',   'Lieutenant', '+92-302-1234567', 2),
  (5, 'P-1005', 'Cpl. Usman Tariq', 'Corporal',   '+92-303-9876543', 3),
  (6, 'P-1006', 'Sgt. Nadia Farooq','Sergeant',   '+92-304-5551212', 3);

-- ------------------------------------------------------------
-- 3. equipment
-- ------------------------------------------------------------
CREATE TABLE `equipment` (
  `id`            INT AUTO_INCREMENT PRIMARY KEY,
  `equipment_id`  VARCHAR(50)  NOT NULL UNIQUE,
  `name`          VARCHAR(120) NOT NULL,
  `type`          VARCHAR(60)  NOT NULL,
  `model`         VARCHAR(80)  NOT NULL,
  `purchase_date` DATE         NOT NULL,
  `status`        VARCHAR(40)  NOT NULL DEFAULT 'Operational',
  `unit_id`       INT NULL,
  CONSTRAINT `fk_equipment_unit` FOREIGN KEY (`unit_id`)
    REFERENCES `units` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `equipment` (`id`, `equipment_id`, `name`, `type`, `model`, `purchase_date`, `status`, `unit_id`) VALUES
  (1, 'EQ-2001', 'Armoured Personnel Carrier', 'Vehicle',       'M113-A3', '2019-03-14', 'Operational',       1),
  (2, 'EQ-2002', 'Main Battle Tank',           'Vehicle',       'T-80UD',  '2017-08-02', 'Under Maintenance', 1),
  (3, 'EQ-2003', 'Field Radio Set',            'Communication', 'PRC-77',  '2021-11-20', 'Operational',       2),
  (4, 'EQ-2004', 'Satellite Terminal',         'Communication', 'SAT-9X',  '2022-05-09', 'Operational',       2),
  (5, 'EQ-2005', 'Cargo Truck',                'Vehicle',       'Isuzu NPS','2020-01-27','Operational',       3),
  (6, 'EQ-2006', 'Portable Generator',         'Power',         'GEN-15K', '2018-06-11', 'Awaiting Parts',    3),
  (7, 'EQ-2007', 'Night Vision Scope',         'Optics',        'NVS-4',   '2023-02-18', 'Operational',       3),
  (8, 'EQ-2008', 'Unmanned Aerial Vehicle',    'Aerial',        'UAV-2B',  '2023-09-30', 'Under Maintenance', 2);

-- ------------------------------------------------------------
-- 4. technicians
-- ------------------------------------------------------------
CREATE TABLE `technicians` (
  `id`             INT AUTO_INCREMENT PRIMARY KEY,
  `technician_id`  VARCHAR(50)  NOT NULL UNIQUE,
  `name`           VARCHAR(120) NOT NULL,
  `specialization` VARCHAR(120) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `technicians` (`id`, `technician_id`, `name`, `specialization`) VALUES
  (1, 'T-3001', 'Warrant Off. Imran Shah', 'Armoured Vehicles'),
  (2, 'T-3002', 'Tech. Adeel Butt',        'Electronics & Radio'),
  (3, 'T-3003', 'Tech. Farah Yousuf',      'Power Systems'),
  (4, 'T-3004', 'Sgt. Kamran Iqbal',       'Avionics');

-- ------------------------------------------------------------
-- 5. spare_parts
-- ------------------------------------------------------------
CREATE TABLE `spare_parts` (
  `id`        INT AUTO_INCREMENT PRIMARY KEY,
  `part_id`   VARCHAR(50)  NOT NULL UNIQUE,
  `part_name` VARCHAR(120) NOT NULL,
  `quantity`  INT NOT NULL DEFAULT 0,
  `unit_cost` DOUBLE NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `spare_parts` (`id`, `part_id`, `part_name`, `quantity`, `unit_cost`) VALUES
  (1, 'SP-5001', 'Track Pad Assembly',  24, 145.50),
  (2, 'SP-5002', 'Radio Antenna Kit',    9,  62.75),
  (3, 'SP-5003', 'Fuel Injector',        4, 310.00),
  (4, 'SP-5004', 'Battery 12V 100Ah',   16, 118.20),
  (5, 'SP-5005', 'Optical Lens Unit',    3, 540.90),
  (6, 'SP-5006', 'Hydraulic Hose',      38,  27.40);

-- ------------------------------------------------------------
-- 6. allocations  (personnel <-> equipment)
-- ------------------------------------------------------------
CREATE TABLE `allocations` (
  `id`            INT AUTO_INCREMENT PRIMARY KEY,
  `allocation_id` VARCHAR(50) NOT NULL UNIQUE,
  `personnel_id`  INT NOT NULL,
  `equipment_id`  INT NOT NULL,
  `issue_date`    DATE NOT NULL,
  `return_date`   DATE NULL,
  CONSTRAINT `fk_alloc_personnel` FOREIGN KEY (`personnel_id`)
    REFERENCES `personnel` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_alloc_equipment` FOREIGN KEY (`equipment_id`)
    REFERENCES `equipment` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `allocations` (`id`, `allocation_id`, `personnel_id`, `equipment_id`, `issue_date`, `return_date`) VALUES
  (1, 'AL-4001', 1, 1, '2026-10-02', NULL),
  (2, 'AL-4002', 2, 3, '2026-10-12', '2026-11-05'),
  (3, 'AL-4003', 3, 4, '2026-11-01', NULL),
  (4, 'AL-4004', 4, 8, '2026-09-18', '2026-10-30'),
  (5, 'AL-4005', 5, 5, '2026-11-10', NULL),
  (6, 'AL-4006', 6, 6, '2026-08-22', '2026-09-15');

-- ------------------------------------------------------------
-- 7. maintenance_records
-- ------------------------------------------------------------
CREATE TABLE `maintenance_records` (
  `id`             INT AUTO_INCREMENT PRIMARY KEY,
  `maintenance_no` VARCHAR(50) NOT NULL UNIQUE,
  `equipment_id`   INT NOT NULL,
  `technician_id`  INT NULL,
  `date`           DATE NOT NULL,
  `type`           VARCHAR(40) NOT NULL,
  `cost`           DOUBLE NOT NULL DEFAULT 0,
  `status`         VARCHAR(40) NOT NULL DEFAULT 'Scheduled',
  `notes`          TEXT NULL,
  CONSTRAINT `fk_maint_equipment` FOREIGN KEY (`equipment_id`)
    REFERENCES `equipment` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_maint_technician` FOREIGN KEY (`technician_id`)
    REFERENCES `technicians` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `maintenance_records`
  (`id`, `maintenance_no`, `equipment_id`, `technician_id`, `date`, `type`, `cost`, `status`, `notes`) VALUES
  (1, 'MR-6001', 2, 1, '2026-11-04', 'Repair',     2450.00, 'In Progress',    'Gearbox overhaul after field exercise.'),
  (2, 'MR-6002', 8, 4, '2026-11-16', 'Inspection',    0.00, 'In Progress',    'Pre-flight systems check.'),
  (3, 'MR-6003', 6, 3, '2026-10-29', 'Repair',        0.00, 'Awaiting Parts', 'Fuel injector replacement required.'),
  (4, 'MR-6004', 3, 2, '2026-09-12', 'Preventive',    0.00, 'Completed',      'Antenna and cabling replaced.'),
  (5, 'MR-6005', 1, 1, '2026-08-07', 'Preventive',    0.00, 'Completed',      'Track pads and fluid change.'),
  (6, 'MR-6006', 5, 3, '2026-07-21', 'Repair',      204.60, 'Completed',      'Battery bank replacement.'),
  (7, 'MR-6007', 7, 4, '2026-12-02', 'Inspection',    0.00, 'Scheduled',      'Annual optics calibration.');

-- ------------------------------------------------------------
-- 8. maintenance_parts  (maintenance <-> spare parts, M:N)
-- ------------------------------------------------------------
CREATE TABLE `maintenance_parts` (
  `maintenance_id` INT NOT NULL,
  `part_id`        INT NOT NULL,
  `quantity`       INT NOT NULL DEFAULT 1,
  PRIMARY KEY (`maintenance_id`, `part_id`),
  CONSTRAINT `fk_mp_maintenance` FOREIGN KEY (`maintenance_id`)
    REFERENCES `maintenance_records` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_mp_part` FOREIGN KEY (`part_id`)
    REFERENCES `spare_parts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `maintenance_parts` (`maintenance_id`, `part_id`, `quantity`) VALUES
  (1, 6, 4),
  (1, 3, 2),
  (4, 2, 1),
  (5, 1, 8),
  (6, 4, 2);

-- ============================================================
--  End of file
-- ============================================================
