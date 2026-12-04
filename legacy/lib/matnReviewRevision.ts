import {createHash} from 'node:crypto';

/** PostgreSQL JSONB can reorder object properties between requests. */
export function matnReviewRevision(...reviewed:unknown[]){
 return createHash('sha256').update(JSON.stringify(reviewed,(_,value)=>
  value && typeof value==='object' && !Array.isArray(value)
   ? Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]]))
   : value
 )).digest('hex');
}
