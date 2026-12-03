import TemplateStaging from './TemplateStaging';
import TemplateRelease from './TemplateRelease';
import SubmissionQueue from './SubmissionQueue';
import {useAdminDialog} from './useAdminDialog';
import AdminCatalogSearch from './AdminCatalogSearch';
import discovery from '../data/discovery-runtime.json';
import {findAdminRecord,saveAndReadResource,confirmPublicResource,discoveryDraft,publicationIssues} from './admin-record-sync.mjs';
import FeatureStatus from './FeatureStatus';
import SearchConsoleReport from './SearchConsoleReport';
import DownloadManager from './DownloadManager';
import AdminDiscoveryImport from './AdminDiscoveryImport';
import {TAXONOMY} from './config.mjs';
import SeoWorkspace from './SeoWorkspace';
import CatalogProgress from './CatalogProgress';
import PasswordSettings from './PasswordSettings';
import {useEffect,useRef,useState} from 'react';
import {flushSync} from 'react-dom';
import {
 ArrowDownToLine, BookOpen, ClipboardList, Files, LayoutDashboard, Plus,
 Radio, RefreshCw, Search, Settings, ShieldCheck, Upload, X,
} from 'lucide-react';
import {boundedFetch,assertCurrentSession,safeAuthError,revokeProviderSession,leavesAdminDocument} from './network.mjs';
import {createClient} from '@supabase/supabase-js';
import config from '../config/backend.public.json';
import {Mark} from './Icons';
import {ADMIN_CATEGORIES,importBatches,digest} from './admin-normalize.mjs';
import TapKeyboard from './TapKeyboard';
import './admin.css';
const endpoint=config.url+'/functions/v1/atlas-admin';
function newClient(signal:AbortSignal){return createClient(config.url,config.publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>boundedFetch(input,init,{signal,timeout:String(typeof input==='string'?input:input instanceof Request?input.url:input).includes('/storage/v1/')?60000:15000})}});}
export default function AdminPanel(){
 const [phase,setPhase]=useState('login'),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[code,setCode]=useState(''),[qr,setQr]=useState(''),[factor,setFactor]=useState(''),[nonce,setNonce]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[remaining,setRemaining]=useState(0),[keyboard,setKeyboard]=useState<'email'|'password'|'code'|''>('');
 const operation=useRef(false);
 const client=useRef<any>(null),grant=useRef(''),token=useRef(''),deadline=useRef(0),lastRequest=useRef(0),generation=useRef(0),abort=useRef(new AbortController());
 function releaseAccess(){
  operation.current=false;
  const prior={authorization:token.current,grant:grant.current,action:'revoke'};generation.current++;abort.current.abort();abort.current=new AbortController();const oldClient=client.current;client.current=null;grant.current='';token.current='';deadline.current=0;
  if(prior.authorization&&prior.grant){const body=JSON.stringify(prior);try{if(!navigator.sendBeacon(endpoint,new Blob([body],{type:'text/plain;charset=UTF-8'})))void fetch(endpoint,{method:'POST',body,headers:{'Content-Type':'text/plain'},keepalive:true}).catch(()=>{});}catch{}}
  void oldClient?.auth.stopAutoRefresh().catch(()=>{});
  void revokeProviderSession(prior.authorization,{url:config.url,publishableKey:config.publishableKey});
 }
 function lock(message='Admin locked. Sign in and verify your authenticator again.'){
  releaseAccess();
  flushSync(()=>{setPhase('login');setKeyboard('');setPassword('');setCode('');setQr('');setNonce('');setFactor('');setBusy(false);setError(message);});
 }
 useEffect(()=>{const initialHref=window.location.href,hide=()=>{if(document.hidden)lock();},leave=()=>lock(),history=()=>{if(leavesAdminDocument(initialHref,window.location.href))lock();},timer=setInterval(()=>{if(grant.current){const seconds=Math.max(0,Math.floor((Math.min(deadline.current,lastRequest.current+300000)-Date.now())/1000));setRemaining(seconds);if(!seconds)lock();}},1000);document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',leave);window.addEventListener('popstate',history);return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',leave);window.removeEventListener('popstate',history);releaseAccess();};},[]);
 async function call(action:string,payload:any={},extra:any={}){
  const active=client.current,current=generation.current;
  assertCurrentSession(active,client.current,current,generation.current);
  const session=(await active.auth.getSession()).data.session;
  assertCurrentSession(active,client.current,current,generation.current);
  if(!session)throw Error('Sign in again.');
  token.current=session.access_token;
  const operations=action.startsWith('ops_');
  const response=await boundedFetch(operations?config.url+'/rest/v1/rpc/atlas_admin_operations':endpoint,{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify(operations?{p_action:action.slice(4),p_grant_hash:await digest(grant.current),p_data:payload}:{action,payload,grant:grant.current||undefined,...extra}),cache:'no-store'},{signal:abort.current.signal});
  const result=await response.json().catch(()=>{throw Error('The admin service returned an incomplete response. Please try again.');});
  assertCurrentSession(active,client.current,current,generation.current);
  if(!response.ok){if(response.status===401||['AUTH_CHECK_REQUIRED','42501'].includes(result.code))lock('Security check required. Sign in again.');throw Error(result.error||(result.code==='40001'?'This record changed. Refresh before saving.':operations?'The operations service could not complete the request. Refresh to try again.':'The operation failed.'));}
  if(grant.current)lastRequest.current=Date.now();
  return result;
 }
 async function transferTemplate(action:string,file?:File,meta?:any){
  const active=client.current,version=generation.current;assertCurrentSession(active,client.current,version,generation.current);
  await call('ops_health');
  if(action==='stage-pack'||action==='release-v2'){
   const releasing=action==='release-v2';
   const response=await boundedFetch(config.url+'/functions/v1/'+(releasing?'atlas-release-originals':'atlas-stage-originals'),{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+token.current,'Content-Type':'application/json'},body:JSON.stringify({offset:meta.offset,count:releasing?4:20,grant_hash:await digest(grant.current),...(releasing?{approved:true,license:'CC BY 4.0'}:{})})},{signal:abort.current.signal,timeout:releasing?90000:60000});
   const result=await response.json();assertCurrentSession(active,client.current,version,generation.current);
   if(!response.ok){if(response.status===403)lock('Security check required. Sign in again.');throw Error(result.error||(releasing?'Original release could not finish.':'Private staging could not finish.'));}
   lastRequest.current=Date.now();return result;
  }
  const bucket=active.storage.from('fra-template-drafts');
  if(action==='download'){const {data,error}=await bucket.download('review-packs/native-templates-20261113.zip');assertCurrentSession(active,client.current,version,generation.current);if(error)throw Error('The private review pack could not be downloaded. Check its Storage upload.');return data;}
  if(!file||!meta||file.size!==meta.bytes||await digest(new Uint8Array(await file.arrayBuffer()))!==meta.sha256)throw Error('The original checksum or size does not match '+(file?.name||'this file')+'.');
  const uploaded=await bucket.upload(meta.object_path,file,{contentType:meta.content_type,upsert:false});
  assertCurrentSession(active,client.current,version,generation.current);
  if(uploaded.error&&String(uploaded.error.statusCode)!=='409'&&!/already exists|duplicate/i.test(uploaded.error.message))throw Error('Upload failed for '+file.name+'. Select the files again to resume.');
  const verified=await bucket.download(meta.object_path);assertCurrentSession(active,client.current,version,generation.current);
  if(verified.error||verified.data.size!==meta.bytes||await digest(new Uint8Array(await verified.data.arrayBuffer()))!==meta.sha256)throw Error('Stored-file verification failed for '+file.name+'.');
  return call('ops_template_register',{resource_id:meta.resource_id,object_key:meta.object_path,format:meta.format,version:meta.version,bytes:meta.bytes,sha256:meta.sha256});
 }
 async function signIn(e:any){
  e.preventDefault();if(operation.current)return;operation.current=true;const current=++generation.current;
  abort.current.abort();abort.current=new AbortController();
  const active=newClient(abort.current.signal);client.current=active;token.current='';grant.current='';
  setBusy(true);setError('');
  try{
   const {data,error}=await active.auth.signInWithPassword({email:email.trim(),password});
   assertCurrentSession(active,client.current,current,generation.current);
   setPassword('');
   if(error){if(error.code==='invalid_credentials')throw Error('Email or password was not accepted.');throw error;}
   if(!data.session)throw Error('Sign-in did not return a session. Please try again.');
   token.current=data.session.access_token;
   await call('owner');
   assertCurrentSession(active,client.current,current,generation.current);
   const factors=await active.auth.mfa.listFactors();
   assertCurrentSession(active,client.current,current,generation.current);
   if(factors.error)throw Error('Could not read authenticator settings. Please try again.');
   setFactor(factors.data.totp[0]?.id||'');setKeyboard('');setPhase('factor');
  }catch(error){if(current===generation.current){void active.auth.signOut({scope:'local'}).catch(()=>{});client.current=null;token.current='';setError(safeAuthError(error));}}
  finally{if(current===generation.current){operation.current=false;setPassword('');setBusy(false);}}
 }
 async function enroll(){
  if(operation.current)return;operation.current=true;setBusy(true);setError('');const current=generation.current,active=client.current;
  try{
   assertCurrentSession(active,client.current,current,generation.current);
   const factors=await active.auth.mfa.listFactors();
   assertCurrentSession(active,client.current,current,generation.current);
   if(factors.error)throw Error('Could not read authenticator settings.');
   for(const f of factors.data?.all||[])if(f.factor_type==='totp'&&f.status==='unverified'){
    const removed=await active.auth.mfa.unenroll({factorId:f.id});assertCurrentSession(active,client.current,current,generation.current);if(removed.error)throw Error('Could not restart authenticator setup.');
   }
   const {data,error}=await active.auth.mfa.enroll({factorType:'totp',friendlyName:'FreeResourceAtlas admin'});
   assertCurrentSession(active,client.current,current,generation.current);
   if(error)throw error;
   setFactor(data.id);const q=data.totp.qr_code;setQr(q.startsWith('data:image/')?q:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(q));
  }catch(error){if(current===generation.current)setError(safeAuthError(error));}
  finally{if(current===generation.current){operation.current=false;setBusy(false);}}
 }
 async function verify(e:any){
  e.preventDefault();if(operation.current)return;operation.current=true;setBusy(true);setError('');const current=generation.current,active=client.current;
  try{
   let n=nonce;if(!n){n=(await call('challenge',{}, {factor_id:factor})).nonce;assertCurrentSession(active,client.current,current,generation.current);setNonce(n);}
   const result=await call('verify',{}, {nonce:n,code});
   assertCurrentSession(active,client.current,current,generation.current);
   const saved=await active.auth.setSession(result.session);
   assertCurrentSession(active,client.current,current,generation.current);
   if(saved.error)throw saved.error;
   token.current=result.session.access_token;grant.current=result.grant;deadline.current=new Date(result.expires_at).getTime();lastRequest.current=Date.now();setCode('');setNonce('');setQr('');setRemaining(300);setKeyboard('');setPhase('dashboard');
  }catch(error){if(current===generation.current){setNonce('');setError(safeAuthError(error));}}
  finally{if(current===generation.current){operation.current=false;setCode('');setBusy(false);}}
 }
 async function changePassword(values:any){
  const version=generation.current,active=client.current;
  const challenge=await call('challenge',{}, {factor_id:factor});
  const verified=await call('verify',{}, {nonce:challenge.nonce,code:values.code});
  assertCurrentSession(active,client.current,version,generation.current);
  const saved=await active.auth.setSession(verified.session);
  assertCurrentSession(active,client.current,version,generation.current);
  if(saved.error)throw Error('Sign in again.');
  token.current=verified.session.access_token;grant.current=verified.grant;deadline.current=new Date(verified.expires_at).getTime();lastRequest.current=Date.now();
  const result=await call('password_change',{current_password:values.current_password,new_password:values.new_password,answer:values.answer});
  if(result.changed)lock(result.provider_sessions_revoked?'Password changed. Sign in again with your new password and authenticator.':'Password changed and admin grants locked. Sign in again; provider-wide sign-out could not be confirmed.');
 }
 function insertKey(text:string){if(keyboard==='email')setEmail(v=>v+text);if(keyboard==='password')setPassword(v=>v+text);if(keyboard==='code')setCode(v=>(v+text).replace(/\D/g,'').slice(0,6));}
 function clearKey(){if(keyboard==='email')setEmail('');if(keyboard==='password')setPassword('');if(keyboard==='code')setCode('');}
 function backspaceKey(){const trim=(s:string)=>Array.from(s).slice(0,-1).join('');if(keyboard==='email')setEmail(trim);if(keyboard==='password')setPassword(trim);if(keyboard==='code')setCode(trim);}
 return <div className="atlas-admin"><header className="site-header"><a className="wordmark" href="/" onClick={()=>lock()}><Mark/><span>FreeResourceAtlas</span></a><p>Private administration</p><nav><a href="/" onClick={()=>lock()}>View library</a>{phase!=='login'&&<button onClick={()=>lock()}>Lock &amp; sign out</button>}</nav></header>{phase==='login'?<main className="admin-gate"><p className="eyebrow">OWNER ACCESS</p><h1>Admin sign in</h1><p>Use your owner account, then verify your authenticator. Leaving this page locks access.</p><form onSubmit={signIn} aria-busy={busy}><label>Email<input type="email" name="email" autoComplete="username" disabled={busy} onFocus={()=>{if(keyboard)setKeyboard('email');}} required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" name="password" autoComplete="current-password" disabled={busy} onFocus={()=>{if(keyboard)setKeyboard('password');}} required value={password} onChange={e=>setPassword(e.target.value)}/></label>{!keyboard?<button className="tap-keyboard-toggle" type="button" disabled={busy} onClick={()=>setKeyboard('email')}>Keyboard not opening? Use on-screen keys</button>:keyboard!=='code'&&<TapKeyboard field={keyboard} fields={['email','password']} disabled={busy} onField={setKeyboard} onInsert={insertKey} onBackspace={backspaceKey} onClear={clearKey} onClose={()=>setKeyboard('')}/>}
<button className="primary-button" disabled={busy}>{busy?'Checking…':'Continue'}</button><p className="admin-request-status" role="status">{busy?'Connecting securely. You can retry if the connection times out.':''}</p></form>{error&&<p role="alert">{error}</p>}</main>:phase==='factor'?<main className="admin-gate"><p className="eyebrow">AUTHENTICATOR CHECK</p><h1>{factor?'Verify your authenticator':'Set up two-factor authentication'}</h1>{!factor?<><p>Add an authenticator before accessing administration.</p><button className="primary-button" disabled={busy} onClick={enroll}>Set up authenticator</button></>:<>{qr&&<><p>Scan this code in your authenticator app. Keep it private.</p><img className="mfa-qr" src={qr} alt="Authenticator enrollment QR code"/></>}<form onSubmit={verify} aria-busy={busy}><label>Authenticator code<input name="code" type="text" disabled={busy} autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}/></label>{keyboard==='code'?<TapKeyboard field="code" fields={['code']} disabled={busy} onField={setKeyboard} onInsert={insertKey} onBackspace={backspaceKey} onClear={clearKey} onClose={()=>setKeyboard('')}/>:<button className="tap-keyboard-toggle" type="button" disabled={busy} onClick={()=>setKeyboard('code')}>Use on-screen number keys</button>}
<button className="primary-button" disabled={busy}>{busy?'Verifying…':'Unlock admin'}</button></form><button className="text-button" disabled={busy} onClick={()=>{setNonce('');setCode('');setError('A new challenge will be requested when you verify.');}}>Request a fresh challenge</button></>}{error&&<p role="alert">{error}</p>}</main>:<AdminWorkspace call={call} transferTemplate={transferTemplate} remaining={remaining} onLock={()=>lock()} onPasswordChange={changePassword}/>}</div>;
}
const workspaceLinks = [
 {id: 'overview', label: 'Overview', Icon: LayoutDashboard},
 {id: 'editable-resources', label: 'Resources', Icon: BookOpen},
 {id: 'submission-queue', label: 'Submissions', Icon: ClipboardList},
 {id: 'bulk-import', label: 'Imports', Icon: Upload},
 {id: 'original-release', label: 'Templates', Icon: Files},
 {id: 'download-admin-title', label: 'Download links', Icon: ArrowDownToLine},
 {id: 'seo-controls', label: 'Search & SEO', Icon: Search},
 {id: 'launch-status', label: 'Site status', Icon: Radio},
 {id: 'password-settings', label: 'Settings', Icon: Settings},
];
const workspaceNumber = new Intl.NumberFormat();

function AdminNavigation(){
 const [section, setSection] = useState('');
 useEffect(() => {
  function syncSection(){
   const id = window.location.hash.slice(1);
   const link = document.getElementById(id)?.closest('.admin-workspace');
   const parentSections: Record<string, string> = {
    'template-staging': 'original-release',
    'recent-imports': 'bulk-import',
    'search-console-report': 'seo-controls',
   };
   const destination = parentSections[id] ?? id;
   setSection(link && workspaceLinks.some(item => item.id === destination) ? destination : 'overview');
  }
  syncSection();
  const initialTarget = window.location.hash.slice(1);
  const frame = requestAnimationFrame(() => {
   const target = document.getElementById(initialTarget);
   if(target?.closest('.admin-workspace')) target.scrollIntoView();
  });
  window.addEventListener('hashchange', syncSection);
  return () => {
   cancelAnimationFrame(frame);
   window.removeEventListener('hashchange', syncSection);
  };
 }, []);
 return <nav className="admin-sidebar" aria-label="Admin sections">
  <label className="admin-section-picker">
   <span>Admin section</span>
   <select value={section || 'overview'} onChange={e => {window.location.hash = e.target.value;}}>
    {workspaceLinks.map(({id, label}) => <option key={id} value={id}>{label}</option>)}
   </select>
  </label>
  {workspaceLinks.map(({id, label, Icon}) => (
   <a key={id} href={'#'+id} aria-current={section === id ? 'location' : undefined}>
    <Icon size={17} aria-hidden="true"/><span>{label}</span>
   </a>
  ))}
 </nav>;
}

export function AdminWorkspace({call,transferTemplate,remaining,onLock,onPasswordChange}:any){
 const [overview,setOverview]=useState<any>(null),[checkedAt,setCheckedAt]=useState(''),[rows,setRows]=useState<any[]>([]),[query,setQuery]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[selection,setSelection]=useState<any>(null),[category,setCategory]=useState('developer-tools'),[parsed,setParsed]=useState<any>(null),[parseProgress,setParseProgress]=useState(''),[job,setJob]=useState<any>(null),[confirm,setConfirm]=useState<any>(null);
 const fileEpoch=useRef(0),worker=useRef<Worker|null>(null),mounted=useRef(true),fileInput=useRef<HTMLInputElement|null>(null);
 async function refresh(){const [stats,list]=await Promise.all([call('overview'),call('list',{query})]);if(mounted.current){if(!['total','published','draft'].every(key=>Number.isFinite(stats[key])))throw Error('Database totals could not be confirmed. Refresh before making changes.');setOverview(stats);setRows(list.items||[]);setCheckedAt(new Date().toLocaleTimeString());return stats;}}
 useEffect(()=>{mounted.current=true;void refresh().catch(e=>setError(e.message));return()=>{mounted.current=false;worker.current?.terminate();if(fileInput.current)fileInput.current.value='';};},[]);
 const actionPending=useRef(false);
 async function action(fn:()=>Promise<any>){if(actionPending.current)return;actionPending.current=true;setBusy(true);setError('');setNotice('');try{await fn();}catch(e:any){if(mounted.current)setError(e.message);}finally{actionPending.current=false;if(mounted.current)setBusy(false);}}
 async function parseFile(e:any){const epoch=++fileEpoch.current;const f=e.target.files?.[0];setParsed(null);setJob(null);setError('');worker.current?.terminate();if(!f)return;if(!/\.(csv|json)$/i.test(f.name)||f.size>8*1024*1024){setError('Choose a CSV or JSON file up to 8 MB.');return;}setParseProgress('Reading file…');try{const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());if(!mounted.current||epoch!==fileEpoch.current)return;const w=new Worker(new URL('./admin-import.worker.ts',import.meta.url),{type:'module'});worker.current=w;w.onmessage=({data})=>{if(!mounted.current||epoch!==fileEpoch.current)return;if(data.type==='progress')setParseProgress(`Checking ${data.done} of ${data.total} rows…`);if(data.type==='ready'){setParsed(data);setParseProgress('Preview ready');w.terminate();}if(data.type==='error'){setError(data.message);setParseProgress('');w.terminate();}};w.onerror=()=>{setError('Could not parse this file.');setParseProgress('');w.terminate();};w.postMessage({text,name:f.name,category});}catch{setError('Use a valid UTF-8 CSV or JSON file.');setParseProgress('');}}
 async function importFile(){if(!parsed)return;await action(async()=>{let current=await call('import_start',{file_hash:parsed.fileHash,total_rows:parsed.rows.length});if(!mounted.current)return;setJob(current);if(current.status==='rolled_back')throw Error('This file was previously archived. Review its existing records before importing again.');if(current.status!=='completed')for(const batch of importBatches(parsed.rows,current.received_rows)){current=await call('import_batch',{job_id:current.id,...batch});if(!mounted.current)return;setJob(current);}setNotice(`${current.saved_rows} drafts added; ${current.duplicate_rows} existing URLs skipped. Total records: ${current.before_total} → ${current.after_total}. Publication is separate.`);await refresh();});}
 const metrics = [
  {label: 'Public listings', value: discovery.total, Icon: BookOpen},
  {label: 'Editable records', value: overview?.total, Icon: Files},
  {label: 'Drafts', value: overview?.draft, Icon: ClipboardList},
  {label: 'Published edits', value: overview?.published, Icon: ShieldCheck},
 ];
 return <main className="admin-workspace">
  <AdminNavigation/>
  <div className="admin-dashboard-content">
   <section id="overview" tabIndex={-1} aria-labelledby="admin-title">
    <div className="admin-heading admin-overview-heading">
     <div>
      <h1 id="admin-title">Dashboard</h1>
      <p className="admin-session"><ShieldCheck size={15} aria-hidden="true"/>
       Session locks in <span role="timer">{Math.floor(remaining/60)}:{String(remaining%60).padStart(2,'0')}</span>
      </p>
     </div>
     <button className="primary-button admin-with-icon" disabled={busy} onClick={()=>setSelection({})}>
      <Plus size={17} aria-hidden="true"/>Add resource
     </button>
    </div>
    <div className="admin-metrics">
     {metrics.map(({label,value,Icon}) => <div key={label}>
      <span><Icon size={17} aria-hidden="true"/>{label}</span>
      <strong>{value == null ? '—' : workspaceNumber.format(value)}</strong>
     </div>)}
    </div>
   </section>
   <div className="admin-feedback">
    {error&&!selection&&<div className="admin-message">
     <p role="alert">{error}</p>
     <button type="button" aria-label="Dismiss error" onClick={()=>setError('')}><X size={17} aria-hidden="true"/></button>
    </div>}
    {notice&&<div className="admin-message">
     <p role="status">{notice}</p>
     <button type="button" aria-label="Dismiss update" onClick={()=>setNotice('')}><X size={17} aria-hidden="true"/></button>
    </div>}
   </div>
   <div className="admin-totals">
    <p className="admin-sync-status" role="status">{checkedAt ? 'Last checked at '+checkedAt : error ? 'Database totals unavailable' : 'Loading database totals…'}</p>
    <button className="subtle-button admin-with-icon" disabled={busy} onClick={()=>void action(refresh)}>
     <RefreshCw size={15} aria-hidden="true"/>Refresh totals
    </button>
   </div>
   <CatalogProgress overview={overview}/>
   <section className="admin-section" id="editable-resources" tabIndex={-1}><div className="admin-heading"><h2>Editable resources</h2><button className="primary-button admin-with-icon" disabled={busy} onClick={()=>setSelection({})}><Plus size={16} aria-hidden="true"/>Add resource</button></div><AdminCatalogSearch busy={busy} onChoose={(resource:any)=>void action(async()=>{const existing=await findAdminRecord(call,resource);if(mounted.current)setSelection(existing||discoveryDraft(resource));})}/><form className="main-search" onSubmit={e=>{e.preventDefault();void action(refresh);}}><input aria-label="Search admin resources" value={query} onChange={e=>setQuery(e.target.value)} maxLength={120}/><button className="search-submit" disabled={busy}>Search</button></form><div className="admin-table-wrap"><table><thead><tr><th>Name</th><th>State</th><th>Category</th><th>Action</th></tr></thead><tbody>{rows.slice(0,30).map(r=><tr key={r.id}><td>{r.display_name}</td><td>{r.publication}</td><td>{r.category_id}</td><td><button onClick={()=>setSelection(r)}>Edit</button></td></tr>)}{!rows.length&&<tr><td colSpan={4}>No editable records match this search. Find a public catalog listing above, add a draft, or import a file.</td></tr>}</tbody></table></div>{rows.length>30&&<button onClick={()=>void action(async()=>{const data=await call('list',{query,after:rows[29].id});if(mounted.current)setRows(data.items);})}>Next 30 resources</button>}</section>
   <SubmissionQueue call={call} onDraft={setSelection}/>
   <section className="admin-section" id="bulk-import" tabIndex={-1}><h2>Bulk import</h2><p>Preview CSV or JSON, then add reviewed links as drafts. Existing URLs are skipped. The initial capacity checkpoint is 1,000 catalog records.</p><div className="admin-upload"><label>Category when missing<select value={category} disabled={busy} onChange={e=>{fileEpoch.current++;worker.current?.terminate();setCategory(e.target.value);setParsed(null);if(fileInput.current)fileInput.current.value='';}}>{ADMIN_CATEGORIES.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></label><label>Resource file<input ref={fileInput} type="file" accept=".csv,.json" disabled={busy} onChange={parseFile}/></label></div><AdminDiscoveryImport category={category} disabled={busy} onFile={(file:File)=>{if(fileInput.current)fileInput.current.value='';void parseFile({target:{files:[file]}});}}/><p aria-live="polite">{parseProgress}</p>{parsed&&<><p>{parsed.total} rows read · {parsed.rows.length} valid links · {parsed.duplicates} repeats inside the file · {parsed.invalid} invalid rows</p>{parsed.errors.length>0&&<details><summary>Review invalid rows</summary><ul>{parsed.errors.slice(0,30).map((e:any)=><li key={e.row}>Row {e.row}: {e.message}</li>)}</ul></details>}<div className="admin-table-wrap"><table><thead><tr><th>Name</th><th>Original URL</th><th>Category</th></tr></thead><tbody>{parsed.rows.slice(0,5).map((r:any)=><tr key={r.canonical_url}><td>{r.display_name}</td><td>{r.canonical_url}</td><td>{r.category_id}</td></tr>)}</tbody></table></div><button className="primary-button" disabled={busy} onClick={importFile}>{busy?'Importing…':'Add valid links as drafts'}</button></>}{job&&<p role="status">Saved progress: {job.received_rows}/{job.total_rows} rows · {job.saved_rows} added · {job.duplicate_rows} skipped · {job.status}</p>}</section>
   <section className="admin-section" id="recent-imports"><h2>Recent imports</h2><div className="admin-table-wrap"><table><thead><tr><th>Created</th><th>Added / skipped</th><th>Progress</th><th>Action</th></tr></thead><tbody>{overview?.jobs?.map((j:any)=><tr key={j.id}><td>{new Date(j.created_at).toLocaleString()}</td><td>{j.saved_rows} / {j.duplicate_rows}</td><td>{j.received_rows}/{j.total_rows} · {j.status}</td><td>{j.status!=='rolled_back'&&<button onClick={()=>setConfirm(j)}>Archive untouched drafts</button>}</td></tr>)}</tbody></table></div></section>
   <TemplateRelease transfer={transferTemplate} onChange={refresh}/>
   <TemplateStaging call={call} transfer={transferTemplate}/>
   <DownloadManager call={call} run={action} busy={busy} onChange={refresh}/>
   <SeoWorkspace call={call}/>
   <SearchConsoleReport/>
   <FeatureStatus call={call}/>
   <PasswordSettings call={call} onChange={onPasswordChange}/>
  </div>
  {selection&&<ResourceEditor key={(selection.id||'new')+':'+(selection.revision??'draft')} value={selection} error={error} busy={busy} onClose={()=>setSelection(null)} onSave={(record:any)=>void action(async()=>{const saved=await saveAndReadResource(call,record,selection.revision??null);setSelection(saved);setNotice('Draft saved and its database revision confirmed. Review the saved details, then publish below.');await refresh();})} onPublish={()=>void action(async()=>{await call('publish',{id:selection.id,expected_revision:selection.revision,reviewed_sources:true});await refresh();try{await confirmPublicResource(selection.id,undefined,selection);setSelection(null);setNotice('Published and confirmed on the public resource endpoint. Open the library to see the updated listing.');}catch(error:any){setSelection(null);setNotice(error.message);}})}/>} {confirm&&<div className="admin-dialog-backdrop"><section role="dialog" aria-modal="true" aria-labelledby="archive-title" className="admin-dialog"><h2 id="archive-title">Archive this import’s untouched drafts?</h2><p>Published resources and drafts edited afterward will be preserved. Archived records remain available for review.</p><button disabled={busy} onClick={()=>void action(async()=>{const result=await call('import_rollback',{job_id:confirm.id});setConfirm(null);setNotice(`${result.archived} drafts archived; ${result.untouched} changed records preserved.`);await refresh();})}>Archive drafts</button><button disabled={busy} onClick={()=>setConfirm(null)}>Cancel</button></section></div>}
 </main>;
}
export function ResourceEditor({value,busy,error='',onClose,onSave,onPublish}:any){const dialog=useAdminDialog(onClose,busy);const [form,setForm]=useState<any>({...value}),[reviewed,setReviewed]=useState(false);const dirty=JSON.stringify(form)!==JSON.stringify(value),issues=publicationIssues(form);const update=(k:string,v:any)=>{setReviewed(false);setForm((p:any)=>({...p,[k]:v}));};return <div className="admin-dialog-backdrop"><section ref={dialog} className="admin-dialog resource-editor" role="dialog" aria-modal="true" aria-labelledby="resource-editor-title"><div className="admin-heading"><h2 id="resource-editor-title">{value.id?'Edit resource':'Add a draft'}</h2><button onClick={onClose} disabled={busy}>Close</button></div><p className="admin-sync-status">{value.revision?'Saved revision '+value.revision+' · '+value.publication:'New draft'}. Save first, then publish the reviewed revision.</p>{error&&<p role="alert" className="admin-message">{error}</p>}<form onSubmit={e=>{e.preventDefault();onSave(form);}}><div className="admin-form-grid"><label>Name<input required value={form.display_name||''} onChange={e=>update('display_name',e.target.value)} maxLength={180}/></label><label>Official URL<input type="url" required value={form.canonical_url||''} onChange={e=>update('canonical_url',e.target.value)}/></label><label>Category<select value={form.category_id||'developer-tools'} onChange={e=>{update('category_id',e.target.value);update('subcategory','');}}>{ADMIN_CATEGORIES.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Resource type<select value={form.resource_type||'website'} onChange={e=>{update('resource_type',e.target.value);if(e.target.value!=='mobile_app'){update('mobile',null);update('mobile_platforms',[]);}}}>{['website','github_repo','learning','asset','template','mobile_app'].map(t=><option key={t}>{t}</option>)}</select></label><label>Pricing<select value={form.pricing_model||'unknown'} onChange={e=>update('pricing_model',e.target.value)}>{['unknown','free_forever','open_source','freemium','trial','paid'].map(t=><option key={t}>{t}</option>)}</select></label><label>Source verified on<input type="date" value={form.source_verified_at?.slice(0,10)||''} onChange={e=>update('source_verified_at',e.target.value||null)}/></label></div><label>Original summary<textarea required value={form.short_summary||''} maxLength={600} onChange={e=>update('short_summary',e.target.value)}/></label><label>Practical details<textarea value={form.editorial_description||''} maxLength={16000} onChange={e=>update('editorial_description',e.target.value)}/></label><label>Free-use limits and requirements<textarea value={form.access_limits||''} maxLength={4000} onChange={e=>update('access_limits',e.target.value)}/></label><div className="admin-form-grid"><label>License<input value={form.license||''} maxLength={240} onChange={e=>update('license',e.target.value)}/></label><label>Tags, separated by |<input value={Array.isArray(form.tags)?form.tags.join('|'):form.tags||''} onChange={e=>update('tags',e.target.value)}/></label><label>Image URL<input type="url" value={form.image_url||''} onChange={e=>update('image_url',e.target.value||null)}/></label><label>Image permission<select value={form.media_rights||'unreviewed'} onChange={e=>update('media_rights',e.target.value)}>{['unreviewed','official_permission','license_verified','original'].map(t=><option key={t}>{t}</option>)}</select></label></div><div className="admin-form-grid"><label>Subcategory<select value={form.subcategory||''} onChange={e=>update('subcategory',e.target.value)}><option value="">Not classified</option>{TAXONOMY.find((c:any)=>c.name.toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]+/g,'-')===(form.category_id||'developer-tools'))?.subcategories.map((n:string)=><option key={n}>{n}</option>)}</select></label><label>Account requirement<select value={form.signup_required===true?'true':form.signup_required===false?'false':''} onChange={e=>update('signup_required',e.target.value===''?null:e.target.value==='true')}><option value="">Not reviewed</option><option value="false">Not required</option><option value="true">Required</option></select></label><label>Platforms separated by |<input value={(form.platforms||[]).join('|')} onChange={e=>update('platforms',e.target.value.split('|').map(v=>v.trim()).filter(Boolean))}/></label><label>Offline availability<select value={form.offline_support||'unknown'} onChange={e=>update('offline_support',e.target.value)}>{['unknown','yes','limited','no'].map(v=><option key={v}>{v}</option>)}</select></label></div><label>Original-source URLs separated by |<textarea value={(form.source_urls||[]).join('|')} onChange={e=>update('source_urls',e.target.value.split('|').map(v=>v.trim()).filter(Boolean))}/></label><details><summary>Documented device requirements</summary><div className="admin-form-grid"><label>Minimum RAM in GB<input type="number" min="1" max="1024" value={form.minimum_ram_gb??''} onChange={e=>update('minimum_ram_gb',e.target.value?Number(e.target.value):null)}/></label><label>Dedicated GPU<select value={form.dedicated_gpu||'Unknown'} onChange={e=>update('dedicated_gpu',e.target.value)}>{['Unknown','No','Optional','Yes'].map(v=><option key={v}>{v}</option>)}</select></label></div><label>Requirements source URLs separated by |<textarea value={(form.requirement_sources||[]).join('|')} onChange={e=>update('requirement_sources',e.target.value.split('|').map(v=>v.trim()).filter(Boolean))}/></label></details>{form.resource_type==='mobile_app'&&<fieldset><legend>Official mobile storefronts</legend>{['android','ios'].map(platform=><div key={platform}><label><input type="checkbox" checked={form.mobile_platforms?.includes(platform)||false} onChange={e=>{const platforms=new Set(form.mobile_platforms||[]);e.target.checked?platforms.add(platform):platforms.delete(platform);update('mobile_platforms',[...platforms]);if(!e.target.checked){const mobile={...form.mobile};delete mobile[platform];update('mobile',Object.keys(mobile).length?mobile:null);}}}/>{platform==='android'?'Android':'iOS'}</label>{form.mobile_platforms?.includes(platform)&&<><label>Store URL<input type="url" value={form.mobile?.[platform]?.url||''} onChange={e=>update('mobile',{...form.mobile,[platform]:{...form.mobile?.[platform],url:e.target.value}})}/></label><label>Store verified on<input type="date" value={form.mobile?.[platform]?.verified_at?.slice(0,10)||''} onChange={e=>update('mobile',{...form.mobile,[platform]:{...form.mobile?.[platform],verified_at:e.target.value}})}/></label></>}</div>)}</fieldset>}<button className="primary-button" disabled={busy}>Save as draft</button></form>{issues.length>0&&<aside className="admin-publication-checklist"><strong>Before this draft can be published</strong><ul>{issues.map(issue=><li key={issue}>{issue}</li>)}</ul></aside>}{value.id&&value.revision&&<div className="publish-check"><label><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/>I reviewed the original source, current free-use limits and media permission for this saved revision.</label><p>Publication uses the saved revision. Save changed fields as a draft before reviewing it.</p><button disabled={busy||!reviewed||dirty||issues.length>0} onClick={onPublish}>Publish reviewed resource</button></div>}</section></div>;}
