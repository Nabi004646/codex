const origin = 'https://freeresourceatlas.com';

export const properties={google:'sc-domain:freeresourceatlas.com',bing:'https://freeresourceatlas.com'};
const dayMs=86400000;
export function offsetDay(day,offset){
 return new Date(Date.parse(day+'T00:00:00Z')+offset*dayMs).toISOString().slice(0,10);
}
function dayValid(day){
 return typeof day==='string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && offsetDay(day,0)===day;
}
function canonicalPath(url){
 try{
  const u=new URL(url);
  if(u.href!==origin+u.pathname || /^\/(?:admin|api|preview)(\/|$)/.test(u.pathname))return null;
  return u.pathname;
 }catch{return null;}
}
function metrics(row){
 const {clicks,impressions}=row;
 if(!Number.isSafeInteger(clicks)||!Number.isSafeInteger(impressions)||clicks<0||impressions<0)throw Error('Invalid search metrics');
 const position=row.position;
 if(position!=null&&(!Number.isFinite(position)||position<0))throw Error('Invalid average position');
 return {clicks,impressions,position:impressions&&position>0?position:null};
}
function reportRows(report){
 if(report?.status!=='done'||!Array.isArray(report.data))throw Error('Incomplete provider response');
 if(report.total_rows!=null && (!Number.isSafeInteger(report.total_rows)||report.total_rows<report.data.length))throw Error('Invalid report row count');
 return report.data;
}
function topRows(report,withQuery,limit){
 const rows=reportRows(report);
 const ranked=[];
 for(const row of rows){
  const path=canonicalPath(row.page);
  if(!path)continue;
  const item={path,...metrics(row)};
  if(withQuery){
   if(item.impressions<5)continue;
   const query=typeof row.query==='string'?row.query.trim():'';
   if(!query||query.length>160)continue;
   item.query=query;
  }
  ranked.push(item);
 }
 ranked.sort((a,b)=>b.impressions-a.impressions||b.clicks-a.clicks||a.path.localeCompare(b.path));
 return {items:ranked.slice(0,limit),partial:ranked.length>limit||(report.total_rows??rows.length)>rows.length};
}

// The ingestion job supplies one engine and one complete seven-day window.
// No table write is produced if any requested provider report failed.
export function prepareWindow(input){
 const {engine,property,start,end,observedAt}=input;
 const bingAlias=engine==='bing' && (property===`${origin}/` || property==='https://www.freeresourceatlas.com');
 if(!Object.hasOwn(properties,engine) || (property!==properties[engine] && !bingAlias))throw Error('Unexpected search property');
 if(!dayValid(start)||!dayValid(end)||offsetDay(start,6)!==end)throw Error('Expected seven consecutive reporting dates');
 if(typeof observedAt!=='string'||!Number.isFinite(Date.parse(observedAt)))throw Error('Missing observation timestamp');
 const timestamp=new Date(observedAt).toISOString();
 if(end>offsetDay(timestamp.slice(0,10),-3))throw Error('Window is inside the three-day reporting delay');
 const totals=reportRows(input.totals);
 if(totals.length>1||(input.totals.total_rows??totals.length)!==totals.length)throw Error('Expected a site total without dimensions');
 if(engine==='bing'&&totals.some(row=>row.site!==property))throw Error('Unexpected Bing site');
 const payload={start,end,property,totals:totals.length?metrics(totals[0]):null,pages:[],queries:[]};
 if(engine==='google'){
  const pages=topRows(input.pages,false,150);
  const queries=topRows(input.queries,true,100);
  if(!totals.length&&(pages.items.length||queries.items.length))throw Error('Missing site total alongside detailed rows');
  Object.assign(payload,{pages:pages.items,queries:queries.items,partial:pages.partial||queries.partial});
 }
 const sql=`INSERT INTO search_windows(engine,end_day,observed_at,state,payload) VALUES(?,?,?,?,?)
 ON CONFLICT(engine,end_day) DO UPDATE SET observed_at=excluded.observed_at,state=excluded.state,payload=excluded.payload
 WHERE excluded.observed_at>=search_windows.observed_at AND (excluded.state='reported' OR search_windows.state='empty')`;
 return {sql,params:[engine,end,timestamp,totals.length?'reported':'empty',JSON.stringify(payload)]};
}

const ctr=m=>m?.impressions?100*m.clicks/m.impressions:null;
function percentage(value){return value==null?'—':value.toFixed(1)+'%';}
function plural(n,one,many){return n+' '+(n===1?one:many);}
function counts(m){return m?plural(m.clicks,'click','clicks')+' / '+plural(m.impressions,'impression','impressions')+' · CTR '+percentage(ctr(m)):'No rows returned';}
function changeLabel(a,b){return (a-b>0?'+':'')+(a-b);}

export function opportunities(current,prior){
 if(!current?.totals)return [];
 const previous=new Map((prior?.pages||[]).map(row=>[row.path,row]));
 const queue=[];
 for(const page of current.pages){
  const old=previous.get(page.path);
  if(!old||Math.min(page.impressions,old.impressions)<50||page.position==null||old.position==null)continue;
  if(Math.abs(page.position-old.position)<=2 && ctr(old)-ctr(page)>=2 && old.clicks-page.clicks>=3){
   queue.push({path:page.path,reason:'Review a click-through decline',evidence:counts(old)+' → '+counts(page)+'. Average position moved from '+old.position.toFixed(1)+' to '+page.position.toFixed(1)+'.',action:'Compare the result title and description with the searches landing here.',volume:page.impressions,priority:2});
  }
 }
 for(const row of current.queries){
  if(row.impressions<30||row.position==null||row.position<4||row.position>20||ctr(row)>3)continue;
  const brand=/\bfreeresourceatlas\b/i.test(row.query);
  queue.push({path:row.path,reason:brand?'Review the branded search result':'Review a search with existing visibility',evidence:'“'+row.query+'” · '+counts(row)+' · average position '+row.position.toFixed(1)+'.',action:brand?'Check whether the search result clearly identifies FreeResourceAtlas and the resource directory.':'Check that the page answers this query and that a relevant guide links to it.',volume:row.impressions,priority:1});
 }
 queue.sort((a,b)=>b.priority-a.priority||b.volume-a.volume);
 const seen=new Set();
 return queue.filter(item=>{if(seen.has(item.path))return false;seen.add(item.path);return true;}).slice(0,8);
}

export function measurement(change,windows,today){
 const beforeEnd=offsetDay(change.shipped_day,-1),afterEnd=offsetDay(change.shipped_day,7);
 const comparison=beforeEnd+' and '+afterEnd;
 const before=windows.get('google/'+beforeEnd),after=windows.get('google/'+afterEnd);
 const baseline=before?.pages.find(row=>row.path===change.path);
 const observed=after?.pages.find(row=>row.path===change.path);
 if(today<offsetDay(afterEnd,3))return 'Follow-up due '+offsetDay(afterEnd,3)+' using finalized data.';
 if(!baseline||!observed)return 'Incomplete page data for the weeks ending '+comparison+'.';
 const difference=changeLabel(observed.clicks,baseline.clicks)+' clicks';
 return counts(baseline)+' → '+counts(observed)+' ('+difference+'). Weeks ending '+comparison+'.'+(Math.min(baseline.impressions,observed.impressions)<30?' Low volume.':'');
}

export function changeRecord(path,note){
 if(typeof path!=='string'||path.length>300||!path.startsWith('/')||canonicalPath(origin+path)!==path||path.startsWith('//'))return null;
 if(typeof note!=='string'||!note.trim()||note.trim().length>220)return null;
 return {path,note:note.trim()};
}
