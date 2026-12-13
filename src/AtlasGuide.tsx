import {useState} from 'react';

export function RelatedGuides() {
 return <nav className="atlas-links" aria-label="Related guides">
  <a href="/low-spec-tools">Laptop tool finder</a>
  <a href="/alternatives">Free alternatives</a>
  <a href="/templates">Editable templates</a>
  <a href="/templates/free-software-evaluation-checklist">Software evaluation checklist</a>
 </nav>;
}

const results = [
 ['PyMuPDF','1.26.6',361,335,351,351],
 ['Ghostscript','10.05.1',377,368,363,368],
 ['Poppler pdftoppm','25.03.0',2450,1970,1997,1997],
];
const headers=['Engine','Version','Run 1 (ms)','Run 2 (ms)','Run 3 (ms)','Median (ms)'];
const csv=[headers,...results].map(row=>row.join(',')).join('\r\n');

export function PdfTrial() {
 return <section className="article-section" id="pdf-test">
  <h2>How fast can three tools turn a PDF into images?</h2>
  <p>PyMuPDF finished in a median of 351 ms and Ghostscript in 368 ms. Both finished this short text document in under half a second. Scanned pages and photos may give different results.</p>
  <div className="comparison-scroll" tabIndex={0} role="region" aria-label="PDF export times">
   <table className="comparison-table"><thead><tr>{headers.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
    <tbody>{results.map(row=><tr key={row[0]}>{row.map((v,i)=><td key={i}>{v}</td>)}</tr>)}</tbody>
   </table>
  </div>
  <p id="test-method">FreeResourceAtlas test, 13 December 2026. Each Linux process had a 4 GiB virtual address limit on a shared server. Physical laptop performance remains unmeasured. We timed three separate launches per engine, including startup and disk writes, using the same 12-page US Letter PDF with 40 lines of text per page. We checked all 12 PNG dimensions at 96 dpi (816 × 1056). The timings measure export speed only.</p>
  <details><summary>Repeat the comparison</summary><p>Use the same document for each command in a fresh output folder. In Bash, set the limit inside a subshell with <code>ulimit -v 4194304</code>. Repeat each command three times and take the middle elapsed time.</p>
   <pre style={{overflowX:'auto'}}>{`time pdftoppm -r 96 -png test.pdf page
time gs -q -dSAFER -dBATCH -dNOPAUSE -sDEVICE=png16m -r96 -sOutputFile=page%02d.png test.pdf
time python3 -c 'import fitz; doc=fitz.open("test.pdf"); [p.get_pixmap(dpi=96).save("page%02d.png"%(p.number+1)) for p in doc]'`}</pre></details>
  <nav className="atlas-links"><a download="atlas-pdf-results.csv" href={'data:text/csv;charset=utf-8,'+encodeURIComponent(csv)}>Download results (CSV)</a><a href="#test-method">Test method</a><a href="/authors/nabin-kunwar">Site maintainer</a></nav>
 </section>;
}

export function LaptopFinder({resources}:any) {
 const [ram,setRam]=useState(4);
 const [os,setOs]=useState('Linux');
 const [task,setTask]=useState('SD');
 const matches=resources.filter((r:any)=>{
  const facts=r.device_details;
  const minimum=task==='Drawing' ? (r.name==='Krita'?facts.minimum_ram_gb:null) : facts.workload_ram_gb?.[task];
  return minimum && minimum<=ram && r.free_details.platforms.includes(os);
 });
 return <section id="finder" className="article-section">
  <h2>Which tools fit my laptop?</h2>
  <div className="atlas-options">
   <label>Memory<select value={ram} onChange={e=>setRam(Number(e.target.value))}>{[2,4,8,16,32].map(n=><option key={n} value={n}>{n} GB</option>)}</select></label>
   <label>Operating system<select value={os} onChange={e=>setOs(e.target.value)}>{['Linux','Windows','macOS'].map(o=><option key={o}>{o}</option>)}</select></label>
   <label>Task<select value={task} onChange={e=>setTask(e.target.value)}>{['SD','HD','4K','Drawing'].map(t=><option value={t} key={t}>{t==='Drawing'?t:t+' video editing'}</option>)}</select></label>
  </div>
  <div aria-live="polite">{matches.length?matches.map((r:any)=><p key={r.id}><a href={'/resource/'+r.id}>{r.name}</a> · {r.device_details.workload_ram_gb?.[task]||r.device_details.minimum_ram_gb} GB minimum · <a href={r.device_details.source_urls[0]}>Provider documentation</a></p>):<p>No recorded minimum fits these settings. Try a smaller workload or check the provider’s current requirements.</p>}</div>
  <p>Only documented matches appear here. Check your CPU and graphics support before installing.</p>
 </section>;
}

export function StudentKit() {
 return <section className="article-section" id="student-kit">
  <h2>Linux Mint student toolkit</h2>
  <ol>{['Open your course PDF in Xreader and find the assigned topic.','Annotate a copy in Xournal++ and export it as a PDF.','Write a small program in Geany and save the source file.','Summarize your results in LibreOffice and reopen the exported report.'].map(step=><li key={step}><label><input type="checkbox"/> {step}</label></li>)}</ol>
  <nav className="atlas-links"><a href="/templates/quick/weekly-study-plan">Plan study sessions</a><a href="/alternatives/microsoft-office">Compare office suites</a><a href="/toolkits">My toolkits</a><button className="subtle-button" onClick={()=>window.print()}>Print guide</button></nav>
 </section>;
}
