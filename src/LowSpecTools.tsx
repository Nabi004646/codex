import {useState} from 'react';
import {PublicShell} from './PublicPages';
import {recordEvent} from './metrics.mjs';

const tasks = [
 {label:'Code on a modest laptop', picks:[
  {name:'Geany', platform:'Linux Mint and Windows', source:'https://github.com/geany/geany', action:'Open a small project and search across files. For C, install a compiler separately and try building one file.'},
 ]},
 {label:'Read PDFs and edit documents', picks:[
  {name:'Xreader', platform:'Linux Mint', source:'https://github.com/linuxmint/xreader', action:'Open a PDF, search for a phrase, and try the print preview.'},
  {name:'SumatraPDF', platform:'Windows', source:'https://www.sumatrapdfreader.org/docs/SumatraPDF-documentation', action:'Open a PDF, check text search and bookmarks, and try a scanned file you actually use.'},
  {name:'Xournal++', platform:'Linux Mint and Windows', source:'https://github.com/xournalpp/xournalpp', action:'Annotate a copy of a PDF, export it, and reopen the result to check the markup.'},
  {name:'LibreOffice', platform:'Linux Mint and Windows', source:'https://www.libreoffice.org/system-requirements/', action:'Edit a copy of a real document, then reopen the exported file and verify the layout.'},
 ]},
 {label:'Make a short video', picks:[
  {name:'Shotcut', platform:'Linux Mint and Windows', source:'https://www.shotcut.org/FAQ/', action:'Import one SD clip, trim it and export it. The published 4 GB minimum applies to SD. For HD, Shotcut lists 8 GB.'},
 ]},
];

export default function LowSpecTools({resources}:any) {
 const [shareStatus,setShareStatus]=useState('');
 async function copyLink() {
  try {
   await navigator.clipboard.writeText(new URL('/low-spec-tools',location.origin).href);
   setShareStatus('Link copied.');
  } catch {
   setShareStatus('Copy the link from your browser’s address bar.');
  }
 }

 return <PublicShell wide>
  <h1>Free tools for 4 GB laptops</h1>
  <p className="article-intro">Start with one task on Linux Mint or Windows. The picks below use provider documentation and come with a short exercise you can run on your own laptop.</p>
  <div className="low-spec-actions">
   <a className="primary-button" href="/?ram=4">Browse tools with recorded 4 GB minimums</a>
   <button type="button" className="subtle-button" onClick={copyLink}>Copy guide link</button>
   <span role="status">{shareStatus}</span>
  </div>
  {tasks.map(({label,picks})=><section className="article-section" key={label}>
   <h2>{label}</h2>
   <ul className="low-spec-picks">
    {picks.map(({name,platform,source,action})=><li key={name}>
     <a href={source} onClick={()=>recordEvent('outbound')}><strong>{name}</strong></a>
     <span>{platform} · Provider documentation</span>
     <p>{action}</p>
    </li>)}
   </ul>
  </section>)}
  <section className="article-section">
   <h2>Documented RAM minimums</h2>
   <p>Check the workload, CPU, and storage as well as RAM. The table includes entries with a published RAM figure.</p>
   <div className="comparison-scroll" role="region" aria-label="Documented memory requirements" tabIndex={0}>
    <table className="comparison-table">
     <thead><tr><th scope="col">Resource</th><th scope="col">Documented minimum</th><th scope="col">Workload and source</th></tr></thead>
     <tbody>{resources.map((resource:any)=><tr key={resource.id}>
      <th scope="row"><a href={'/resource/'+resource.id}>{resource.name}</a></th>
      <td>{resource.device_details.minimum_ram_gb} GB</td>
      <td><p>{resource.device_details.ram_scope}</p><a href={resource.device_details.source_urls[0]} onClick={()=>recordEvent('outbound')}>Official requirements</a></td>
     </tr>)}</tbody>
    </table>
   </div>
   <p><a href="/blog/choose-tools-for-a-basic-laptop">Read the small-laptop selection guide</a></p>
  </section>
 </PublicShell>;
}
