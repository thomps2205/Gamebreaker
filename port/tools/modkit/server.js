'use strict';
// Loopback only. No general-purpose file or process endpoint.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {randomBytes}=require('node:crypto');
const {execFileSync,spawn}=require('node:child_process');
const {Profile}=require('./profiles');
const {indexAssets,preview}=require('./archive');
const {variants,applyAppearance}=require('./appearance');
const {readRoster}=require('./inspect');
const root=path.resolve(__dirname,'../../..');
const token=randomBytes(32).toString('hex');
const site=new Map([['/','studio.html'],['/inspect.js','inspect.js'],['/studio.js','studio.js'],['/desktop.js','desktop.js']]);
let origin,game,assets;
site.set('/phase.js','phase.js');
site.set('/geometry.js','geometry.js');
const xf=path.join(root,'game_files','xf');
function catalog() {
  if(!assets) {
    const a=indexAssets(xf);
    try {
      const stock=fs.readFileSync(path.join(root,'game_files','database','xdbplyr.adf'));
      a.options=variants(readRoster(stock).rows,a.textures);
    } catch(e) { a.variantError=e.message; }
    assets=a;
  }
  return assets;
}
function running() {
  if (game) return true;
  // The installed release and its launcher also use the name gamebreaker.exe.
  const ps=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  const paths=execFileSync(ps,['-NoProfile','-NonInteractive','-Command',
    '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Process gamebreaker -ErrorAction SilentlyContinue | ForEach-Object { $_.Path }; exit 0'],
    {encoding:'utf8',windowsHide:true});
  const exe=path.join(root,'port','build-check','gamebreaker.exe').toLowerCase();
  return paths.trim().split(/\r?\n/).some(p=>p.toLowerCase()===exe);
}
async function api({action,profile,input}) {
  const p=new Profile(root,profile);
  if (action==='status') return {...p.status(),running:running()};
  if (action==='roster') return p.roster();
  if (action==='assets') return catalog();
  if (action==='picture'||action==='geometry') return preview(xf,catalog(),action,input);
  if (running()) throw Error('Close the game before launching, editing or restoring.');
  if (action==='play') {
    game=p.launch(false,!!input?.dump);
    game.once('exit',()=>{game=null;});
    await new Promise((resolve,reject)=>{
      game.once('spawn',resolve);
      game.once('error',e=>{game=null;reject(e);});
    });
    return {started:true};
  }
  if (action==='ratingTrial') p.ratingTrial(input);
  else if (action==='appearance') applyAppearance(p,catalog(),input);
  else if (action==='edit'||action==='applyPlan') p.modify(input,action==='applyPlan');
  else if (action==='replace') p.replace(input.id,Buffer.from(input.png,'base64'));
  else if (action==='backup') p.backup();
  else if (action==='restore') p.restore(input);
  else throw Error('Unknown action');
  return p.status();
}

const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  if ('http://'+req.headers.host!==origin) return res.writeHead(403).end();
  if (req.method==='GET' && site.has(req.url)) {
    res.setHeader('Content-Type',(req.url==='/'?'text/html':'text/javascript')+'; charset=utf-8');
    return res.end(fs.readFileSync(path.join(__dirname,site.get(req.url))));
  }
  if (req.method!=='POST'||req.url!=='/api'||req.headers.origin!==origin||req.headers['x-studio']!==token)
    return res.writeHead(403).end();
  res.setHeader('Content-Type','application/json');
  try {
    const chunks=[];
    let total=0;
    for await (const chunk of req) {
      total+=chunk.length;
      if (total>23*1024*1024) throw Error('Request too large');
      chunks.push(chunk);
    }
    res.end(JSON.stringify(await api(JSON.parse(Buffer.concat(chunks).toString()))));
  } catch(e) { res.writeHead(400).end(JSON.stringify({error:e.message})); }
});
server.listen(0,'127.0.0.1',()=>{
  origin='http://127.0.0.1:'+server.address().port;
  const url=origin+'/#'+token;
  console.log('Keep this local window open during editing. Ctrl+C stops Studio.\n'+url);
  if (!process.argv.includes('--no-browser')) spawn('explorer.exe',[url],{windowsHide:true}).unref();
});
