'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Same little-endian pixel hash as hash_bytes and gb_tex_fingerprint, for
// block-aligned DXT3 level zero only. No palette and no partial 8-byte block.
function fingerprint(data, w, h) {
  if (w % 4 || h % 4 || !w || !h || data.length !== w*h) throw Error('Invalid DXT3 dimensions');
  let x = 0x9e3779b97f4a7c15n ^ BigInt(data.length);
  for (let i=0; i<data.length; i+=8) {
    x = BigInt.asUintN(64, (x ^ data.readBigUInt64LE(i)) * 0xff51afd7ed558ccdn);
    x ^= x >> 29n;
  }
  x ^= (14n << 56n) | (BigInt(w) << 28n) | BigInt(h);
  x = BigInt.asUintN(64, (x ^ (x >> 30n)) * 0xbf58476d1ce4e5b9n);
  x = BigInt.asUintN(64, (x ^ (x >> 27n)) * 0x94d049bb133111ebn);
  return (x ^ (x >> 31n)).toString(16).padStart(16,'0');
}

function members(b) {
  if (b.toString('ascii',0,4) !== 'BIGF') throw Error('Expected BIGF');
  const count = b.readUInt32BE(8), limit = b.readUInt32BE(12);
  if (limit > b.length || count > limit/9) throw Error('Invalid BIG table');
  let pos = 16;
  return Array.from({length:count}, (_, index) => {
    const start=b.readUInt32BE(pos), size=b.readUInt32BE(pos+4), end=b.indexOf(0,pos+8);
    if (end<0 || end>=limit || start+size>b.length) throw Error('Invalid BIG member');
    const name=b.toString('latin1',pos+8,end);
    pos=end+1;
    return {index,name,bytes:b.subarray(start,start+size)};
  });
}

function indexAssets(folder) {
  const textures=[], models=[];
  for (const file of fs.readdirSync(folder).filter(f=>/^(xf00000[1-4]|[\w-]+\.viv)$/i.test(f))) {
    for (const {index,name,bytes:b} of members(fs.readFileSync(path.join(folder,file)))) {
      const source = file + ' / ' + (name || '#'+index);
      if (b.toString('latin1',0,4)==='\x7fELF') {
        const hints=['head','body','shoe','jers','hair','face'].filter(s=>b.includes(s));
        models.push({source,hints});
      }
      if (b.toString('latin1',0,4)!=='SHPX') continue;
      const count=b.readUInt32LE(8);
      if (16+count*8>b.length) throw Error('Invalid SHPX directory');
      for (let j=16; j<16+count*8; j+=8) {
        const tag=b.toString('latin1',j,j+4), off=b.readUInt32LE(j+4);
        if (off+16>b.length) throw Error('Invalid SHPX offset');
        const w=b.readUInt16LE(off+4), h=b.readUInt16LE(off+6);
        if (b[off]!==97 || !w || !h || w%4 || h%4 || off+16+w*h>b.length) continue;
        const id=fingerprint(b.subarray(off+16,off+16+w*h),w,h);
        textures.push({source,tag,id,size:w+'x'+h});
      }
    }
  }
  return {textures,models};
}
module.exports={members,fingerprint,indexAssets};
