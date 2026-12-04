/* MEMs frontend — vanilla JS, no build step. */

const state = {
  meta: null,
  view: 'dashboard',
  rows: [],
  resource: null,
  editing: null,
  search: '',
  counts: {},
};

const money = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const VIEW_CONFIG = {
  units: {
    title: 'Military Units',
    sub: 'Units, their locations and assigned strength',
    columns: [
      { key: 'unit_id', label: 'Unit ID', kind: 'mono' },
      { key: 'unit_name', label: 'Unit Name' },
      { key: 'location', label: 'Location' },
      { key: 'personnel_count', label: 'Personnel', kind: 'num' },
      { key: 'equipment_count', label: 'Equipment', kind: 'num' },
    ],
  },
  personnel: {
    title: 'Personnel',
    sub: 'Service members attached to each unit',
    columns: [
      { key: 'personnel_id', label: 'Personnel ID', kind: 'mono' },
      { key: 'name', label: 'Name' },
      { key: 'rank', label: 'Rank' },
      { key: 'contact', label: 'Contact', kind: 'mono' },
      { key: 'unit_name', label: 'Unit' },
    ],
  },
  equipment: {
    title: 'Equipment',
    sub: 'Rolling stock, communication and support assets',
    columns: [
      { key: 'equipment_id', label: 'Equipment ID', kind: 'mono' },
      { key: 'name', label: 'Name' },
      { key: 'type', label: 'Type' },
      { key: 'model', label: 'Model', kind: 'mono' },
      { key: 'purchase_date', label: 'Purchased' },
      { key: 'status', label: 'Status', kind: 'badge' },
      { key: 'unit_name', label: 'Unit' },
      { key: 'open_maintenance', label: 'Open Maint.', kind: 'num' },
    ],
  },
  technicians: {
    title: 'Technicians',
    sub: 'Maintenance staff and their specialisations',
    columns: [
      { key: 'technician_id', label: 'Technician ID', kind: 'mono' },
      { key: 'name', label: 'Name' },
      { key: 'specialization', label: 'Specialization' },
      { key: 'jobs_count', label: 'Jobs', kind: 'num' },
    ],
  },
  allocations: {
    title: 'Allocations',
    sub: 'Equipment issued to personnel and return status',
    columns: [
      { key: 'allocation_id', label: 'Allocation ID', kind: 'mono' },
      { key: 'personnel_name', label: 'Personnel' },
      { key: 'personnel_rank', label: 'Rank' },
      { key: 'equipment_name', label: 'Equipment' },
      { key: 'issue_date', label: 'Issued' },
      { key: 'return_date', label: 'Returned' },
      { key: 'state', label: 'State', kind: 'badge' },
    ],
  },
  maintenance_records: {
    title: 'Maintenance Records',
    sub: 'Repairs, inspections and preventive work',
    columns: [
      { key: 'maintenance_no', label: 'Maintenance No.', kind: 'mono' },
      { key: 'equipment_name', label: 'Equipment' },
      { key: 'technician_name', label: 'Technician' },
      { key: 'date', label: 'Date' },
      { key: 'type', label: 'Type' },
      { key: 'cost', label: 'Cost', kind: 'money' },
      { key: 'status', label: 'Status', kind: 'badge' },
    ],
  },
  spare_parts: {
    title: 'Spare Parts',
    sub: 'Stock levels and unit costs',
    columns: [
      { key: 'part_id', label: 'Part ID', kind: 'mono' },
      { key: 'part_name', label: 'Part Name' },
      { key: 'quantity', label: 'Quantity', kind: 'num' },
      { key: 'unit_cost', label: 'Unit Cost', kind: 'money' },
      { key: 'total_value', label: 'Stock Value', kind: 'money' },
    ],
  },
};

const NAV_GROUPS = [
  { label: 'Overview', items: [{ key: 'dashboard', label: 'Dashboard' }] },
  {
    label: 'Organisation',
    items: [
      { key: 'units', label: 'Military Units' },
      { key: 'personnel', label: 'Personnel' },
      { key: 'technicians', label: 'Technicians' },
    ],
  },
  {
    label: 'Assets',
    items: [
      { key: 'equipment', label: 'Equipment' },
      { key: 'allocations', label: 'Allocations' },
      { key: 'spare_parts', label: 'Spare Parts' },
    ],
  },
  { label: 'Maintenance', items: [{ key: 'maintenance_records', label: 'Records' }] },
];

/* ----------------------------- utils ------------------------------ */

const $ = (sel) => document.querySelector(sel);

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function badgeClass(value) {
  const v = String(value ?? '').toLowerCase();
  if (['operational', 'completed', 'returned'].includes(v)) return 'good';
  if (['under maintenance', 'awaiting parts', 'in progress', 'issued'].includes(v)) return 'warn';
  if (['scheduled', 'operational'].includes(v)) return 'info';
  return 'muted';
}

function toast(message, isError = false) {
  const el = $('#toast');
  el.textContent = message;
  el.className = `toast${isError ? ' error' : ''}`;
  el.hidden = false;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    el.hidden = true;
  }, 3200);
}

async function api(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed.');
  return data;
}

/* ------------------------------ nav ------------------------------- */

function buildNav() {
  const nav = $('#nav');
  nav.innerHTML = NAV_GROUPS.map(
    (group) => `
      <div class="nav-group">${group.label}</div>
      ${group.items
        .map(
          (item) => `
        <button data-view="${item.key}" class="${state.view === item.key ? 'active' : ''}">
          <span>${item.label}</span>
          <span class="count">${state.counts[item.key] ?? ''}</span>
        </button>`
        )
        .join('')}`
  ).join('');

  nav.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });
}

async function refreshCounts() {
  try {
    const [units, personnel, equipment, technicians, allocations, maintenance, parts] = await Promise.all([
      api('/units'),
      api('/personnel'),
      api('/equipment'),
      api('/technicians'),
      api('/allocations'),
      api('/maintenance_records'),
      api('/spare_parts'),
    ]);
    state.counts = {
      units: units.length,
      personnel: personnel.length,
      equipment: equipment.length,
      technicians: technicians.length,
      allocations: allocations.length,
      maintenance_records: maintenance.length,
      spare_parts: parts.length,
    };
    buildNav();
  } catch {
    /* nav counts are cosmetic */
  }
}

/* --------------------------- dashboard ---------------------------- */

function barRows(rows, key, total, palette) {
  if (!rows.length) return '<p class="empty">No data yet.</p>';
  const max = Math.max(...rows.map((r) => r.count), 1);
  return rows
    .map((row) => {
      const pct = Math.round((row.count / max) * 100);
      const cls = palette?.(row[key]) ?? '';
      return `
        <div class="bar-row">
          <div class="bar-head"><span>${escapeHtml(row[key])}</span><span>${row.count} · ${total ? Math.round((row.count / total) * 100) : 0}%</span></div>
          <div class="bar-track"><div class="bar-fill ${cls}" style="width:${pct}%"></div></div>
        </div>`;
    })
    .join('');
}

function statusPalette(value) {
  const v = String(value).toLowerCase();
  if (v.includes('operational') || v === 'completed') return '';
  if (v.includes('maintenance') || v.includes('awaiting')) return 'warn';
  return 'info';
}

async function renderDashboard() {
  const spinner = '<p class="empty">Loading…</p>';
  const el = $('#dashboard');
  el.innerHTML = spinner;

  const stats = await api('/stats');
  const totalEquipment = stats.counts.equipment || 1;

  el.innerHTML = `
    <div class="stat-grid">
      <div class="stat"><div class="k">Equipment Assets</div><div class="v">${stats.counts.equipment}</div>
        <div class="note">${stats.equipmentByStatus.find((s) => s.status === 'Operational')?.count ?? 0} operational</div></div>
      <div class="stat"><div class="k">Personnel</div><div class="v">${stats.counts.personnel}</div>
        <div class="note">across ${stats.counts.units} units</div></div>
      <div class="stat"><div class="k">Open Maintenance</div><div class="v">${stats.openMaintenance}</div>
        <div class="note">jobs not yet completed</div></div>
      <div class="stat"><div class="k">Equipment Allocated</div><div class="v">${stats.openAllocations}</div>
        <div class="note">currently issued out</div></div>
      <div class="stat"><div class="k">Maintenance Spend</div><div class="v">${money.format(stats.spend)}</div>
        <div class="note">${money.format(stats.partsSpend)} in parts used</div></div>
      <div class="stat"><div class="k">Spare Parts Stock</div><div class="v">${money.format(stats.stockValue)}</div>
        <div class="note">${stats.lowStock.length} part(s) low on stock</div></div>
    </div>

    <div class="cols">
      <div class="card">
        <h3>Equipment by Status</h3>
        ${barRows(stats.equipmentByStatus, 'status', totalEquipment, statusPalette)}
      </div>
      <div class="card">
        <h3>Maintenance by Type</h3>
        ${barRows(stats.maintenanceByType, 'type', stats.maintenanceByType.reduce((a, r) => a + r.count, 0), () => 'info')}
      </div>
    </div>

    <div class="cols">
      <div class="card">
        <h3>Low Stock Alert</h3>
        ${
          stats.lowStock.length
            ? `<table><thead><tr><th>Part</th><th class="num">Qty</th><th class="num">Unit Cost</th></tr></thead><tbody>
                ${stats.lowStock
                  .map(
                    (p) => `<tr><td>${escapeHtml(p.part_name)}<br><span class="mono">${escapeHtml(p.part_id)}</span></td>
                    <td class="num">${p.quantity}</td><td class="num">${money.format(p.unit_cost)}</td></tr>`
                  )
                  .join('')}
              </tbody></table>`
            : '<p class="empty">All spare parts are sufficiently stocked.</p>'
        }
      </div>
      <div class="card">
        <h3>Recent Maintenance</h3>
        ${
          stats.recentMaintenance.length
            ? `<table><thead><tr><th>Record</th><th>Equipment</th><th>Status</th></tr></thead><tbody>
                ${stats.recentMaintenance
                  .map(
                    (r) => `<tr><td><span class="mono">${escapeHtml(r.maintenance_no)}</span><br>
                      <span class="muted">${escapeHtml(r.date)} · ${escapeHtml(r.type)}</span></td>
                      <td>${escapeHtml(r.equipment_name ?? '—')}<br><span class="muted">${escapeHtml(r.technician_name ?? 'Unassigned')}</span></td>
                      <td><span class="badge ${badgeClass(r.status)}">${escapeHtml(r.status)}</span></td></tr>`
                  )
                  .join('')}
              </tbody></table>`
            : '<p class="empty">No maintenance records yet.</p>'
        }
      </div>
    </div>`;
}

/* ----------------------------- tables ----------------------------- */

function cellValue(row, col) {
  if (col.key === 'state') return row.return_date ? 'Returned' : 'Issued';
  return row[col.key];
}

function renderCell(row, col) {
  const raw = cellValue(row, col);
  if (raw === null || raw === undefined || raw === '') return '<span class="muted">—</span>';
  if (col.kind === 'badge') return `<span class="badge ${badgeClass(raw)}">${escapeHtml(raw)}</span>`;
  if (col.kind === 'money') return money.format(Number(raw));
  return escapeHtml(raw);
}

function drawTable() {
  const config = VIEW_CONFIG[state.resource];
  if (!config) return;

  const term = state.search.trim().toLowerCase();
  const rows = term
    ? state.rows.filter((row) =>
        config.columns.some((col) => String(cellValue(row, col) ?? '').toLowerCase().includes(term))
      )
    : state.rows;

  const table = $('#dataTable');
  table.querySelector('thead').innerHTML = `
    <tr>
      ${config.columns
        .map((c) => `<th class="${c.kind === 'num' || c.kind === 'money' ? 'num' : ''}">${escapeHtml(c.label)}</th>`)
        .join('')}
      <th></th>
    </tr>`;

  table.querySelector('tbody').innerHTML = rows
    .map((row) => {
      const cells = config.columns
        .map((col) => {
          const cls = col.kind === 'num' || col.kind === 'money' ? 'num' : col.kind === 'mono' ? 'mono' : '';
          return `<td class="${cls}">${renderCell(row, col)}</td>`;
        })
        .join('');
      return `<tr data-id="${row.id}">
        ${cells}
        <td class="num"><div class="row-actions">
          <button class="icon-btn del" data-del="${row.id}" title="Delete">✕</button>
        </div></td>
      </tr>`;
    })
    .join('');

  $('#tableMeta').textContent = `${rows.length} of ${state.rows.length} records`;
  $('#emptyState').hidden = rows.length > 0;

  table.querySelectorAll('tbody tr').forEach((tr) => {
    tr.addEventListener('click', (event) => {
      if (event.target.closest('[data-del]')) return;
      const row = state.rows.find((r) => String(r.id) === tr.dataset.id);
      if (row) openForm(row);
    });
  });

  table.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      deleteRecord(Number(btn.dataset.del));
    });
  });
}

async function renderTable(resource) {
  state.resource = resource;
  const config = VIEW_CONFIG[resource];
  $('#pageTitle').textContent = config.title;
  $('#pageSub').textContent = config.sub;
  $('#dataTable').querySelector('tbody').innerHTML = '<tr><td class="empty" colspan="99">Loading…</td></tr>';
  state.rows = await api(`/${resource}`);
  drawTable();
}

/* ------------------------------ forms ----------------------------- */

function openForm(row = null) {
  state.editing = row;
  const resource = state.resource;
  const config = VIEW_CONFIG[resource];
  const fields = state.meta.resources[resource].fields;

  $('#modalTitle').textContent = `${row ? 'Edit' : 'New'} — ${config.title.replace(/s$/, '')}`;
  $('#formError').hidden = true;
  $('#saveBtn').textContent = row ? 'Save changes' : 'Create record';

  const form = $('#recordForm');
  form.innerHTML = fields
    .map((field) => {
      const value = row ? row[field.name] : field.type === 'number' || field.type === 'integer' ? field.default ?? '' : '';
      const wide = field.name === 'notes' ? 'full' : '';
      const label = `<label for="f_${field.name}">${escapeHtml(field.label)}${
        field.required ? ' <span class="req">*</span>' : ''
      }</label>`;

      let control;
      if (field.ref) {
        const options = (field.options ?? [])
          .map(
            (opt) =>
              `<option value="${opt.value}" ${Number(value) === Number(opt.value) ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`
          )
          .join('');
        control = `<select id="f_${field.name}" name="${field.name}"><option value="">— Select —</option>${options}</select>`;
      } else if (field.options) {
        const options = field.options
          .map(
            (opt) =>
              `<option value="${escapeHtml(opt)}" ${String(value) === String(opt) ? 'selected' : ''}>${escapeHtml(opt)}</option>`
          )
          .join('');
        control = `<select id="f_${field.name}" name="${field.name}"><option value="">— Select —</option>${options}</select>`;
      } else if (field.name === 'notes') {
        control = `<textarea id="f_${field.name}" name="${field.name}">${escapeHtml(value ?? '')}</textarea>`;
      } else {
        const type = field.type === 'date' ? 'date' : field.type === 'number' || field.type === 'integer' ? 'number' : 'text';
        const step = field.type === 'number' ? '0.01' : '1';
        const valueAttr = value === null || value === undefined ? '' : ` value="${escapeHtml(value)}"`;
        control = `<input id="f_${field.name}" name="${field.name}" type="${type}"${type === 'number' ? ` step="${step}"` : ''}${valueAttr} />`;
      }

      return `<div class="field ${wide}">${label}${control}</div>`;
    })
    .join('');

  $('#modal').hidden = false;
  const first = form.querySelector('input, select, textarea');
  if (first) first.focus();
}

function closeForm() {
  $('#modal').hidden = true;
  state.editing = null;
}

async function submitForm() {
  const resource = state.resource;
  const fields = state.meta.resources[resource].fields;
  const form = $('#recordForm');
  const payload = {};

  for (const field of fields) {
    const el = form.elements[field.name];
    if (!el) continue;
    payload[field.name] = el.value === '' ? null : el.value;
  }

  const errorEl = $('#formError');
  errorEl.hidden = true;

  try {
    if (state.editing) {
      await api(`/${resource}/${state.editing.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      toast('Record updated.');
    } else {
      await api(`/${resource}`, { method: 'POST', body: JSON.stringify(payload) });
      toast('Record created.');
    }
    closeForm();
    await renderTable(resource);
    refreshCounts();
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.hidden = false;
  }
}

async function deleteRecord(id) {
  const row = state.rows.find((r) => r.id === id);
  const label = row?.name || row?.unit_name || row?.maintenance_no || row?.allocation_id || `record #${id}`;
  if (!confirm(`Delete ${label}? This cannot be undone.`)) return;
  try {
    await api(`/${state.resource}/${id}`, { method: 'DELETE' });
    toast('Record deleted.');
    await renderTable(state.resource);
    refreshCounts();
  } catch (err) {
    toast(err.message, true);
  }
}

/* ---------------------------- switching --------------------------- */

async function switchView(view) {
  state.view = view;
  state.search = '';
  $('#search').value = '';

  const isDashboard = view === 'dashboard';
  $('#dashboard').hidden = !isDashboard;
  $('#table-view').hidden = isDashboard;
  $('#search').hidden = isDashboard;
  $('#newRecord').hidden = isDashboard;

  buildNav();

  if (isDashboard) {
    $('#pageTitle').textContent = 'Dashboard';
    $('#pageSub').textContent = 'Operational overview of equipment, personnel and maintenance';
    await renderDashboard();
  } else {
    await renderTable(view);
  }
}

async function init() {
  state.meta = await api('/meta');
  buildNav();
  await refreshCounts();
  await renderDashboard();

  $('#newRecord').addEventListener('click', () => openForm(null));
  $('#modalClose').addEventListener('click', closeForm);
  $('#cancelBtn').addEventListener('click', closeForm);
  $('#saveBtn').addEventListener('click', submitForm);
  $('#modal').addEventListener('click', (e) => {
    if (e.target.id === 'modal') closeForm();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('#modal').hidden) closeForm();
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !$('#modal').hidden) submitForm();
  });
  $('#search').addEventListener('input', (e) => {
    state.search = e.target.value;
    drawTable();
  });
  $('#recordForm').addEventListener('submit', (e) => {
    e.preventDefault();
    submitForm();
  });
}

init().catch((err) => {
  document.body.innerHTML = `<div style="padding:40px;color:#f2bdb2;font-family:monospace">
    Could not start the app: ${escapeHtml(err.message)}</div>`;
});
