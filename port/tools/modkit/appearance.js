'use strict';
const fs=require('node:fs'),{join}=require('node:path');
const {members}=require('./archive');
const {readRoster}=require('./inspect');
const fields={body:34,shoe:38};
function variants(rows,textures) {
  const map=new Map(textures.filter(t=>t.file==='xf000002').map(t=>[t.index+':'+t.tag,t]));
  const options={};
  for(const [tag,k] of Object.entries(fields)) {
    const values=new Map();
    for(const r of rows.slice(0,145)) {
      const a=map.get((5*r.slot+3)+':'+tag), b=map.get((5*r.slot+4)+':'+tag);
      const code=r.fields[k];
      if(!a || !b || a.id!==b.id || (values.has(code)&&values.get(code).id!==a.id))
        throw Error('Stock archive and player variants disagree');
      values.set(code,{code,id:a.id,slot:r.slot});
    }
    if(new Set([...values.values()].map(v=>v.id)).size!==values.size) throw Error('Ambiguous variant mapping');
    options[tag]=[...values.values()].sort((a,b)=>a.code-b.code);
  }
  return options;
}
function imageRange(b,tag) {
  if (b.toString('ascii',0,4)!=='SHPX') throw Error('Not a texture member');
  const count=b.readUInt32LE(8);
  let start;
  const offsets=[b.length];
  for(let i=0;i<count;i++) {
    const at=16+8*i,off=b.readUInt32LE(at+4);
    if(off<16+8*count || off+16>b.length) throw Error('Bad image directory');
    offsets.push(off);
    if(b.toString('ascii',at,at+4)===tag) start=off;
  }
  if(!start || b[start]!==97) throw Error('Missing DXT3 image');
  const end=Math.min(...offsets.filter(n=>n>start));
  return b.subarray(start,end);
}
function copyMaterial(dest,donor,tag) {
  const out=Buffer.from(dest);
  const src=imageRange(donor,tag), target=imageRange(out,tag);
  if(src.length!==target.length || !src.subarray(0,16).equals(target.subarray(0,16)))
    throw Error('Incompatible image layout');
  src.copy(target,16,16);
  return out;
}
// Experimental profile only. The stock files and shared fingerprints are never overwritten.
function applyAppearance(profile,catalog,{slot,tag,code,version}) {
  if(profile.id!=='sandbox'||!Number.isInteger(slot)||slot<0||slot>=145||!Object.hasOwn(fields,tag))
    throw Error('Choose a standard player in Sandbox');
  profile.writable();
  const [p]=profile.tables();
  const state=profile.roster();
  if(state.version!==version) throw Error('Reload the profile before editing');
  const donor=catalog.options[tag].find(t=>t.code===code);
  if(!donor) throw Error('Unknown variant');
  const files=members(fs.readFileSync(join(profile.root,'game_files','xf','xf000002')));
  p.writeUInt16LE(code,state.rows[slot].offset+fields[tag]*2);
  readRoster(p);
  const changes=[3,4].map(side=>{
    const i=slot*5+side;
    const name=join('xf','xf000002',i+'.xsh');
    const existing=join(profile.mods,'Studio',name);
    const dest=fs.existsSync(existing)?fs.readFileSync(existing):files[i].bytes;
    if(dest.length!==files[i].bytes.length) throw Error('Unsupported existing member');
    return [name,copyMaterial(dest,files[donor.slot*5+side].bytes,tag)];
  });
  profile.change(dir=>{
    fs.mkdirSync(join(dir,'database'),{recursive:true});
    fs.mkdirSync(join(dir,'xf','xf000002'),{recursive:true});
    for(const [name,b] of changes) fs.writeFileSync(join(dir,name),b);
    fs.writeFileSync(join(dir,'database','xdbplyr.adf'),p);
  });
}
module.exports={variants,copyMaterial,applyAppearance};
