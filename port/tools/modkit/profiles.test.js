'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),{join}=require('node:path');
const {Profile,conflicts}=require('./profiles');
const {edit,roster}=require('./roster');
const {members,fingerprint}=require('./archive');

function fixture() {
  const pool=52+240*202, p=Buffer.alloc(pool+240*12), t=Buffer.alloc(1110);
  [101,240,pool,pool,pool].forEach((v,i)=>p.writeUInt32LE(v,i*4));
  [11,49,1108,1108,1108].forEach((v,i)=>t.writeUInt32LE(v,i*4));
  for(let i=0;i<240;i++) {
    const start=52+i*202;
    p.writeUInt16LE(Math.floor(i/5),start+6);
    p.writeUInt16LE(i%70,start+10);
    [2,4,58].forEach((k,j)=>p.writeUInt16LE(i*12+j*4,start+k));
    p.write('AAA\0BBB\0CCC\0',pool+i*12);
  }
  for(let i=0;i<49;i++) for(let j=0;j<5;j++) t.writeUInt16LE(i<29?i*5+j:65535,36+i*22+2*j);
  return [p,t];
}
function temp(t) {
  const dir=fs.mkdtempSync(join(os.tmpdir(),'gb-test-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
test('paired trade preserves slot order, other fields and original bytes',()=>{
  const [p,t]=fixture(), version=roster(p,t).version;
  const input={version,slot:0,swap:null,names:['AAA','BBB']};
  assert.deepEqual(edit(p,t,input),{players:p,teams:t});
  assert.throws(()=>edit(p,t,{...input,number:1}));
  assert.throws(()=>edit(p,t,{...input,number:78}));
  const renumber=edit(p,t,{...input,number:77});
  assert.equal(roster(renumber.players,renumber.teams).rows[0].fields[5],77);
  const result=edit(p,t,{...input,swap:6,names:['A','XX']});
  const after=roster(result.players,result.teams);
  assert.equal(after.rows[0].fields[3],1);
  assert.equal(after.rows[6].fields[3],0);
  assert.deepEqual(after.rows[0].names,['A','XX','CCC']);
  assert.equal(roster(p,t).version,version);
  assert.throws(()=>edit(result.players,result.teams,input));
  const undo=edit(result.players,result.teams,{...input,version:after.version,swap:6});
  assert.deepEqual(undo,{players:p,teams:t});
  for (const patch of [{names:['overlong','B']},{names:['A','']},{swap:146},{swap:1},{slot:-1}])
    assert.throws(()=>edit(p,t,{...input,...patch}));
  t.writeUInt16LE(12,36);
  assert.throws(()=>roster(p,t));
});
test('profiles isolate saves and restore both trees, including a pre-restore snapshot',t=>{
  const root=temp(t);
  const a=new Profile(root,'original'),b=new Profile(root,'modern');
  const file=join(b.data,'saves','sample.txt');
  fs.writeFileSync(file,'demo');
  b.backup();
  const id=b.status().backups[0];
  fs.writeFileSync(file,'later');
  fs.mkdirSync(join(b.mods,'Example'));
  b.restore(id);
  assert.equal(fs.readFileSync(file,'utf8'),'demo');
  assert.equal(b.status().backups.length,2);
  assert.equal(b.status().active.length,0);
  assert.equal(fs.existsSync(join(a.data,'saves','sample.txt')),false);
  assert.throws(()=>b.restore('../original'));
  assert.throws(()=>a.modify({}));
  assert.throws(()=>b.replace('../evil',Buffer.alloc(80)));
  assert.throws(()=>new Profile(root,'../other'));
});
test('active conflict detection honors order, disabled entries and nested texture names',t=>{
  const root=temp(t);
  for (const mod of ['A','B','C']) {
    const dir=join(root,mod);
    fs.mkdirSync(join(dir,'textures',mod),{recursive:true});
    fs.writeFileSync(join(dir,'textures',mod,'000000000000000a '+mod+'.png'),'fixture');
    fs.mkdirSync(join(dir,'database'));
    fs.writeFileSync(join(dir,'database','test.adf'),'fixture');
  }
  fs.writeFileSync(join(root,'load_order.txt'),'B\n#C\nA');
  assert.deepEqual(conflicts(root).active,['b','a']);
  assert.equal(conflicts(root).clashes.length,2);
  fs.writeFileSync(join(root,'load_order.txt'),'A');
  assert.equal(conflicts(root).clashes.length,0);
});
test('archive validation rejects bad ranges and invalid DXT3 lengths',()=>{
  assert.throws(()=>members(Buffer.alloc(12)));
  const b=Buffer.alloc(25);
  b.write('BIGF');
  b.writeUInt32BE(1,8);
  b.writeUInt32BE(25,12);
  b.writeUInt32BE(100,16);
  assert.throws(()=>members(b));
  assert.throws(()=>fingerprint(Buffer.alloc(8),4,4));
  assert.match(fingerprint(Buffer.alloc(16),4,4),/^[a-f0-9]{16}$/);
});

test('roster plans validate each edit before publishing the overlay',()=>{
  const {applyPlan}=require('./roster');
  const [p,t]=fixture(),version=roster(p,t).version;
  const req={version,changes:[{slot:1,number:50},{slot:2,names:['A','X']}]};
  const result=applyPlan(p,t,req),rows=roster(result.players,result.teams).rows;
  assert.equal(rows[1].fields[5],50);
  assert.equal(rows[2].names[1],'X');
  assert.throws(()=>applyPlan(p,t,{...req,changes:[...req.changes,{slot:2,number:50}]}));
  assert.equal(roster(p,t).version,version);
});
test('rating trial writes one word in Sandbox and keeps other profiles isolated',t=>{
  const root=temp(t),dir=join(root,'game_files','database');
  fs.mkdirSync(dir,{recursive:true});
  const [players,teams]=fixture();
  players.writeUInt16LE(77,52+202+32);
  fs.writeFileSync(join(dir,'xdbplyr.adf'),players);fs.writeFileSync(join(dir,'xdbteam.adf'),teams);
  const p=new Profile(root,'sandbox');
  const req={version:p.roster().version,slot:0,offset:32,value:77};
  assert.throws(()=>new Profile(root,'modern').ratingTrial(req));
  assert.throws(()=>p.ratingTrial({...req,value:78}));
  p.ratingTrial(req);
  const expected=Buffer.from(players);expected.writeUInt16LE(77,84);
  assert.deepEqual(p.tables()[0],expected);
  p.restore(p.status().backups[0]);
  assert.deepEqual(p.tables()[0],players);
});

test('rating study isolates controls and each of the eleven single-player treatments', t => {
  const {prepare, offsets} = require('./rating-study');
  const root = temp(t), db = join(root, 'game_files', 'database');
  const [players, teams] = fixture();
  for (const offset of offsets) players.writeUInt16LE(85, 52 + 202 + offset);
  fs.mkdirSync(db, {recursive: true});
  fs.writeFileSync(join(db, 'xdbplyr.adf'), players);
  fs.writeFileSync(join(db, 'xdbteam.adf'), teams);
  for (const control of ['stock', 'sham']) {
    const {profile} = prepare(root, 0, control);
    assert.equal(profile.id, control === 'stock' ? 'original' : 'sandbox');
    assert.deepEqual(profile.tables(), [players, teams]);
    assert.equal(profile.status().active.includes('studio'), control === 'sham');
  }
  for (const offset of offsets) {
    const {profile} = prepare(root, 0, offset, 'high');
    const expected = Buffer.from(players);
    expected.writeUInt16LE(85, 52 + offset);
    assert.deepEqual(profile.tables(), [expected, teams]);
  }
  assert.throws(() => prepare(root, 0, 32, 'low'), /equals stock/);
  assert.throws(() => prepare(root, 0, 33, 'high'), /even rating offset/);
  assert.deepEqual(fs.readFileSync(join(db, 'xdbplyr.adf')), players);
});
