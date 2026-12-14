'use strict';
const el = id => document.getElementById(id);
const node = (tag, text) => {
  const n = document.createElement(tag);
  n.textContent = text;
  return n;
};
const sets = {textures: {rows: []}, roster: {rows: []}};
let tab = 'textures', page = 0;
const urls = [], limit = 36;

function selectTab(name) {
  tab = name;
  const tex = name === 'textures';
  for (const key of Object.keys(sets)) el(key).setAttribute('aria-pressed', key === tab);
  el('title').textContent = tex ? 'Texture browser' : 'Roster inspector';
  el('help').textContent = tex ?
    'Press Ctrl+F9 in the game to capture textures. Select the texture_dump folder containing index.txt and PNG files. Select it again to refresh.' :
    'Open game_files/database/xdbplyr.adf. Slots are zero-based. The three strings and raw unsigned fields are shown without guessing their gameplay meanings.';
  for (const id of ['folder','scene','format']) el(id).hidden = !tex;
  el('file').hidden = tex;
  el('localRoster').hidden = tex || el('desktop').hidden;
  el('search').placeholder = tex ? 'Fingerprint, size or format' : 'Name or slot';
  el('search').value = el('scene').value = '';
  el('format').replaceChildren(new Option('All formats',''));
  if (tex) for (const f of [...new Set(sets.textures.rows.map(r => r.format))].sort())
    el('format').add(new Option(f,f));
  render(0);
}

function imageFor(row) {
  if (!row.file) return node('small','PNG missing');
  const img = new Image();
  img.alt = row.id;
  img.loading = 'lazy';
  img.onerror = () => img.replaceWith(node('small','Unreadable PNG'));
  img.src = row.url;
  return img;
}

function show(row) {
  const body = el('body');
  body.replaceChildren();
  el('heading').textContent = row.names ? 'Slot ' + row.slot : row.id;
  if (row.names) {
    body.append(node('p', 'Record byte offset ' + row.offset + ' • 202 bytes'));
    [2,4,58].forEach((off,i) => body.append(node('p',
      '+' + off + ' → string offset ' + row.refs[i] + ' • ' + (row.names[i] || '(empty)'))));
    if (sets.roster.version) desktopEditor(row,body);
    body.append(node('small','Byte offset within record / unsigned 16-bit value'));
    body.append(node('pre',row.fields.map((v,i) =>
      '+' + String(i*2).padStart(3,'0') + '    ' + String(v).padStart(5) +
      '    0x' + v.toString(16).padStart(4,'0')).join('\n')));
  } else {
    body.append(imageFor(row), node('p',[row.size,row.format,row.scene,row.levels+' mip levels',
      'Frame '+row.frame,row.seconds+' s'].join(' • ')));
    body.append(node('p','Suggested replacement path under your mods folder. Use your own artwork.'));
    const input = document.createElement('input');
    input.readOnly = true;
    input.value = 'MyMod\\textures\\' + row.id + '.png';
    input.setAttribute('aria-label','Replacement path');
    input.onclick = () => input.select();
    body.append(input);
    if (!el('desktop').hidden) replacement(row,body);
  }
  el('detail').showModal();
}

function render(index) {
  while (urls.length) URL.revokeObjectURL(urls.pop());
  const data = sets[tab];
  const rows = data.rows.filter(r => matches(r, el('search').value, el('scene').value, el('format').value));
  const pages = Math.ceil(rows.length / limit);
  page = Math.max(0, Math.min(index,pages-1));
  el('prev').disabled = !page;
  el('next').disabled = page+1 >= pages;
  el('page').textContent = pages ? (page+1) + ' / ' + pages : '';
  el('status').textContent = data.error || (data.loaded ?
    rows.length + ' of ' + data.rows.length + ' results • ' + data.summary : 'No files selected.');
  el('results').replaceChildren();
  for (const row of rows.slice(page*limit,(page+1)*limit)) {
    const card = node('button','');
    card.className = 'card';
    if (row.names) {
      card.append(node('small','SLOT ' + row.slot), node('b',row.names.slice(1).join(' · ')),
        node('span',row.names[0] || '—'),node('small',row.team || ''));
    } else {
      if (row.file) urls.push(row.url = URL.createObjectURL(row.file));
      card.append(imageFor(row),node('code',row.id),node('small',[row.scene,row.size,row.format].join(' • ')));
    }
    card.onclick = () => show(row);
    el('results').append(card);
  }
}

async function load(input, name) {
  const files = Array.from(input.files);
  if (!files.length) return;
  input.value = '';
  try {
    if (name === 'roster') {
      if (files[0].size > 14e6) throw Error('Player table is too large.');
      const data = readRoster(new Uint8Array(await files[0].arrayBuffer()));
      sets.roster = {...data, loaded:true, summary:data.stringCount + ' strings • String block at byte ' + data.pool};
    } else {
      const top = files.filter(f => (f.webkitRelativePath || f.name).split('/').length <= 2);
      const idx = top.find(f => f.name.toLowerCase() === 'index.txt');
      if (!idx || idx.size > 32e6) throw Error('Select the dump folder itself with a valid index.txt.');
      const data = readIndex(await idx.text());
      const byName = new Map(top.map(f => [f.name.toLowerCase(),f]));
      for (const row of data.rows) row.file = byName.get(row.id + '.png');
      sets.textures = {...data,loaded:true,summary:data.rows.filter(r => !r.file).length +
        ' missing PNGs • ' + data.rejected + ' invalid index lines'};
    }
  } catch (e) { sets[name] = {rows:[], error:e.message}; }
  if (tab === name) selectTab(tab);
}
el('dump').onchange = e => load(e.target,'textures');
el('adf').onchange = e => load(e.target,'roster');
for (const key of Object.keys(sets)) el(key).onclick = () => selectTab(key);
for (const id of ['search','scene','format']) el(id).oninput = () => render(0);
el('prev').onclick = () => render(page-1);
el('next').onclick = () => render(page+1);
el('close').onclick = () => el('detail').close();
selectTab(tab);
