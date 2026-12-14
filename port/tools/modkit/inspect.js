'use strict';
// Read-only parsers shared by the offline UI and Node tests.
function readRoster(bytes) {
  if (bytes.length < 52) throw Error('Truncated ADF header.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = p => view.getUint16(p, true);
  const u32 = p => view.getUint32(p, true);
  const count = u32(4), pool = u32(8);
  if (u32(0) !== 101 || !count || count > 65535 || pool !== 52 + count * 202 ||
      pool !== u32(12) || pool !== u32(16) || pool >= bytes.length || bytes.length - pool > 65536)
    throw Error('Unsupported player table. Choose a compatible xdbplyr.adf file.');
  const strings = new Map();
  const decoder = new TextDecoder('windows-1252');
  for (let p = pool; p < bytes.length;) {
    const end = bytes.indexOf(0, p);
    if (end < 0) throw Error('Unterminated name in the string block.');
    strings.set(p - pool, decoder.decode(bytes.subarray(p, end)));
    p = end + 1;
  }
  const rows = Array.from({length: count}, (_, slot) => {
    const offset = 52 + 202 * slot;
    const refs = [2, 4, 58].map(k => u16(offset + k));
    if (refs.some(r => !strings.has(r))) throw Error('Invalid string reference at slot ' + slot);
    const fields = Array.from({length: 101}, (_, i) => u16(offset + i * 2));
    return {slot, offset, refs, names: refs.map(r => strings.get(r)), fields};
  });
  return {pool, rows, stringCount: strings.size};
}

function readIndex(text) {
  const lines = text.replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/);
  if (lines.shift() !== 'fingerprint\tsize\tformat\tlevels\tfirst drawn (s)\tframe\tscene')
    throw Error('Choose a Gamebreaker texture_dump folder containing index.txt.');
  const entries = new Map();
  let rejected = 0;
  for (const line of lines) {
    const cols = line.split('\t');
    const [id, size, format, levels, seconds, frame, scene] = cols;
    if (cols.length !== 7 || !/^[a-f0-9]{16}$/i.test(id) || !/^[1-9]\d*x[1-9]\d*$/.test(size) ||
        !format || !/^\d+$/.test(levels) || !/^\d+(\.\d+)?$/.test(seconds) ||
        !/^\d+$/.test(frame) || !['2D','3D'].includes(scene)) {
      rejected++;
      continue;
    }
    entries.set(id.toLowerCase(), {id: id.toLowerCase(), size, format, levels, seconds, frame, scene});
  }
  return {rows: [...entries.values()], rejected};
}

function matches(row, query, scene, format) {
  const values = row.names ? [row.slot, ...row.names, row.team || ''] : [row.id, row.size, row.format, row.scene];
  return (!scene || row.scene === scene) && (!format || row.format === format) &&
    query.trim().toLowerCase().split(/\s+/).every(term => values.join(' ').toLowerCase().includes(term));
}

if (typeof module !== 'undefined') module.exports = {readRoster, readIndex, matches};
