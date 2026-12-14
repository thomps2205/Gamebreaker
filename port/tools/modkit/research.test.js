'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {parseObj,objText,dxt3}=require('./geometry');
const {appendRecord}=require('./capacity-check');
const {copyMaterial}=require('./appearance');
const {inspectElf}=require('./elf');
test('OBJ polygon and UV references survive a round trip',()=>{
  const mesh=parseObj('v 0 0 0\nv 1 0 0\nv 0 1 0\nvt 0 0\nvt 1 0\nvt 0 1\nf -3/1 -2/2 -1/3');
  assert.deepEqual(parseObj(objText(mesh)),mesh);
  assert.throws(()=>parseObj('v 1 1 1\nf 0 1 2'));
  assert.throws(()=>parseObj('v NaN 0 1'));
});
test('DXT3 block colors and independent alpha nibbles',()=>{
  const b=Buffer.alloc(16,0);b[0]=0xf1;b.writeUInt16LE(0xf800,8);
  const pixels=dxt3(b,4,4);
  assert.deepEqual([...pixels.slice(0,8)],[255,0,0,17,255,0,0,255]);
  assert.throws(()=>dxt3(b,8,4));
});
test('candidate capacity change preserves all existing records and string bytes',()=>{
  const b=Buffer.alloc(40);b.writeUInt32LE(2,4);
  for(const k of [8,12,16])b.writeUInt32LE(32,k);
  b.writeUInt16LE(5,24);b.writeUInt16LE(8,28);b.fill(72,32);
  const more=appendRecord(b,24,4,0);
  assert.equal(more.readUInt32LE(4),3);assert.equal(more.readUInt32LE(8),36);
  assert.deepEqual(more.subarray(24,32),b.subarray(24,32));
  assert.deepEqual(more.subarray(36),b.subarray(32));
  assert.equal(more.readUInt16LE(32),9);
});
test('material copy changes only compatible image payload',()=>{
  const image=Buffer.alloc(72);image.write('SHPX');image.writeUInt32LE(1,8);
  image.write('shoe',16);image.writeUInt32LE(24,20);image[24]=97;
  const donor=Buffer.from(image);donor.fill(7,40);
  assert.deepEqual(copyMaterial(image,donor,'shoe'),donor);
  assert.equal(image[40],0);
  donor[28]=4;assert.throws(()=>copyMaterial(image,donor,'shoe'));
});
test('truncated and unsupported ELF fail before preview',()=>{
  assert.throws(()=>inspectElf(Buffer.alloc(10)));
  assert.throws(()=>inspectElf(Buffer.alloc(100)));
});
