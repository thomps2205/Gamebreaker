'use strict';
// Local integration check. Supply an existing dump index and a synthetic PNG.
// Never run against the user's profile. Only close windows we created.
const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {Profile}=require('./profiles');
const {readIndex}=require('./inspect');
const {indexAssets}=require('./archive');
const root=path.resolve(__dirname,'../../..');
const sleep=ms=>new Promise(done=>setTimeout(done,ms));
async function play(profile,seconds,dump=true) {
  const child=profile.launch(true,dump);
  const exit=new Promise((resolve,reject)=>{child.once('exit',resolve);child.once('error',reject);});
  const pid=child.pid;
  if (!pid) throw Error('Game did not start');
  await sleep(seconds*1000);
  assert.equal(child.exitCode,null,'early exit');
  execFileSync('powershell.exe',['-NoProfile','-Command',
    '$p=Get-Process -Id '+pid+' -ErrorAction Stop; if (!$p.Responding -or !$p.CloseMainWindow()) {exit 1}']);
  let timer;
  try {
    await Promise.race([exit,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('Close timed out')),15000);
    })]);
  } finally { clearTimeout(timer); }
  assert.equal(child.exitCode,0);
  const log=fs.readFileSync(path.join(profile.home,'logs','session.log'),'utf8');
  assert.match(log,/D3D11\] back end up/);
  assert.doesNotMatch(log,/Failed to resolve|start-up failed|APU FAILED/);
  return log;
}

async function main() {
  const [index,image]=process.argv.slice(2);
  const dump=readIndex(fs.readFileSync(index,'utf8')).rows;
  const png=fs.readFileSync(image);
  const base=fs.mkdtempSync(path.join(root,'private','playcheck-'));
  const modern=new Profile(root,'modern',base),original=new Profile(root,'original',base);
  const {textures}=indexAssets(path.join(root,'game_files','xf'));
  const tags=['head','jers','shoe','body','cort'];
  const ids=new Set(textures.filter(t=>tags.includes(t.tag)).map(t=>t.id));
  const before=modern.roster();
  modern.backup();
  const empty=modern.status().backups[0];
  modern.modify({names:[before.rows[0].names[0],'Q'],slot:0,swap:5,number:1,version:before.version});
  assert.equal(modern.roster().rows[0].fields[5],1);
  modern.replace(dump[0].id,png);
  // Bulk test fixture so the randomly chosen demo players all have probes.
  for (const id of ids) fs.writeFileSync(path.join(modern.mods,'Studio','textures',id+'.png'),png);
  const other=path.join(modern.mods,'Ztest','textures');
  fs.mkdirSync(other,{recursive:true});
  fs.writeFileSync(path.join(other,dump[0].id+'.png'),png);
  assert.equal(modern.status().clashes.length,1);
  const log=await play(modern,40);
  assert.match(log,/\[MODS\].*xdbplyr\.adf from Studio/i);
  assert.match(log,/\[MODS\].*xdbteam\.adf from Studio/i);
  assert.match(log,/Ztest.*passed over/i);
  assert.match(log,/from Studio \(4x4/);
  const loaded=new Set([...log.matchAll(/texture ([a-f0-9]{16}) from Studio/g)].map(m=>m[1]));
  console.log('PASS modern roster, teams, priority and PNG. Runtime tag matches:',
    ['head','jers','shoe','body','cort'].filter(tag=>textures.some(t=>t.tag===tag&&loaded.has(t.id))));
  modern.restore(empty);
  assert.equal(modern.roster().version,before.version);
  assert.equal(modern.status().clashes.length,0);
  assert.doesNotMatch(await play(modern,12),/from Studio/);
  console.log('PASS restored Modern');
  assert.match(await play(original,12),/every mod off/);
  console.log('PASS original');
}
module.exports={play};
if (require.main===module) main().catch(e=>{console.error(e.code==='ERR_ASSERTION'?e.stack.split('\n').filter(l=>l.includes('at main')||l.includes('at play')):e.message);process.exitCode=1;});
