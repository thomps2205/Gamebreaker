'use strict';
// Only parse archive members supplied by the local index. No ELF execution,
// relocation or external symbol resolution.
function inspectElf(b,detail=false) {
  function bounds(at,len,end=b.length) {
    if (!Number.isSafeInteger(at+len)||at<0||len<0||at+len>end) throw Error('Range outside object');
  }
  bounds(0,52);
  if (b.toString('hex',0,7)!=='7f454c46010101'||b.readUInt16LE(16)!==1||b.readUInt16LE(18)!==8)
    throw Error('Unsupported ELF layout');
  const table=b.readUInt32LE(32),stride=b.readUInt16LE(46),n=b.readUInt16LE(48);
  if(stride!==40||!n||n>256) throw Error('Invalid section count');
  bounds(table,n*stride);
  const sections=Array.from({length:n},(_,i)=>{
    const at=table+i*stride, u=k=>b.readUInt32LE(at+k);
    const section={type:u(4),offset:u(16),size:u(20),link:u(24),target:u(28)};
    if (section.type!==8) bounds(section.offset,section.size);
    return section;
  });
  const data=sections[1];
  if(!data||data.type!==1) throw Error('Expected data section');
  const bytes=b.subarray(data.offset,data.offset+data.size);
  const u=k=>bytes.readUInt32LE(k);
  let symbols=0,relocations=0,morph=null;
  const flags=new Set(), streams=new Set(), rel=new Set();
  const words=['morph','skin','animationbuffer','bone','skeleton','texture','render','vertexbuffer',
    'head','hair','body','shoe','jers','uv','mesh','matrix'];
  for(const s of sections) {
    if(s.type===9) {
      if(s.size%8) throw Error('Invalid relocation length');
      for(let j=s.offset;j<s.offset+s.size;j+=8) {
        const offset=b.readUInt32LE(j);
        if (s.target===1 && b[j+4]===2) rel.add(offset);
        relocations++;
      }
    }
    if(s.type!==2) continue;
    const strings=sections[s.link];
    if(!strings||strings.type!==3||s.size%16) throw Error('Invalid symbol table');
    for(let j=s.offset;j<s.offset+s.size;j+=16) {
      const index=b.readUInt32LE(j),v=b.readUInt32LE(j+4);
      if(index>=strings.size) throw Error('String outside table');
      const at=strings.offset+index,end=b.indexOf(0,at);
      if(end<0||end>=strings.offset+strings.size) throw Error('Invalid string');
      const name=b.toString('latin1',at,end).toLowerCase();
      for(const word of words) if(name.includes(word)) flags.add(word);
      symbols++;
      if(b.readUInt16LE(j+14)!==1) continue;
      if(name.includes('vertexbuffer')) streams.add(v);
      if(name.includes('morph')) morph=v;
    }
  }
  const buffers=[];
  for(const at of [...streams].sort((a,b)=>a-b)) {
    bounds(at,20,bytes.length);
    const size=u(at+4),step=u(at+8),start=u(at+16);
    if(!step || !size || size%step || u(at+12)!==1 || start+size>bytes.length) continue;
    buffers.push({start,step,count:size/step,relocated:rel.has(at+16)});
  }
  const chunks=[];
  if(morph!==null && [24,40].includes(morph)) {
    const groups=u(morph+16);
    let pos=morph+20;
    if(groups>2) throw Error('Unknown morph layout');
    for(let g=0;g<groups;g++) {
      const count=u(pos+12);
      pos+=16;
      if(count>256) throw Error('Invalid morph group');
      for(let i=0;i<count;i++) {
        const size=bytes.readUInt16LE(pos),type=bytes.readUInt16LE(pos+2),items=u(pos+4);
        const step=type===0xc000?12:type===0x8000?8:0;
        if(!step||!items||items*step!==size) throw Error('Unknown morph chunk');
        bounds(pos+16,size,bytes.length);
        chunks.push({id:u(pos+12),step,count:items});
        pos+=16+size;
      }
    }
  }
  const groups=[];
  const xyz=[],uv=[];
  for(let i=0;i<buffers.length;i++) {
    const a=buffers[i],c=buffers[i+1];
    if(a.step!==12) continue;
    const paired=c?.step===8 && c.count===a.count;
    groups.push({count:a.count,paired});
    if(!detail) continue;
    if(xyz.length/3+a.count>250000) throw Error('Preview exceeds point limit');
    for(let j=0;j<a.count;j++) {
      for(let k=0;k<3;k++) xyz.push(bytes.readFloatLE(a.start+j*12+k*4));
      if(paired) for(let k=0;k<2;k++) uv.push(bytes.readFloatLE(c.start+j*8+k*4));
    }
  }
  if(!xyz.every(Number.isFinite)||!uv.every(Number.isFinite)) throw Error('Nonfinite vertex candidate');
  const result={sections:n,symbols,relocations,flags:[...flags],buffers:buffers.length,
    groups:groups.length,paired:groups.filter(g=>g.paired).length,chunks:chunks.length};
  return detail?{...result,xyz,uv,streams:buffers,morphChunks:chunks}:result;
}
module.exports={inspectElf};
