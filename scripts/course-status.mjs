// Reads what each club says about its course and writes it to status.json for the app.
// node scripts/course-status.mjs <output file>   (set DEBUG=1 to print the page text)
import {writeFileSync, readFileSync, existsSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export const PAGES = {
  'Peterculter': {status:'https://www.petercultergolfclub.co.uk/course', find:/Course (?:is )?(?:open|closed)\b.{0,260}/i},
  'Cruden Bay': {status:'https://crudenbaygolfclub.co.uk/visitors/visitor-information/', find:/Championship\s*(?:&|and)\s*St\.? Olaf Courses?\s*:?.{0,160}/i,
    fees:'https://crudenbaygolfclub.co.uk/visitors/green-fees', amounts:[120,170,175,245,265]},
  'Moray, Lossiemouth': {fees:'https://www.moraygolf.co.uk/green-fees', amounts:[70,120,150,240]},
};

export function plain(html){
  const names={amp:'&',nbsp:' ',pound:'£',ndash:'-',mdash:'-',rsquo:"'",lsquo:"'",quot:'"',lt:'<',gt:'>'};
  return html.replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi,' ').replace(/<!--[\s\S]*?-->/g,' ').replace(/<\/(p|div|li|h\d|td|tr)>|<br\s*\/?>/gi,' ¶ ').replace(/<[^>]+>/g,' ')
    .replace(/&#(x?)([\da-f]+);/gi,(_,x,n)=>String.fromCodePoint(parseInt(n,x?16:10))).replace(/&([a-z]+);/gi,(m,n)=>names[n.toLowerCase()]??m).replace(/\s+/g,' ').trim();
}
// The matching notice, cut at the next heading or the second block break.
export function notice(text, find){
  const m=text.match(find); if(!m) return null;
  const parts=m[0].split('¶').map(x=>x.trim()).filter(Boolean);
  let out=parts[0]; if(out.length<45&&parts[1]) out+=' '+parts[1];
  return out.replace(/\s+/g,' ').slice(0,220);
}
export const feesChanged=(text,amounts)=>amounts.some(a=>!new RegExp('£\\s*'+a+'(?!\\d)').test(text));

async function get(url){
  const r=await fetch(url,{headers:{'user-agent':'golf-weather-guide status check'},signal:AbortSignal.timeout(30000)});
  if(!r.ok) throw new Error('HTTP '+r.status);
  const html=await r.text();
  if (process.env.DEBUG) for (const m of html.matchAll(/winter green|inspection/gi)) console.log('RAW',JSON.stringify(html.slice(Math.max(0,m.index-500),m.index+400)));
  return plain(html);
}
if (import.meta.url===pathToFileURL(process.argv[1]||'').href) {
  const file=process.argv[2]||'status.json', old=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{courses:{}}, now=new Date().toISOString(), courses={};
  for (const [name,p] of Object.entries(PAGES)) {
    const c=courses[name]={...old.courses?.[name]};
    if (p.status) try {
      const t=await get(p.status), n=notice(t,p.find);
      if (process.env.DEBUG) console.log(name,'STATUS PAGE',t.length,'\n',t.slice(0,6000));
      if (n) { c.text=n; c.checked=now; delete c.problem; } else c.problem='No notice found on the page';
    } catch(e) { c.problem=String(e.message); }
    if (p.fees) try {
      const t=await get(p.fees);
      if (process.env.DEBUG) console.log(name,'FEES PAGE',t.length,'\n',t.slice(0,6000));
      c.feesChanged=/£/.test(t)?feesChanged(t,p.amounts):null; c.feesChecked=now;
    } catch(e) { c.feesProblem=String(e.message); }
    console.log(name,JSON.stringify(c));
  }
  writeFileSync(file,JSON.stringify({updated:now,courses},null,1)+'\n');
}
