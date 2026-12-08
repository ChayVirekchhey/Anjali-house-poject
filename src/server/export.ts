function sanitizeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  return `"${str.replace(/"/g, '""')}"`;
}

export function buildUtf8Csv(headers: string[], rows: Array<Array<string | number | null | undefined>>): Buffer {
  const lines = [headers.map(sanitizeCsvCell).join(','), ...rows.map((r) => r.map(sanitizeCsvCell).join(','))];
  // UTF-8 BOM ensures Excel opens Khmer Unicode cleanly
  return Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf8');
}

function escapePdfText(input: string): string {
  // PDF Type1 Helvetica supports WinAnsi ASCII; transliterate/strip non-ASCII safely for valid PDF stream syntax
  const ascii = input
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function padColumn(text: string, width: number): string {
  const clean = text.replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
  if (clean.length > width) return clean.slice(0, Math.max(1, width - 1)) + '.';
  return clean.padEnd(width, ' ');
}

export function buildPdfReport(
  title: string,
  subtitle: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): Buffer {
  const colWidths = headers.map((_, idx) => (idx === 0 ? 10 : idx === 1 ? 24 : idx === 2 ? 20 : 14));
  const formatRow = (cols: Array<string | number | null | undefined>) =>
    cols.map((c, idx) => padColumn(String(c ?? '-'), colWidths[idx] ?? 14)).join('  ');

  const linesPerPage = 42;
  const formattedRows = rows.map(formatRow);
  const pageChunks: string[][] = [];
  for (let i = 0; i < Math.max(1, formattedRows.length); i += linesPerPage) {
    pageChunks.push(formattedRows.slice(i, i + linesPerPage));
  }

  const objects: string[] = [];
  const addObj = (body: string): number => {
    objects.push(body);
    return objects.length;
  };

  // Obj 1: Catalog, Obj 2: Pages placeholder
  const catalogId = addObj('');
  const pagesId = addObj('');
  const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontMonoId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  const pageIds: number[] = [];
  const headerLine = formatRow(headers);
  const divider = '-'.repeat(Math.min(92, headerLine.length));

  pageChunks.forEach((chunk, pageIndex) => {
    const cmds: string[] = [];
    cmds.push('BT');
    cmds.push(`/F3 15 Tf 48 752 Td (${escapePdfText('Anjali House — ' + title)}) Tj`);
    cmds.push(`/F1 9 Tf 0 -16 Td (${escapePdfText(subtitle + ' | Page ' + (pageIndex + 1) + '/' + pageChunks.length)}) Tj`);
    cmds.push(`/F2 9 Tf 0 -24 Td (${escapePdfText(headerLine)}) Tj`);
    cmds.push(`0 -12 Td (${escapePdfText(divider)}) Tj`);

    for (const rowLine of chunk) {
      cmds.push(`0 -14 Td (${escapePdfText(rowLine)}) Tj`);
    }
    if (chunk.length === 0) {
      cmds.push('0 -18 Td (No records available.) Tj');
    }
    cmds.push('ET');

    const streamContent = cmds.join('\n');
    const contentId = addObj(`<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontMonoId} 0 R /F3 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  });

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}
