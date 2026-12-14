'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readRoster,readIndex,matches} = require('./inspect.js');

function fixture() {
  const data = Buffer.alloc(254 + 6);
  [101,1,254,254,254].forEach((n,i) => data.writeUInt32LE(n,4*i));
  data.writeUInt16LE(2,56);
  data.writeUInt16LE(4,110);
  data.write('A\0B\0C\0',254);
  return data;
}
test('player fields, offsets and case-insensitive search', () => {
  const input = fixture(), before = Buffer.from(input);
  const {rows, pool} = readRoster(input);
  assert.equal(pool,254);
  assert.deepEqual(rows[0].names,['A','B','C']);
  assert.equal(rows[0].fields.length,101);
  assert.equal(matches(rows[0],'b a'),true);
  assert.equal(matches(rows[0],'D'),false);
  assert.deepEqual(input,before);
});
test('reject truncation, wrong layout, bad offsets and unterminated strings', () => {
  assert.throws(() => readRoster(Buffer.alloc(12)));
  for (const [p,v] of [[0,100],[4,0],[8,1],[54,1],[56,25],[259,65]]) {
    const b = fixture();
    b[p] = v;
    assert.throws(() => readRoster(b));
  }
});
test('dump index accepts CRLF and BOM, keeps latest duplicate and rejects malformed rows', () => {
  const head = '\uFEFFfingerprint\tsize\tformat\tlevels\tfirst drawn (s)\tframe\tscene';
  const line = '0123456789abcdef\t64x32\tDXT1\t3\t0.1\t6\t2D';
  const data = readIndex([head,line,line.replace('2D','3D'),'bad',line.replace('0123','../.')].join('\r\n'));
  assert.equal(data.rows.length,1);
  assert.equal(data.rejected,2);
  assert.ok(matches(data.rows[0],'ABC 64','3D','DXT1'));
  assert.ok(!matches(data.rows[0],'','2D',''));
  assert.throws(() => readIndex('invalid'));
});
