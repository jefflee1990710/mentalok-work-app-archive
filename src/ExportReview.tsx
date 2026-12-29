/** @module workarchive/ExportReview — no save picker opens until the user approves the exact set. */
import {useState} from 'react';
import type {Action,Output} from './archive.js';
import type {labels} from './labels.js';
export type Review={operation:Action;rows:Output[];agent?:boolean;draft?:boolean};
export function ExportReview({review,t,accept,cancel}:{review:Review;t:ReturnType<typeof labels>;accept:(notify:boolean)=>void;cancel:()=>void}) {
  const [notify,setNotify]=useState(false);
  return <aside role="region" aria-label={t.confirm}>
    <strong>{review.agent?'Agent · ':''}{review.operation==='extract'?t.extract:t.zip} · {t.files}: {review.rows.length}</strong>
    <ol>{review.rows.map(row=><li key={row.name}><bdi>{row.name}</bdi> · {row.bytes.length} B</li>)}</ol>
    {review.operation==='extract' && <p>{t.notice}</p>}
    {!review.agent&&<label><input type="checkbox" checked={notify} onChange={e=>setNotify(e.target.checked)}/>
      {/^zh/i.test(document.documentElement.lang||navigator.language)?'全部匯出後通知 Agent（只傳數量，可能產生費用）':'Notify Agent after full export (count only, may incur costs)'}</label>}
    <button className="action primary" onClick={()=>accept(!review.agent&&notify)}>{t.confirm}</button> <button className="action" onClick={cancel}>{t.cancel}</button>
  </aside>;
}
