'use strict';
// Private runtime diagnostics. A new directory for every run keeps the
// editor's writable profiles and the release installation separate.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {Profile}=require('./profiles'),{play}=require('./playcheck');
const {indexAssets}=require('./archive'),{variants,applyAppearance}=require('./appearance');
const {readIndex}=require('./inspect');
const root=path.resolve(__dirname,'../../..');
function disposable() {
  return new Profile(root,'sandbox',fs.mkdtempSync(path.join(root,'private','appearance-check-')));
}
async function main() {
  const catalog=indexAssets(path.join(root,'game_files','xf'));
  const control=disposable();
  const state=control.roster();
  catalog.options=variants(state.rows,catalog.textures);
  for(const tag of ['body','shoe']) {
    const offset=tag==='body'?68:76;
    const profile=disposable(), [p]=profile.tables();
    const choice=catalog.options[tag][0];
    for (const row of state.rows.slice(0,145)) p.writeUInt16LE(choice.code,row.offset+offset);
    profile.change(dir=>{
      fs.mkdirSync(path.join(dir,'database'),{recursive:true});
      fs.writeFileSync(path.join(dir,'database','xdbplyr.adf'),p);
    });
    const log=await play(profile,40);
    assert.match(log,/xdbplyr\.adf from Studio/i);
    const drawn=readIndex(fs.readFileSync(path.join(profile.home,'texture_dump','index.txt'),'utf8')).rows;
    const uses=catalog.options[tag].filter(v=>drawn.some(t=>t.id===v.id));
    console.log(tag,'field only; distinct variants drawn',uses.length,'includes requested',uses.includes(choice));
  }
  const profile=disposable();
  for(const [tag,k] of [['body',34],['shoe',38]]) {
    const old=profile.roster();
    const chosen=catalog.options[tag].find(v=>v.code!==old.rows[0].fields[k]);
    applyAppearance(profile,catalog,{slot:0,tag,code:chosen.code,version:old.version});
    assert.equal(profile.roster().rows[0].fields[k],chosen.code);
  }
  const log=await play(profile,40);
  assert.match(log,/xdbplyr\.adf from Studio/i);
  assert.match(log,/xf000002.*2 entr(?:y|ies) replaced/i);
  console.log('PASS paired member overrides mounted by native game');
}
main().catch(e=>{console.error(e.code==='ERR_ASSERTION'?'Runtime evidence check failed':e.message);process.exitCode=1;});
