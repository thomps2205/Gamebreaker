'use strict';
// One column per trial. Aggregate reachability checks cannot measure a skill.
const fs=require('node:fs'),path=require('node:path');
const {Profile}=require('./profiles');
const {roster}=require('./roster');
const {play}=require('./playcheck');
const root=path.resolve(__dirname,'../../..');
const offsets=Array.from({length:11},(_,i)=>32+2*i);

function variant(players,teams,offset,high=false) {
  if(!offsets.includes(offset)) throw Error('Outside candidate range');
  const {rows}=roster(players,teams);
  const values=rows.map(r=>r.fields[offset/2]);
  const low=Math.min(...values),max=Math.max(...values);
  if (max>99 || max===low) throw Error('Unexpected range');
  const copy=Buffer.from(players);
  for (const row of rows) copy.writeUInt16LE(high?max:low,row.offset+offset);
  return {copy,low,max};
}

async function run() {
  const stock=new Profile(root,'sandbox',fs.mkdtempSync(path.join(root,'private','control-')));
  const [players,teams]=stock.tables();
  const results=[];
  for (const offset of [null,...offsets]) {
    const exp=offset===null ? stock : new Profile(root,'sandbox',fs.mkdtempSync(path.join(root,'private','trial-')));
    const trial=offset===null?{copy:players}:variant(players,teams,offset);
    exp.change(dir=>{
      fs.mkdirSync(path.join(dir,'database'),{recursive:true});
      fs.writeFileSync(path.join(dir,'database','xdbplyr.adf'),trial.copy);
    });
    const log=await play(exp,38,false);
    const result={offset,low:trial.low,max:trial.max,
      overlay:/\[MODS\].*xdbplyr\.adf from Studio/i.test(log),
      court:/\.viv\b/i.test(log),gpu:/VSH-GPU.*vertices.*agree/.test(log)};
    results.push(result);
    fs.writeFileSync(path.join(stock.home,'results.json'),JSON.stringify(results,null,2));
    console.log(JSON.stringify(result));
    if (!result.overlay) throw Error('Overlay not confirmed');
  }
}
if(require.main===module) run().catch(e=>{console.error(e.code||'Trial failed');process.exitCode=1;});
module.exports={variant,offsets};
