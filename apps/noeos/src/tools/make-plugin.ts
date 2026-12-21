// A plug-in is somebody's own page with its own code. It lives in a frame inside a frame, and neither can reach this
// page, the device's storage or the network. The outer frame is there for one reason: a page can always send itself to
// another address, and only the rules of the frame around it can forbid that.
import type { Kind } from '../learn.ts';

export type Theme = Record<'ground' | 'sheet' | 'ink' | 'soft' | 'line' | 'hush' | 'aqua' | 'warm' | 'bad' | 'font', string>;
export const MAX_CODE = 300_000, MAX_DATA = 100_000;
const RULES = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'; frame-src 'none'";
/** A value as a piece of code that can't end the script around it. */
const lit = (x: unknown) => (JSON.stringify(x) ?? 'null').replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

// No rule of the browser covers calls between browsers (WebRTC), so those are taken away before any other code runs. A
// frame made inside the plug-in would bring them back, so none can stay: it is removed before it loads.
const SHUT = `(()=>{const w=window,E=Element.prototype,off=(o,k)=>{try{Object.defineProperty(o,k,{value:undefined,writable:false,configurable:false})}catch{}};for(const k of ['RTCPeerConnection','webkitRTCPeerConnection','RTCDataChannel','RTCIceTransport','WebTransport'])off(w,k);for(const k of ['setHTMLUnsafe'])off(E,k),off(ShadowRoot.prototype,k);off(Document,'parseHTMLUnsafe');off(Document.prototype,'write');off(Document.prototype,'writeln');const bad='iframe,frame,object,embed,fencedframe,portal',clear=n=>{if(n.nodeType!==1&&n.nodeType!==11)return;if(n.matches&&n.matches(bad))n.remove();else n.querySelectorAll(bad).forEach(x=>x.remove())},watch=n=>new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(clear))).observe(n,{childList:true,subtree:true}),open=E.attachShadow;E.attachShadow=function(o){const s=open.call(this,o);watch(s);return s};watch(document)})();`;
// What a plug-in can call. A page as tall as its frame would push the frame taller for ever, so growing stops when
// nothing in the page has changed.
// It is one line, so that line numbers in messages are those of the person's own code.
const api = (data: unknown, theme: Theme) => `(()=>{const up=parent.parent,say=m=>up.postMessage(m,'*'),n={data:${lit(data)},theme:Object.freeze(${lit(theme)}),save(d){const s=JSON.stringify(d);if(s===undefined)throw new Error('noeos.save needs data: an object, a list, text or a number');if(s.length>${MAX_DATA})throw new Error('noeos.save: too much data, keep it under 100 KB');n.data=JSON.parse(s);say({noeos:'save',data:n.data})},proof(p){p=p||{};if(typeof p.right!=='boolean')throw new Error('noeos.proof needs right: true or false');say({noeos:'proof',right:p.right,kind:p.kind,said:p.said===undefined?undefined:String(p.said)})}};window.noeos=n;addEventListener('error',e=>say({noeos:'bad',says:String(e.message),line:e.lineno}));addEventListener('unhandledrejection',e=>say({noeos:'bad',says:String(e.reason)}));let was=0,at=0,runs=0;const fit=()=>{const px=Math.ceil(document.documentElement.getBoundingClientRect().height),now=performance.now();if(px===was)return;runs=px>was&&now-at<300?runs+1:0;at=now;was=px;if(runs<4)say({noeos:'tall',px})};addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{runs=0}).observe(document,{childList:true,subtree:true,attributes:true,characterData:true});new ResizeObserver(fit).observe(document.documentElement);fit();say({noeos:'ready'})});addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href]');if(a&&a.getAttribute('href')[0]!=='#')e.preventDefault()},true)})()`;
const looks = (t: Theme, fonts: string) => `${fonts}:root{${Object.entries(t).map(([k, v]) => `--${k}:${v}`).join(';')};color-scheme:light}*{box-sizing:border-box}html{overflow-x:hidden}body{margin:0;padding:3px;color:var(--ink);font:430 16px/1.5 var(--font);letter-spacing:-.012em}h1,h2,h3{margin:0 0 .5em;font-weight:560;line-height:1.15;letter-spacing:-.03em}p{margin:0 0 .8em}button,input,select,textarea{font:inherit;letter-spacing:inherit;color:inherit}button{min-height:44px;padding:.4em 1.2em;border:0;border-radius:99px;background:var(--ink);color:var(--sheet);font-weight:570;cursor:pointer;transition:transform .16s cubic-bezier(.23,1,.32,1)}button:active{transform:scale(.97)}button.pale{background:var(--sheet);color:var(--ink)}button[disabled]{background:var(--line);color:var(--soft);cursor:default}[hidden]{display:none!important}input,select,textarea{min-height:44px;padding:.4em .9em;border:0;border-radius:11px;background:var(--sheet)}:focus-visible{outline:2.5px solid var(--ink);outline-offset:1px}@media(prefers-reduced-motion:reduce){*{transition-duration:.01s!important;animation-duration:.01s!important}}`;
/** The whole page for the outer frame. */
export function pluginPage(code: string, data: unknown, theme: Theme, fonts = ''): string {
  const inner = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="${attr(RULES)}"><meta http-equiv="x-dns-prefetch-control" content="off"><style>${looks(theme, fonts)}</style><script>${SHUT}${api(data, theme)}</script>${code.replace(/shadowrootmode/gi, 'data-shadow')}`;
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${attr(RULES)}"><style>html,body{margin:0;height:100%;overflow:hidden}iframe{display:block;border:0;width:100%;height:100%}</style><iframe sandbox="allow-scripts" title="Plug-in" srcdoc="${attr(inner)}"></iframe>`;
}

export type Heard = { do: 'ready' } | { do: 'tall'; px: number } | { do: 'save'; data: unknown } | { do: 'proof'; right: boolean; kind: Kind; said?: string } | { do: 'bad'; says: string; line?: number };
/** Reads a message as if a stranger wrote it. Anything that isn't exactly one of the known kinds is nothing. */
export function hear(m: unknown): Heard | null {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null; const d = m as Record<string, unknown>;
  switch (d.noeos) {
    case 'ready': return { do: 'ready' };
    case 'tall': return typeof d.px === 'number' && Number.isFinite(d.px) ? { do: 'tall', px: Math.min(1600, Math.max(48, Math.round(d.px))) } : null;
    // Going through JSON leaves only plain data: no files, no dates, nothing that refers to itself.
    case 'save': try { const s = JSON.stringify(d.data); return s !== undefined && s.length <= MAX_DATA ? { do: 'save', data: JSON.parse(s) } : null; } catch { return null; }
    case 'proof': return typeof d.right === 'boolean' ? { do: 'proof', right: d.right, kind: d.kind === 'recall' || d.kind === 'explain' ? d.kind : 'use', said: typeof d.said === 'string' && d.said.trim() ? d.said.slice(0, 500) : undefined } : null;
    case 'bad': return typeof d.says === 'string' ? { do: 'bad', says: d.says.slice(0, 300), line: typeof d.line === 'number' && d.line > 0 && d.line < 1e6 ? Math.round(d.line) : undefined } : null;
    default: return null;
  }
}
export const stamp = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0; return `${s.length}.${h.toString(36)}`; };
/** A plug-in as a file: an ordinary page, with its name in the first line. Any editor opens it. */
export const toFile = (name: string, code: string) => `<!-- noeos plug-in: ${(name || 'My tool').replace(/--+/g, '-').replace(/[<>\r\n]/g, ' ')} -->\n${code}`;
export function fromFile(text: string, file: string): { name: string; code: string } | null { const s = text.replace(/^\ufeff/, ''), m = /^\s*<!--\s*noeos plug-in:\s*(.*?)\s*-->\r?\n?/.exec(s), code = m ? s.slice(m[0].length) : s; return code.trim() && code.length <= MAX_CODE && !code.includes('\0') ? { name: (m?.[1] || file.replace(/\.\w+$/, '')).slice(0, 80), code } : null; }
