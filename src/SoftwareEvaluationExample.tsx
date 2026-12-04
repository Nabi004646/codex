import {recordEvent} from './metrics.mjs';

const generalPath = '/templates/free-software-evaluation-checklist';
const businessPath = '/templates/us-small-business-free-software-evaluation-checklist';

const columns = ['Tool or edition', 'Documented fit', 'What to test next'];
const options = [
 {name:'LibreOffice Calc', source:'https://help.libreoffice.org/latest/en-US/text/scalc/main0503.html', fit:'Local desktop editing and Excel file import.', test:'Open a sample XLSX offline. Save an editable copy and confirm the totals after reopening.'},
 {name:'Google Sheets', source:'https://support.google.com/docs/answer/9331167', fit:'Shared editing and downloadable copies in XLSX or CSV.', test:'Give a teammate edit access. Export to XLSX and check whether formulas and formatting carry over.'},
 {name:'Excel for the web', source:'https://www.microsoft.com/en-us/microsoft-365/excel', fit:'Browser-based Excel and real-time collaboration with a free Microsoft account.', test:'Open the same XLSX and check permission settings and the formulas your team relies on.'},
];

const csvCell = (value:string) => '"' + value.replaceAll('"','""') + '"';
const csv = [columns, ...options.map(({name,fit,test}) => [name,fit,test])]
 .map(row => row.map(csvCell).join(',')).join('\r\n');

export function ExampleLink({path}:{path:string}) {
 if (path === generalPath) return <a className="subtle-button" href={'data:text/csv;charset=utf-8,'+encodeURIComponent(csv)} download="filled-software-evaluation-example.csv" onClick={()=>recordEvent('template-download')}>Download filled example (CSV)</a>;
 if (path === businessPath) return <a className="subtle-button" href="#worked-example">See the handover example</a>;
 return null;
}

export default function SoftwareEvaluationExample({path}:{path:string}) {
 if (path === businessPath) {
  return <section id="worked-example" className="article-section">
   <h2>Small-business example: hand over a shared inventory sheet</h2>
   <p>Two staff members maintain a fictional inventory workbook while the owner reviews it. The must-haves are separate staff access, an owner-controlled account, and an editable export that a second person can restore.</p>
   <ol className="practical-steps">
    <li>Use five fictional stock rows. Give one staff account edit access and one view access. Try both actions as each person and record the result.</li>
    <li>Remove the editor, then have a second staff member reopen an exported XLSX file. Verify the five rows and the total before recording a pass.</li>
    <li>Record the plan and account owner, any admin or recovery limits, and the date to recheck them. A failed handover or restore keeps the tool off the shortlist.</li>
   </ol>
   <p><a href={generalPath}>See the spreadsheet tool comparison and download the filled CSV example</a>.</p>
  </section>;
 }
 if (path !== generalPath) return null;

 return <section id="worked-example" className="article-section">
  <h2>Filled example: compare three tools for the same workbook</h2>
  <p>Suppose you need to open a 20-row inventory workbook, correct one count, then export a copy a colleague can reopen. The table shows how to turn published features into tests. The next checks are proposed, so the example makes no claims about observed test results.</p>
  <div className="comparison-scroll" role="region" aria-label="Spreadsheet comparison preview" tabIndex={0}>
   <table className="comparison-table">
    <thead><tr>{columns.map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{options.map(({name,source,fit,test}) => <tr key={name}>
     <th scope="row"><a href={source}>{name}</a></th><td>{fit}</td><td>{test}</td>
    </tr>)}</tbody>
   </table>
  </div>
  <p>Next step: try Calc first if offline editing is mandatory. Try Sheets or Excel for the web first if two people must edit together. Record the result of the export check before choosing either.</p>

  <p><a href={businessPath}>Use the small-business checklist for ownership, access, and handover</a>.</p>
 </section>;
}
