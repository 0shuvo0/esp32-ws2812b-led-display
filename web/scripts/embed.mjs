import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distHtml = path.resolve(__dirname, '../dist/index.html');
const outHeader = path.resolve(__dirname, '../../include/web_ui.h');

const html = fs.readFileSync(distHtml);
const gz = zlib.gzipSync(html, { level: 9 });

const lines = [];
for (let i = 0; i < gz.length; i += 16) {
  const slice = Array.from(gz.subarray(i, i + 16))
    .map((b) => '0x' + b.toString(16).padStart(2, '0'))
    .join(', ');
  lines.push('  ' + slice);
}

const header = `#pragma once
#include <Arduino.h>

// Auto-generated from web/dist/index.html (${html.length} B raw -> ${gz.length} B gzip)
const uint8_t WEB_UI_GZ[] PROGMEM = {
${lines.join(',\n')}
};
const size_t WEB_UI_GZ_LEN = sizeof(WEB_UI_GZ);
`;

if (!fs.existsSync(path.dirname(outHeader))) {
  console.log(`Skipped embedding web UI (${path.dirname(outHeader)} not found)`);
  process.exit(0);
}

fs.writeFileSync(outHeader, header);
console.log(`Embedded web UI: ${html.length} B -> ${gz.length} B gzip -> include/web_ui.h`);
