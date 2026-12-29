'use client';
import {agent,agentActions} from '@mentalok.io/app-sdk/agent';
/** @module workarchive/App — live document, opt-in agent and user-approved exports. */
import {useEffect,useRef,useState} from 'react';
import {FileManager} from '@cubone/react-file-manager';
import {files,type FileHandle} from '@mentalok.io/app-sdk/files';
import {enable} from './bridge.js';
import {choose,createZip,validateZip,exportFiles,format,maxBytes,openArchive,preview,type Entry,type Output,type Action} from './archive.js';
import {ExportReview,type Review} from './ExportReview.js';
import {labels,localeOf,managerLocale} from './labels.js';

const standalone=import.meta.env.DEV && !('mentalokWeb' in globalThis);
const permissions={create:false,upload:false,move:false,copy:false,rename:false,download:false,delete:false};
const language=()=>localeOf(document.documentElement.lang || navigator.language);
async function read(file:FileHandle,limit=maxBytes) {
  const buffer=new Uint8Array(limit);
  let n=0;
  for await(const chunk of files.readStream(file)) {
    if(n+chunk.length>limit) throw Error('Too large');
    buffer.set(chunk,n); n+=chunk.length;
  }
  return buffer.slice(0,n);
}

export function App() {
  const [lang,setLang]=useState(language);
  const t=labels(lang);
  const [archive,setArchive]=useState<{name:string;entries:Entry[];format:string;archiveBytes:number}>();
  const [selected,setSelected]=useState<string[]>([]);
  const [draft,setDraft]=useState<Output[]>([]);
  const [review,setReview]=useState<Review>();
  const pending=useRef<Review|undefined>(undefined);
  function stage(next?:Review) { pending.current=next; setReview(next); }
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const live=useRef<Entry[]|undefined>(undefined);
  const shared=useRef<Awaited<ReturnType<typeof enable>>|undefined>(undefined);
  const [until,setUntil]=useState(0);
  useEffect(()=>{
    const observer=new MutationObserver(()=>setLang(language()));
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
    return ()=>{
      observer.disconnect(); live.current=undefined;
      void shared.current?.stop().catch(()=>{});
    };
  },[]);
  async function perform(action:()=>Promise<void>) {
    if(lock.current) throw Error('Busy');
    lock.current=true; setBusy(true); setMessage('');
    try { await action(); }
    catch(error) { setMessage(t.failed); throw error; }
    finally { lock.current=false; setBusy(false); }
  }
  async function load(file:FileHandle|File) {
    if('size' in file && file.size>maxBytes) throw Error('Too large');
    const bytes='handle' in file ? await read(file) : new Uint8Array(await file.arrayBuffer());
    const kind=format(bytes);
    if(/\.(tgz|gz)$/i.test(file.name) && kind!=='TAR.GZ') throw Error('Expected gzip');
    const entries=await openArchive(bytes);
    if(shared.current) await clear();
    stage(); live.current=entries; setSelected([]);
    setArchive({name:file.name,entries,format:kind,archiveBytes:bytes.length});
  }
  // Host owns onOpen handles. Only close handles acquired by our own pickers.
  useEffect(()=>files.onOpen(file=>perform(()=>load(file))),[lang]);
  async function pick(add=false) {
    const file=await files.pickOpen();
    if(!file) return;
    try {
      if(!add) return await load(file);
      if(draft.length>=512 || /[\\/]/.test(file.name)) throw Error('Invalid file');
      const next=[...draft,{name:file.name,bytes:await read(file,2*1024**2)}];
      validateZip(next);
      setDraft(next);
    } finally { await files.close(file); }
  }
  function prepare(operation:Action,ids:string[]|'all',agent=false) {
    if(!live.current || pending.current) throw Error('Busy');
    const rows=choose(live.current,ids).map(e=>({name:e.path.slice(1),bytes:e.bytes}));
    stage({operation,rows,agent});
    return {status:'awaiting_user_confirmation',files:rows.length,saved:false};
  }
  async function accept(notify:boolean) {
    if(!review || pending.current!==review || document.hidden) return;
    stage();
    const grant=shared.current;
    const active=async()=>!review.agent || !!grant && shared.current===grant && await grant.owns();
    if(!await active()) throw Error('Expired');
    const rows=review.operation==='create_zip' ? [{name:'archive.zip',bytes:createZip(review.rows)}]
      : review.rows.map(row=>({...row,name:row.name.split('/').at(-1)!}));
    const saved=await exportFiles(rows,files,active);
    if(review.draft && saved) setDraft([]);
    const summary=`${t.saved}: ${saved}/${rows.length}`;
    setMessage(summary);
    if(notify&&!review.agent&&saved>0&&saved===rows.length&&!document.hidden){
      try{await agent.sendMessage({message:`WorkArchive: export complete (${saved}). Acknowledge only.`});}
      catch{setMessage(`${summary} · Agent: ${t.failed}`);}
    }
  }
  function ended() {
    if(pending.current?.agent) stage();
    shared.current=undefined; setUntil(0); setMessage('');
  }
  async function clear() { await shared.current?.stop(); ended(); }
  async function startSharing() {
    if(!archive || shared.current) return;
    shared.current=await enable(()=>live.current,ended,{
      info:{format:archive.format,archiveBytes:archive.archiveBytes},
      stage:({operation,input})=>{
        if(lock.current || pending.current) return {status:'busy'};
        if(operation!=='extract' && operation!=='create_zip') return {status:'invalid'};
        try { return prepare(operation,input==='all'?'all':input.split(','),true); }
        catch { return {error:'Unknown IDs or no files'}; }
      },
    });
    setUntil(shared.current.until);
  }
  const run=(action:()=>Promise<void>)=>void perform(action).catch(()=>{});
  const disabled=busy || !!review;
  return <main lang={lang}>
    <header><h1>WorkArchive</h1>
      {!standalone&&archive&&<button className="action" disabled={disabled} onClick={()=>{
        const rows=archive.entries.filter(e=>!selected.length||selected.includes(e.id));
        agentActions({context:[{type:'selection',title:archive.name,range:`${archive.format} · ${rows.length}`,text:rows.map(e=>JSON.stringify([e.path,e.isDirectory?'folder':e.size])).join('\n')}],
          actions:['Summarize the directory structure','Suggest folders by file type','Identify the largest files','Make a file inventory table','Find likely contracts and invoices by filename','Create an Excel inventory']});
      }}>AI · {selected.length||archive.entries.length}</button>}
      {!standalone && archive && (until ? <button className="action" disabled={busy} onClick={()=>run(clear)}>{t.stop}</button>
          : <button className="action" disabled={disabled} onClick={()=>run(startSharing)}>{t.share}</button>)}
      {standalone ? <label className="action primary">{t.open}<input hidden type="file" disabled={busy} accept=".zip,.tar,.tgz,.tar.gz,.gz" onChange={event=>{
        const file=event.target.files?.[0]; event.target.value=''; if(file) run(()=>load(file));
      }}/></label> : <button className="action primary" disabled={disabled} onClick={()=>run(()=>pick())}>{t.open}</button>}
    </header>
    {!standalone && <header>
      <button className="action" disabled={disabled} onClick={()=>run(()=>pick(true))}>+ {t.add}</button>
      {draft.length>0 && <><small>{draft.map(row=>row.name).join(', ')}</small>
        <button className="action" disabled={disabled} onClick={()=>stage({operation:'create_zip',rows:draft,draft:true})}>{t.zip} ({draft.length})</button>
        <button className="action" disabled={disabled} onClick={()=>setDraft([])}>{t.clear}</button></>}
    </header>}
    <p role="status">{busy?t.busy:message} {until?`${t.until} ${new Date(until).toLocaleTimeString(lang)}`:''}</p>
    {review && <ExportReview review={review} t={t} accept={notify=>run(()=>accept(notify))} cancel={()=>stage()}/>}
    {!archive ? <section><h2>{t.empty} · ZIP / TAR / TGZ / TAR.GZ</h2><p>{t.limit}</p><p>UTF-8 ≤ 64 KiB</p></section> : <>
      <p><bdi>{archive.name}</bdi> · {archive.format} · {archive.archiveBytes} B · {t.files}: {archive.entries.filter(e=>!e.isDirectory).length}</p>
      {!standalone && <header>
        <button className="action" disabled={disabled || !selected.length} onClick={()=>run(async()=>{prepare('extract',selected);})}>{t.extract}</button>
        <button className="action" disabled={disabled} onClick={()=>run(async()=>{prepare('extract','all');})}>{t.all}</button>
        <button className="action" disabled={disabled} onClick={()=>run(async()=>{prepare('create_zip',selected.length?selected:'all');})}>{t.zip}{selected.length?' · '+t.selection:''}</button>
      </header>}
      <div className="manager"><FileManager key={archive.entries[0]?.id??'empty'} language={managerLocale[lang]} files={archive.entries} layout="list" height="max(320px, calc(100vh - 260px))" permissions={permissions}
        onSelectionChange={items=>setSelected(archive.entries.filter(e=>items.some(item=>item.path===e.path)).map(e=>e.id))}
        enableFilePreview filePreviewComponent={item=>{
          const entry=archive.entries.find(e=>e.path===item.path);
          return <pre className="preview">{(entry && preview(entry))??t.preview}</pre>;
        }}/></div>
    </>}
  </main>;
}
