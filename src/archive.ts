/** @module workarchive/archive — bounded, read-only archive model. */
import {inflateSync,zipSync} from 'fflate';
import type {Files} from '@mentalok.io/app-sdk/files';
import {unpackTar} from 'modern-tar';

export const maxBytes = 8 * 1024 ** 2;
const maxItem = 2 * 1024 ** 2;
const utf8 = new TextDecoder('utf-8', {fatal:true, ignoreBOM:true});
export type Entry = {id:string; path:string; name:string; isDirectory:boolean; size:number; bytes?:Uint8Array};
function check(ok:unknown): asserts ok {
  if (!ok) throw Error('Invalid or unsupported archive');
}
function partsOf(raw:string) {
  const parts = raw.replace(/\/$/, '').normalize('NFC').split('/');
  check(raw.length <= 240 && parts.length <= 12);
  for (const part of parts) {
    check(part && !/[\\:*?"<>|\p{Cc}\p{Cf}]|[. ]$/u.test(part) && !/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(part));
  }
  return parts;
}
function crc32(bytes:Uint8Array) {
  let crc = -1;
  for (const b of bytes) {
    crc ^= b;
    for (let i=0; i<8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}
type Member = {name:string; dir:boolean; data:Uint8Array};
function zip(b:Uint8Array):Member[] {
  const v = new DataView(b.buffer,b.byteOffset,b.length);
  const u16 = (p:number)=>v.getUint16(p,true);
  const u32 = (p:number)=>v.getUint32(p,true);
  let end = b.length-22;
  while (end>=0 && end>=b.length-65557 && u32(end)!==0x06054b50) end--;
  check(end>=0 && u32(end)===0x06054b50 && end+22+u16(end+20)===b.length && !u32(end+4));
  const count=u16(end+10), start=u32(end+16);
  check(count<=512 && count===u16(end+8) && start+u32(end+12)===end);
  let p=start, total=0, local=0;
  const pending:Array<()=>Member>=[];
  // Require matching sequential local records. No encryption, descriptors, ZIP64 or links.
  for(let i=0;i<count;i++) {
    check(u32(p)===0x02014b50 && u32(p+42)===local && u32(local)===0x04034b50);
    const method=u16(p+10), compressed=u32(p+20), size=u32(p+24), n=u16(p+28), crc=u32(p+16);
    check(!(u16(p+8)&~0x806) && (method===0 || method===8) && !u16(p+34));
    check(size<=maxItem && (total+=size)<=maxBytes && n<=960 && n>0);
    for(let j=0;j<22;j++) check(b[p+8+j]===b[local+6+j]);
    const name=utf8.decode(b.subarray(p+46,p+46+n)), dir=name.endsWith('/');
    partsOf(name);
    const type=u16(p+40)&0xf000;
    check((!type || type===(dir?0x4000:0x8000)) && (!dir || !size));
    for(let j=0;j<n;j++) check(b[p+46+j]===b[local+30+j]);
    const offset=local+30+n+u16(local+28);
    local=offset+compressed;
    check(local<=start && (method!==0 || compressed===size));
    const payload=b.subarray(offset,local);
    pending.push(()=>{
      // Fixed output + one overflow sentinel: never let the codec grow an attacker-sized buffer.
      const data=method===0 ? payload : inflateSync(payload,{out:new Uint8Array(size+1)});
      check(data.length===size && crc32(data)===crc);
      return {name,dir,data};
    });
    p+=46+n+u16(p+30)+u16(p+32);
  }
  check(p===end && local===start);
  return pending.map(read=>read());
}
async function tar(b:Uint8Array):Promise<Member[]> {
  // Preflight every plain tar header before modern-tar allocates entry bodies.
  check(b.length%512===0);
  let pos=0;
  const sizes:number[]=[];
  while (pos<b.length && b[pos]) {
    const type=b[pos+156];
    check([0,48,53].includes(type) && sizes.length<512);
    const field=utf8.decode(b.subarray(pos+124,pos+136));
    check(/^ *[0-7]+[\0 ]*$/.test(field));
    const size=parseInt(field,8);
    check(size<=maxItem && (type!==53 || !size));
    sizes.push(size);
    pos+=512+Math.ceil(size/512)*512;
  }
  check(pos+1024<=b.length && !b.subarray(pos).some(Boolean));
  const entries=await unpackTar(b);
  check(entries.length===sizes.length);
  return entries.map(({header,data},i)=>{
    check(header.size===sizes[i] && (header.type==='file' || header.type==='directory'));
    check((data?.length??0)===sizes[i] && (header.type==='directory' || !header.name.endsWith('/')));
    return {name:header.name,dir:header.type==='directory',data:data??new Uint8Array()};
  });
}
// Feed compressed data in small slices so even a highly compressible stream has bounded bursts.
async function gunzip(bytes:Uint8Array) {
  check(bytes.length>=18);
  const footer=new DataView(bytes.buffer,bytes.byteOffset+bytes.length-8,8);
  const size=footer.getUint32(4,true);
  check(size>=1024 && size<=maxBytes && size%512===0);
  const out=new Uint8Array(size);
  let pos=0, used=0;
  const stream=new ReadableStream<Uint8Array<ArrayBuffer>>({pull(controller){
    if(pos>=bytes.length) return controller.close();
    controller.enqueue(bytes.slice(pos,pos+1024)); pos+=1024;
  }}).pipeThrough(new DecompressionStream('gzip'));
  const reader=stream.getReader();
  try {
    while(true) {
      const {done,value}=await reader.read();
      if(done) break;
      check(used+value.length<=size);
      out.set(value,used); used+=value.length;
    }
  } finally { await reader.cancel().catch(()=>{}); }
  check(used===size && crc32(out)===footer.getUint32(0,true));
  return out;
}
export function format(bytes:Uint8Array) {
  const signature=new DataView(bytes.buffer,bytes.byteOffset,bytes.length).getUint32(0,true);
  return signature===0x04034b50 || signature===0x06054b50 ? 'ZIP' : (signature&65535)===0x8b1f?'TAR.GZ':'TAR';
}
export async function openArchive(bytes:Uint8Array):Promise<Entry[]> {
  check(bytes.length>0 && bytes.length<=maxBytes);
  const kind=format(bytes);
  const members=kind==='ZIP'?zip(bytes):await tar(kind==='TAR.GZ'?await gunzip(bytes):bytes);
  const byPath=new Map<string,Entry>(), explicit=new Set<string>();
  const revision=crypto.randomUUID();
  for(const member of members) {
    const parts=partsOf(member.name);
    let path='';
    for(const [i,name] of parts.entries()) {
      path+='/'+name;
      const key=path.toLowerCase(), existing=byPath.get(key), last=i===parts.length-1;
      const isDirectory=!last || member.dir;
      check(!existing || (existing.path===path && existing.isDirectory && isDirectory));
      if(last) { check(!explicit.has(key)); explicit.add(key); }
      if(existing) continue;
      check(byPath.size<512);
      const data=isDirectory?undefined:member.data;
      byPath.set(key,{id:`${revision}:${byPath.size}`,name,path,isDirectory,size:data?.length??0,bytes:data});
    }
  }
  return [...byPath.values()];
}
export function preview(entry:Entry) {
  if(!entry.bytes || entry.size>65536) return null;
  try {
    const text=utf8.decode(entry.bytes);
    if(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/.test(text)) return null;
    return text;
  } catch { return null; }
}
export type Output={name:string;bytes:Uint8Array};
export function validateZip(rows:Output[]) {
  check(rows.length>0 && rows.length<=512);
  const files:Record<string,Uint8Array>=Object.create(null);
  const seen=new Map<string,string>();
  let total=0;
  for(const {name,bytes} of rows) {
    check(!name.endsWith('/') && name!=='__proto__' && bytes.length<=maxItem && (total+=bytes.length)<=maxBytes);
    const parts=partsOf(name);
    let path='';
    for(const [i,part] of parts.entries()) {
      path+=part;
      const key=path.toLowerCase(), dir=i<parts.length-1;
      if(dir) path+='/';
      check(!seen.has(key) || (dir && seen.get(key)===path));
      seen.set(key,path);
      check(seen.size<=512);
    }
    files[path]=bytes;
  }
  return files;
}
export function createZip(rows:Output[]) {
  const result=zipSync(validateZip(rows),{level:6});
  check(result.length<=maxBytes);
  return result;
}
export function choose(entries:Entry[], ids:string[]|'all') {
  const selected=ids==='all'?entries:ids.map(id=>{
    const entry=entries.find(e=>e.id===id); check(entry); return entry;
  });
  const rows=entries.filter((entry):entry is Entry & {bytes:Uint8Array}=>!!entry.bytes &&
    (ids==='all' || selected.some(s=>s.id===entry.id || s.isDirectory && entry.path.startsWith(s.path+'/'))));
  check(rows.length>0);
  return rows;
}
// Each SDK save picker grants exactly one destination. Never derive a destination from a path.
export async function exportFiles(rows:Output[],sdk:Pick<Files,'pickSave'|'writeStream'|'close'>,active:()=>boolean|Promise<boolean>=()=>true) {
  let saved=0;
  for(const {name,bytes} of rows) {
    check(partsOf(name).length===1 && !name.endsWith('/'));
    if(!await active()) break;
    const target=await sdk.pickSave(name);
    if(!target) break;
    try {
      if(!await active()) break;
      await sdk.writeStream(target,[bytes]); saved++;
    } finally { await sdk.close(target); }
  }
  return saved;
}
export type Action='extract'|'create_zip';
export type Request = {ticket:string; operation:'list'|'search'|'preview'|'archive_info'|Action; input:string; expires:number};
// Only preview reads a body. All paths and text are untrusted archive data.
export function query(entries:Entry[], {operation,input}:Request) {
  if(operation==='archive_info') {
    const files=entries.filter(e=>!e.isDirectory);
    return {files:files.length,directories:entries.length-files.length,bytes:files.reduce((n,e)=>n+e.size,0)};
  }
  if(operation==='extract' || operation==='create_zip') throw Error('User approval required');
  if(operation==='preview') {
    const entry=entries.find(e=>e.id===input);
    const text=entry && preview(entry);
    if(text==null) return {error:'Unknown ID or text unavailable'};
    const excerpt=text.slice(0,512).replace(/[\ud800-\udbff]$/,'');
    return {id:input,text:excerpt,truncated:text.length>excerpt.length,untrusted:true};
  }
  const needle=input.toLowerCase();
  const matches=operation==='search' ? entries.filter(e=>e.path.toLowerCase().includes(needle)) : entries;
  const start=operation==='list'?Number(input):0;
  const items=[];
  let budget=4500;
  for(const {id,path,isDirectory,size} of matches.slice(start,start+10)) {
    const row={id,path,isDirectory,size};
    budget-=new TextEncoder().encode(JSON.stringify(row)).length+1;
    if(budget<0) break;
    items.push(row);
  }
  return {items,matches:matches.length,total:entries.length,untrusted:true};
}
