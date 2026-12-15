'use strict';
const sessionKey=location.hash.slice(1);
const current=()=>el('profile').value;
const selectionMeters={32:'Shots',36:'Dunks',38:'Rebounds',40:'Power',42:'Blocks',44:'Steals',46:'Handles'};
function ratingLabel(offset) {
  const meter=selectionMeters[offset];
  return '+'+offset+' · '+(meter ? meter+' meter' : 'Unidentified');
}
let catalog;
async function call(action,input) {
  const profile=current();
  const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Studio':sessionKey},
    body:JSON.stringify({profile,action,input})});
  const data=await res.json();
  if (!res.ok) throw Error(data.error);
  if (current()!==profile) throw Error('Profile changed. Refresh to continue.');
  return data;
}
function action(button, fn) {
  button.onclick=async()=>{
    button.disabled=true;
    const out=el('detail').open ? el('feedback') : el('notice');
    out.textContent='Working…';
    try { out.textContent=(await fn()) || 'Ready'; }
    catch(e) { out.textContent=e.message; }
    finally { button.disabled=false; }
  };
}
function update(info) {
  el('profileInfo').textContent=info.id==='original' ? 'Original files · mods disabled · independent saves' :
    (info.id==='sandbox'?'Experimental Sandbox · isolated saves · active mods: ':'Custom profile · supply your own modern content · active mods in order: ')+(info.active.join(', ') || 'none');
  el('paths').textContent=info.home+'  →  data\\mods, data\\saves, texture_dump';
  el('conflicts').textContent=info.clashes.length ?
    'Possible conflicts ('+info.clashes.length+'): '+info.clashes.slice(0,20).join(' | ') :
    'No duplicate paths or texture IDs detected in active mods.';
  el('snapshots').replaceChildren(...info.backups.map(id=>new Option(new Date(+id.split('-')[0]).toLocaleString(),id)));
  el('play').disabled=!!info.running;
  el('restore').disabled=!info.backups.length;
}
async function refresh() {
  const info=await call('status');
  update(info);
  return info.running?'Game running. Close it and refresh before editing.':'Ready';
}
async function openRoster() {
  const r=await call('roster');
  sets.roster={...r,loaded:true,summary:'Profile roster · search by name, team or slot'};
  selectTab('roster');
  return current()!=='original'?'Select a player to edit.':'Original is read-only. Choose Modern NBA to edit.';
}
function desktopEditor(row,body) {
  body.append(node('p','Team lists: '+(row.lists.join(' · ') || 'none')));
  if (row.team) {
    body.append(node('p','Jersey #'+row.fields[5]+' · Height '+row.fields[8]+' in · Position code '+row.fields[4]));
    const group=node('details','');
    group.append(node('summary','Candidate model and texture group'));
    const start=row.slot*5;
    group.append(node('p','Assumes stock slot order. This link to a specific player is unverified. '+
      'xf000002 · ELF objects #'+start+'–'+(start+2)+' · texture sets #'+(start+3)+' and #'+(start+4)));
    if (!catalog) group.append(node('small','Index archives first, then reopen this player.'));
    else {
      for (const t of catalog.textures.filter(t=>labels[t.tag] && [start+3,start+4].some(i=>t.source==='xf000002 / #'+i))) {
        const pick=node('button',t.source+' · '+labels[t.tag]+' · '+t.id);
        pick.onclick=()=>{ el('detail').close(); inspectMaterial(t); };
        group.append(pick);
      }
    }
    body.append(group);
  }
  if (row.team) appearancePanel(row,body);
  const stats=node('details','');
  stats.append(node('summary','Player ratings · 7 verified selection meters'));
  for (let i=16;i<=26;i++) {
    const col=sets.roster.rows.map(r=>r.fields[i]);
    const line=node('div',ratingLabel(i*2)+'  ');
    const meter=document.createElement('meter');
    meter.max=99;
    meter.value=row.fields[i];
    line.append(meter,node('small',' '+row.fields[i]+' · observed '+Math.min(...col)+'–'+Math.max(...col)));
    stats.append(line);
  }
  if(current()==='sandbox') ratingControls(row,stats);
  body.append(stats);
  if (current()==='original') return;
  const fields=['Family name','Given name'].map((label,i)=>{
    const wrap=node('label',label+' · '+row.limits[i]+' bytes maximum');
    const field=document.createElement('input');
    field.value=row.names[i];
    field.maxLength=row.limits[i];
    field.disabled=!row.limits[i];
    wrap.append(field);
    body.append(wrap);
    return field;
  });
  const swap=document.createElement('select');
  const number=document.createElement('input');
  swap.add(new Option('Keep current team',''));
  if (row.team) {
    const jersey=node('label','Jersey number · 0–77');
    number.type='number';
    number.min=0;
    number.max=77;
    number.value=row.fields[5];
    jersey.append(number);
    body.append(jersey);
    for (const r of sets.roster.rows.filter(r=>r.team && r.fields[3]!==row.fields[3]))
      swap.add(new Option(r.team+' · '+r.names[1]+' '+r.names[0]+' (#'+r.slot+')',r.slot));
    const label=node('label','Swap standard team slots with');
    label.append(swap);
    body.append(label);
  }
  body.append(node('p','Printable ASCII only. Edits change this profile only. Other roster mods may take priority.'));
  const save=node('button','Save roster edit');
  const feedback=node('b','');
  feedback.id='feedback';
  body.append(save,feedback);
  action(save,async()=>{
    const data=await call('edit',{version:sets.roster.version,slot:row.slot,names:fields.map(f=>f.value),
      number:row.team?number.valueAsNumber:undefined,swap:swap.value===''?null:Number(swap.value)});
    update(data);
    el('detail').close();
    await openRoster();
    el('notice').textContent='Roster saved with backup. Check conflicts before launching.';
  });
}

function replacement(row,body) {
  if (!row.file && catalog?.textures.some(t=>t.id===row.id)) body.prepend(picture(row.id));
  const matches=catalog?.textures.filter(t=>t.id===row.id);
  body.append(node('p',matches?.length ? matches.length+' matching entries · '+matches.slice(0,4).map(t=>t.source+' '+t.tag).join(' · ') :
    'A replacement affects every draw with this fingerprint. Index archives to check for shared uses.'));
  const field=document.createElement('input');
  field.type='file';
  field.accept='image/png';
  const preview=new Image();
  preview.hidden=true;
  const save=node('button','Install PNG in '+(current()==='sandbox'?'Sandbox':'Modern'));
  const feedback=node('b','');
  feedback.id='feedback';
  save.disabled=true;
  let png;
  field.onchange=async()=>{
    save.disabled=true;
    preview.hidden=true;
    const file=field.files[0];
    if (!file) return;
    try {
      if (file.size>16*1024*1024 || file.type!=='image/png') throw Error('Choose a PNG up to 16 MiB.');
      const bytes=new Uint8Array(await file.arrayBuffer());
      const v=new DataView(bytes.buffer);
      if (v.getUint32(0)!==0x89504e47 || v.getUint32(16)>8192 || v.getUint32(20)>8192)
        throw Error('Invalid PNG or dimensions above 8192.');
      const url=URL.createObjectURL(file);
      urls.push(url);
      preview.src=url;
      await preview.decode();
      if (field.files[0]!==file) return;
      let binary='';
      for (let i=0;i<bytes.length;i+=16384) binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
      png=btoa(binary);
      preview.hidden=false;
      feedback.textContent=preview.naturalWidth+' × '+preview.naturalHeight+' · '+(current()!=='original'?'Ready to install':'Select Modern or Sandbox to install');
      save.disabled=current()==='original';
    } catch(e) {feedback.textContent=e.message;}
  };
  action(save,async()=>{
    update(await call('replace',{id:row.id,png}));
    return 'Installed with backup. Restart the game to load it.';
  });
  body.append(node('p','Preview your own PNG'),field,preview,save,feedback);
}

const labels={head:'Head',face:'Face',body:'Body',shoe:'Shoe',jers:'Jersey',hair:'Hair',cort:'Court floor'};
function inspectMaterial(t) {
  const captured=sets.textures.rows.find(r=>r.id===t.id);
  show(captured || {...t,format:'DXT3 candidate',scene:'not captured',levels:'?',frame:'?',seconds:'?'});
}
function listAssets() {
  if (!catalog) return;
  const kind=el('kind').value, q=el('assetSearch').value.trim().toLowerCase();
  const models=kind==='ELF';
  const rows=(models?catalog.models:catalog.textures).filter(t=>{
    const name=models?[...t.flags,...t.hints].join(' '):labels[t.tag]||t.tag;
    return (models || !kind || name===kind) && [name,t.source,t.id,t.size].join(' ').toLowerCase().includes(q);
  });
  el('assetStatus').textContent=rows.length+' results · showing up to 100 · narrow with search';
  el('assetList').replaceChildren();
  for (const t of rows.slice(0,100)) {
    const div=node('div',t.source+' · ');
    if (models) { const inspect=node('button','Inspect ELF'); inspect.onclick=()=>inspectModel(t); div.append(inspect,node('small',t.hints.join(', ')||'No material hints')); }
    else {
      const pick=node('button',(labels[t.tag]||t.tag)+' · '+t.size);
      pick.onclick=()=>inspectMaterial(t);
      div.append(pick,node('code',' '+t.id));
    }
    el('assetList').append(div);
  }
}
if (location.hostname==='127.0.0.1' && /^[a-f0-9]{64}$/.test(sessionKey)) {
  el('desktop').hidden=false;
  document.querySelector('header em').textContent='LOCAL STUDIO / DEVELOPMENT';
  action(el('refresh'),refresh);
  action(el('play'),async()=>{
    if (current()!=='original' && (await call('status')).clashes.length && !confirm('Conflicts detected. Launch anyway?')) return 'Launch cancelled';
    await call('play',{dump:el('capture').checked});
    return 'Game started. Close the game and refresh before editing.';
  });
  el('profile').onchange=()=>{
    sets.roster={rows:[]};
    selectTab(tab);
    refresh().then(msg=>el('notice').textContent=msg).catch(e=>el('notice').textContent=e.message);
  };
  action(el('localRoster'),openRoster);
  action(el('backup'),async()=>{update(await call('backup'));return 'Backup complete';});
  action(el('restore'),async()=>{
    if (!el('snapshots').value || !confirm('Restore saves and mods for this profile? The current state will be backed up.')) return 'Cancelled';
    update(await call('restore',el('snapshots').value));
    sets.roster={rows:[]};
    selectTab(tab);
    return 'Restored. Reopen the profile roster to inspect it.';
  });
  action(el('scan'),async()=>{catalog=await call('assets');listAssets();return 'Local archive index ready';});
  el('assetSearch').oninput=el('kind').onchange=listAssets;
  el('refresh').click();
}
