const fs = require('node:fs');
const cheerio = require('cheerio');
for (const filename of ['Grid V101 - Web.html', 'Grid V101 - Mobile App.html']) {
  const $ = cheerio.load(fs.readFileSync(`references/${filename}`, 'utf8'));
  console.log(`\n${filename}`);
  for (const selector of ['#masters', '#priority', '#leads', '#lead-form', '#lead-detail', '#retail', '#teaas', '#items', '#inventory', '.mockup-section']) {
    const node = $(selector).first();
    if (!node.length) continue;
    console.log(selector, 'tables=', node.find('table').length, 'rows=', node.find('tr').length,
      'text=', node.text().replace(/\s+/g, ' ').trim().slice(0, 500));
  }
  $('#masters table, #priority table').each((index, table) => {
    const $table = $(table);
    const heading = $table.closest('.card').find('h3,h4').first().text().trim();
    const rows = $table.children('tbody').children('tr').toArray().map((row) => $(row).children('th,td').toArray().map((cell) => $(cell).text().replace(/\s+/g, ' ').trim()));
    console.log('TABLE', index, heading, 'rows', rows.length, 'sample', JSON.stringify(rows.slice(0, 3)));
    if (/Fuel master|Price basis|Score rubric/.test(heading)) console.log('HTML SAMPLE', heading, $table.children('tbody').children('tr').first().html()?.slice(0, 1600));
  });
  $('select').each((index, node) => {
    const $node = $(node);
    const label = $node.closest('.field').find('label').first().text().trim();
    const values = $node.find('option').map((_, option) => $(option).text().replace(/\s+/g, ' ').trim()).get();
    if (values.length) console.log('SELECT', index, $node.attr('id') || '', label, JSON.stringify(values.slice(0, 40)));
  });
  if ($('#items').length) {
    const rows = $('#items table tbody tr').toArray();
    console.log('ITEM ROWS', rows.length, rows.slice(0, 12).map((row) => ({
      cls: $(row).attr('class') || '',
      attrs: Object.keys(row.attribs).filter((name) => name.startsWith('data-')),
      cells: $(row).children('td').length,
      first: $(row).children('td').first().text().replace(/\s+/g, ' ').trim().slice(0, 120),
    })));
  }
  const gridStore = $('script#grid-store').html() ?? '';
  const seedMatch = gridStore.match(/window\.GRID_SEED\s*=\s*(\{[\s\S]*?\});/);
  if (seedMatch) {
    const seed = JSON.parse(seedMatch[1]);
    console.log('GRID SEED KEYS', Object.entries(seed).map(([key, value]) => `${key}:${Array.isArray(value) ? value.length : typeof value}`).join(', '));
  }
}
