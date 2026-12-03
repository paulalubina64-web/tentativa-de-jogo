/* Athena · exportações REAIS, sem bibliotecas externas:
 * CSV, TSV, JSON, XLSX (Office Open XML), DOCX (Office Open XML) e PDF (texto, fontes padrão).
 * Os geradores devolvem Uint8Array (bytes do arquivo) ou string.
 */
var Athena = (typeof Athena !== 'undefined' && Athena) || {};
Athena.exporters = (function () {
  'use strict';

  const enc = (s) => new TextEncoder().encode(s);

  /* ---------- CSV / TSV ---------- */
  function toDelimited(rows, delim) {
    delim = delim || ',';
    return rows.map((r) => r.map((c) => {
      const s = c == null ? '' : String(c);
      if (delim === '\t') return s.replace(/[\t\r\n]+/g, ' ');
      return /[",;\r\n]/.test(s) || s.includes(delim) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(delim)).join('\r\n') + '\r\n';
  }
  const csv = (rows) => '﻿' + toDelimited(rows, ';'); // ; + BOM: abre direto no Excel em pt-BR
  const tsv = (rows) => toDelimited(rows, '\t');

  /* ---------- ZIP (armazenado, sem compressão) ---------- */
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function zip(files) {
    // files: [{ name, data: string|Uint8Array }]
    const chunks = [];
    const central = [];
    let offset = 0;
    files.forEach((f) => {
      const name = enc(f.name);
      const data = typeof f.data === 'string' ? enc(f.data) : f.data;
      const crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true);
      h.setUint16(4, 20, true);
      h.setUint16(6, 0x0800, true); // nomes em UTF-8
      h.setUint16(8, 0, true);
      h.setUint16(10, 0, true);
      h.setUint16(12, 0x21, true);
      h.setUint32(14, crc, true);
      h.setUint32(18, data.length, true);
      h.setUint32(22, data.length, true);
      h.setUint16(26, name.length, true);
      h.setUint16(28, 0, true);
      chunks.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true);
      c.setUint16(4, 20, true);
      c.setUint16(6, 20, true);
      c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true);
      c.setUint16(12, 0, true);
      c.setUint16(14, 0x21, true);
      c.setUint32(16, crc, true);
      c.setUint32(20, data.length, true);
      c.setUint32(24, data.length, true);
      c.setUint16(28, name.length, true);
      c.setUint16(30, 0, true);
      c.setUint16(32, 0, true);
      c.setUint16(34, 0, true);
      c.setUint16(36, 0, true);
      c.setUint32(38, 0, true);
      c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + data.length;
    });
    const cdSize = central.reduce((s, x) => s + x.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true);
    e.setUint16(8, files.length, true);
    e.setUint16(10, files.length, true);
    e.setUint32(12, cdSize, true);
    e.setUint32(16, offset, true);
    const all = chunks.concat(central, [new Uint8Array(e.buffer)]);
    const out = new Uint8Array(all.reduce((s, x) => s + x.length, 0));
    let p = 0;
    all.forEach((x) => {
      out.set(x, p);
      p += x.length;
    });
    return out;
  }

  const xmlEsc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

  /* ---------- XLSX ---------- */
  function colName(i) {
    let s = '';
    i += 1;
    while (i > 0) {
      const m = (i - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      i = Math.floor((i - 1) / 26);
    }
    return s;
  }
  function xlsx(sheets) {
    // sheets: [{ name, rows: [[...]] }] — 1ª linha em negrito
    const safe = sheets.map((s, i) => ({ name: String(s.name || `Planilha${i + 1}`).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31), rows: s.rows }));
    const files = [];
    files.push({ name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${safe.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` });
    files.push({ name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' });
    files.push({ name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${safe.map((s, i) => `<sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` });
    files.push({ name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${safe.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${safe.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` });
    files.push({ name: 'xl/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>' });
    safe.forEach((s, si) => {
      const rows = s.rows.map((r, ri) => `<row r="${ri + 1}">${r.map((c, ci) => {
        const ref = colName(ci) + (ri + 1);
        const st = ri === 0 ? ' s="1"' : '';
        if (typeof c === 'number' && isFinite(c)) return `<c r="${ref}"${st}><v>${c}</v></c>`;
        if (c == null || c === '') return '';
        return `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${xmlEsc(c)}</t></is></c>`;
      }).join('')}</row>`).join('');
      files.push({ name: `xl/worksheets/sheet${si + 1}.xml`, data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>` });
    });
    return zip(files);
  }

  /* ---------- DOCX ---------- */
  function docx(blocks, title) {
    // blocks: [{type:'h1'|'h2'|'p'|'li'|'table', text, rows}]
    const run = (t, o) => `<w:r>${o ? `<w:rPr>${o.b ? '<w:b/>' : ''}${o.i ? '<w:i/>' : ''}${o.sz ? `<w:sz w:val="${o.sz}"/>` : ''}${o.color ? `<w:color w:val="${o.color}"/>` : ''}</w:rPr>` : ''}<w:t xml:space="preserve">${xmlEsc(t)}</w:t></w:r>`;
    const para = (t, o, ppr) => `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ''}${run(t, o)}</w:p>`;
    const body = blocks.map((b) => {
      if (b.type === 'h1') return para(b.text, { b: true, sz: 36, color: '5B4B8A' }, '<w:spacing w:before="240" w:after="120"/>');
      if (b.type === 'h2') return para(b.text, { b: true, sz: 28, color: '6B5E4A' }, '<w:spacing w:before="200" w:after="80"/>');
      if (b.type === 'li') return para('• ' + b.text, null, '<w:ind w:left="360"/>');
      if (b.type === 'table') {
        const border = '<w:tblBorders><w:top w:val="single" w:sz="4" w:color="BBBBBB"/><w:left w:val="single" w:sz="4" w:color="BBBBBB"/><w:bottom w:val="single" w:sz="4" w:color="BBBBBB"/><w:right w:val="single" w:sz="4" w:color="BBBBBB"/><w:insideH w:val="single" w:sz="4" w:color="BBBBBB"/><w:insideV w:val="single" w:sz="4" w:color="BBBBBB"/></w:tblBorders>';
        return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/>${border}</w:tblPr>${b.rows.map((r, ri) => `<w:tr>${r.map((c) => `<w:tc><w:p>${run(c == null ? '' : String(c), ri === 0 ? { b: true } : null)}</w:p></w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>${para('')}`;
      }
      return para(b.text || '');
    }).join('');
    const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${title ? para(title, { b: true, sz: 44, color: '5B4B8A' }) : ''}${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
    return zip([
      { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
      { name: 'word/document.xml', data: doc }
    ]);
  }

  /* ---------- PDF (texto; Helvetica, WinAnsi) ---------- */
  function latin1(s) {
    const map = { '–': 0x96, '—': 0x97, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '…': 0x85, '€': 0x80, '›': 0x9b };
    const out = [];
    for (const ch of String(s)) {
      const c = ch.codePointAt(0);
      if (map[ch]) out.push(map[ch]);
      else if (c < 256) out.push(c);
      else out.push(63); // '?': emojis e símbolos fora do WinAnsi
    }
    return out;
  }
  function pdfStr(bytes) {
    let s = '';
    bytes.forEach((b) => {
      if (b === 40 || b === 41 || b === 92) s += '\\' + String.fromCharCode(b);
      else if (b < 32 || b > 126) s += '\\' + b.toString(8).padStart(3, '0');
      else s += String.fromCharCode(b);
    });
    return s;
  }
  function pdf(blocks, title) {
    const W = 595;
    const H = 842;
    const margin = 50;
    const pages = [];
    let ops = [];
    let y = H - margin;
    const newPage = () => {
      if (ops.length) pages.push(ops.join('\n'));
      ops = [];
      y = H - margin;
    };
    const wrap = (text, size) => {
      const maxChars = Math.floor((W - 2 * margin) / (size * 0.5));
      const words = String(text).split(/\s+/);
      const lines = [];
      let cur = '';
      words.forEach((w) => {
        if ((cur + ' ' + w).trim().length > maxChars) {
          if (cur) lines.push(cur);
          cur = w;
        } else cur = (cur + ' ' + w).trim();
      });
      if (cur) lines.push(cur);
      return lines.length ? lines : [''];
    };
    const line = (text, size, bold, indent) => {
      wrap(text, size).forEach((l) => {
        if (y < margin + size) newPage();
        ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${margin + (indent || 0)} ${y} Td (${pdfStr(latin1(l))}) Tj ET`);
        y -= size * 1.35;
      });
    };
    if (title) {
      line(title, 18, true);
      y -= 6;
    }
    blocks.forEach((b) => {
      if (b.type === 'h1') { y -= 6; line(b.text, 15, true); }
      else if (b.type === 'h2') { y -= 4; line(b.text, 12.5, true); }
      else if (b.type === 'li') line('• ' + b.text, 10.5, false, 10);
      else if (b.type === 'table') {
        b.rows.forEach((r, i) => line(r.map((c) => (c == null ? '' : String(c))).join('  |  '), 9.5, i === 0));
        y -= 4;
      } else line(b.text || ' ', 10.5, false);
    });
    newPage();
    const objs = [];
    objs.push('<< /Type /Catalog /Pages 2 0 R >>');
    objs.push(null); // páginas: preenchido depois
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const kids = [];
    pages.forEach((content) => {
      const bytes = content;
      objs.push(`<< /Length ${bytes.length} >>\nstream\n${bytes}\nendstream`);
      const contentId = objs.length;
      objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`);
      kids.push(objs.length);
    });
    objs[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
    let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
    const offsets = [];
    objs.forEach((o, i) => {
      offsets.push(out.length);
      out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`;
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    // o conteúdo já é ASCII (texto escapado em octal); converte byte a byte
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
    return bytes;
  }

  return { toDelimited, csv, tsv, crc32, zip, xlsx, docx, pdf, latin1 };
})();
