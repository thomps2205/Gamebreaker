'use strict';
const fs=require('node:fs');
const {join}=require('node:path');
const {randomUUID,createHash}=require('node:crypto');
const {roster,edit,applyPlan}=require('./roster');
const {spawn}=require('node:child_process');

function checkTree(dir) {
  const paths=[];
  function walk(rel) {
    const full=join(dir,rel);
    const st=fs.lstatSync(full);
    if (st.isSymbolicLink()) throw Error('Linked paths are unsupported: '+rel);
    if (st.isDirectory()) for (const n of fs.readdirSync(full)) walk(join(rel,n));
    else if (st.isFile() && st.nlink===1) paths.push(rel);
    else throw Error('Unsupported profile file: '+rel);
  }
  walk('');
  return paths;
}
function conflicts(mods) {
  const files=checkTree(mods);
  const order=join(mods,'load_order.txt');
  const dirs=fs.readdirSync(mods,{withFileTypes:true}).filter(d=>d.isDirectory()&&!d.name.startsWith('.'))
    .map(d=>d.name.toLowerCase()).sort();
  const active=fs.existsSync(order)?[...new Set(fs.readFileSync(order,'utf8').split(/\r?\n/)
    .map(s=>s.trim().toLowerCase()).filter(s=>dirs.includes(s)))]:dirs;
  const targets=new Map();
  for (const rel of files) {
    const [mod,...parts]=rel.toLowerCase().split(/[\\/]/);
    if (!active.includes(mod) || parts.length<2 || parts.some(p=>p.startsWith('.'))) continue;
    let key=parts.join('/');
    if (parts[0]==='textures') {
      const m=/^([a-f0-9]{16})(?:[ _-].*)?\.(?:png|dds)$/.exec(parts.at(-1));
      if (!m) continue;
      key='texture '+m[1];
    } else if (/^xf\/xf\d{6}\/\d+(\.|$)/.test(key)) key=key.split('.')[0];
    if (!targets.has(key)) targets.set(key,[]);
    targets.get(key).push(mod);
  }
  const clashes=[];
  for (const [key,list] of targets) {
    const parents=key.split('/');
    while (parents.length>1) {
      parents.pop();
      if (targets.has(parents.join('/'))) list.push(...targets.get(parents.join('/')));
    }
    if (list.length>1) clashes.push(key+' — '+list.sort((a,b)=>active.indexOf(a)-active.indexOf(b)).join(' / '));
  }
  return {active,clashes};
}

class Profile {
  constructor(root,id,base=join(root,'private','studio')) {
    if (!['original','modern','sandbox'].includes(id)) throw Error('Invalid profile');
    this.root=root;
    this.id=id;
    this.home=join(base,id);
    this.data=join(this.home,'data');
    this.mods=join(this.data,'mods');
    this.backups=join(this.home,'backups');
    for (const dir of [join(root,'private'),base,this.home,this.backups]) {
      fs.mkdirSync(dir,{recursive:true});
      if (fs.lstatSync(dir).isSymbolicLink()) throw Error('Linked profile folder');
    }
    if (!fs.existsSync(this.data) && fs.readdirSync(this.backups).length)
      throw Error('Profile interrupted. Recover data from the backups directory.');
    fs.mkdirSync(this.data,{recursive:true});
    checkTree(this.data);
    for (const dir of [this.mods,join(this.data,'saves'),join(this.home,'logs'),join(this.home,'texture_dump')]) {
      fs.mkdirSync(dir,{recursive:true});
      if (fs.lstatSync(dir).isSymbolicLink()) throw Error('Linked folder');
    }
  }
  status() {
    return {id:this.id,home:this.home,backups:fs.readdirSync(this.backups).filter(s=>/^\d{13}-[a-f0-9-]{36}$/.test(s)).sort().reverse(),
      ...(this.id!=='original'?conflicts(this.mods):{active:[],clashes:[]})};
  }
  // Copy into a sibling first. Publish only complete pairs and keep the old tree.
  change(fn,restore) {
    const id=Date.now()+'-'+randomUUID();
    const source=restore?join(this.backups,restore):this.data;
    checkTree(source);
    checkTree(this.data);
    const pending=join(this.home,'.pending-'+id);
    fs.cpSync(source,pending,{recursive:true,errorOnExist:true,force:false});
    if (!fn && !restore) {
      fs.renameSync(pending,join(this.backups,id));
      return;
    }
    if (fn) fn(join(pending,'mods','Studio'));
    const previous=join(this.backups,id);
    fs.renameSync(this.data,previous);
    try { fs.renameSync(pending,this.data); }
    catch (e) { fs.renameSync(previous,this.data); throw e; }
  }
  backup() { this.change(); }
  restore(id) {
    if (!this.status().backups.includes(id)) throw Error('Unknown backup');
    this.change(null,id);
  }
  tables() {
    checkTree(this.data);
    return ['xdbplyr.adf','xdbteam.adf'].map(name=>{
      const file=join(this.mods,'Studio','database',name);
      return fs.readFileSync(this.id!=='original' && fs.existsSync(file)?file:join(this.root,'game_files','database',name));
    });
  }
  roster() { return roster(...this.tables()); }
  ratingTrial({version,slot,offset,value}) {
    if(this.id!=='sandbox') throw Error('Rating experiments require Sandbox');
    this.writable();
    const [players,teams]=this.tables(), state=roster(players,teams);
    if(state.version!==version || !Number.isInteger(slot) || !state.rows[slot] ||
       !Number.isInteger(offset) || offset%2 || offset<32 || offset>52)
      throw Error('Invalid or stale rating trial');
    const stock=fs.readFileSync(join(this.root,'game_files','database','xdbplyr.adf'));
    const column=require('./inspect').readRoster(stock).rows.map(r=>r.fields[offset/2]);
    if(!Number.isInteger(value)||value<Math.min(...column)||value>Math.max(...column))
      throw Error('Value exceeds observed field range');
    players.writeUInt16LE(value,state.rows[slot].offset+offset);
    this.change(dir=>{
      fs.mkdirSync(join(dir,'database'),{recursive:true});
      fs.writeFileSync(join(dir,'database','xdbplyr.adf'),players);
    });
  }
  writable() {
    if (this.id==='original') throw Error('Original profile is read-only');
    if (fs.existsSync(join(this.mods,'load_order.txt')) && !this.status().active.includes('studio'))
      throw Error('Enable Studio in load_order.txt first.');
  }
  modify(input,batch=false) {
    this.writable();
    const result=(batch?applyPlan:edit)(...this.tables(),input);
    this.change(dir=>{
      fs.mkdirSync(join(dir,'database'),{recursive:true});
      fs.writeFileSync(join(dir,'database','xdbplyr.adf'),result.players);
      fs.writeFileSync(join(dir,'database','xdbteam.adf'),result.teams);
    });
  }
  replace(id,png) {
    this.writable();
    if (!/^[0-9a-f]{16}$/.test(id) || typeof id!=='string' || png.length<33 || png.length>16*1024*1024 ||
        png.subarray(0,16).toString('hex')!=='89504e470d0a1a0a0000000d49484452' ||
        [16,20].some(i=>!png.readUInt32BE(i)||png.readUInt32BE(i)>8192)) throw Error('Invalid PNG size or header');
    this.change(dir=>{
      fs.mkdirSync(join(dir,'textures'),{recursive:true});
      fs.writeFileSync(join(dir,'textures',id+'.png'),png);
    });
  }
  launch(smoke=false,dump=false,{waitAtTitle=false}={}) {
    const exe=join(this.root,'port','build-check','gamebreaker.exe');
    const xbe=fs.readFileSync(join(this.root,'game_files','default.xbe'));
    if (createHash('sha256').update(xbe).digest('hex')!=='08389ae31309facd89ec7a1057cec32c4308d734d0b8ad9151437aa511cbdcfe')
      throw Error('Unexpected retail executable');
    if (!fs.existsSync(exe)) throw Error('Run port/tools/build_check.ps1 first');
    checkTree(this.data);
    const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^(GB_|RECOMP_|PATH$|LOCALAPPDATA$)/i.test(k)));
    Object.assign(env,{LOCALAPPDATA:this.home,PATH:process.env.SystemRoot+'\\System32;'+process.env.SystemRoot,
      GB_GAME_HZ:'60',GB_AUDIO_TICK:'1',GB_AUDIO_LEAD_MS:'40',GB_AUDIO_WAIT:'1',GB_AUDIO_GUARD:'1',
      GB_MODS:this.id==='original'?'0':'1',GB_MODS_DIR:this.mods,GB_SAVE_DIR:join(this.data,'saves'),
      GB_LOG_DIR:join(this.home,'logs'),GB_SCREENSHOT_DIR:join(this.home,'screenshots')});
    if (dump) env.GB_TEXTURE_DUMP=join(this.home,'texture_dump');
    if (smoke) Object.assign(env,{GB_AUDIO_VOLUME:'0',GB_SKIP_INTRO:'1',
      GB_DEMO_DELAY:waitAtTitle?'0':'5',GB_PAUSE_BACKGROUND:'0'});
    const log=fs.openSync(join(this.home,'logs','session.log'),'w');
    try { return spawn(exe,[],{cwd:this.root,env,stdio:['ignore','ignore',log]}); }
    finally { fs.closeSync(log); }
  }
}
module.exports={Profile,conflicts,checkTree};
