/** @module workarchive/ExportReview — no save picker opens until the user approves the exact set. */
import type {Action,Output} from './archive.js';
import type {labels} from './labels.js';
export type Review={operation:Action;rows:Output[];agent?:boolean;draft?:boolean};
export function ExportReview({review,t,accept,cancel}:{review:Review;t:ReturnType<typeof labels>;accept:()=>void;cancel:()=>void}) {
  return <aside role="region" aria-label={t.confirm}>
    <strong>{review.agent?'Agent · ':''}{review.operation==='extract'?t.extract:t.zip} · {t.files}: {review.rows.length}</strong>
    <ol>{review.rows.map(row=><li key={row.name}><bdi>{row.name}</bdi> · {row.bytes.length} B</li>)}</ol>
    {review.operation==='extract' && <p>{t.notice}</p>}
    <button className="action primary" onClick={accept}>{t.confirm}</button> <button className="action" onClick={cancel}>{t.cancel}</button>
  </aside>;
}
