import {RelatedGuides,LaptopFinder,PdfTrial,StudentKit} from './AtlasGuide';
import {useState} from 'react';
import {PublicShell} from './PublicPages';
import {recordEvent} from './metrics.mjs';

export default function LowSpecTools({resources,tasks}:any) {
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
  <nav className="atlas-links"><a href="#finder">Find a match</a><a href="#student-kit">Linux Mint student kit</a><a href="#pdf-test">PDF speed test</a><a href="#video">Video editing</a></nav>
  <LaptopFinder resources={resources}/>
  <section className="article-section" id="video">
   <h2>Can I edit video with 4 GB of RAM?</h2>
   <p>Yes, for standard definition. <a href="https://shotcut.org/FAQ/">Shotcut</a> and <a href="https://docs.kdenlive.org/en/getting_started/installation.html">Kdenlive</a> specify 4 GB for SD, 8 GB for HD and 16 GB for 4K.</p>
   <h3>Can I work offline?</h3><p>Once Shotcut and your media are on disk, you can edit locally without signing in. Make a short export before committing to the whole project.</p>
   <h3>What if the preview lags?</h3><p>Try a lower preview resolution or proxy clips. Export ten seconds from the original footage and check the audio sync and image quality. <a href="/alternatives/adobe-premiere">Compare free Premiere alternatives</a>.</p>
  </section>
  <StudentKit/>
  <PdfTrial/>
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
  <RelatedGuides/>
 </PublicShell>;
}
