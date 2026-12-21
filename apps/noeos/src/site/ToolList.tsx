// The page that lists every tool. It is the only public page that needs all of them, so it comes by itself.
import { t } from '../say';
import { shelves, tools } from '../tools';
import { Live } from './Landing';
import { End, Head } from './Site';

export default function Tools() {
  return <><Head title={t('Everything within reach')} say={t('Each tool does one thing that helps something stay. Put it on your page, next to what you are reading. What you show with it counts.')} />
    <section className="live-shelf"><div className="live-grid"><Live from={tools} tool="plot" data={{ text: 'ax² + bx + c', a: 1, b: -2, c: -1 }} /><Live from={tools} tool="twins" /><Live from={tools} tool="spot" /></div></section>
    <section className="tool-list">{shelves.map(([k, name]) => { const l = tools.filter((x) => x.shelf === k); return l.length ? <div key={k}><h2>{t(name)}</h2><ul>{l.map((x) => <li key={x.id}><strong>{t(x.name)}</strong><span>{t(x.what)}</span></li>)}</ul></div> : null; })}</section>
    <End title={t('Pull up a chair')} /></>;
}
