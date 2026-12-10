// Extract structured master data from Grid V101 web prototype only.
// No sample customers are emitted as seed data; references are read-only.
const fs = require('node:fs');
const path = require('node:path');
const cheerio = require('cheerio');

const root = path.resolve(__dirname, '..');
const source = 'references/Grid V101 - Web.html';
const html = fs.readFileSync(path.join(root, source), 'utf8');
const $ = cheerio.load(html);
const outDir = path.join(root, 'backend', 'prisma', 'seed-data');
fs.mkdirSync(outDir, { recursive: true });
const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').replace(/[✕×]/g, '').trim();
const textOf = (el) => clean($(el).text());
const cellsOf = (row) => $(row).children('th,td').toArray().map((cell) => textOf(cell));
const masterTables = $('#masters table').toArray();
const priorityTables = $('#priority table').toArray();
const tableTitle = (table) => clean($(table).closest('.card').find('h3,h4').first().text());
const records = (table) => $(table).children('tbody').children('tr').toArray().map(cellsOf);
const byTitle = (tables, test) => tables.find((table) => test(tableTitle(table)));
const write = (filename, data) => fs.writeFileSync(path.join(outDir, filename), `${JSON.stringify(data, null, 2)}\n`, 'utf8');
const report = [];
const gridSeedText = $('script#grid-store').html() ?? '';
const gridSeedMatch = gridSeedText.match(/window\.GRID_SEED\s*=\s*(\{[\s\S]*?\});/);
const gridSeed = gridSeedMatch ? JSON.parse(gridSeedMatch[1]) : {};

function audit(name, sourceLocation, rows, expected, classification, missingFn) {
  const duplicates = [];
  const seen = new Set();
  for (const row of rows) {
    const key = String(row.name ?? row.label ?? '').trim().toLocaleLowerCase();
    if (key && seen.has(key)) duplicates.push(row.name ?? row.label);
    if (key) seen.add(key);
  }
  report.push({
    dataset: name,
    source: `${source}#${sourceLocation}`,
    extractedRecordCount: rows.length,
    expectedCountFromPrototype: expected ?? null,
    countMatches: expected == null ? null : rows.length === expected,
    duplicateRecords: duplicates,
    missingValues: missingFn ? rows.map(missingFn).filter(Boolean) : [],
    relationshipValidation: 'See extraction warnings below; relational coverage is not inferred where the source has no mapping.',
    classification,
  });
}

const primaryPlantsTable = byTitle(masterTables, (title) => title.startsWith('Plant type → main equipment'));
const extendedPlantsTable = byTitle(masterTables, (title) => title.startsWith('More plant types'));
const equipmentTable = byTitle(masterTables, (title) => title.startsWith('Equipment master'));
const fuelsTable = byTitle(masterTables, (title) => title.startsWith('Fuel master'));

function mapPlantRows(table, kind) {
  if (!table) return [];
  return $(table).find('tr[data-plant]').toArray().map((row) => {
    const name = clean($(row).attr('data-plant'));
    const equipment = $(row).find('.mchip[data-eq]').toArray().map((chip) => clean($(chip).attr('data-eq'))).filter(Boolean);
    return { name, kind, enabledByDefault: kind === 'primary', equipment };
  });
}
const plants = [...mapPlantRows(primaryPlantsTable, 'primary'), ...mapPlantRows(extendedPlantsTable, 'extended')];
write('plant-types.json', plants);
const plantDuplicates = plants.filter((p, i) => plants.findIndex((other) => other.name.toLowerCase() === p.name.toLowerCase()) !== i).map((p) => p.name);
const plantMissing = plants.filter((p) => !p.name || p.equipment.length === 0).map((p) => ({ name: p.name, hasEquipment: p.equipment.length > 0 }));
audit('Plant types and plant-to-equipment mappings', 'masters table: plant type / extended plant types', plants, 59, 'prototype master data; includes the displayed Other row only when defined as a master record', (r) => !r.name ? 'missing plant name' : r.equipment.length === 0 ? `${r.name}: no mapped equipment` : null);
report.at(-1).duplicateRecords = plantDuplicates;
report.at(-1).relationshipValidation = `${plants.length - plantMissing.filter((x) => x.name).length}/${plants.length} rows have at least one mapped equipment; empty relationships: ${plantMissing.filter((x) => x.name).map((x) => x.name).join(', ') || 'none'}.`;

const equipmentRaw = equipmentTable ? records(equipmentTable) : [];
const equipment = equipmentRaw.filter((cells) => cells.length >= 3 && cells[0] && !/^(Equipment|Equipment master)$/i.test(cells[0])).map((cells) => ({
  name: cells[0],
  typicalCurrentFuel: cells[1],
  gasSideChange: cells[2],
  category: '',
  isOther: /^Other$/i.test(cells[0]),
}));
if (equipmentTable) {
  let category = '';
  for (const row of $(equipmentTable).children('tbody').children('tr').toArray()) {
    const cells = cellsOf(row);
    if (cells.length === 1 && cells[0]) category = cells[0];
    else if (cells[0]) {
      const entry = equipment.find((item) => item.name === cells[0] && !item.category);
      if (entry) entry.category = category;
    }
  }
}
write('equipment.json', equipment);
audit('Equipment master', 'masters table: equipment master', equipment, 40, 'prototype master data; includes Other if provided as a selectable row', (r) => !r.name || !r.gasSideChange ? `${r.name || '(unnamed)'}: missing name or gas-side change` : null);
report.at(-1).relationshipValidation = `Names are preserved; plant mapping references are emitted separately in plant-types.json.`;

const fuelRows = fuelsTable ? $(fuelsTable).children('tbody').children('tr').toArray() : [];
const fuels = fuelRows.map((row) => {
  const tds = $(row).children('td').toArray();
  const values = tds.map((td) => textOf(td));
  const valueAt = (index) => $(tds[index]).find('input').first().attr('value') ?? values[index] ?? '';
  return {
    group: values[0],
    name: $(tds[1]).children('b').first().text().trim(),
    description: $(tds[1]).find('.sub').first().text().trim(),
    unit: values[2],
    ncvKcalPerKg: values[3],
    density: values[4],
    combustionEfficiency: values[5],
    kgLpgPerUnit: valueAt(6),
    benchmarkPrice: valueAt(7),
    adder: valueAt(8),
    co2KgPerUnit: valueAt(9),
    basis: values[10],
  };
}).filter((row) => row.name);
write('fuels.json', fuels);
audit('Fuel master', 'masters table: fuel master', fuels, 32, 'prototype master data; source includes operational examples and may contain benchmark/demo prices', (r) => !r.Fuel || !r.Unit ? 'missing fuel name or unit' : null);
report.at(-1).relationshipValidation = 'Fuel rows are extracted as displayed. Estimate eligibility is determined by presence of kg LPG / unit; gaseous records remain in the dataset.';

const priceTable = byTitle(priorityTables, (title) => title.startsWith('Price basis'));
const priceBasis = priceTable ? $(priceTable).children('tbody').children('tr').toArray().map((row) => {
  const cells = $(row).children('td').toArray();
  const inputValue = (index) => $(cells[index]).find('input').first().attr('value') ?? '';
  return {
    fuelName: $(cells[0]).children('b').first().text().trim(),
    group: $(cells[0]).find('.muted').first().text().trim(),
    unit: textOf(cells[1]),
    kgLpgPerUnit: textOf(cells[2]),
    benchmarkPrice: inputValue(3),
    adder: inputValue(4),
    co2KgPerUnit: textOf(cells[5]),
  };
}).filter((row) => row.fuelName) : [];
write('price-basis.json', priceBasis);
audit('Priority price basis', 'priority table: price basis', priceBasis, 27, 'prototype pricing values; some values are demonstration data and require operational confirmation', (r) => !r.fuelName ? 'missing fuel name' : null);

const scoreTable = byTitle(priorityTables, (title) => title.startsWith('Score rubric'));
const scoreHeaders = scoreTable ? $(scoreTable).children('thead').children('tr').first().children('th,td').toArray().map(textOf) : [];
const scoring = scoreTable ? $(scoreTable).children('tbody').children('tr').toArray().map((row) => {
  const cells = $(row).children('td').toArray().map(textOf);
  return { factor: cells[0] ?? '', maximumPoints: cells[1] ?? '', rule: cells[2] ?? '' };
}).filter((row) => row.factor) : [];
write('scoring-parameters.json', scoring);
audit('Lead scoring parameters', 'priority table: score rubric', scoring, null, 'prototype rule definitions; Admin-editable, not seed authorization', (r) => !r.factor ? 'missing scoring factor' : null);

const cadenceHeadingAt = html.indexOf('Stage → follow-up → task');
const cadenceExcerpt = cadenceHeadingAt >= 0 ? html.slice(cadenceHeadingAt, cadenceHeadingAt + 1200) : '';
const cadenceText = cheerio.load(`<div>${cadenceExcerpt}</div>`)('div').text().replace(/\s+/g, ' ');
const cadenceSeen = new Set();
const followUpCadence = [...cadenceText.matchAll(/\b(New|Contacted|Qualified|Site Survey|Proposal Sent|Negotiation|On Hold)\s*\+\s*(\d+)\s*d?/gi)]
  .filter((match) => !cadenceSeen.has(match[1].toLowerCase()) && cadenceSeen.add(match[1].toLowerCase()))
  .map((match) => ({ stage: match[1].toUpperCase().replace(/ /g, '_'), offsetDays: Number(match[2]) }));
write('follow-up-cadence.json', followUpCadence);
audit('Follow-up cadence', 'lead form annotation: stage → follow-up → task', followUpCadence, 7, 'prototype-specified suggested dates; confirm any additional lead-type-specific cadence before seeding', (r) => !Number.isInteger(r.offsetDays) ? 'missing integer day offset' : null);
report.at(-1).relationshipValidation = 'Stage labels normalized to the Prisma LeadStage enum; terminal stages without a prototype offset are not emitted as a scheduled follow-up rule.';

const options = $('select').toArray().map((node, index) => {
  const $node = $(node);
  return {
    sourceIndex: index,
    id: $node.attr('id') ?? '',
    label: clean($node.closest('.field').find('label').first().text()),
    values: $node.find('option').toArray().map((option) => ({
      value: $(option).attr('value') ?? clean($(option).text()),
      label: clean($(option).text()),
    })).filter((option) => option.label),
  };
});
write('select-options.json', options);
audit('Select option inventories (stages, fuels, locations, form pickers)', 'all select controls', options, null, 'mixed reference options and sample/demo filter values; not all are production master values', (r) => !r.values.length ? 'no options' : null);

const stages = (gridSeed.stages ?? []).map((name, sortOrder) => ({ name, sortOrder }));
write('lead-stages.json', stages);
audit('Lead stage values', 'script#grid-store → GRID_SEED.stages', stages, 9, 'prototype master values; shared across lead-stage workflows', (r) => !r.name ? 'missing stage label' : null);

const priceHistory = Array.isArray(gridSeed.price) ? gridSeed.price : [];
write('prototype-price-history.json', priceHistory);
audit('Prototype dated LPG and fuel pricing history', 'script#grid-store → GRID_SEED.price', priceHistory, null, 'demonstration/history examples from prototype; do not seed into the live database without client confirmation', (r) => !r.eff || !Number.isFinite(Number(r.lpg)) ? 'missing effective date or LPG price' : null);
report.at(-1).relationshipValidation = 'Each row includes effective date, LPG price, net-off, transport, maintenance percent and selected fuel prices as stored in the prototype sample state.';

const itemRows = $('#items table tbody tr').toArray();
const catalog = [];
let category = '';
let subcategory = '';
for (const row of itemRows) {
  const $row = $(row);
  const cells = $row.children('td').toArray().map(textOf);
  if ($row.hasClass('grouphead')) {
    const label = cells[0] ?? '';
    if (label.startsWith('↳')) subcategory = clean(label.replace(/^↳/, '').split('·').slice(0, -1).join('·'));
    else { category = clean(label.split('·')[0]); subcategory = ''; }
    continue;
  }
  if (!cells.length || !cells[0]) continue;
  const nameNode = $row.children('td').first().find('.co').first();
  catalog.push({ name: nameNode.length ? textOf(nameNode) : cells[0].split('·')[0].trim(), category, subcategory, columns: cells });
}
write('phase-2-item-catalog.json', catalog);
audit('Zoho item catalog (Phase 2 reference only)', 'items table grouped by category/subcategory', catalog, 927, 'prototype catalog for Phase 2; do not seed into Phase 1 database', (r) => !r.name ? 'missing item name' : null);
report.at(-1).relationshipValidation = `Category headers ${new Set(catalog.map((r) => r.category).filter(Boolean)).size}; subcategory labels ${new Set(catalog.map((r) => r.subcategory).filter(Boolean)).size}.`;

const warnings = [];
if (plants.length !== 59) warnings.push(`Plant rows ${plants.length}; visible prototype count implies 22 primary + 37 extended (the primary table also exposes Other).`);
if (equipment.length !== 40) warnings.push(`Equipment rows ${equipment.length}; prototype heading says 39 items + Other.`);
if (fuels.length !== 32) warnings.push(`Fuel rows ${fuels.length}; prototype heading says 32.`);
if (catalog.length !== 927) warnings.push(`Catalog rows ${catalog.length}; prototype states 927.`);
const reportData = {
  generatedAt: new Date().toISOString(),
  sourceFile: source,
  extractionNote: 'Read-only extraction from the web prototype. Never insert demonstration statistics, sample leads or retail margin values into production without confirmation and role filtering.',
  datasets: report,
  notFoundOrNotExtracted: [
    'TEaaS industry-to-equipment mappings and equipment specifications: the prototype describes the relationship, but no complete structured master table was located in the extracted web masters section.',
    'Retail business type master and cylinder type master: lead workflow examples are present, but a complete, authoritative master dataset was not identified.',
    'Retail business type master, cylinder type master, retail price list and TEaaS equipment specification tables were not identified as complete authoritative master datasets.',
  ],
  warnings,
};
fs.writeFileSync(path.join(root, 'docs', 'MASTER_DATA_EXTRACTION_REPORT.json'), `${JSON.stringify(reportData, null, 2)}\n`, 'utf8');
console.log(reportData.datasets.map((entry) => `${entry.dataset}: ${entry.extractedRecordCount}`).join('\n'));
if (warnings.length) console.error(warnings.join('\n'));
