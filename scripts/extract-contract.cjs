// Extract the signed scope PDF into a local, searchable text document.
const fs = require('node:fs');
const path = require('node:path');
const { PDFParse } = require('pdf-parse');

async function main() {
  const root = path.resolve(__dirname, '..');
  const filename = fs.readdirSync(path.join(root, 'references')).find((name) => name.toLowerCase().endsWith('.pdf'));
  if (!filename) throw new Error('No contract PDF found under references/.');
  const bytes = fs.readFileSync(path.join(root, 'references', filename));
  const parser = new PDFParse({ data: bytes });
  try {
    const result = await parser.getText();
    const body = result.text.replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    const output = [
      '# Signed contract scope extraction',
      '',
      `Source: \`references/${filename}\``,
      `Pages: ${result.total}`,
      '',
      '> Text extraction is for search and clause comparison. It does not verify visual layout, signatures, or page-level table formatting.',
      '',
      body,
      '',
    ].join('\n');
    fs.writeFileSync(path.join(root, 'docs', 'CONTRACT_SCOPE_EXTRACTED.md'), output, 'utf8');
    console.log(`Extracted ${result.total} pages to docs/CONTRACT_SCOPE_EXTRACTED.md (${body.length} characters).`);
  } finally {
    await parser.destroy();
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
