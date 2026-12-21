// Runs somebody's code against tests in a frame of its own: no page, no storage, no network, stopped after three seconds.
import { t } from '../say.ts';
export type Test = { call: string; want: string; /** What this test is about, shown when it fails. */ says?: string };
export type Result = { ok: boolean; got: string; want: string; bad?: boolean };
export type Ran = { results: (Result | undefined)[]; printed: string[]; /** The code didn't even start. */ broke?: string; /** The test that was running when time was up. */ stuck?: number };

// This text runs inside the worker. Values are compared by what is in them, so [1, 2] equals [1, 2]. Answers go back
// one by one: when a loop never ends, the tests before it still count.
const INSIDE = String.raw`
const send=postMessage.bind(self);let n=0;
const show=(x,d=0)=>{if(typeof x==='string')return JSON.stringify(x);if(typeof x==='function')return 'a function';if(typeof x==='bigint')return x+'n';if(Object.is(x,-0))return '0';if(x===null||typeof x!=='object')return String(x);if(d>4)return '…';if(Array.isArray(x))return '['+x.slice(0,60).map(y=>show(y,d+1)).join(', ')+(x.length>60?', …':'')+']';if(x instanceof Map)return 'Map '+show(Object.fromEntries(x),d);if(x instanceof Set)return 'Set '+show([...x],d);if(x instanceof Error)return String(x);if(x instanceof Promise)return 'a promise';return '{'+Object.keys(x).slice(0,40).map(k=>(/^[\w$]+$/.test(k)?k:JSON.stringify(k))+': '+show(x[k],d+1)).join(', ')+'}'};
const same=(a,b)=>{if(typeof a==='number'&&typeof b==='number')return a===b||(a!==a&&b!==b)||(!Number.isInteger(b)&&Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(b)));if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;if(a instanceof Set&&b instanceof Set)return same([...a],[...b]);if(a instanceof Map&&b instanceof Map)return same([...a],[...b]);const p=Object.keys(a),q=Object.keys(b);return p.length===q.length&&p.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]))};
console.log=console.info=console.warn=console.error=(...a)=>{if(n++<100)send({line:a.map(x=>typeof x==='string'?x:show(x)).join(' ').slice(0,1000)})};
const clip=s=>s.length>600?s.slice(0,600)+'…':s;
onmessage=async e=>{const {code,tests}=e.data;onmessage=null;
let at;try{at=(0,eval)('(async()=>{'+code+'\n;return s=>eval(s)})');at=await at()}catch(x){send({broke:String(x)});return}
for(let i=0;i<tests.length;i++){send({at:i});let want;try{want=(0,eval)('('+tests[i].want+')')}catch(x){send({i,ok:false,bad:true,got:'',want:tests[i].want});continue}
try{const got=await at('('+tests[i].call+')');send({i,ok:same(got,want),got:clip(show(got)),want:clip(show(want))})}catch(x){send({i,ok:false,bad:true,got:clip(String(x)),want:clip(show(want))})}}
send({done:1})}`;

const lit = (x: unknown) => JSON.stringify(x).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');
export function runTests(code: string, tests: Test[], done: (r: Ran) => void): () => void {
  const f = document.createElement('iframe'), out: Ran = { results: tests.map(() => undefined), printed: [] }; let at: number | undefined, over = false;
  f.setAttribute('sandbox', 'allow-scripts'); f.style.display = 'none'; f.title = t('Where your code runs');
  const stop = () => { over = true; clearTimeout(timer); removeEventListener('message', hear); f.remove(); }, end = () => { if (!over) { stop(); done(out); } };
  // The code may send anything at all, so every message is read as if a stranger wrote it.
  const hear = (e: MessageEvent) => {
    if (e.source !== f.contentWindow || !e.data || typeof e.data !== 'object') return; const d = e.data as Record<string, unknown>;
    if (typeof d.line === 'string') { if (out.printed.length < 100) out.printed.push(d.line.slice(0, 1000)); }
    else if (typeof d.broke === 'string') { out.broke = d.broke.slice(0, 600); end(); }
    else if (typeof d.at === 'number') at = d.at;
    else if (typeof d.i === 'number' && Number.isInteger(d.i) && d.i >= 0 && d.i < tests.length) out.results[d.i] = { ok: d.ok === true, got: String(d.got ?? '').slice(0, 700), want: String(d.want ?? '').slice(0, 700), ...(d.bad === true ? { bad: true } : {}) };
    else if (d.done) end();
  };
  const timer = setTimeout(() => { out.stuck = at ?? -1; end(); }, 3000); addEventListener('message', hear);
  f.srcdoc = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:"><script>const w=new Worker(URL.createObjectURL(new Blob([${lit(INSIDE)}])));w.onmessage=e=>parent.postMessage(e.data,'*');w.onerror=e=>{e.preventDefault();parent.postMessage({broke:e.message},'*')};w.postMessage(${lit({ code, tests })})</script>`;
  document.body.append(f); return stop;
}
