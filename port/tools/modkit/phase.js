'use strict';
const panels=el('panels');
let section='launch',serial=0;
async function ensureAssets() {
  if(!catalog) catalog=await call('assets');
  return catalog;
}
function picture(id) {
  const canvas=document.createElement('canvas');
  canvas.className='material';
  canvas.setAttribute('aria-label','Local DXT3 preview');
  const observer=new IntersectionObserver(items=>{
    if(!items.some(i=>i.isIntersecting)) return;
    observer.disconnect();
    call('picture',id).then(({w,h,blocks})=>{
      const rgba=dxt3(Uint8Array.from(atob(blocks),c=>c.charCodeAt(0)),w,h);
      canvas.width=w;canvas.height=h;
      canvas.getContext('2d').putImageData(new ImageData(rgba,w,h),0,0);
    }).catch(e=>canvas.replaceWith(node('small',e.message)));
  });
  observer.observe(canvas);
  return canvas;
}
function appearancePanel(row,body) {
  const pane=node('details','');
  pane.append(node('summary','Appearance · body and sneakers'));
  const host=node('div','');
  host.id='appearance';
  pane.append(node('p','Sandbox only. Uses both texture variants for the stock slot. Body texture changes exclude the face. Slot association is provisional.'),host);
  body.append(pane);
  pane.ontoggle=async()=>{
    if (!pane.open||host.childElementCount) return;
    try {
      const a=await ensureAssets();
      if(!a.options) throw Error(a.variantError||'Variants unavailable');
      for (const [tag,i] of [['body',34],['shoe',38]]) {
        const tile=node('div','');
        tile.className='tile';
        const select=document.createElement('select');
        for(const option of a.options[tag]) select.add(new Option(labels[tag]+' '+option.code,option.code));
        select.value=row.fields[i];
        const preview=node('div','');
        const save=node('button','Apply in Sandbox');
        select.onchange=()=>{
          const option=a.options[tag].find(v=>v.code===Number(select.value));
          preview.replaceChildren(option?picture(option.id):node('small','Unknown code'));
          save.disabled=current()!=='sandbox'||!option||option.code===row.fields[i];
        };
        select.onchange();
        save.onclick=async()=>{
          save.disabled=true;
          try {
            update(await call('appearance',{slot:row.slot,version:sets.roster.version,tag,code:Number(select.value)}));
            el('detail').close();
            await openRoster();
            el('notice').textContent='Sandbox appearance saved. Inspect in a game before relying on this mapping.';
          } catch(e) { tile.append(node('p',e.message)); select.onchange(); }
        };
        tile.append(select,preview,save);
        host.append(tile);
      }
    } catch(e) {host.textContent=e.message;}
  };
}
function plot(parent,data) {
  const {xyz,uv}=data;
  if(!xyz.length) {parent.append(node('p','No supported position stream.'));return;}
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
  canvas.width=840;canvas.height=480;canvas.className='plot';
  const mode=document.createElement('select');
  for(const name of ['Orbit','XY','XZ','YZ',...(uv.length?['UV']:[])]) mode.add(new Option(name,name));
  let yaw=0.35,pitch=-0.18,drag;
  mode.onchange=()=>{
    const pair=mode.value==='UV', src=pair?uv:xyz, step=pair?2:3;
    const orbit=mode.value==='Orbit';
    const [x,y]=pair?[0,1]:[...mode.value].map(c=>'XYZ'.indexOf(c));
    const projected=new Float32Array(src.length/step*2);
    const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
    let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
    for(let i=0;i<src.length;i+=step) {
      const a=orbit?cy*src[i]+sy*src[i+2]:src[i+x];
      const v=orbit?cp*src[i+1]+sp*(sy*src[i]-cy*src[i+2]):src[i+y];
      projected[i/step*2]=a; projected[i/step*2+1]=v;
      l=Math.min(l,a);r=Math.max(r,a);t=Math.min(t,v);b=Math.max(b,v);
    }
    const scale=Math.min(790/Math.max(1e-9,r-l),430/Math.max(1e-9,b-t));
    ctx.clearRect(0,0,840,480);
    ctx.fillStyle='#caff57';
    if(data.faces?.length) {
      ctx.beginPath();ctx.strokeStyle='#57868b';
      for(const face of data.faces) {
        const indices=face.map(c=>Number(c.split('/')[pair?1:0])-1);
        if(indices.some(i=>!Number.isInteger(i)||2*i+1>=projected.length||i<0)) continue;
        indices.forEach((index,corner)=>{
          const a=420+(projected[2*index]-(l+r)/2)*scale;
          const b2=240-(projected[2*index+1]-(t+b)/2)*scale;
          if(corner)ctx.lineTo(a,b2);else ctx.moveTo(a,b2);
        });
        ctx.closePath();
      }
      ctx.stroke();
    }
    for(let i=0;i<projected.length;i+=2)
      ctx.fillRect(420+(projected[i]-(l+r)/2)*scale,240-(projected[i+1]-(t+b)/2)*scale,2,2);
  };
  canvas.title='Drag to rotate in Orbit view';
  canvas.onpointerdown=e=>{if(mode.value==='Orbit'){drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);}};
  canvas.onpointermove=e=>{
    if(!drag)return;
    yaw+=(e.clientX-drag[0])/100;pitch+=(e.clientY-drag[1])/100;
    drag=[e.clientX,e.clientY];mode.onchange();
  };
  canvas.onlostpointercapture=()=>{drag=null;};
  mode.onchange();
  const download=node('button','Export local OBJ');
  download.onclick=()=>{
    const a=document.createElement('a');
    a.download='studio-study.obj';
    a.href=URL.createObjectURL(new Blob([objText(data)],{type:'text/plain'}));
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  };
  parent.append(node('p',xyz.length/3+' points · '+uv.length/2+' UV pairs · '+(data.faces?.length||0)+' faces'),
    mode,download,canvas,node('small','Local study only. Keep game-derived files private. OBJ omits normals, rigging, weights and material libraries.'));
}
async function inspectModel(model) {
  const body=el('body');
  el('heading').textContent=model.source;
  body.replaceChildren(node('p','Reading sections…'));
  el('detail').showModal();
  try {
    const r=await call('geometry',model.source);
    if(el('heading').textContent!==model.source) return;
    body.replaceChildren(node('p',r.sections+' sections · '+r.symbols+' symbols · '+r.relocations+' relocations'),
      node('p',r.buffers+' buffer descriptors · '+r.paired+' matched 12/8-byte stream pairs · '+r.chunks+' morph chunks'),
      node('small',r.flags.join(' · ')),node('p','Experimental point projection. No inferred face connectivity or bone assignments.'));
    plot(body,r);
    const details=node('details','');
    details.append(node('summary','Stream metadata'),node('pre',JSON.stringify({streams:r.streams,morph:r.morphChunks},null,2)));
    body.append(details);
  } catch(e) {body.textContent=e.message;}
}
function importPanel() {
  const file=document.createElement('input'),view=node('div','');
  file.type='file';file.accept='.obj';
  file.onchange=async()=>{
    view.replaceChildren();
    try {
      if(!file.files.length) return;
      if(file.files[0].size>12*1024*1024) throw Error('OBJ exceeds 12 MiB');
      plot(view,parseObj(await file.files[0].text()));
    } catch(e){view.textContent=e.message;}
  };
  panels.append(node('h2','OBJ workbench'),node('p','Inspect a local Blender or Meshy OBJ. Import here does not install or convert a model for the game.'),file,view);
}
const names={roster:'Players',teams:'Teams',courts:'Courts',textures:'Textures',models:'Models',mods:'Mod Manager',launch:'Game Launcher'};
async function navigate(key) {
  const id=++serial;
  section=key;
  const browser=['roster','textures'].includes(key);
  el('browser').hidden=!browser;
  panels.hidden=browser;
  for(const id of ['manager','library']) el('desktop').append(el(id));
  panels.replaceChildren();
  for(const name of Object.keys(names)) el(name).setAttribute('aria-pressed',name===key);
  for(const [element,target] of [['manager','mods'],['library','models']]) {
    const e=el(element);
    e.hidden=key!==target;
    if(!e.hidden) {e.open=true; panels.append(e);}
  }
  if(browser) {
    selectTab(key);
    if(key==='roster'&&!sets.roster.loaded) {
      try {
        const r=await call('roster');
        if(id!==serial || sets.roster.loaded) return;
        sets.roster={...r,loaded:true,summary:'Profile roster · search by name, team or slot'};
        selectTab('roster');
      } catch(e) {el('notice').textContent=e.message;}
    }
    return;
  }
  panels.prepend(node('h1',names[key]));
  if(key==='launch') {
    panels.append(node('p','Select a profile above, then launch the local 60 Hz build. Close the game before applying or restoring changes.'));
    const tiles=node('div','');tiles.className='tiles';
    for (const [value,label,desc] of [['original','Original 2003','Stock data and isolated saves. Mods disabled.'],
        ['modern','Modern NBA','Your custom roster and texture packs. Starts empty.'],
        ['sandbox','Experimental Sandbox','Separate test saves, appearance changes and mods.']]) {
      const item=node('button','');
      item.className='tile';
      item.append(node('b',label),node('p',desc));
      item.onclick=()=>{el('profile').value=value;el('profile').onchange();};
      tiles.append(item);
    }
    panels.append(tiles);
  }
  if(key==='models') {
    importPanel();
    if(catalog) listAssets();
    return;
  }
  if(key!=='courts' && key!=='teams') return;
  const status=node('p','Reading local files…'),grid=node('div','');
  grid.className='tiles';
  panels.append(status,grid);
  try {
    if(key==='teams') {
      const data=await call('roster');
      if(id!==serial) return;
      status.textContent='29 standard teams · 20 additional lists. Select a player to trade. Special lists are read-only.';
      if(current()!=='original') {
        const pick=document.createElement('input'),apply=node('button','Apply roster plan');
        pick.type='file';pick.accept='.json';apply.disabled=true;
        const summary=node('p','Import a local roster plan to apply names, numbers and swaps together with one backup.');
        let changes;
        pick.onchange=async()=>{
          apply.disabled=true;
          try {
            const f=pick.files[0];if(!f||f.size>128*1024) throw Error('Choose a JSON plan under 128 KiB');
            changes=JSON.parse(await f.text()).changes;
            if(!Array.isArray(changes)||!changes.length||changes.length>240) throw Error('Expected 1–240 changes');
            summary.textContent=changes.length+' requested edits · slots '+changes.map(c=>c.slot).join(', ');
            apply.disabled=false;
          } catch(e){summary.textContent=e.message;}
        };
        apply.onclick=async()=>{
          apply.disabled=true;
          try {
            update(await call('applyPlan',{version:data.version,changes}));
            sets.roster={rows:[]};await navigate('teams');el('notice').textContent='Plan applied with backup.';
          } catch(e){summary.textContent=e.message;apply.disabled=false;}
        };
        panels.insertBefore(pick,grid);panels.insertBefore(apply,grid);panels.insertBefore(summary,grid);
      }
      data.clubs.forEach((club,i)=>{
        const card=node('section','');card.className='tile';
        card.append(node('b',(i+1)+' · '+club.name),node('p',i<29?'Standard':'Special list'));
        for(const slot of club.slots) {
          const r=data.rows[slot];
          if(!r) continue;
          const player=node('button',r.names[1]+' '+r.names[0]);
          player.onclick=()=>{
            sets.roster={...data,loaded:true,summary:'Profile roster'};
            navigate('roster');
            show(r);
          };
          card.append(player);
        }
        grid.append(card);
      });
    } else {
      const a=await ensureAssets();
      if(id!==serial) return;
      status.textContent='Choose a surface to preview or replace it. Changes affect all uses of a fingerprint. Geometry and collision remain read-only.';
      for(const file of [...new Set(a.models.map(m=>m.file).filter(f=>/\.viv$/i.test(f)))]) {
        const card=node('section','');card.className='tile';
        const materials=a.textures.filter(t=>t.file===file),floor=materials.find(t=>t.tag==='cort');
        const models=a.models.filter(m=>m.file===file);
        card.append(node('b',file),node('p',models.length+' ELF entries · '+materials.length+' DXT3 images'));
        const select=document.createElement('select'),view=node('div',''),pick=node('button','Edit surface');
        materials.forEach((t,i)=>select.add(new Option((labels[t.tag]||t.tag)+' · '+t.size,i)));
        if(materials.length) {
          select.selectedIndex=Math.max(0,materials.indexOf(floor));
          select.onchange=()=>view.replaceChildren(picture(materials[select.selectedIndex].id));
          select.onchange();
          pick.onclick=()=>inspectMaterial(materials[select.selectedIndex]);
          card.append(view,select,pick);
        }
        const objects=node('button','View objects');
        objects.onclick=()=>{navigate('models');el('kind').value='ELF';el('assetSearch').value=file;listAssets();};
        card.append(objects);
        grid.append(card);
      }
    }
  } catch(e){status.textContent=e.message;}
}
if(!el('desktop').hidden) {
  const nav=document.querySelector('nav');
  const controls=Object.keys(names).map(key=>{
    const btn=el(key)||node('button','');
    btn.id=key;btn.textContent=names[key];btn.onclick=()=>navigate(key);
    return btn;
  });
  nav.replaceChildren(...controls);
  const onProfile=el('profile').onchange;
  el('profile').onchange=()=>{onProfile();navigate(section);};
  const onRestore=el('restore').onclick;
  el('restore').onclick=async()=>{await onRestore();navigate(section);};
  navigate('launch');
}

function ratingControls(row,pane) {
  const field=document.createElement('select'),value=document.createElement('input');
  for(let offset=32;offset<=52;offset+=2) {
    field.add(new Option(ratingLabel(offset),offset));
  }
  value.type='number';
  field.setAttribute('aria-label','Candidate rating offset');
  value.setAttribute('aria-label','Trial value');
  field.onchange=()=>{
    const k=Number(field.value)/2,col=sets.roster.rows.map(r=>r.fields[k]);
    value.min=Math.min(...col);value.max=Math.max(...col);value.value=row.fields[k];
  };
  field.onchange();
  const save=node('button','Start single-field trial'),result=node('p','');
  save.onclick=async()=>{
    save.disabled=true;
    try{
      update(await call('ratingTrial',{slot:row.slot,version:sets.roster.version,offset:Number(field.value),value:value.valueAsNumber}));
      el('detail').close();await openRoster();
      el('notice').textContent='Trial saved. Repeat the same drill, then restore the pre-trial backup for the control.';
    }catch(e){result.textContent=e.message;save.disabled=false;}
  };
  pane.append(node('p','Meter names refer to the player-selection screen. For on-court trials, record the player, animation, attempts and outcome in both the stock and edited runs.'),field,value,save,result);
}
