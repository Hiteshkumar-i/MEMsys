import mysql from 'mysql2/promise';
import { dbConfig, useSSL } from './config.js';

const { database, ...connectionSettings } = dbConfig;

let pool = null;

/* --------------------------- schema ------------------------------- */

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS units (
     id        INT AUTO_INCREMENT PRIMARY KEY,
     unit_id   VARCHAR(50)  NOT NULL UNIQUE,
     unit_name VARCHAR(120) NOT NULL,
     location  VARCHAR(120) NOT NULL
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS personnel (
     id           INT AUTO_INCREMENT PRIMARY KEY,
     personnel_id VARCHAR(50)  NOT NULL UNIQUE,
     name         VARCHAR(120) NOT NULL,
     \`rank\`       VARCHAR(50)  NOT NULL,
     contact      VARCHAR(60)  NOT NULL,
     unit_id      INT NULL,
     CONSTRAINT fk_personnel_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE SET NULL
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS equipment (
     id            INT AUTO_INCREMENT PRIMARY KEY,
     equipment_id  VARCHAR(50)  NOT NULL UNIQUE,
     name          VARCHAR(120) NOT NULL,
     \`type\`        VARCHAR(60)  NOT NULL,
     model         VARCHAR(80)  NOT NULL,
     purchase_date DATE         NOT NULL,
     \`status\`      VARCHAR(40)  NOT NULL DEFAULT 'Operational',
     unit_id       INT NULL,
     CONSTRAINT fk_equipment_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE SET NULL
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS technicians (
     id             INT AUTO_INCREMENT PRIMARY KEY,
     technician_id  VARCHAR(50)  NOT NULL UNIQUE,
     name           VARCHAR(120) NOT NULL,
     specialization VARCHAR(120) NOT NULL
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS allocations (
     id            INT AUTO_INCREMENT PRIMARY KEY,
     allocation_id VARCHAR(50) NOT NULL UNIQUE,
     personnel_id  INT NOT NULL,
     equipment_id  INT NOT NULL,
     issue_date    DATE NOT NULL,
     return_date   DATE NULL,
     CONSTRAINT fk_alloc_personnel FOREIGN KEY (personnel_id) REFERENCES personnel(id) ON DELETE CASCADE,
     CONSTRAINT fk_alloc_equipment FOREIGN KEY (equipment_id) REFERENCES equipment(id) ON DELETE CASCADE
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS maintenance_records (
     id             INT AUTO_INCREMENT PRIMARY KEY,
     maintenance_no VARCHAR(50) NOT NULL UNIQUE,
     equipment_id   INT NOT NULL,
     technician_id  INT NULL,
     \`date\`         DATE NOT NULL,
     \`type\`         VARCHAR(40) NOT NULL,
     cost           DOUBLE NOT NULL DEFAULT 0,
     \`status\`       VARCHAR(40) NOT NULL DEFAULT 'Scheduled',
     notes          TEXT NULL,
     CONSTRAINT fk_maint_equipment FOREIGN KEY (equipment_id) REFERENCES equipment(id) ON DELETE CASCADE,
     CONSTRAINT fk_maint_technician FOREIGN KEY (technician_id) REFERENCES technicians(id) ON DELETE SET NULL
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS spare_parts (
     id        INT AUTO_INCREMENT PRIMARY KEY,
     part_id   VARCHAR(50)  NOT NULL UNIQUE,
     part_name VARCHAR(120) NOT NULL,
     quantity  INT NOT NULL DEFAULT 0,
     unit_cost DOUBLE NOT NULL DEFAULT 0
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS maintenance_parts (
     maintenance_id INT NOT NULL,
     part_id        INT NOT NULL,
     quantity       INT NOT NULL DEFAULT 1,
     PRIMARY KEY (maintenance_id, part_id),
     CONSTRAINT fk_mp_maintenance FOREIGN KEY (maintenance_id) REFERENCES maintenance_records(id) ON DELETE CASCADE,
     CONSTRAINT fk_mp_part FOREIGN KEY (part_id) REFERENCES spare_parts(id) ON DELETE CASCADE
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];

/* ---------------------------- helpers ----------------------------- */

export function getPool() {
  if (!pool) throw new Error('Database not connected yet.');
  return pool;
}

export async function query(sql, params = []) {
  const [rows] = await getPool().query(sql, params);
  return rows;
}

export async function one(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] ?? null;
}

export async function run(sql, params = []) {
  const [result] = await getPool().query(sql, params);
  return result;
}

async function createTables() {
  for (const statement of SCHEMA) {
    await query(statement);
  }
}

/* ----------------------------- seed ------------------------------- */

async function seedIfEmpty() {
  const row = await one('SELECT COUNT(*) AS count FROM units');
  if (Number(row.count) > 0) {
    console.log('Database already seeded, skipping seed data.');
    return;
  }
  await seed();
  console.log('Seeded demo database.');
}

async function seed() {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();

    const insert = async (sql, params) => {
      const [res] = await conn.query(sql, params);
      return res.insertId;
    };

    const u = {};
    for (const [key, a, b, c] of [
      ['u1', 'UNIT-01', '1st Armoured Battalion', 'Alpha Base'],
      ['u2', 'UNIT-02', '2nd Signals Company', 'Bravo Base'],
      ['u3', 'UNIT-03', '3rd Logistics Support Unit', 'Charlie Depot'],
    ]) {
      u[key] = await insert('INSERT INTO units (unit_id, unit_name, location) VALUES (?, ?, ?)', [a, b, c]);
    }

    const p = {};
    for (const [key, ...row] of [
      ['p1', 'P-1001', 'Maj. Ali Raza', 'Major', '+92-300-1112233', u.u1],
      ['p2', 'P-1002', 'Capt. Sara Khan', 'Captain', '+92-300-4445566', u.u1],
      ['p3', 'P-1003', 'Sgt. Bilal Ahmed', 'Sergeant', '+92-301-7778899', u.u2],
      ['p4', 'P-1004', 'Lt. Hina Malik', 'Lieutenant', '+92-302-1234567', u.u2],
      ['p5', 'P-1005', 'Cpl. Usman Tariq', 'Corporal', '+92-303-9876543', u.u3],
      ['p6', 'P-1006', 'Sgt. Nadia Farooq', 'Sergeant', '+92-304-5551212', u.u3],
    ]) {
      p[key] = await insert(
        'INSERT INTO personnel (personnel_id, name, `rank`, contact, unit_id) VALUES (?, ?, ?, ?, ?)',
        row
      );
    }

    const e = {};
    for (const [key, ...row] of [
      ['e1', 'EQ-2001', 'Armoured Personnel Carrier', 'Vehicle', 'M113-A3', '2019-03-14', 'Operational', u.u1],
      ['e2', 'EQ-2002', 'Main Battle Tank', 'Vehicle', 'T-80UD', '2017-08-02', 'Under Maintenance', u.u1],
      ['e3', 'EQ-2003', 'Field Radio Set', 'Communication', 'PRC-77', '2021-11-20', 'Operational', u.u2],
      ['e4', 'EQ-2004', 'Satellite Terminal', 'Communication', 'SAT-9X', '2022-05-09', 'Operational', u.u2],
      ['e5', 'EQ-2005', 'Cargo Truck', 'Vehicle', 'Isuzu NPS', '2020-01-27', 'Operational', u.u3],
      ['e6', 'EQ-2006', 'Portable Generator', 'Power', 'GEN-15K', '2018-06-11', 'Awaiting Parts', u.u3],
      ['e7', 'EQ-2007', 'Night Vision Scope', 'Optics', 'NVS-4', '2023-02-18', 'Operational', u.u3],
      ['e8', 'EQ-2008', 'Unmanned Aerial Vehicle', 'Aerial', 'UAV-2B', '2023-09-30', 'Under Maintenance', u.u2],
    ]) {
      e[key] = await insert(
        'INSERT INTO equipment (equipment_id, name, `type`, model, purchase_date, `status`, unit_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
        row
      );
    }

    const t = {};
    for (const [key, ...row] of [
      ['t1', 'T-3001', 'Warrant Off. Imran Shah', 'Armoured Vehicles'],
      ['t2', 'T-3002', 'Tech. Adeel Butt', 'Electronics & Radio'],
      ['t3', 'T-3003', 'Tech. Farah Yousuf', 'Power Systems'],
      ['t4', 'T-3004', 'Sgt. Kamran Iqbal', 'Avionics'],
    ]) {
      t[key] = await insert(
        'INSERT INTO technicians (technician_id, name, specialization) VALUES (?, ?, ?)',
        row
      );
    }

    for (const row of [
      ['AL-4001', p.p1, e.e1, '2026-10-02', null],
      ['AL-4002', p.p2, e.e3, '2026-10-12', '2026-11-05'],
      ['AL-4003', p.p3, e.e4, '2026-11-01', null],
      ['AL-4004', p.p4, e.e8, '2026-09-18', '2026-10-30'],
      ['AL-4005', p.p5, e.e5, '2026-11-10', null],
      ['AL-4006', p.p6, e.e6, '2026-08-22', '2026-09-15'],
    ]) {
      await insert(
        'INSERT INTO allocations (allocation_id, personnel_id, equipment_id, issue_date, return_date) VALUES (?, ?, ?, ?, ?)',
        row
      );
    }

    const sp = {};
    for (const [key, ...row] of [
      ['s1', 'SP-5001', 'Track Pad Assembly', 24, 145.5],
      ['s2', 'SP-5002', 'Radio Antenna Kit', 9, 62.75],
      ['s3', 'SP-5003', 'Fuel Injector', 4, 310.0],
      ['s4', 'SP-5004', 'Battery 12V 100Ah', 16, 118.2],
      ['s5', 'SP-5005', 'Optical Lens Unit', 3, 540.9],
      ['s6', 'SP-5006', 'Hydraulic Hose', 38, 27.4],
    ]) {
      sp[key] = await insert(
        'INSERT INTO spare_parts (part_id, part_name, quantity, unit_cost) VALUES (?, ?, ?, ?)',
        row
      );
    }

    const m = {};
    for (const [key, ...row] of [
      ['m1', 'MR-6001', e.e2, t.t1, '2026-11-04', 'Repair', 2450.0, 'In Progress', 'Gearbox overhaul after field exercise.'],
      ['m2', 'MR-6002', e.e8, t.t4, '2026-11-16', 'Inspection', 0.0, 'In Progress', 'Pre-flight systems check.'],
      ['m3', 'MR-6003', e.e6, t.t3, '2026-10-29', 'Repair', 0.0, 'Awaiting Parts', 'Fuel injector replacement required.'],
      ['m4', 'MR-6004', e.e3, t.t2, '2026-09-12', 'Preventive', 0.0, 'Completed', 'Antenna and cabling replaced.'],
      ['m5', 'MR-6005', e.e1, t.t1, '2026-08-07', 'Preventive', 0.0, 'Completed', 'Track pads and fluid change.'],
      ['m6', 'MR-6006', e.e5, t.t3, '2026-07-21', 'Repair', 204.6, 'Completed', 'Battery bank replacement.'],
      ['m7', 'MR-6007', e.e7, t.t4, '2026-12-02', 'Inspection', 0.0, 'Scheduled', 'Annual optics calibration.'],
    ]) {
      m[key] = await insert(
        'INSERT INTO maintenance_records (maintenance_no, equipment_id, technician_id, `date`, `type`, cost, `status`, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        row
      );
    }

    for (const row of [
      [m.m1, sp.s6, 4],
      [m.m1, sp.s3, 2],
      [m.m4, sp.s2, 1],
      [m.m5, sp.s1, 8],
      [m.m6, sp.s4, 2],
    ]) {
      await insert(
        'INSERT INTO maintenance_parts (maintenance_id, part_id, quantity) VALUES (?, ?, ?)',
        row
      );
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/* --------------------------- startup ------------------------------ */

export async function connect() {
  // Create the database if it is not there yet, then reconnect into it.
  const bootstrap = await mysql.createConnection({
    ...connectionSettings,
    ...(useSSL ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  try {
    await bootstrap.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } catch (err) {
    // A hosted database is usually created for you and may not allow this.
    // The tables are still created below, so this is only a warning.
    console.warn(`Could not create the database "${database}" (${err.code || err.message}).`);
    console.warn('Continuing - the database is expected to exist already.');
  } finally {
    await bootstrap.end();
  }

  pool = mysql.createPool({
    ...connectionSettings,
    database,
    waitForConnections: true,
    connectionLimit: 10,
    charset: 'utf8mb4',
    // Return DATE columns as 'YYYY-MM-DD' strings instead of Date objects.
    dateStrings: true,
    ...(useSSL ? { ssl: { rejectUnauthorized: false } } : {}),
  });

  await createTables();
  await seedIfEmpty();
  return pool;
}

export async function close() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
