'use strict';
// Diagnostic exchange only. Never invent triangles, bone weights or UV indices.
function objText({xyz,uv,faces=[]}) {
  const lines=['# Gamebreaker local geometry study'];
  for(let i=0;i<xyz.length;i+=3) lines.push('v '+xyz.slice(i,i+3).join(' '));
  for(let i=0;i<uv.length;i+=2) lines.push('vt '+uv.slice(i,i+2).join(' '));
  for(const face of faces) lines.push('f '+face.join(' '));
  return lines.join('\n')+'\n';
}
function parseObj(text) {
  if(text.length>12*1024*1024) throw Error('OBJ exceeds 12 MiB');
  const xyz=[],uv=[],faces=[];
  for(const line of text.split(/\r?\n/)) {
    const [cmd,...args]=line.split('#')[0].trim().split(/\s+/);
    if(cmd==='v'||cmd==='vt') {
      const size=cmd==='v'?3:2, values=args.slice(0,size).map(Number);
      if(values.length!==size || !values.every(n=>Number.isFinite(n)&&Math.abs(n)<1e8)) throw Error('Invalid coordinate');
      (size===3?xyz:uv).push(...values);
    } else if(cmd==='f') {
      if(args.length<3||args.length>256) throw Error('Unsupported polygon size');
      faces.push(args.map(item=>{
        const [v,t]=item.split('/');
        function resolve(raw,n) {
          const i=Number(raw),j=i<0?n+i+1:i;
          if(!Number.isInteger(j)||j<1||j>n) throw Error('Index outside OBJ');
          return j;
        }
        return resolve(v,xyz.length/3)+(t?'/'+resolve(t,uv.length/2):'');
      }));
    }
    if(xyz.length>750000 || faces.length>250000) throw Error('Preview limit exceeded');
  }
  if(!xyz.length) throw Error('No OBJ positions');
  return {xyz,uv,faces};
}
function dxt3(bytes,w,h) {
  if(!w||!h||w%4||h%4||w*h!==bytes.length||w>4096||h>4096) throw Error('Invalid DXT3 image');
  const out=new Uint8ClampedArray(w*h*4);
  function rgb(c) { return [(c>>11)*255/31,((c>>5)&63)*255/63,(c&31)*255/31]; }
  for(let i=0;i<bytes.length;i+=16) {
    const a=rgb(bytes[i+8]|bytes[i+9]<<8),b=rgb(bytes[i+10]|bytes[i+11]<<8);
    const base=(i/16)%(w/4)*4+Math.floor(i/(w*4))*4*w;
    for(let p=0;p<16;p++) {
      const at=4*(base+(p&3)+(p>>2)*w);
      const ix=bytes[i+12+(p>>2)]>>((p&3)*2)&3;
      const f=[0,1,1/3,2/3][ix];
      for(let k=0;k<3;k++) out[at+k]=a[k]*(1-f)+b[k]*f;
      out[at+3]=(bytes[i+(p>>1)]>>((p&1)*4)&15)*17;
    }
  }
  return out;
}
if(typeof module!=='undefined') module.exports={objText,parseObj,dxt3};
