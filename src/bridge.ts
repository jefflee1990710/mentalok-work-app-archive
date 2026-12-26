/** @module workarchive/bridge — only a registered visible owner can serve live reads. */
import {workflow} from '@mentalok.io/app-sdk/workflow';
import {onLifecycle} from '@mentalok.io/app-sdk/web';
import {query,type Entry,type Request} from './archive.js';
type Handlers={info:{format:string;archiveBytes:number};stage:(request:Request)=>object};

type View={token:string;until:number};
type Grant={views:View[];request?:Request;response?:{until:number}};
export async function enable(current:()=>Entry[]|undefined,ended:()=>void,handlers:Handlers) {
  const documentEntries=current();
  if(document.hidden || !documentEntries) throw Error('View unavailable');
  // A fresh token even on re-sharing the same document prevents replay across grants.
  const token=crypto.randomUUID();
  let stopped=false, timer:number, expiry:number, until=0;
  const unsubscribe=onLifecycle(state=>{ if(state!=='visible') close(); });
  async function stop() {
    stopped=true;
    clearTimeout(timer);
    clearTimeout(expiry);
    window.removeEventListener('pagehide',close);
    document.removeEventListener('visibilitychange',hide);
    unsubscribe();
    await workflow.run({operation:'leave',input:{token}});
  }
  function close() {
    if(stopped) return;
    void stop().catch(()=>{});
    ended();
  }
  function hide() { if(document.hidden) close(); }
  async function poll() {
    try {
      const grant=await workflow.state() as Grant|null;
      if(stopped) return;
      const entries=current();
      if(document.hidden || entries!==documentEntries || !entries || grant?.views?.length!==1 ||
        grant.views[0].token!==token || grant.views[0].until!==until || Date.now()>=until) return close();
      const request=grant.request;
      if((grant.response && grant.response.until<=Date.now()) || (request && request.expires<=Date.now())) {
        await workflow.run({operation:'expire',input:{token}});
      } else if(request && !grant.response) {
        const result=request.operation==='extract' || request.operation==='create_zip'
          ? handlers.stage(request)
          : request.operation==='archive_info'?{...handlers.info,...query(entries,request)}:query(entries,request);
        const reply=await workflow.run({operation:'finish',input:{token,ticket:request.ticket,result}}) as {status?:string};
        if(reply?.status!=='ok' && !stopped) close();
      }
    } catch { if(!stopped) close(); }
    finally { if(!stopped) timer=window.setTimeout(poll,300); }
  }
  window.addEventListener('pagehide',close);
  document.addEventListener('visibilitychange',hide);
  try {
    // A read-only sibling gets {readonly:true}, not a rejected promise.
    const reply=await workflow.run({operation:'register',input:{token}}) as View & {status?:string};
    if(reply?.status!=='ok' || reply.token!==token || !Number.isFinite(reply.until) || reply.until<=Date.now() ||
      stopped || document.hidden || current()!==documentEntries) throw Error('No active editor lease');
    until=reply.until;
    expiry=window.setTimeout(close,until-Date.now());
    timer=window.setTimeout(poll,100);
    async function owns() {
      const grant=await workflow.state() as Grant|null;
      return !stopped && !document.hidden && current()===documentEntries && Date.now()<until &&
        grant?.views?.length===1 && grant.views[0].token===token && grant.views[0].until===until;
    }
    return {stop,until,owns};
  } catch(error) {
    await stop().catch(()=>{});
    throw error;
  }
}
