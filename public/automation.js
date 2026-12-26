/** @module workarchive/automation — bind every query and answer to one visible document. */
function run({operation,input,state,runId}) {
  const now=Date.now();
  const reply=(output,next=state)=>({output,state:next});
  const status=value=>reply({status:value});
  const uuid=value=>typeof value==='string' && /^[a-f0-9-]{36}$/.test(value);
  const views=Array.isArray(state?.views)?state.views.filter(v=>Number.isFinite(v?.until)&&v.until>now):[];
  if(operation==='register') {
    if(views.length) return status('busy');
    if(!uuid(input?.token)) return status('invalid');
    const view={token:input.token,until:now+60000};
    return reply({status:'ok',...view},{views:[view]});
  }
  if(views.length!==1 || !uuid(views[0].token)) return reply({status:'disabled'},null);
  const {token,until}=views[0];
  const grant={views};
  const internal=['leave','finish','expire'].includes(operation);
  let args=input;
  if(!internal) {
    if(input==='') return reply({token,until});
    if(typeof input!=='string' || input.length>1024) return status('invalid');
    try { args=JSON.parse(input); } catch { return status('invalid'); }
  }
  if(args?.token!==token) return status('expired');
  if(operation==='leave') return reply({status:'ok'},null);
  if(!(state.request?.expires>now) && !(state.response?.until>now)) state=grant;
  if(operation==='expire') return status('ok');
  const request=state.request;
  if(operation==='finish') {
    if(!request || args.ticket!==request.ticket) return status('expired');
    if(!args.result || JSON.stringify(args.result).length>5000) return status('invalid');
    // Leave the answer long enough for the host's 100 ms poll. Manual tickets are single-use.
    const response={id:request.ticket,output:args.result,manual:request.manual,
      until:request.manual?request.expires:Math.min(until,now+1000)};
    return reply({status:'ok'},{views,response});
  }
  if(operation==='result') {
    if(request?.manual && request.ticket===args.ticket) return reply({status:'pending',ticket:args.ticket});
    if(!state.response?.manual || state.response.id!==args.ticket) return status('expired');
    return reply(state.response.output,grant);
  }
  if(request || state.response) return status('busy');
  let value;
  if(operation==='list' && (args.offset===undefined || Number.isInteger(args.offset) && args.offset>=0 && args.offset<=512)) value=String(args.offset??0);
  if(operation==='search' && typeof args.query==='string' && args.query.length<=100) value=args.query.trim();
  if(operation==='preview' && typeof args.id==='string' && /^[a-f0-9-]{36}:\d{1,3}$/.test(args.id)) value=args.id;
  if(operation==='archive_info' && Object.keys(args).every(k=>['token','async'].includes(k))) value='info';
  if(['create_zip','extract'].includes(operation) && Object.keys(args).every(k=>['token','async','all','ids'].includes(k))) {
    if(args.all===true && args.ids===undefined) value='all';
    if(args.all===undefined && Array.isArray(args.ids) && args.ids.length>0 && args.ids.length<=16 &&
      args.ids.every(id=>typeof id==='string' && /^[a-f0-9-]{36}:\d{1,3}$/.test(id))) value=args.ids.join(',');
  }
  if(!value) return status('invalid');
  const manual=args.async===true;
  const expires=Math.min(until,now+10000);
  return reply(manual?{status:'pending',ticket:runId}:{awaitEditor:runId},
    {views,request:{operation,input:value,ticket:runId,manual,expires}});
}
