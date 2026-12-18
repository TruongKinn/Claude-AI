// Sinh tệp XLSX nhập đơn hàng cho kiểm thử hiệu năng (SC-005: nhập 5.000 dòng dưới 5 phút).
//
// Không phụ thuộc npm: chỉ dùng node:zlib và node:fs. Tệp đầu ra là gói ZIP/OOXML tối thiểu,
// đọc được bởi OrderImportRowReader (trade-service) và Excel. Định dạng cột khớp reader:
//   A: số hợp đồng | B: ngày đơn (yyyy-mm-dd) | C: SKU | D: số lượng | E: đơn giá
// Dòng 1 là tiêu đề. Sheet đầu tiên được đọc.
//
// Cách chạy (Node 22.24 trở lên):
//   node tests/perf/generate-orders-xlsx.mjs
//   node tests/perf/generate-orders-xlsx.mjs --rows 5000 --contract HD-PERF-001 --sku SKU-PERF-001,SKU-PERF-002 \
//        --invalid 25 --out <đường dẫn .xlsx>
//
// Mặc định ghi vào thư mục tạm của hệ điều hành (os.tmpdir()/xnk-perf/orders-5000.xlsx), không ghi vào repo.
// --invalid N chèn N dòng có số lượng không hợp lệ, để kiểm tra mọi dòng lỗi đều được báo kèm lý do (SC-005).
// Số hợp đồng và SKU phải tồn tại trong dữ liệu seed của môi trường thử; script không tự tạo chúng.

import { deflateRawSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

function parseArgs(argv) {
  const opts = {
    rows: 5000,
    contract: 'HD-PERF-001',
    sku: 'SKU-PERF-001',
    invalid: 0,
    out: join(tmpdir(), 'xnk-perf', 'orders-5000.xlsx'),
  };
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i];
    const value = argv[i + 1];
    if (value === undefined) {
      throw new Error(`Thiếu giá trị cho ${key}`);
    }
    switch (key) {
      case '--rows': opts.rows = Number(value); break;
      case '--contract': opts.contract = value; break;
      case '--sku': opts.sku = value; break;
      case '--invalid': opts.invalid = Number(value); break;
      case '--out': opts.out = resolve(value); break;
      default: throw new Error(`Tham số không hỗ trợ: ${key}`);
    }
  }
  if (!Number.isInteger(opts.rows) || opts.rows < 1) throw new Error('--rows phải là số nguyên dương');
  if (!Number.isInteger(opts.invalid) || opts.invalid < 0 || opts.invalid > opts.rows) {
    throw new Error('--invalid phải từ 0 đến --rows');
  }
  opts.skus = opts.sku.split(',').map((s) => s.trim()).filter(Boolean);
  return opts;
}

function escapeXml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const colLetters = ['A', 'B', 'C', 'D', 'E'];

function textCell(ref, text) {
  return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(text)}</t></is></c>`;
}

function numberCell(ref, value) {
  return `<c r="${ref}"><v>${value}</v></c>`;
}

function buildSheetXml(values) {
  const rows = values.map((cells, index) => {
    const rowNo = index + 1;
    const xml = cells.map((cell, col) => {
      const ref = `${colLetters[col]}${rowNo}`;
      return typeof cell === 'number' ? numberCell(ref, cell) : textCell(ref, cell);
    });
    return `<row r="${rowNo}">${xml.join('')}</row>`;
  });
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + `<sheetData>${rows.join('')}</sheetData></worksheet>`;
}

// ZIP tối thiểu: mỗi tệp deflate, không mã hóa, không zip64. Đủ cho XLSX.
function buildZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  // Ngày 2026-01-01 theo định dạng DOS: (năm-1980)<<9 | tháng<<5 | ngày.
  const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;
  const dosTime = 0;

  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const raw = Buffer.from(data, 'utf8');
    const compressed = deflateRawSync(raw);
    const crc = crc32(raw);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // phiên bản cần để giải nén
    local.writeUInt16LE(0x0800, 6); // cờ: tên tệp UTF-8
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);

    localParts.push(local, nameBuf, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // phiên bản tạo
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuf);

    offset += local.length + nameBuf.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, end]);
}

function buildRows(opts) {
  const header = ['Số hợp đồng', 'Ngày đơn', 'SKU', 'Số lượng', 'Đơn giá'];
  const rows = [header];
  const invalidAt = new Set();
  for (let k = 0; k < opts.invalid; k++) {
    // Rải đều các dòng lỗi trong tệp, bỏ qua dòng tiêu đề.
    invalidAt.add(Math.floor(((k + 0.5) * opts.rows) / opts.invalid));
  }
  const base = Date.UTC(2026, 0, 1);
  for (let i = 0; i < opts.rows; i++) {
    const day = new Date(base + (i % 365) * 86400000).toISOString().slice(0, 10);
    const sku = opts.skus[i % opts.skus.length];
    const quantity = 1 + (i % 100);
    const unitPrice = 10 + (i % 90) + 0.5;
    if (invalidAt.has(i)) {
      // Số lượng không phải số: reader trả về chuỗi thô, trade-service phải báo lỗi đúng dòng.
      rows.push([opts.contract, day, sku, 'khong-hop-le', unitPrice]);
    } else {
      rows.push([opts.contract, day, sku, quantity, unitPrice]);
    }
  }
  return rows;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const rows = buildRows(opts);

  const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
    + '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
    + '</Types>';

  const rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
    + '</Relationships>';

  const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
    + 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    + '<sheets><sheet name="Orders" sheetId="1" r:id="rId1"/></sheets></workbook>';

  const workbookRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
    + '</Relationships>';

  const zip = buildZip([
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'xl/workbook.xml', data: workbook },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRels },
    { name: 'xl/worksheets/sheet1.xml', data: buildSheetXml(rows) },
  ]);

  mkdirSync(dirname(opts.out), { recursive: true });
  writeFileSync(opts.out, zip);
  console.log(`Đã ghi ${opts.rows} dòng dữ liệu (${opts.invalid} dòng lỗi có chủ đích) vào: ${opts.out}`);
  console.log(`Kích thước: ${(zip.length / 1024).toFixed(1)} KB`);
}

main();
