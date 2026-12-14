'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {Profile}=require('./profiles'),{play}=require('./playcheck');
function appendRecord(bytes,base,stride,idOffset) {
  const count=bytes.readUInt32LE(4),pool=bytes.readUInt32LE(8);
  if(base+count*stride!==pool||bytes.readUInt32LE(12)!==pool||bytes.readUInt32LE(16)!==pool)
    throw Error('Expected standard table');
  const last=Buffer.from(bytes.subarray(base+(count-1)*stride,pool));
  const ids=Array.from({length:count},(_,i)=>bytes.readUInt16LE(base+i*stride+idOffset));
  const next=Math.max(...ids)+1;
  if(next>=65535)throw Error('ID range exhausted');
  last.writeUInt16LE(next,idOffset);
  const out=Buffer.concat([bytes.subarray(0,pool),last,bytes.subarray(pool)]);
  out.writeUInt32LE(count+1,4);
  for(const pos of [8,12,16])out.writeUInt32LE(pool+stride,pos);
  return out;
}
async function run(){
  const root=path.resolve(__dirname,'../../..');
  for(const [name,base,stride,id] of [['xdbplyr.adf',52,202,0],['xdbteam.adf',30,22,20]]){
    if(process.argv[2] && process.argv[2]!==name) continue;
    const p=new Profile(root,'sandbox',fs.mkdtempSync(path.join(root,'private','capacity-')));
    const original=fs.readFileSync(path.join(root,'game_files','database',name));
    p.change(dir=>{
      fs.mkdirSync(path.join(dir,'database'),{recursive:true});
      fs.writeFileSync(path.join(dir,'database',name),appendRecord(original,base,stride,id));
    });
    const log=await play(p,40,false);
    assert.ok(log.toLowerCase().includes(name+' from studio'));
    console.log(name,'count',original.readUInt32LE(4)+1,'loaded; court',/\.viv\b/i.test(log));
  }
}
module.exports={appendRecord};
if(require.main===module) run().catch(e=>{console.error(e.code||e.message);process.exitCode=1;});
