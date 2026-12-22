/**
 * Zero-dependency RFC-4180 CSV & native OOXML (.xlsx) reader/writer
 * with spreadsheet formula-injection protection.
 */

const FORMULA_LEADING_CHAR = /^[=+\-@\t\r]/;

export function sanitizeSpreadsheetCell(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (!str) return "";
  if (FORMULA_LEADING_CHAR.test(str) || /^[\s\u0000-\u001f]+[=+\-@]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function unsanitizeImportedCell(value: string): string {
  if (value.startsWith("'") && FORMULA_LEADING_CHAR.test(value.slice(1))) {
    return value.slice(1);
  }
  return value;
}

function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function generateCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const headerLine = headers.map((h) => escapeCsvField(sanitizeSpreadsheetCell(h))).join(",");
  const dataLines = rows.map((row) =>
    headers
      .map((_, idx) => escapeCsvField(sanitizeSpreadsheetCell(row[idx] ?? "")))
      .join(",")
  );
  return `\uFEFF${[headerLine, ...dataLines].join("\r\n")}\r\n`;
}

export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(unsanitizeImportedCell(field.trim()));
      field = "";
    } else if (ch === "\r") {
      if (clean[i + 1] === "\n") i++;
      row.push(unsanitizeImportedCell(field.trim()));
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(unsanitizeImportedCell(field.trim()));
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field !== "" || row.length > 0) {
    row.push(unsanitizeImportedCell(field.trim()));
    if (row.some((c) => c !== "")) rows.push(row);
  }

  return rows;
}

// ---------------------------------------------------------------------------
// Minimal Native OOXML (.xlsx) Writer & Reader (ZIP Store + Deflate-Raw)
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function escapeXml(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function colIndexToLetter(index: number): string {
  let n = index + 1;
  let result = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function colLetterToIndex(letters: string): number {
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return col - 1;
}

function buildZipArchive(files: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const crc = crc32(file.data);
    const size = file.data.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // Store
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, file.data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + size;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLength = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLength);
  let pos = 0;
  for (const part of localParts) {
    out.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    out.set(part, pos);
    pos += part.length;
  }
  out.set(eocd, pos);
  return out;
}

export function generateXlsxBlob(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
  sheetName = "Products"
): Blob {
  const encoder = new TextEncoder();
  const allRows: Array<Array<string | number | null | undefined>> = [headers, ...rows];

  const sheetRowsXml = allRows
    .map((row, rIdx) => {
      const rNum = rIdx + 1;
      const cellsXml = headers
        .map((_, cIdx) => {
          const ref = `${colIndexToLetter(cIdx)}${rNum}`;
          const rawVal = row[cIdx];
          if (rIdx > 0 && typeof rawVal === "number" && Number.isFinite(rawVal)) {
            return `<c r="${ref}"><v>${rawVal}</v></c>`;
          }
          const safeText = sanitizeSpreadsheetCell(rawVal ?? "");
          return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(safeText)}</t></is></c>`;
        })
        .join("");
      return `<row r="${rNum}">${cellsXml}</row>`;
    })
    .join("");

  const safeSheetName = escapeXml(sheetName.slice(0, 31) || "Products");

  const files = [
    {
      name: "[Content_Types].xml",
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
          `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
          `<Default Extension="xml" ContentType="application/xml"/>` +
          `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
          `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
          `</Types>`
      ),
    },
    {
      name: "_rels/.rels",
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
          `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
          `</Relationships>`
      ),
    },
    {
      name: "xl/workbook.xml",
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
          `<sheets><sheet name="${safeSheetName}" sheetId="1" r:id="rId1"/></sheets>` +
          `</workbook>`
      ),
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
          `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
          `</Relationships>`
      ),
    },
    {
      name: "xl/worksheets/sheet1.xml",
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
          `<sheetData>${sheetRowsXml}</sheetData>` +
          `</worksheet>`
      ),
    },
  ];

  const zipBytes = buildZipArchive(files);
  const copy = new Uint8Array(zipBytes.length);
  copy.set(zipBytes);
  return new Blob([copy.buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

function createParseAbortError(): Error {
  const err = new Error("Spreadsheet parsing was cancelled.");
  err.name = "AbortError";
  return err;
}

async function decompressDeflateRaw(
  compressed: Uint8Array,
  signal?: AbortSignal
): Promise<Uint8Array> {
  if (signal?.aborted) throw createParseAbortError();
  if (typeof DecompressionStream === "undefined") {
    throw new Error("This browser does not support compressed XLSX decompression. Please upload a CSV file.");
  }

  const copy = new Uint8Array(compressed.length);
  copy.set(compressed);
  const ds = new DecompressionStream("deflate-raw");
  const reader = ds.readable.getReader();
  const writer = ds.writable.getWriter();

  const onAbort = () => {
    void reader.cancel(createParseAbortError()).catch(() => {});
    void writer.abort(createParseAbortError()).catch(() => {});
  };
  if (signal) {
    signal.addEventListener("abort", onAbort, { once: true });
  }

  try {
    // Drain readable concurrently with write so large XML entries never deadlock on stream backpressure.
    const readAllPromise = (async () => {
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        if (signal?.aborted) throw createParseAbortError();
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          total += value.length;
        }
      }
      const out = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.length;
      }
      return out;
    })();

    const writePromise = (async () => {
      await writer.write(copy);
      await writer.close();
    })();

    const [out] = await Promise.all([readAllPromise, writePromise]);
    return out;
  } finally {
    if (signal) {
      signal.removeEventListener("abort", onAbort);
    }
  }
}

interface ZipDirectoryEntry {
  fileName: string;
  normalizedName: string;
  method: number;
  compSize: number;
  localOffset: number;
}

function indexZipDirectory(buffer: ArrayBuffer): Map<string, ZipDirectoryEntry> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const decoder = new TextDecoder("utf-8");

  // Locate End of Central Directory (PK\x05\x06)
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65558);
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("Invalid XLSX file: ZIP directory not found.");
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const index = new Map<string, ZipDirectoryEntry>();
  let pos = cdOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (pos + 46 > bytes.length || view.getUint32(pos, true) !== 0x02014b50) {
      break;
    }
    const method = view.getUint16(pos + 10, true);
    const compSize = view.getUint32(pos + 20, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);
    const rawName = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    const fileName = rawName.replace(/^\/+/, "");
    pos += 46 + nameLen + extraLen + commentLen;

    if (compSize === 0xffffffff || localOffset === 0xffffffff) {
      throw new Error("ZIP64 XLSX files are not supported. Please export as standard XLSX or CSV.");
    }

    index.set(fileName.toLowerCase(), {
      fileName,
      normalizedName: fileName.toLowerCase(),
      method,
      compSize,
      localOffset,
    });
  }

  return index;
}

async function readZipEntryText(
  buffer: ArrayBuffer,
  entry: ZipDirectoryEntry | undefined,
  signal?: AbortSignal
): Promise<string | undefined> {
  if (!entry) return undefined;
  if (signal?.aborted) throw createParseAbortError();

  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const { localOffset, compSize, method } = entry;
  if (localOffset + 30 > bytes.length) return undefined;

  const lNameLen = view.getUint16(localOffset + 26, true);
  const lExtraLen = view.getUint16(localOffset + 28, true);
  const dataStart = localOffset + 30 + lNameLen + lExtraLen;
  if (dataStart + compSize > bytes.length) {
    throw new Error(`Corrupted XLSX entry: ${entry.fileName}`);
  }

  const slice = bytes.subarray(dataStart, dataStart + compSize);
  const rawData =
    method === 0
      ? slice
      : method === 8
        ? await decompressDeflateRaw(slice, signal)
        : null;

  if (!rawData) return undefined;
  return new TextDecoder("utf-8").decode(rawData);
}

function resolveWorkbookTargetPath(rawTarget: string): string {
  const clean = rawTarget.replace(/^\/+/, "");
  if (clean.startsWith("../")) {
    return clean.replace(/^(\.\.\/)+/, "");
  }
  return clean.startsWith("xl/") ? clean : `xl/${clean}`;
}

export async function parseXlsxBuffer(
  buffer: ArrayBuffer,
  options?: { signal?: AbortSignal }
): Promise<string[][]> {
  const signal = options?.signal;
  if (signal?.aborted) throw createParseAbortError();

  const dir = indexZipDirectory(buffer);

  // Extract only workbook metadata & shared strings first (skips themes, styles, drawings, extra sheets)
  const [workbookXml, workbookRelsXml, sharedStringsXml] = await Promise.all([
    readZipEntryText(buffer, dir.get("xl/workbook.xml"), signal),
    readZipEntryText(buffer, dir.get("xl/_rels/workbook.xml.rels"), signal),
    readZipEntryText(buffer, dir.get("xl/sharedstrings.xml"), signal),
  ]);

  let sheetKey = "xl/worksheets/sheet1.xml";
  if (workbookXml && workbookRelsXml && typeof DOMParser !== "undefined") {
    const parser = new DOMParser();
    const wbDoc = parser.parseFromString(workbookXml, "application/xml");
    const relDoc = parser.parseFromString(workbookRelsXml, "application/xml");
    const firstSheet =
      wbDoc.getElementsByTagNameNS("*", "sheet")[0] ??
      wbDoc.getElementsByTagName("sheet")[0];
    const rId =
      firstSheet?.getAttribute("r:id") ??
      firstSheet?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") ??
      firstSheet?.getAttribute("id");
    if (rId) {
      const relNodes = Array.from(relDoc.getElementsByTagName("Relationship"));
      const match = relNodes.find((r) => r.getAttribute("Id") === rId);
      const target = match?.getAttribute("Target");
      if (target) {
        const resolved = resolveWorkbookTargetPath(target).toLowerCase();
        if (dir.has(resolved)) {
          sheetKey = resolved;
        }
      }
    }
  }

  if (!dir.has(sheetKey)) {
    const firstWorksheetEntry = Array.from(dir.keys()).find(
      (k) => k.startsWith("xl/worksheets/") && k.endsWith(".xml")
    );
    if (firstWorksheetEntry) {
      sheetKey = firstWorksheetEntry;
    }
  }

  const sheetXml = await readZipEntryText(buffer, dir.get(sheetKey), signal);
  if (!sheetXml || typeof DOMParser === "undefined") {
    throw new Error("Could not read worksheet data from XLSX file.");
  }

  const sharedStrings: string[] = [];
  if (sharedStringsXml) {
    const ssDoc = new DOMParser().parseFromString(sharedStringsXml, "application/xml");
    const siNodes = ssDoc.getElementsByTagNameNS("*", "si");
    for (let i = 0; i < siNodes.length; i++) {
      const tNodes = siNodes[i].getElementsByTagNameNS("*", "t");
      if (tNodes.length === 1) {
        sharedStrings.push(tNodes[0].textContent ?? "");
      } else {
        let joined = "";
        for (let j = 0; j < tNodes.length; j++) {
          joined += tNodes[j].textContent ?? "";
        }
        sharedStrings.push(joined);
      }
    }
  }

  if (signal?.aborted) throw createParseAbortError();

  const sheetDoc = new DOMParser().parseFromString(sheetXml, "application/xml");
  const parseErr = sheetDoc.getElementsByTagName("parsererror")[0];
  if (parseErr) {
    throw new Error("Could not parse worksheet XML from XLSX file.");
  }

  const rowNodes = sheetDoc.getElementsByTagNameNS("*", "row");
  const result: string[][] = [];

  for (let r = 0; r < rowNodes.length; r++) {
    const rowNode = rowNodes[r];
    const cellNodes = rowNode.getElementsByTagNameNS("*", "c");
    const rowValues: string[] = [];
    let hasNonEmpty = false;

    for (let i = 0; i < cellNodes.length; i++) {
      const cell = cellNodes[i];
      const cellType = cell.getAttribute("t") ?? "";
      let val = "";

      if (cellType === "s") {
        const vNode = cell.getElementsByTagNameNS("*", "v")[0];
        const idx = Number(vNode?.textContent ?? "-1");
        val = idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : "";
      } else if (cellType === "inlineStr") {
        const tNodes = cell.getElementsByTagNameNS("*", "t");
        if (tNodes.length === 1) {
          val = tNodes[0].textContent ?? "";
        } else {
          for (let j = 0; j < tNodes.length; j++) {
            val += tNodes[j].textContent ?? "";
          }
        }
      } else {
        const vNode = cell.getElementsByTagNameNS("*", "v")[0];
        val = vNode?.textContent ?? "";
      }

      const cleaned = unsanitizeImportedCell(val.trim());
      if (!cleaned) continue;

      const ref = cell.getAttribute("r") ?? "";
      const colMatch = ref.match(/^([A-Z]+)/i);
      const colIdx = colMatch ? colLetterToIndex(colMatch[1].toUpperCase()) : i;
      while (rowValues.length < colIdx) rowValues.push("");
      rowValues[colIdx] = cleaned;
      hasNonEmpty = true;
    }

    if (hasNonEmpty) {
      result.push(rowValues);
    }
  }

  return result;
}
