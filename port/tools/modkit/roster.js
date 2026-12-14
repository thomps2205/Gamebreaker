'use strict';
const {readRoster}=require('./inspect');
const {createHash}=require('node:crypto');
const digest=(players,teams)=>createHash('sha256').update(players).update(teams).digest('hex');

function roster(players,teams) {
  const {rows,pool}=readRoster(players);
  if (rows.length!==240 || teams.readUInt32LE(0)!==11 || teams.readUInt32LE(4)!==49 ||
      ![8,12,16].every(k=>teams.readUInt32LE(k)===1108)) throw Error('Unrecognized database layout');
  const offsets=rows.flatMap(r=>r.refs).sort((a,b)=>a-b);
  if (new Set(offsets).size!==720) throw Error('Shared name storage is unsupported');
  const budgets=new Map(offsets.map((o,i)=>[o,(offsets[i+1]??players.length-pool)-o-1]));
  const clubs=Array.from({length:49},(_,i)=>{
    const base=30+i*22;
    const names=[0,2,4].map(k=>{
      const p=1108+teams.readUInt16LE(base+k),end=teams.indexOf(0,p);
      if (end<0 || (p!==1108 && teams[p-1]!==0)) throw Error('Invalid team string');
      return teams.toString('latin1',p,end);
    });
    const slots=Array.from({length:5},(_,n)=>teams.readUInt16LE(base+6+n*2));
    return {name:names[0] || names[1] || 'Team '+i,slots};
  });
  const seen=new Set();
  for (const [team,club] of clubs.slice(0,29).entries()) {
    for (const [n,slot] of club.slots.entries()) {
      if (slot>=145 || seen.has(slot) || rows[slot].fields[3]!==team) throw Error('Teams and players disagree');
      seen.add(slot);
      rows[slot].team=club.name;
      rows[slot].link=30+22*team+6+2*n;
    }
  }
  for (const r of rows) {
    r.limits=r.refs.slice(0,2).map((o,i)=>{
      const n=budgets.get(o);
      if (r.names[i].length>n || players[pool+o+n]!==0) throw Error('Overlapping names');
      return n;
    });
    r.lists=clubs.filter(c=>c.slots.includes(r.slot)).map(c=>c.name);
  }
  return {rows,clubs,pool,version:digest(players,teams)};
}

function edit(players,teams,{slot,swap,names,version,number}) {
  const old=roster(players,teams);
  if (old.version!==version) throw Error('Roster changed. Reload before editing.');
  const row=old.rows[slot];
  if (!Number.isInteger(slot) || !row || !Array.isArray(names) || names.length!==2) throw Error('Invalid player');
  const p=Buffer.from(players), t=Buffer.from(teams);
  if (number!==undefined && number!==row.fields[5]) {
    if (!row.team || !Number.isInteger(number) || number<0 || number>77)
      throw Error('Only standard players support numbers in the observed 0–77 range.');
    p.writeUInt16LE(number,row.offset+10);
  }
  names.forEach((name,i)=>{
    if (name===row.names[i]) return;
    if (typeof name!=='string' || !/^[ -~]*$/.test(name) || name.length>row.limits[i] || (i===1 && !name.trim()))
      throw Error('Use printable ASCII within each original storage limit.');
    const start=old.pool+row.refs[i];
    p.fill(0,start,start+row.limits[i]);
    p.write(name,start,name.length,'ascii');
  });
  if (swap!==null) {
    const other=old.rows[swap];
    if (!Number.isInteger(swap) || !other?.team || !row.team || row.fields[3]===other.fields[3])
      throw Error('Select a player from another standard team');
    p.writeUInt16LE(other.fields[3],row.offset+6);
    p.writeUInt16LE(row.fields[3],other.offset+6);
    t.writeUInt16LE(swap,row.link);
    t.writeUInt16LE(slot,other.link);
  }
  const updated=roster(p,t);
  if (swap!==null || number!==undefined) {
    for (const player of [updated.rows[slot],updated.rows[swap]]) {
      if (!player?.team) continue;
      if (updated.rows.slice(0,145).some(r=>r!==player && r.fields[3]===player.fields[3] &&
          r.fields[5]===player.fields[5])) throw Error('Duplicate jersey number. Renumber before swapping.');
    }
  }
  return {players:p,teams:t};
}
// Apply a list of existing editor operations in memory. One failure discards the batch.
function applyPlan(players,teams,{version,changes}) {
  if(!Array.isArray(changes)||changes.length<1||changes.length>240)
    throw Error('Supply 1–240 roster changes');
  let state=roster(players,teams);
  if(version!==state.version) throw Error('Reload the profile before importing');
  for(const change of changes) {
    if(!change || typeof change!=='object' || !Number.isInteger(change.slot) ||
       !state.rows[change.slot] || Object.keys(change).some(k=>!['slot','names','swap','number'].includes(k)))
      throw Error('Invalid roster plan entry');
    const next=edit(players,teams,{...change,names:change.names??state.rows[change.slot].names.slice(0,2),
      swap:change.swap??null,version:state.version});
    players=next.players;teams=next.teams;state=roster(players,teams);
  }
  return {players,teams};
}
module.exports={roster,edit,applyPlan};
