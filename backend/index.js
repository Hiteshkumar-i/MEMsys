import express from 'express';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, close, query, one, run } from './db.js';
import { PORT, dbConfig } from './config.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(express.json());
app.use(express.static(join(__dirname, '..', 'frontend')));

/* ------------------------------------------------------------------ *
 * Resource definitions drive the generic CRUD routes and validation.
 * ------------------------------------------------------------------ */
const STATUSES = ['Operational', 'Under Maintenance', 'Awaiting Parts', 'Decommissioned'];
const MAINT_TYPES = ['Preventive', 'Repair', 'Inspection', 'Overhaul'];
const MAINT_STATUSES = ['Scheduled', 'In Progress', 'Awaiting Parts', 'Completed'];

const t = (name, label, opts = {}) => ({ name, label, type: 'text', ...opts });
const n = (name, label, opts = {}) => ({ name, label, type: 'number', ...opts });
const i = (name, label, opts = {}) => ({ name, label, type: 'integer', ...opts });
const d = (name, label, opts = {}) => ({ name, label, type: 'date', ...opts });
const ref = (name, label, options, opts = {}) => ({
  name, label, type: 'integer', ref: options, ...opts,
});

const resources = {
  units: {
    table: 'units',
    alias: 'u',
    label: 'Military Units',
    select: `u.*,
      (SELECT COUNT(*) FROM personnel p WHERE p.unit_id = u.id) AS personnel_count,
      (SELECT COUNT(*) FROM equipment e WHERE e.unit_id = u.id) AS equipment_count`,
    from: `units u`,
    orderBy: `u.unit_id`,
    fields: [
      t('unit_id', 'Unit ID', { required: true }),
      t('unit_name', 'Unit Name', { required: true }),
      t('location', 'Location', { required: true }),
    ],
  },

  personnel: {
    table: 'personnel',
    alias: 'p',
    label: 'Personnel',
    select: `p.*, u.unit_name`,
    from: `personnel p LEFT JOIN units u ON u.id = p.unit_id`,
    orderBy: `p.personnel_id`,
    fields: [
      t('personnel_id', 'Personnel ID', { required: true }),
      t('name', 'Name', { required: true }),
      t('rank', 'Rank', { required: true }),
      t('contact', 'Contact', { required: true }),
      ref('unit_id', 'Unit', 'units'),
    ],
  },

  equipment: {
    table: 'equipment',
    alias: 'e',
    label: 'Equipment',
    select: `e.*, u.unit_name,
      (SELECT COUNT(*) FROM maintenance_records m
        WHERE m.equipment_id = e.id AND m.\`status\` != 'Completed') AS open_maintenance`,
    from: `equipment e LEFT JOIN units u ON u.id = e.unit_id`,
    orderBy: `e.equipment_id`,
    fields: [
      t('equipment_id', 'Equipment ID', { required: true }),
      t('name', 'Name', { required: true }),
      t('type', 'Type', { required: true }),
      t('model', 'Model', { required: true }),
      d('purchase_date', 'Purchase Date', { required: true }),
      t('status', 'Status', { required: true, options: STATUSES }),
      ref('unit_id', 'Assigned Unit', 'units'),
    ],
  },

  technicians: {
    table: 'technicians',
    alias: 't',
    label: 'Technicians',
    select: `t.*,
      (SELECT COUNT(*) FROM maintenance_records m WHERE m.technician_id = t.id) AS jobs_count`,
    from: `technicians t`,
    orderBy: `t.technician_id`,
    fields: [
      t('technician_id', 'Technician ID', { required: true }),
      t('name', 'Name', { required: true }),
      t('specialization', 'Specialization', { required: true }),
    ],
  },

  allocations: {
    table: 'allocations',
    alias: 'a',
    label: 'Allocations',
    select: `a.*, p.name AS personnel_name, p.personnel_id AS personnel_code,
      p.\`rank\` AS personnel_rank, e.name AS equipment_name,
      e.equipment_id AS equipment_code`,
    from: `allocations a
      JOIN personnel p ON p.id = a.personnel_id
      JOIN equipment e ON e.id = a.equipment_id`,
    orderBy: `a.allocation_id`,
    fields: [
      t('allocation_id', 'Allocation ID', { required: true }),
      ref('personnel_id', 'Personnel', 'personnel', { required: true }),
      ref('equipment_id', 'Equipment', 'equipment', { required: true }),
      d('issue_date', 'Issue Date', { required: true }),
      d('return_date', 'Return Date'),
    ],
  },

  maintenance_records: {
    table: 'maintenance_records',
    alias: 'm',
    label: 'Maintenance Records',
    select: `m.*, e.name AS equipment_name, e.equipment_id AS equipment_code,
      t.name AS technician_name, t.technician_id AS technician_code,
      CAST(COALESCE((SELECT SUM(mp.quantity * s.unit_cost)
        FROM maintenance_parts mp JOIN spare_parts s ON s.id = mp.part_id
        WHERE mp.maintenance_id = m.id), 0) AS DOUBLE) AS parts_cost,
      CAST(COALESCE((SELECT SUM(mp.quantity)
        FROM maintenance_parts mp WHERE mp.maintenance_id = m.id), 0) AS SIGNED) AS parts_used`,
    from: `maintenance_records m
      LEFT JOIN equipment e ON e.id = m.equipment_id
      LEFT JOIN technicians t ON t.id = m.technician_id`,
    orderBy: `m.\`date\` DESC, m.maintenance_no DESC`,
    fields: [
      t('maintenance_no', 'Maintenance No.', { required: true }),
      ref('equipment_id', 'Equipment', 'equipment', { required: true }),
      ref('technician_id', 'Technician', 'technicians'),
      d('date', 'Date', { required: true }),
      t('type', 'Type', { required: true, options: MAINT_TYPES }),
      n('cost', 'Cost', { min: 0, default: 0 }),
      t('status', 'Status', { required: true, options: MAINT_STATUSES }),
      t('notes', 'Notes'),
    ],
  },

  spare_parts: {
    table: 'spare_parts',
    alias: 's',
    label: 'Spare Parts',
    select: `s.*, (s.quantity * s.unit_cost) AS total_value`,
    from: `spare_parts s`,
    orderBy: `s.part_id`,
    fields: [
      t('part_id', 'Part ID', { required: true }),
      t('part_name', 'Part Name', { required: true }),
      i('quantity', 'Quantity', { required: true, min: 0 }),
      n('unit_cost', 'Unit Cost', { required: true, min: 0 }),
    ],
  },
};

/* ---------------------------- helpers ----------------------------- */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function lookupOptions(kind) {
  switch (kind) {
    case 'units':
      return query(
        "SELECT id AS value, CONCAT(unit_id, ' — ', unit_name) AS label FROM units ORDER BY unit_id"
      );
    case 'personnel':
      return query(
        "SELECT id AS value, CONCAT(personnel_id, ' — ', name) AS label FROM personnel ORDER BY personnel_id"
      );
    case 'equipment':
      return query(
        "SELECT id AS value, CONCAT(equipment_id, ' — ', name) AS label FROM equipment ORDER BY equipment_id"
      );
    case 'technicians':
      return query(
        "SELECT id AS value, CONCAT(technician_id, ' — ', name) AS label FROM technicians ORDER BY technician_id"
      );
    default:
      return [];
  }
}

async function validateRow(config, body, existingId = null) {
  const values = {};
  const errors = [];

  for (const field of config.fields) {
    const raw = body[field.name];
    const provided = raw !== undefined && raw !== null && String(raw).trim() !== '';

    if (!provided) {
      if (field.required) {
        errors.push(`${field.label} is required.`);
        continue;
      }
      values[field.name] = null;
      continue;
    }

    if (field.type === 'integer' || field.type === 'number') {
      const num = Number(raw);
      if (!Number.isFinite(num)) {
        errors.push(`${field.label} must be a number.`);
        continue;
      }
      if (field.min !== undefined && num < field.min) {
        errors.push(`${field.label} cannot be less than ${field.min}.`);
        continue;
      }
      if (field.type === 'integer' && !Number.isInteger(num)) {
        errors.push(`${field.label} must be a whole number.`);
        continue;
      }
      if (field.ref) {
        const table = resources[field.ref].table;
        const found = await one(`SELECT id FROM ${table} WHERE id = ?`, [num]);
        if (!found) {
          errors.push(`${field.label}: the selected record no longer exists.`);
          continue;
        }
      }
      values[field.name] = num;
      continue;
    }

    if (field.type === 'date') {
      if (!DATE_RE.test(String(raw))) {
        errors.push(`${field.label} must use the format YYYY-MM-DD.`);
        continue;
      }
      values[field.name] = String(raw);
      continue;
    }

    const text = String(raw).trim();
    if (field.options && !field.options.includes(text)) {
      errors.push(`${field.label} must be one of: ${field.options.join(', ')}.`);
      continue;
    }
    values[field.name] = text;
  }

  // Domain rules that span several columns.
  if (values.issue_date && values.return_date && values.return_date < values.issue_date) {
    errors.push('Return Date cannot be earlier than the Issue Date.');
  }
  if (config.table === 'equipment' && values.status === 'Decommissioned' && existingId) {
    const row = await one(
      'SELECT COUNT(*) AS c FROM allocations WHERE equipment_id = ? AND return_date IS NULL',
      [existingId]
    );
    if (Number(row.c) > 0) {
      errors.push('This equipment is still allocated out and cannot be decommissioned.');
    }
  }

  return { values, errors };
}

function fetchOne(config, id) {
  return one(`SELECT ${config.select} FROM ${config.from} WHERE ${config.alias}.id = ?`, [id]);
}

function friendlyDbError(err, config) {
  if (err?.code === 'ER_DUP_ENTRY') {
    const key = String(err.message).match(/for key '([^']+)'/)?.[1] ?? '';
    const column = key.split('.').pop();
    const label = config?.fields?.find((f) => f.name === column)?.label;
    return label
      ? `That ${label} is already used by another record.`
      : 'That value is already in use.';
  }
  if (err?.code === 'ER_ROW_IS_REFERENCED_2' || err?.errno === 1451) {
    return 'This record is still used by other records, so it cannot be deleted.';
  }
  if (err?.code === 'ER_NO_REFERENCED_ROW_2' || err?.errno === 1452) {
    return 'A related record does not exist any more.';
  }
  return null;
}

// Express 4 does not catch rejected promises, so async handlers go through this.
const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

/* ----------------------------- metadata --------------------------- */

app.get('/api/meta', wrap(async (req, res) => {
  const entries = [];
  for (const [key, cfg] of Object.entries(resources)) {
    const fields = [];
    for (const field of cfg.fields) {
      fields.push({ ...field, options: field.ref ? await lookupOptions(field.ref) : field.options ?? null });
    }
    entries.push([key, { label: cfg.label, fields }]);
  }

  res.json({
    resources: Object.fromEntries(entries),
    statuses: STATUSES,
    maintenanceTypes: MAINT_TYPES,
    maintenanceStatuses: MAINT_STATUSES,
  });
}));

/* ------------------------------ stats ----------------------------- */

app.get('/api/stats', wrap(async (req, res) => {
  const counts = await one(`
    SELECT
      (SELECT COUNT(*) FROM units) AS units,
      (SELECT COUNT(*) FROM personnel) AS personnel,
      (SELECT COUNT(*) FROM equipment) AS equipment,
      (SELECT COUNT(*) FROM technicians) AS technicians
  `);

  const equipmentByStatus = await query(
    'SELECT `status`, COUNT(*) AS count FROM equipment GROUP BY `status` ORDER BY count DESC'
  );

  const maintenanceByType = await query(
    'SELECT `type`, COUNT(*) AS count FROM maintenance_records GROUP BY `type` ORDER BY count DESC'
  );

  const openAllocations = (await one(
    'SELECT COUNT(*) AS c FROM allocations WHERE return_date IS NULL'
  )).c;

  const openMaintenance = (await one(
    "SELECT COUNT(*) AS c FROM maintenance_records WHERE `status` != 'Completed'"
  )).c;

  const spend = (await one(
    'SELECT COALESCE(SUM(cost), 0) AS total FROM maintenance_records'
  )).total;

  const partsSpend = (await one(`
    SELECT COALESCE(SUM(mp.quantity * s.unit_cost), 0) AS total
    FROM maintenance_parts mp JOIN spare_parts s ON s.id = mp.part_id
  `)).total;

  const stockValue = (await one(
    'SELECT COALESCE(SUM(quantity * unit_cost), 0) AS total FROM spare_parts'
  )).total;

  const lowStock = await query(
    `SELECT part_id, part_name, quantity, unit_cost
     FROM spare_parts WHERE quantity <= 5 ORDER BY quantity ASC`
  );

  const monthlyCosts = await query(`
    SELECT DATE_FORMAT(\`date\`, '%Y-%m') AS month, CAST(ROUND(SUM(cost), 2) AS DOUBLE) AS cost
    FROM maintenance_records
    GROUP BY month ORDER BY month
  `);

  const recentMaintenance = await query(`
    SELECT m.maintenance_no, m.\`date\`, m.\`type\`, m.\`status\`, m.cost,
           e.name AS equipment_name, t.name AS technician_name
    FROM maintenance_records m
    LEFT JOIN equipment e ON e.id = m.equipment_id
    LEFT JOIN technicians t ON t.id = m.technician_id
    ORDER BY m.\`date\` DESC LIMIT 6
  `);

  res.json({
    counts,
    equipmentByStatus,
    maintenanceByType,
    openAllocations,
    openMaintenance,
    spend,
    partsSpend,
    stockValue,
    lowStock,
    monthlyCosts,
    recentMaintenance,
  });
}));

/* ------------------------- generic CRUD --------------------------- */

const getConfig = (req, res) => {
  const config = resources[req.params.resource];
  if (!config) {
    res.status(404).json({ error: 'Unknown resource.' });
    return null;
  }
  return config;
};

app.get('/api/:resource', wrap(async (req, res) => {
  const config = getConfig(req, res);
  if (!config) return;
  const rows = await query(`SELECT ${config.select} FROM ${config.from} ORDER BY ${config.orderBy}`);
  res.json(rows);
}));

app.get('/api/:resource/:id', wrap(async (req, res) => {
  const config = getConfig(req, res);
  if (!config) return;
  const row = await fetchOne(config, Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'Record not found.' });
  res.json(row);
}));

app.post('/api/:resource', wrap(async (req, res) => {
  const config = getConfig(req, res);
  if (!config) return;
  const { values, errors } = await validateRow(config, req.body ?? {});
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });

  const columns = Object.keys(values);
  const placeholders = columns.map(() => '?').join(', ');
  try {
    const result = await run(
      `INSERT INTO ${config.table} (${columns.join(', ')}) VALUES (${placeholders})`,
      columns.map((c) => values[c])
    );
    res.status(201).json(await fetchOne(config, result.insertId));
  } catch (err) {
    res.status(400).json({ error: friendlyDbError(err, config) ?? 'Could not save the record.' });
  }
}));

app.put('/api/:resource/:id', wrap(async (req, res) => {
  const config = getConfig(req, res);
  if (!config) return;
  const id = Number(req.params.id);
  if (!(await fetchOne(config, id))) return res.status(404).json({ error: 'Record not found.' });

  const { values, errors } = await validateRow(config, req.body ?? {}, id);
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });

  const columns = Object.keys(values);
  const assignments = columns.map((c) => `${c} = ?`).join(', ');
  try {
    await run(
      `UPDATE ${config.table} SET ${assignments} WHERE id = ?`,
      [...columns.map((c) => values[c]), id]
    );
    res.json(await fetchOne(config, id));
  } catch (err) {
    res.status(400).json({ error: friendlyDbError(err, config) ?? 'Could not update the record.' });
  }
}));

app.delete('/api/:resource/:id', wrap(async (req, res) => {
  const config = getConfig(req, res);
  if (!config) return;
  const id = Number(req.params.id);
  if (!(await fetchOne(config, id))) return res.status(404).json({ error: 'Record not found.' });
  try {
    await run(`DELETE FROM ${config.table} WHERE id = ?`, [id]);
    res.status(204).end();
  } catch (err) {
    res.status(400).json({ error: friendlyDbError(err, config) ?? 'Could not delete the record.' });
  }
}));

app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint not found.' }));

/* ----------------------------- errors ----------------------------- */

app.use((err, req, res, next) => {
  console.error('Unexpected error:', err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

/* ---------------------------- startup ----------------------------- */

async function start() {
  try {
    await connect();
  } catch (err) {
    console.error('\nCould not connect to MySQL.');
    console.error(`  Host: ${dbConfig.host}:${dbConfig.port}`);
    console.error(`  User: ${dbConfig.user}`);
    console.error(`  Database: ${dbConfig.database}`);
    console.error(`  Reason: ${err.message}`);
    console.error('\nIs MySQL running? Are the DB_USER / DB_PASSWORD values in .env correct?\n');
    process.exit(1);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MEMs running on http://0.0.0.0:${PORT}`);
  });
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await close();
    process.exit(0);
  });
}

start();
