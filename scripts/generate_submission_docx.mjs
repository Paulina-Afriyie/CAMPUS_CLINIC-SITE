import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const SUB_DIR = path.join(ROOT, 'docs', 'submission');
const WORD_DIR = path.join(SUB_DIR, 'word');
fs.mkdirSync(WORD_DIR, { recursive: true });

// --- Minimal Zero-Dependency Standard PKZIP Writer ---
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const raw = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
    const nameBuf = Buffer.from(name.replace(/\\/g, '/'), 'utf8');
    const comp = zlib.deflateRawSync(raw);
    const crc = crc32(raw);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    locals.push(local, comp);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(comp.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    centrals.push(central);
    offset += local.length + comp.length;
  }

  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...locals, centralBuf, eocd]);
}

// --- OOXML Helpers ---
function xmlEsc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function cleanLinks(text) {
  return String(text).replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1');
}

function inlineRunsXml(text, { color = '1A1A1A', sizeHalfPts = 20, bold = false } = {}) {
  const cleaned = cleanLinks(text);
  const parts = cleaned.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g);
  const runs = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('`') && part.endsWith('`')) {
      const inner = part.slice(1, -1);
      runs.push(
        `<w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:color w:val="66012B"/><w:sz w:val="${sizeHalfPts - 1}"/><w:szCs w:val="${sizeHalfPts - 1}"/></w:rPr><w:t xml:space="preserve">${xmlEsc(inner)}</w:t></w:r>`,
      );
    } else if (part.startsWith('**') && part.endsWith('**')) {
      const inner = part.slice(2, -2);
      runs.push(
        `<w:r><w:rPr><w:b/><w:color w:val="${color}"/><w:sz w:val="${sizeHalfPts}"/><w:szCs w:val="${sizeHalfPts}"/></w:rPr><w:t xml:space="preserve">${xmlEsc(inner)}</w:t></w:r>`,
      );
    } else if (part.startsWith('*') && part.endsWith('*')) {
      const inner = part.slice(1, -1);
      runs.push(
        `<w:r><w:rPr><w:i/><w:color w:val="${color}"/><w:sz w:val="${sizeHalfPts}"/><w:szCs w:val="${sizeHalfPts}"/></w:rPr><w:t xml:space="preserve">${xmlEsc(inner)}</w:t></w:r>`,
      );
    } else {
      const bTag = bold ? '<w:b/>' : '';
      runs.push(
        `<w:r><w:rPr>${bTag}<w:color w:val="${color}"/><w:sz w:val="${sizeHalfPts}"/><w:szCs w:val="${sizeHalfPts}"/></w:rPr><w:t xml:space="preserve">${xmlEsc(part)}</w:t></w:r>`,
      );
    }
  }
  return runs.join('');
}

function pXml(runsXml, { before = 0, after = 80, indentLeft = 0, borderBottom = '', align = '', keepNext = false } = {}) {
  const jc = align ? `<w:jc w:val="${align}"/>` : '';
  const kn = keepNext ? '<w:keepNext/>' : '';
  const ind = indentLeft ? `<w:ind w:left="${indentLeft}"/>` : '';
  const pBdr = borderBottom
    ? `<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="${borderBottom}"/></w:pBdr>`
    : '';
  return `<w:p><w:pPr>${kn}${pBdr}<w:spacing w:before="${before}" w:after="${after}"/>${ind}${jc}</w:pPr>${runsXml}</w:p>`;
}

function bannerXml(title) {
  return `<w:tbl>
    <w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr>
    <w:tblGrid><w:gridCol w:w="9360"/></w:tblGrid>
    <w:tr><w:tc>
      <w:tcPr>
        <w:tcW w:w="9360" w:type="dxa"/>
        <w:tcBorders><w:top w:val="none"/><w:left w:val="none"/><w:right w:val="none"/><w:bottom w:val="single" w:sz="24" w:space="0" w:color="FFC712"/></w:tcBorders>
        <w:shd w:val="clear" w:color="auto" w:fill="8C003B"/>
        <w:tcMar><w:top w:w="180" w:type="dxa"/><w:left w:w="220" w:type="dxa"/><w:bottom w:w="180" w:type="dxa"/><w:right w:w="220" w:type="dxa"/></w:tcMar>
      </w:tcPr>
      <w:p><w:pPr><w:spacing w:before="0" w:after="40"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="FFC712"/><w:sz w:val="17"/><w:szCs w:val="17"/></w:rPr><w:t>YƐNCARE  •  USTED CAMPUS HEALTH PLATFORM  •  WEEK 8 SUBMISSION</w:t></w:r></w:p>
      <w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="FFFFFF"/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr><w:t>${xmlEsc(title)}</w:t></w:r></w:p>
    </w:tc></w:tr>
  </w:tbl>${pXml('', { before: 40, after: 60 })}`;
}

function calloutXml(text) {
  return `<w:tbl>
    <w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr>
    <w:tblGrid><w:gridCol w:w="9360"/></w:tblGrid>
    <w:tr><w:tc>
      <w:tcPr>
        <w:tcW w:w="9360" w:type="dxa"/>
        <w:tcBorders><w:left w:val="single" w:sz="24" w:space="0" w:color="8C003B"/><w:top w:val="none"/><w:right w:val="none"/><w:bottom w:val="none"/></w:tcBorders>
        <w:shd w:val="clear" w:color="auto" w:fill="FCEBF2"/>
        <w:tcMar><w:top w:w="120" w:type="dxa"/><w:left w:w="180" w:type="dxa"/><w:bottom w:w="120" w:type="dxa"/><w:right w:w="150" w:type="dxa"/></w:tcMar>
      </w:tcPr>
      <w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr>${inlineRunsXml(text, { color: '66012B', sizeHalfPts: 19 })}</w:p>
    </w:tc></w:tr>
  </w:tbl>${pXml('', { before: 20, after: 40 })}`;
}

function tableXml(rows) {
  if (rows.length < 2) return '';
  const parseRow = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  const headers = parseRow(rows[0]);
  const body = rows.slice(2).map(parseRow);
  const cols = headers.length;
  if (!cols) return '';
  const colW = Math.floor(9360 / cols);
  const grid = Array.from({ length: cols }, () => `<w:gridCol w:w="${colW}"/>`).join('');

  const cellXml = (text, fill, opts) => {
    const lines = String(text ?? '').split(/<br\s*\/?>/i);
    const paras = lines
      .map((part, idx) =>
        pXml(inlineRunsXml(part.trim(), opts), {
          before: 0,
          after: idx === lines.length - 1 ? 0 : 30,
        }),
      )
      .join('');
    return `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${fill}"/><w:tcMar><w:top w:w="80" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tcMar></w:tcPr>${paras}</w:tc>`;
  };

  const hdrRow = `<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>${headers.map((h) => cellXml(h, '8C003B', { color: 'FFFFFF', sizeHalfPts: 18, bold: true })).join('')}</w:tr>`;
  const bodyRows = body
    .map((r, i) => {
      const fill = i % 2 === 1 ? 'FFF9FB' : 'FFFFFF';
      const cells = Array.from({ length: cols }, (_u, j) =>
        cellXml(r[j] ?? '', fill, { color: '1A1A1A', sizeHalfPts: 17 }),
      ).join('');
      return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cells}</w:tr>`;
    })
    .join('');

  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="9360" w:type="dxa"/>
      <w:tblLayout w:type="fixed"/>
      <w:tblBorders>
        <w:top w:val="single" w:sz="6" w:space="0" w:color="D9C2CC"/>
        <w:left w:val="single" w:sz="6" w:space="0" w:color="D9C2CC"/>
        <w:bottom w:val="single" w:sz="6" w:space="0" w:color="D9C2CC"/>
        <w:right w:val="single" w:sz="6" w:space="0" w:color="D9C2CC"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="D9C2CC"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="D9C2CC"/>
      </w:tblBorders>
    </w:tblPr>
    <w:tblGrid>${grid}</w:tblGrid>
    ${hdrRow}${bodyRows}
  </w:tbl>${pXml('', { before: 30, after: 50 })}`;
}

function imageParagraphXml(rId, docPrId, widthEmu, heightEmu, alt) {
  const drawing = `<w:p><w:pPr><w:spacing w:before="120" w:after="40"/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${widthEmu}" cy="${heightEmu}"/><wp:docPr id="${docPrId}" name="Diagram${docPrId}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="Diagram${docPrId}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${widthEmu}" cy="${heightEmu}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  const caption = pXml(inlineRunsXml(`**${alt}**`, { color: '66012B', sizeHalfPts: 17 }), {
    before: 0,
    after: 140,
    align: 'center',
  });
  return drawing + caption;
}

function readPngSize(buf) {
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function buildDocxFromMarkdown(mdPath) {
  const lines = fs.readFileSync(mdPath, 'utf8').replace(/\r\n/g, '\n').split('\n');
  let title = path.basename(mdPath, '.md');
  let start = 0;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].startsWith('# ')) {
      title = lines[i].slice(2).trim();
      start = i + 1;
      break;
    }
  }

  const bodyParts = [bannerXml(title)];
  const media = [];
  let tableBuf = [];
  let inCode = false;
  let codeBuf = [];

  const flushTable = () => {
    if (tableBuf.length > 0) {
      bodyParts.push(tableXml(tableBuf));
      tableBuf = [];
    }
  };

  for (let i = start; i < lines.length; i += 1) {
    const ln = lines[i];
    const trimmed = ln.trim();

    if (trimmed.startsWith('```')) {
      flushTable();
      if (!inCode) {
        inCode = true;
        codeBuf = [];
      } else {
        bodyParts.push(
          pXml(
            `<w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="17"/></w:rPr><w:t xml:space="preserve">${xmlEsc(codeBuf.join('\n'))}</w:t></w:r>`,
            { before: 40, after: 80, indentLeft: 300 },
          ),
        );
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(ln);
      continue;
    }

    if (trimmed.startsWith('|')) {
      tableBuf.push(ln);
      continue;
    }
    flushTable();

    if (!trimmed || /^---+$/.test(trimmed)) continue;

    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      const alt = imgMatch[1];
      const rel = imgMatch[2];
      const absImg = path.resolve(SUB_DIR, rel);
      if (fs.existsSync(absImg)) {
        const imgBuf = fs.readFileSync(absImg);
        const { width, height } = readPngSize(imgBuf);
        const maxWidthEmu = 5760000; // ~6.3 in
        const maxHeightEmu = 6800000; // ~7.4 in max so portrait diagrams fit single page
        let wEmu = maxWidthEmu;
        let hEmu = Math.round((maxWidthEmu * height) / width);
        if (hEmu > maxHeightEmu) {
          hEmu = maxHeightEmu;
          wEmu = Math.round((maxHeightEmu * width) / height);
        }
        const imgIndex = media.length + 1;
        const rId = `rIdImg${imgIndex}`;
        const target = `media/image${imgIndex}.png`;
        media.push({ rId, target, data: imgBuf });
        bodyParts.push(imageParagraphXml(rId, imgIndex, wEmu, hEmu, alt));
      }
      continue;
    }

    const hMatch = trimmed.match(/^(#{2,4})\s+(.*)$/);
    if (hMatch) {
      const lvl = hMatch[1].length;
      const htxt = cleanLinks(hMatch[2]);
      if (lvl === 2) {
        bodyParts.push(
          pXml(
            `<w:r><w:rPr><w:b/><w:color w:val="8C003B"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t>${xmlEsc(htxt)}</w:t></w:r>`,
            { before: 200, after: 80, borderBottom: 'E9B8CC', keepNext: true },
          ),
        );
      } else if (lvl === 3) {
        bodyParts.push(
          pXml(
            `<w:r><w:rPr><w:b/><w:color w:val="66012B"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr><w:t>${xmlEsc(htxt)}</w:t></w:r>`,
            { before: 140, after: 60, keepNext: true },
          ),
        );
      } else {
        bodyParts.push(
          pXml(
            `<w:r><w:rPr><w:b/><w:color w:val="1A1A1A"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t>${xmlEsc(htxt)}</w:t></w:r>`,
            { before: 100, after: 40, keepNext: true },
          ),
        );
      }
      continue;
    }

    if (trimmed.startsWith('> ')) {
      bodyParts.push(calloutXml(trimmed.slice(2)));
      continue;
    }

    const ulMatch = trimmed.match(/^[-*]\s+(.*)$/);
    if (ulMatch) {
      bodyParts.push(
        pXml(inlineRunsXml(`•  ${ulMatch[1]}`, { color: '1A1A1A', sizeHalfPts: 20 }), {
          before: 0,
          after: 50,
          indentLeft: 320,
        }),
      );
      continue;
    }

    const olMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
    if (olMatch) {
      bodyParts.push(
        pXml(inlineRunsXml(`${olMatch[1]} ${olMatch[2]}`, { color: '1A1A1A', sizeHalfPts: 20 }), {
          before: 0,
          after: 50,
          indentLeft: 320,
        }),
      );
      continue;
    }

    bodyParts.push(pXml(inlineRunsXml(trimmed, { color: '1A1A1A', sizeHalfPts: 20 }), { before: 0, after: 80 }));
  }
  flushTable();

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:body>
    ${bodyParts.join('\n')}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1080" w:right="1260" w:bottom="1080" w:left="1260" w:header="720" w:footer="720" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsItems = media
    .map(
      (m) =>
        `<Relationship Id="${m.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${m.target}"/>`,
    )
    .join('\n');
  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${docRelsItems}
</Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const entries = [
    { name: '[Content_Types].xml', data: contentTypesXml },
    { name: '_rels/.rels', data: relsXml },
    { name: 'word/_rels/document.xml.rels', data: docRelsXml },
    { name: 'word/document.xml', data: documentXml },
    ...media.map((m) => ({ name: `word/${m.target}`, data: m.data })),
  ];

  const outName = `${path.basename(mdPath, '.md')}.docx`;
  const outPath = path.join(WORD_DIR, outName);
  fs.writeFileSync(outPath, buildZip(entries));
  console.log(`[DOCX] Generated ${path.relative(ROOT, outPath)} (${media.length} embedded images)`);
}

const mdFiles = fs.readdirSync(SUB_DIR).filter((f) => f.endsWith('.md')).sort();
for (const file of mdFiles) {
  buildDocxFromMarkdown(path.join(SUB_DIR, file));
}

