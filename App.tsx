import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Finances from './finances';
import { TEX } from './tex';
import { BIRD } from './logo';
import { COVER, LEATHER, LAMP, WOOD, SKY } from './art';
import '@fontsource/cinzel/latin-400.css';
import { get, put, backup, restore, compress } from './db';

const NAMES = ['Études & carrière', 'Foi & spiritualité', 'Mon carnet féminin', 'Créativité & culture', 'Finances', 'Moi'];
const PALETTE = ['#721C34', '#C5A059', '#2F4B3C', '#27405E', '#6B4A6E', '#9C5B44', '#E8D9C5'];
type Folder = { color: string; image?: string; id?: number; name?: string; tint?: boolean; photo?: string };
type Pic = { id: string; src: string; x: number; y: number; w: number };
export const btn = 'shrink-0 whitespace-nowrap min-h-[44px] rounded-md border border-or px-4 text-bordeaux bg-creme';
const fail = () => alert('Enregistrement impossible. Vérifiez l’espace libre et évitez la navigation privée.');

export function useStored<T>(key: string, initial: T) {
  const [v, set] = useState<T>(initial);
  const ref = useRef(v);
  useEffect(() => { get<T>(key).then(s => { if (s !== undefined) { ref.current = s; set(s); } }).catch(fail); }, []);
  const update = (f: (old: T) => T, save = true) => {
    ref.current = f(ref.current); set(ref.current);
    if (save) put(key, ref.current).catch(fail);
  };
  return [v, update] as const;
}

function Pick({ label, many, onPick }: { label: string; many?: boolean; onPick: (s: string[]) => void }) {
  const [busy, setBusy] = useState(false);
  return <label className={btn + ' inline-flex items-center cursor-pointer'}>{busy ? 'Compression…' : label}
    <input type="file" accept="image/*" multiple={many} className="sr-only" disabled={busy}
      onChange={async e => {
        const input = e.currentTarget, out: string[] = [];
        setBusy(true);
        for (const f of Array.from(input.files || [])) {
          try { out.push(await compress(f)); } catch { alert('Image illisible : ' + f.name); }
        }
        if (out.length) onPick(out);
        input.value = ''; setBusy(false);
      }} /></label>;
}

const light = (h: string) => { const n = parseInt(h.slice(1), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150; };

function Editor({ f, change }: { f: Folder; change: (f: Folder) => void }) {
  const [hex, setHex] = useState(f.color);
  const color = (c: string) => { setHex(c); if (/^#[0-9a-f]{6}$/i.test(c)) change({ ...f, color: c, tint: true } as Folder); };
  return <div className="mt-2 space-y-2 rounded-md border border-or/50 bg-white p-3">
    <div className="flex flex-wrap gap-2">{PALETTE.map(c => <button key={c} aria-label={'Couleur ' + c} onClick={() => color(c)} className="h-11 w-11 rounded-full border-2 border-or" style={{ background: c }} />)}</div>
    <label className="block">Code HEX <input value={hex} onChange={e => color(e.target.value)} maxLength={7} className="ml-2 w-28 rounded border border-or p-2 text-base" /></label>
    <div className="flex flex-wrap gap-2">
      <Pick label={f.image ? 'Remplacer l’image' : 'Importer une image'} onPick={([image]) => change({ ...f, image })} />
      {f.image && <button className={btn} onClick={() => change({ ...f, image: undefined })}>Supprimer l’image</button>}
      {(f as any).tint && <button className={btn} onClick={() => change({ color: f.color, image: f.image })}>Texture d’origine</button>}
    </div>
  </div>;
}

function Vision() {
  const [pics, setPics] = useStored<Pic[]>('vision', []);
  const [sel, setSel] = useState(''), [locked, setLocked] = useState(true);
  const fit = (id: string) => { const img = board.current?.querySelector<HTMLImageElement>(`[data-id="${id}"] img`); if (!img) return;
    const w = Math.min(100, 75 * img.naturalWidth / img.naturalHeight); setPics(o => [...o.filter(p => p.id !== id), ...o.filter(p => p.id === id).map(p => ({ ...p, w, x: (100 - w) / 2, y: 0 }))]); };
  const board = useRef<HTMLDivElement>(null);
  const drag = useRef<{ px: number; py: number; p: Pic; size: boolean } | null>(null);
  const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
  const add = (srcs: string[]) => setPics(old => [...old, ...srcs.map((src, i) => {
    const n = old.length + i;
    return { id: Date.now() + '-' + n, src, x: 2 + (n % 3) * 33, y: 2 + (Math.floor(n / 3) % 3) * 32, w: 30 };
  })]);
  const move = (e: React.PointerEvent) => {
    const d = drag.current, b = board.current; if (!d || !b) return;
    const dx = (e.clientX - d.px) / b.clientWidth * 100, dy = (e.clientY - d.py) / b.clientHeight * 100;
    setPics(old => old.map(p => p.id !== d.p.id ? p : d.size
      ? { ...p, w: clamp(d.p.w + dx, 12, 100 - p.x) }
      : { ...p, x: clamp(d.p.x + dx, 0, 100 - p.w), y: clamp(d.p.y + dy, 0, 85) }), false);
  };
  const end = () => { if (drag.current) { drag.current = null; setPics(o => o); } };
  const start = (p: Pic, size: boolean) => (e: React.PointerEvent) => {
    if (locked) return; e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId);
    setSel(p.id); drag.current = { px: e.clientX, py: e.clientY, p, size };
  };
  return <section><h2 className="titre">Vision board</h2>
    <div className="mb-3 flex flex-wrap gap-2"><button className={btn} disabled={!pics.length} onClick={() => saveBoard(pics).catch(() => alert('Export impossible.'))}>Télécharger le Vision board</button>
      <button className={btn} onClick={() => { setLocked(!locked); setSel(''); }}>{locked ? 'Modifier le tableau' : 'Verrouiller'}</button>
      {!locked && <><Pick label="Ajouter des photos" many onPick={add} />
      <Pick label="Importer un montage" onPick={([src]) => setPics(o => [...o, { id: 'm' + Date.now(), src, x: 0, y: 0, w: 100 }])} /></>}
      {sel && <><button className={btn} onClick={() => fit(sel)}>Ajuster l’image entière</button>
        <Pick label="Remplacer" onPick={([src]) => setPics(o => o.map(p => p.id === sel ? { ...p, src } : p))} />
        <button className={btn} onClick={() => setPics(o => [...o.filter(p => p.id !== sel), ...o.filter(p => p.id === sel)])}>Premier plan</button>
        <button className={btn} onClick={() => { setPics(o => o.filter(p => p.id !== sel)); setSel(''); }}>Supprimer</button>
      </>}</div>
    <div ref={board} className="relative aspect-[4/3] overflow-hidden rounded-lg border border-or bg-white">
      {!pics.length && <p className="p-6 text-center">Ajoutez plusieurs photos : elles se placeront en collage.</p>}
      {pics.map(p => <div key={p.id} data-id={p.id} className={'absolute select-none ' + (locked ? '' : 'touch-none ') + (sel === p.id ? 'ring-2 ring-bordeaux' : '')}
        style={{ left: p.x + '%', top: p.y + '%', width: p.w + '%' }}
        onPointerDown={start(p, false)} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <img src={p.src} alt="" draggable={false} className="block w-full border-4 border-white shadow-md" />
        {sel === p.id && <span aria-label="Redimensionner" onPointerDown={start(p, true)} className="absolute -bottom-2 -right-2 h-11 w-11 touch-none rounded-full border-4 border-white bg-bordeaux" />}
      </div>)}
    </div></section>;
}

type Setup = { name: string; year: string; country: string; city: string; currency: string; hijri: boolean; done: boolean };
const DEF: Setup = { name: 'Rokhaya', year: '2027', country: 'Sénégal', city: 'Dakar', currency: 'FCFA', hijri: true, done: false };
type Ev = { id: string; date: string; title: string };
type Win = { id: string; title: string; date: string; note: string; photo?: string; pdf?: string };
const MOIS = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
export const iso = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const field = 'w-full rounded border border-or bg-white p-2 text-base';

function Calendar({ hijri }: { hijri: boolean }) {
  const [events, setEvents] = useStored<Ev[]>('events', []);
  const [view, setView] = useState('Mois');
  const [d, setD] = useState(() => new Date().getFullYear() < 2027 ? new Date(2027, 0, 1) : new Date());
  const [form, setForm] = useState<Ev>();
  const y = d.getFullYear(), mo = d.getMonth();
  const step = (k: number) => setD(view === 'Année' ? new Date(y + k, mo, 1) : view === 'Mois' ? new Date(y, mo + k, 1) : new Date(y, mo, d.getDate() + 7 * k));
  const hj = (x: Date, long?: boolean) => new Intl.DateTimeFormat('fr-u-ca-islamic-umalqura', long ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric' }).format(x);
  const start = view === 'Mois' ? new Date(y, mo, 1) : d;
  const offset = (start.getDay() + 6) % 7;
  const days = Array.from({ length: view === 'Mois' ? Math.ceil((offset + new Date(y, mo + 1, 0).getDate()) / 7) * 7 : 7 }, (_, i) => new Date(y, mo, start.getDate() - offset + i));
  return <section><h2 className="titre">Calendrier</h2>
    <div className="mb-2 flex flex-wrap gap-2">{['Année', 'Mois', 'Semaine'].map(v => <button key={v} className={btn + (v === view ? ' font-bold ring-2 ring-or' : '')} onClick={() => setView(v)}>{v}</button>)}
      <button className={btn} aria-label="Précédent" onClick={() => step(-1)}>‹</button><button className={btn} aria-label="Suivant" onClick={() => step(1)}>›</button></div>
    <p className="mb-2 font-serif text-xl">{view === 'Année' ? y : MOIS[mo] + ' ' + y}{hijri && view !== 'Année' && ', ' + hj(d, true)}</p>
    {view === 'Année' ? <div className="grid grid-cols-3 gap-2">{MOIS.map((n, i) => <button key={n} className={btn} onClick={() => { setD(new Date(y, i, 1)); setView('Mois'); }}>{n} ({events.filter(e => e.date.startsWith(iso(new Date(y, i, 1)).slice(0, 7))).length})</button>)}</div>
    : <div className="grid grid-cols-7 gap-1">{['L','M','M','J','V','S','D'].map((j, i) => <b key={i} className="text-center">{j}</b>)}
      {days.map(x => { const k = iso(x), list = events.filter(e => e.date === k); return <button key={k} onClick={() => setForm({ id: '', date: k, title: '' })} className={'min-h-[64px] overflow-hidden rounded border border-or/40 bg-white p-1 text-left ' + (view === 'Mois' && x.getMonth() !== mo ? 'opacity-40' : '')}>
        {x.getDate()} {hijri && <small className="text-or">{hj(x)}</small>}
        {list.map(e => <span key={e.id} onClick={v => { v.stopPropagation(); setForm(e); }} className="block truncate rounded bg-bordeaux px-1 text-xs text-white">{e.title}</span>)}</button>; })}</div>}
    {form && <form className="carte mt-3 space-y-2" onSubmit={e => { e.preventDefault(); const n = { ...form, id: form.id || String(Date.now()) }; setEvents(o => [...o.filter(x => x.id !== n.id), n]); setForm(undefined); }}>
      <input required className={field} placeholder="Événement, rendez-vous, échéance…" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
      <input required type="date" className={field} value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} />
      <button className={btn}>Enregistrer</button> <button type="button" className={btn} onClick={() => setForm(undefined)}>Annuler</button>{' '}
      {form.id && <button type="button" className={btn} onClick={() => { if (confirm('Supprimer cet événement ?')) { setEvents(o => o.filter(x => x.id !== form.id)); setForm(undefined); } }}>Supprimer</button>}
    </form>}
  </section>;
}

function Setup9({ init, done, folders }: { init: Setup; done: (s: Setup) => void; folders: React.ReactNode }) {
  const [s, set] = useState(init), [n, setN] = useState(1);
  const input = (label: string, k: 'name' | 'year' | 'country' | 'city' | 'currency') => <label className="block">{label}<input className={field} value={s[k]} onChange={e => set({ ...s, [k]: e.target.value })} /></label>;
  const titles = ['Ton identité', 'Ton année', 'Ton pays', 'Ta ville', 'Ta devise', 'Tes calendriers', 'Tes couleurs', 'Ton Vision board', 'Tout est prêt'];
  return <main className="mx-auto max-w-3xl space-y-4 p-5"><p>Étape {n} sur 9</p><h1 className="titre">{titles[n - 1]}</h1>
    {n === 1 ? input('Prénom', 'name') : n === 2 ? input('Année', 'year') : n === 3 ? input('Pays', 'country') : n === 4 ? input('Ville', 'city') : n === 5 ? input('Devise', 'currency')
    : n === 6 ? <><p>Le calendrier grégorien est toujours affiché.</p><label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" checked={s.hijri} onChange={e => set({ ...s, hijri: e.target.checked })} />Afficher aussi le calendrier hégirien</label></>
    : n === 7 ? folders : n === 8 ? <Vision /> : <p>{s.name}, {s.city} ({s.country}), {s.currency}, {s.year}.</p>}
    <div className="flex gap-2">{n > 1 && <button className={btn} onClick={() => setN(n - 1)}>Retour</button>}
      <button className={btn} onClick={() => n < 9 ? setN(n + 1) : done({ ...s, done: true })}>{n < 9 ? 'Continuer' : 'Entrer dans Sillage'}</button></div></main>;
}

type Stroke = { c: string; w: number; a: number; e?: boolean; p: number[][] };
type Page = { id: string; title: string; date: string; text: string; font: number; photos: string[]; docs: { name: string; data: string }[]; ink: Stroke[] };
const FONTS = ['"Snell Roundhand","Bradley Hand",cursive', 'Cinzel,serif', '-apple-system,sans-serif'];
const readFile = (f: File) => new Promise<string>(ok => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsDataURL(f); });

function Sheet({ pg, change, tool, plain }: { plain?: boolean; pg: Page; change: (p: Partial<Page>, now?: boolean) => void; tool: Stroke | null }) {
  const ref = useRef<HTMLCanvasElement>(null), cur = useRef<Stroke | null>(null);
  const draw = () => {
    const x = ref.current!.getContext('2d')!; x.clearRect(0, 0, 600, 800); x.lineCap = x.lineJoin = 'round';
    [...pg.ink, ...(cur.current ? [cur.current] : [])].forEach(s => {
      x.globalCompositeOperation = s.e ? 'destination-out' : 'source-over'; x.globalAlpha = s.a; x.strokeStyle = s.c; x.lineWidth = s.w;
      x.beginPath(); s.p.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.lineTo(s.p[s.p.length - 1][0] + 0.1, s.p[s.p.length - 1][1]); x.stroke();
    });
  };
  useEffect(draw, [pg.ink]);
  const at = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * 600 / r.width), Math.round((e.clientY - r.top) * 800 / r.height)]; };
  const end = () => { const s = cur.current; if (s) { cur.current = null; change({ ink: [...pg.ink, s] }, true); } };
  return <div className={'papier relative aspect-[3/4] w-full ' + (plain ? 'net' : '')}>
    <textarea aria-label="Texte de la page" value={pg.text} placeholder="Écrire ici…" onChange={e => change({ text: e.target.value })} onBlur={() => change({}, true)} className="absolute inset-0 h-full w-full resize-none bg-transparent p-4 text-lg leading-8" style={{ fontFamily: FONTS[pg.font] }} />
    <canvas ref={ref} width={600} height={800} className={'absolute inset-0 h-full w-full ' + (tool ? 'touch-none' : 'pointer-events-none')}
      onPointerDown={e => { if (!tool || cur.current) return; e.currentTarget.setPointerCapture(e.pointerId); cur.current = { ...tool, p: [at(e)] }; draw(); }}
      onPointerMove={e => { if (cur.current) { cur.current.p.push(at(e)); draw(); } }} onPointerUp={end} onPointerCancel={end} />
  </div>;
}

function Carnet({ id, moi, two }: { id: string; moi?: boolean; two?: boolean }) {
  const [pages, setPages] = useStored<Page[]>('carnet-' + id, []);
  const [titled, setTitled] = useState<string[]>([]);
  const [i, setI] = useState(0), [mode, setMode] = useState('texte'), [color, setColor] = useState('#721C34'), [hl, setHl] = useState('#f7d84a'), [w, setW] = useState(4), [active, setActive] = useState(0);
  const timer = useRef(0);
  const n = two ? 2 : 1, start = i - i % n, shown = pages.slice(start, start + n), pg = shown[active] || shown[0];
  const change = (pid: string) => (p: Partial<Page>, now?: boolean) => {
    setPages(o => o.map(x => x.id === pid ? { ...x, ...p } : x), !!now); clearTimeout(timer.current);
    if (!now) timer.current = window.setTimeout(() => setPages(o => o), 600);
  };
  const add = () => { const len = pages.length; setPages(o => [...o, ...Array.from({ length: n }, (_, k) => ({ id: Date.now() + '-' + k, title: '', date: iso(new Date()), text: '', font: 2, photos: [], docs: [], ink: [] }))]); setI(len); setActive(0); };
  const tool: Stroke | null = mode === 'stylo' ? { c: color, w, a: 1, p: [] } : mode === 'surligneur' ? { c: hl, w: w * 5, a: 0.35, p: [] } : mode === 'gomme' ? { c: '#000', w: w * 6, a: 1, e: true, p: [] } : null;
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2"><button className={btn} onClick={add}>Nouvelle page</button>
      {pages.length > 0 && <><button className={btn} disabled={start === 0} onClick={() => setI(start - n)}>‹</button><button className={btn} disabled={start + n >= pages.length} onClick={() => setI(start + n)}>›</button>
        <select aria-label="Historique des pages" className={field + ' !w-auto'} value={start} onChange={e => setI(+e.target.value)}>{pages.map((p, k) => k % n ? null : <option key={p.id} value={k}>{p.date} {p.title || 'Page ' + (k + 1)}</option>)}</select></>}</div>
    {pg && <>
      <div className="flex flex-wrap items-center gap-3">{moi && !pg.title && <button className={btn} onClick={() => setTitled(t => [...t, pg.id])}>Ajouter un titre</button>}{['texte', 'stylo', 'surligneur', 'gomme'].map(m => <button key={m} className={btn + (m === mode ? ' ring-2 ring-bordeaux' : '')} onClick={() => setMode(m)}>{m}</button>)}
        {mode === 'stylo' && ['#721C34', '#C5A059', '#1d1a22'].map(c => <button key={c} aria-label={c} onClick={() => setColor(c)} className="h-11 w-11 rounded-full border-2" style={{ background: c }} />)}
        {mode === 'surligneur' && ['#f7d84a', '#f49ac1', '#8fd18a', '#8cc8f2'].map(c => <button key={c} aria-label={c} onClick={() => setHl(c)} className="h-11 w-11 rounded-full border-2" style={{ background: c }} />)}
        <input type="range" min="1" max="12" value={w} onChange={e => setW(+e.target.value)} aria-label="Épaisseur" />
        <button className={btn} onClick={() => change(pg.id)({ ink: pg.ink.slice(0, -1) }, true)}>Annuler</button>
        <button className={btn} onClick={() => confirm('Effacer les tracés de cette page ?') && change(pg.id)({ ink: [] }, true)}>Effacer</button>
        <select aria-label="Police" className={field + ' !w-auto'} value={pg.font} onChange={e => change(pg.id)({ font: +e.target.value }, true)}><option value={0}>Manuscrite</option><option value={1}>Cinzel</option><option value={2}>Épurée</option></select></div>
      <div key={start + '-' + n} className={'tourne grid gap-1 ' + (two ? 'grid-cols-2 ' : '') + (moi ? 'cuir p-3' : '')}>{shown.map((p, k) => <div key={p.id} className="space-y-2" onPointerDownCapture={() => setActive(k)}>
        {(!moi || p.title || titled.includes(p.id)) && <input className={moi ? 'w-full border-b border-or bg-transparent p-2 text-center font-serif text-xl italic text-creme' : field} placeholder="Titre" value={p.title} onFocus={() => moi && !titled.includes(p.id) && setTitled(t => [...t, p.id])} onChange={e => change(p.id)({ title: e.target.value })} />}
        <input type="date" className={field} value={p.date} onChange={e => change(p.id)({ date: e.target.value }, true)} />
        <Sheet plain={!moi} pg={p} change={change(p.id)} tool={tool} />
        <div className="flex flex-wrap gap-2 rounded bg-creme p-2"><Pick label="Photo" onPick={s => change(p.id)({ photos: [...p.photos, ...s] }, true)} />
          <label className={btn + ' inline-flex items-center'}>Document<input type="file" className="sr-only" onChange={async e => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 1e7) return alert('10 Mo maximum.'); const data = await readFile(f); setPages(o => o.map(x => x.id === p.id ? { ...x, docs: [...x.docs, { name: f.name, data }] } : x)); }} /></label>
          {p.photos.map((s, j) => <img key={j} src={s} alt="" className="w-full" onClick={() => confirm('Supprimer cette photo ?') && change(p.id)({ photos: p.photos.filter((_, q) => q !== j) }, true)} />)}
          {p.docs.map((d, j) => <span key={j}><a className="underline" href={d.data} download={d.name}>{d.name}</a> <button className="min-h-[44px] px-2" aria-label="Supprimer le document" onClick={() => confirm('Supprimer ce document ?') && change(p.id)({ docs: p.docs.filter((_, q) => q !== j) }, true)}>✕</button></span>)}</div>
      </div>)}</div></>}
  </div>;
}

function Header({ name }: { name: string }) {
  const [pet] = useStored('animal', '');
  const d = new Date(), o = { day: 'numeric', month: 'long', year: 'numeric' } as const;
  return <header className="flex items-center justify-between gap-3"><div><h1 className="font-serif text-4xl text-bordeaux">Bonjour {name}</h1>
    <p>{new Intl.DateTimeFormat('fr-FR', o).format(d)} · {new Intl.DateTimeFormat('fr-u-ca-islamic-umalqura', o).format(d)}</p></div>
    {pet ? <img src={pet} alt="Animal de l’année" className="h-20 w-32 rounded object-cover" /> :
    <svg viewBox="0 0 160 80" className="w-36 shrink-0" role="img" aria-label="Léopard qui marche"><path fill="#C08A3E" d="M150 22c-4-9-16-11-22-4l-8 7C100 29 80 23 58 26c-14 2-22 9-27 20-5 12-15 18-25 11-5-4-3-11 2-10-1 3 0 5 3 6 6 2 9-6 14-16 7-14 17-20 33-20 22-2 42 2 56-2l9-8 2-6 6 4c6 0 9 2 11 6l10 7-3 7-13 2-9 14 3 23 8 3v3h-13l-6-27-8-6c-10 8-24 9-36 7l-12 12 9 11 8 1v3H69L55 53l-4 10-11 8 6 2v3H31l-1-5 12-11 3-19 14-9 63-3 18-7z" />
      {[[62,34],[75,31],[89,35],[103,32],[70,42],[84,43],[98,42],[55,42],[114,31],[46,45],[126,24]].map(([x, y]) => <circle key={x + '-' + y} cx={x} cy={y} r="2.6" fill="none" stroke="#3d240f" strokeWidth="1.8" strokeDasharray="4 2" />)}</svg>}
  </header>;
}
function Banner() {
  const [b, set] = useStored('banner', { text: '2027 : construire ma vie sans me perdre', color: '#FAF8F5', image: undefined as string | undefined });
  const [edit, setEdit] = useState(false);
  return <div><p className="rounded border-y-2 border-or bg-cover bg-center py-8 text-center font-serif text-2xl italic" style={{ backgroundColor: b.color, backgroundImage: b.image && `url(${b.image})`, color: b.image || !light(b.color) ? '#fff' : 'rgb(var(--p))', textShadow: b.image ? '0 1px 5px #000' : undefined }}>{b.text}</p>
    <button className="min-h-[44px] underline" onClick={() => setEdit(!edit)}>Modifier la bannière</button>
    {edit && <><input className={field} value={b.text} onChange={e => { const text = e.target.value; set(o => ({ ...o, text })); }} /><Editor key={b.color} f={b} change={v => set(o => ({ text: o.text, color: v.color, image: v.image }))} /></>}</div>;
}
function Letter({ name }: { name: string }) {
  const [letter, set] = useStored('letter', { text: '', sealed: false });
  const [open, setOpen] = useState(false);
  const now = new Date(), due = iso(now) >= '2027-12-31';
  const age = now.getFullYear() < 2027 ? 0 : now.getFullYear() > 2027 ? 1 : (now.getMonth() + 1) / 12;
  return <section className="carte text-center"><h2 className="titre">Lettre du 31 décembre 2027</h2>
    <button onClick={() => setOpen(!open)} aria-label="Enveloppe" className="enveloppe" style={{ filter: `sepia(${age * 0.6})` }}><span className="sceau">{name}</span></button>
    {open && (letter.sealed && !due ? <p>Lettre scellée jusqu’au 31 décembre 2027.</p> : letter.sealed ? <p className="whitespace-pre-wrap text-left">{letter.text}</p>
      : <><textarea className={field} rows={8} value={letter.text} placeholder="Chère moi," style={{ background: `rgb(255,${252 - age * 18},${244 - age * 60})` }} onChange={e => { const text = e.target.value; set(l => ({ ...l, text })); }} />
        <button className={btn} disabled={!letter.text.trim()} onClick={() => confirm('Sceller ? La lettre ne sera plus lisible ni modifiable avant le 31 décembre 2027.') && set(l => ({ ...l, sealed: true }))}>Sceller la lettre</button></>)}</section>;
}
function Archives() {
  const [arch, set] = useStored<{ date: string; events: Ev[]; wins: Win[]; vision: Pic[]; letter?: unknown }[]>('archives', []);
  const run = async () => { if (!confirm('Créer une archive ? Rien ne sera effacé.')) return;
    const snap = { date: iso(new Date()), events: await get<Ev[]>('events') || [], wins: await get<Win[]>('wins') || [], vision: await get<Pic[]>('vision') || [], letter: await get('letter') };
    set(a => [...a, snap]); };
  return <section><h1 className="titre">Archives PHOENIX</h1><button className={btn} onClick={run}>Archiver l’année</button>
    {arch.map((a, i) => <details key={i} className="carte mt-2"><summary>Archive du {a.date}</summary>{a.events.map(e => <p key={e.id}>{e.date} : {e.title}</p>)}
      {a.wins.map(w => <div key={w.id}><b>{w.title}</b> {w.date}<p>{w.note}</p>{w.photo && <img src={w.photo} alt="" />}{w.pdf && <a className="underline" href={w.pdf} download={w.title + '.pdf'}>PDF</a>}</div>)}
      {a.vision.map(p => <img key={p.id} src={p.src} alt="" />)}</details>)}</section>;
}
function Icons() {
  const [logo, setLogo] = useStored('logo', ''); const [, setPet] = useStored('animal', '');
  useEffect(() => { if (!logo) return; let l = document.querySelector<HTMLLinkElement>('link[rel=apple-touch-icon]'); if (!l) { l = document.createElement('link'); l.rel = 'apple-touch-icon'; document.head.appendChild(l); } l.href = logo; }, [logo]);
  const png = (s: string) => { const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 180; const m = Math.min(img.width, img.height); c.getContext('2d')!.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, 180, 180); setLogo(() => c.toDataURL('image/png')); }; img.src = s; };
  return <div className="flex flex-wrap items-center gap-2"><Pick label="Importer le logo de l’application" onPick={([s]) => png(s)} />{logo && <img src={logo} alt="Logo" className="h-14 w-14 rounded-xl" />}
    <Pick label="Photo de l’animal de l’année" onPick={([s]) => setPet(() => s)} /><button className={btn} onClick={() => setPet(() => '')}>Revenir au léopard</button></div>;
}
function Toast() {
  const [on, set] = useState(false);
  useEffect(() => { let t = 0; const f = () => { set(true); clearTimeout(t); t = window.setTimeout(() => set(false), 1500); }; addEventListener('saved', f); return () => removeEventListener('saved', f); }, []);
  return on ? <div role="status" className="fixed bottom-4 right-4 z-40 rounded-full bg-bordeaux px-4 py-2 text-creme">Enregistré ✓</div> : null;
}

type Rec = Record<string, any>;
export function Records({ k, fields, sum, view }: { k: string; fields: string[]; sum?: string; view?: (l: Rec[], edit: (r: Rec) => void, set: (f: (o: Rec[]) => Rec[]) => void) => React.ReactNode }) {
  const [list, set] = useStored<Rec[]>(k, []);
  const [f, setF] = useState<Rec>();
  const spec = fields.map(x => x.split(':'));
  const box = useRef<HTMLFormElement>(null);
  useEffect(() => { box.current?.scrollIntoView({ block: 'center' }); }, [f?.id, !!f]);
  const up = (n: string, v: any) => setF(o => o && { ...o, [n]: v });
  return <div className="space-y-2"><button className={btn} onClick={() => setF({ id: '' })}>Ajouter</button>
    {sum && <b className="ml-3">Total : {list.reduce((t, r) => t + (+r[sum] || 0), 0).toLocaleString('fr-FR')} FCFA</b>}
    {f && <form ref={box} className="carte space-y-2" onSubmit={e => { e.preventDefault(); const r: Rec = { ...f, id: f.id || String(Date.now()) }; if (r['État'] === 'Appris') r.star = 1; set(o => [...o.filter(x => x.id !== r.id), r]); setF(undefined); }}>
      {spec.map(([n, t, opts], j) => <div key={n}><span className="block">{n}</span>
        {t === 'a' ? <textarea className={field} value={f[n] || ''} onChange={e => up(n, e.target.value)} />
        : t === 's' ? <select className={field} value={f[n] || ''} onChange={e => up(n, e.target.value)}><option value="">Choisir</option>{opts.split('|').map(o => <option key={o}>{o}</option>)}</select>
        : t === 'p' ? <><Pick label="Ajouter des photos" many onPick={s => setF(o => o && { ...o, [n]: [...(o[n] || []), ...s] })} /><div className="flex flex-wrap gap-2">{(f[n] || []).map((s: string, q: number) => <img key={q} src={s} alt="" className="h-20" onClick={() => confirm('Supprimer cette photo ?') && up(n, f[n].filter((_: string, z: number) => z !== q))} />)}</div></>
        : t === 'f' ? <><input type="file" accept="application/pdf,image/*" onChange={async e => { const x = e.target.files?.[0]; if (!x) return; if (x.size > 1e7) return alert('10 Mo maximum.'); up(n, { name: x.name, data: await readFile(x) }); }} />{f[n] && f[n].name}</>
        : <input required={j === 0} aria-label={n} type={t === 'd' ? 'date' : t === 'n' ? 'number' : 'text'} className={field} value={f[n] || ''} onChange={e => up(n, e.target.value)} />}</div>)}
      <button className={btn}>Enregistrer</button> <button type="button" className={btn} onClick={() => setF(undefined)}>Fermer</button>{' '}
      {f.id && <button type="button" className={btn} onClick={() => { if (confirm('Supprimer définitivement ?')) { set(o => o.filter(x => x.id !== f.id)); setF(undefined); } }}>Supprimer</button>}</form>}
    {view ? view(list, setF, set) : list.map(r => <div key={r.id} className="carte">{spec.map(([n, t]) => !r[n] ? null : t === 'p' ? <div key={n} className="grid grid-cols-3 gap-2">{r[n].map((s: string, q: number) => <img key={q} src={s} alt={n} />)}</div>
      : t === 'f' ? <p key={n}><a className="underline" href={r[n].data} download={r[n].name}>{r[n].name}</a></p> : <p key={n} className="whitespace-pre-wrap"><b>{n} :</b> {/^https?:\/\//.test(r[n]) ? <a className="underline" href={r[n]} target="_blank" rel="noreferrer">{r[n]}</a> : r[n]}</p>)}
      <button className="min-h-[44px] underline" onClick={() => setF(r)}>Modifier</button></div>)}</div>;
}
function Subs({ k, title, names, color, children }: { k: string; title: string; names: string[]; color: string; children: (i: number) => React.ReactNode }) {
  const [cfg, setCfg] = useStored<Folder[]>(k, names.map(() => ({ color })));
  const [open, setOpen] = useState(-1), [edit, setEdit] = useState(-1);
  if (open >= 0) return <section className="space-y-3"><button className={btn} onClick={() => setOpen(-1)}>‹ {title}</button><h1 className="titre">{names[open]}</h1><React.Fragment key={open}>{children(open)}</React.Fragment></section>;
  return <section><h1 className="titre">{title}</h1><div className="grid grid-cols-2 items-start gap-4 md:grid-cols-3">{names.map((n, i) => <div key={n}>
    <button onClick={() => setOpen(i)} className="pochette flex h-32 w-full items-end bg-cover bg-center p-3 font-serif text-lg text-white" style={{ backgroundColor: cfg[i].color, backgroundImage: cfg[i].image && `url(${cfg[i].image})`, textShadow: '0 1px 4px #000' }}>{n}</button>
    <button className="min-h-[44px] underline" onClick={() => setEdit(edit === i ? -1 : i)}>Personnaliser</button>
    {edit === i && <Editor key={cfg[i].color} f={cfg[i]} change={v => setCfg(o => o.map((x, j) => j === i ? v : x))} />}</div>)}</div></section>;
}
const Studies = () => <Subs k="subs" title="Études & carrière" color="#721C34" names={['Master 2', 'OnePilot', 'Candidatures', 'Mon emploi', 'English corner', 'Portfolio']}>{i => <>
  {i === 1 && <><h2 className="titre">Revenus</h2><Records k="revenus-onepilot" fields={['Libellé', 'Date:d', 'Montant:n']} sum="Montant" /></>}
  {i === 2 && <Records k="candidatures" fields={['Entreprise', 'Poste', 'Date de candidature:d', 'Documents envoyés', 'Statut', 'Contact', 'Notes:a', 'Relance:d']} />}
  <Carnet id={'sub' + i} /></>}</Subs>;

function Cycle() {
  const [regles, setR] = useState<Rec[]>([]);
  useEffect(() => { const f = () => { get<Rec[]>('regles').then(x => setR(x || [])); }; f(); addEventListener('saved', f); return () => removeEventListener('saved', f); }, []);
  const l = regles.map(r => r['Début']).filter(Boolean).sort();
  const day = (s: string) => Date.parse(s + 'T12:00:00Z') / 864e5, show = (n: number) => new Date(n * 864e5).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const gaps = l.slice(1).map((s, i) => day(s) - day(l[i])).filter(g => g >= 15 && g <= 60);
  const len = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : 28;
  const last = l.length ? day(l[l.length - 1]) : 0, next = last + len, ov = next - 14, t = day(iso(new Date()));
  const phase = t >= next ? 'Règles attendues ou retard' : t - last < 5 ? 'Menstruelle' : t < ov - 5 ? 'Folliculaire' : t <= ov + 1 ? 'Ovulatoire' : 'Lutéale';
  return <>{last > 0 && <div className="carte"><p><b>Durée du cycle :</b> {len} jours {gaps.length ? '(moyenne)' : '(valeur par défaut)'}</p><p><b>Phase estimée :</b> {phase}</p><p><b>Prochaines règles (estimation) :</b> {show(next)}</p><p><b>Ovulation (estimation) :</b> {show(ov)}</p><p><b>Fenêtre fertile (estimation) :</b> du {show(ov - 5)} au {show(ov + 1)}</p><small>Estimations seulement : à ne pas utiliser comme contraception.</small></div>}
    <h2 className="titre">Menstruations</h2><Records k="regles" fields={['Début:d', 'Fin:d']} />
    <h2 className="titre">Suivi quotidien</h2><Records k="cycle-jour" fields={['Date:d', 'Symptômes', 'Douleurs', 'Humeur', 'Énergie', 'Sommeil', 'Peau', 'Cheveux']} />
    <h2 className="titre">Les hormones</h2>{[['Œstrogènes', 'Ils montent avant l’ovulation et épaississent la muqueuse de l’utérus.'], ['Progestérone', 'Produite surtout après l’ovulation, elle prépare la muqueuse à une grossesse. Sa chute précède les règles.'], ['LH', 'Son pic déclenche l’ovulation.'], ['FSH', 'Elle stimule la croissance des follicules dans les ovaires.']].map(([a, b]) => <details key={a} className="carte"><summary>{a}</summary><p>{b}</p></details>)}</>;
}
const BE = ['Soins du visage', 'Soins du corps', 'Soins des cheveux', 'Recettes', 'Nutrition', 'Boissons et infusions', 'Activité physique', 'Sommeil', 'Relaxation', 'Routines', 'Produits', 'Observations', 'Mes locs'];
function Wellness() {
  const [c, setC] = useState(BE[0]), [a, setA] = useState(0), [b, setB] = useState(1);
  return <><select aria-label="Catégorie" className={field} value={c} onChange={e => setC(e.target.value)}>{BE.map(x => <option key={x}>{x}</option>)}</select>
    {c !== 'Mes locs' ? <Records key={c} k={'be-' + c} fields={['Titre', 'Date:d', 'Notes:a', 'Photos:p']} />
    : <Records key="locs" k="locs" fields={['Titre', 'Date:d', 'Longueur', 'Épaisseur', 'Retouches', 'Coiffures', 'Produits', 'Soins', 'Cuir chevelu', 'Inspirations:a', 'Photos:p']} view={(list, edit) => { const p = [...list].sort((x, y) => String(x.Date).localeCompare(String(y.Date))).filter(r => r.Photos?.length); return <>
      {p.length > 1 && <div className="carte grid grid-cols-2 gap-2">{[[a, setA, 'Avant'], [b, setB, 'Après']].map(([v, set, label]: any) => <div key={label}><b>{label}</b><select aria-label={label} className={field} value={v} onChange={e => set(+e.target.value)}>{p.map((r, i) => <option key={r.id} value={i}>{r.Date} {r.Titre}</option>)}</select><img src={(p[v] || p[0]).Photos[0]} alt={label} /></div>)}</div>}
      {list.map(r => <button key={r.id} className="carte block w-full text-left" onClick={() => edit(r)}><b>{r.Titre}</b> {r.Date}<p>{['Longueur', 'Épaisseur', 'Retouches', 'Coiffures', 'Produits', 'Soins', 'Cuir chevelu', 'Inspirations'].filter(n => r[n]).map(n => n + ' : ' + r[n]).join(' · ')}</p><span className="flex gap-2">{(r.Photos || []).map((s: string, i: number) => <img key={i} src={s} alt="" className="h-24" />)}</span></button>)}</>; }} />}</>;
}
const Feminine = () => <div className="lune"><Subs k="subs-feminin" title="☾ Mon carnet féminin" color="#3b3a5e" names={['Mon cycle', 'Mon suivi médical', 'Mon espace bien-être']}>{i => i === 0 ? <Cycle /> : i === 2 ? <Wellness /> :
  <Records k="medical" fields={['Titre', 'Type:s:Rendez-vous|Consultation|Prescription|Résultat|Compte rendu|Traitement', 'Date:d', 'Médecin', 'Informations:a', 'Document:f']} />}</Subs></div>;

const Culture = () => <Subs k="subs-culture" title="Créativité & culture" color="#5a3b28" names={['Ma bibliothèque', 'Mon ciel de connaissance', 'Mes hobbies & créations']}>{i => i === 0 ? <Library /> : i === 1 ? <Sky /> :
  <><h2 className="titre">Liens et projets</h2><Records k="liens" fields={['Titre', 'Type:s:Lien Pinterest|Inspiration|Projet|Observation', 'Lien', 'Notes:a']} /><h2 className="titre">Pages libres</h2><Carnet id="hobbies" /></>}</Subs>;
type Th = { animal: string; p: string; s: string };
function ThemeBox({ t, set }: { t: Th; set: (f: (o: Th) => Th) => void }) {
  return <div className="carte mt-4 space-y-2"><h2 className="titre">Thème de l’année</h2><label className="block">Animal spirituel<input className={field} value={t.animal} onChange={e => { const animal = e.target.value; set(o => ({ ...o, animal })); }} /></label><p>Son image s’importe avec « Photo de l’animal de l’année ».</p>
    {([['p', 'Couleur primaire'], ['s', 'Couleur secondaire']] as const).map(([k, n]) => <label key={k} className="flex items-center gap-2">{n}<input type="color" value={t[k]} onChange={e => { const v = e.target.value; set(o => ({ ...o, [k]: v })); }} className="h-11 w-14" /><input key={t[k]} defaultValue={t[k]} maxLength={7} className="w-28 rounded border border-or p-2" onChange={e => { const v = e.target.value; if (/^#[0-9a-f]{6}$/i.test(v)) set(o => ({ ...o, [k]: v })); }} /></label>)}</div>;
}
function Intro({ done }: { done: () => void }) {
  useEffect(() => { const t = setTimeout(done, 4200); return () => clearTimeout(t); }, []);
  return <div className="intro fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-bordeaux">
    {Array.from({ length: 30 }, (_, i) => <i key={i} className="braise" style={{ left: (i * 37) % 100 + '%', animationDelay: -(i % 12) / 3 + 's' }} />)}
    <div className="halo" /><img src={BIRD} alt="Phénix Sillage" className="apparait relative max-h-[70vh] max-w-[80%]" />
    <button onClick={done} className="absolute bottom-8 right-6 min-h-[44px] px-4 text-creme underline opacity-70">Passer</button></div>;
}

const Modal = ({ close, children }: { close: () => void; children: React.ReactNode }) => <div className="fixed inset-0 z-30 overflow-y-auto bg-black/60 p-4"><div className="carte mx-auto max-w-2xl space-y-2"><button className={btn} onClick={close}>Fermer</button>{children}</div></div>;
function Album() {
  const [wins, setWins] = useStored<Win[]>('wins', []);
  const [f, setF] = useState<Win>(), [pg, setPg] = useState(0);
  const last = Math.floor(wins.length / 8);
  const save = (w: Win) => { const n = { ...w, id: w.id || String(Date.now()) }; setF(n); setWins(o => o.some(x => x.id === n.id) ? o.map(x => x.id === n.id ? n : x) : [...o, n]); };
  const fresh = () => setF({ id: '', title: '', date: iso(new Date()), note: '' });
  return <section><h2 className="titre">Album des réussites</h2>
    <div key={pg} className="tourne cuir grid grid-cols-2 gap-1 p-3">{[0, 1].map(side => <div key={side} className="papier grid grid-cols-2 content-start gap-2 p-2">{[0, 1, 2, 3].map(k => { const w = wins[pg * 8 + side * 4 + k]; return <button key={k} onClick={() => w ? setF(w) : fresh()} className="aspect-[3/4] overflow-hidden bg-white p-1 pb-2 shadow">
      {w ? <>{w.photo ? <img src={w.photo} alt="" className="h-4/5 w-full object-cover" /> : <span className="flex h-4/5 items-center justify-center">★</span>}<span className="block truncate text-sm">{w.title}</span></> : <span className="text-3xl text-or">+</span>}</button>; })}</div>)}</div>
    <div className="mt-2 flex items-center justify-center gap-3"><button className={btn} disabled={!pg} onClick={() => setPg(pg - 1)}>‹</button><span>Pages {pg * 2 + 1}-{pg * 2 + 2}</span><button className={btn} disabled={pg >= last} onClick={() => setPg(pg + 1)}>›</button></div>
    {f && <Modal close={() => setF(undefined)}><form className="space-y-2" onSubmit={e => { e.preventDefault(); save(f); setF(undefined); }}>
      {f.photo && <img src={f.photo} alt={f.title} className="w-full" />}
      <input required aria-label="Titre" className={field} placeholder="Titre" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} />
      <input required aria-label="Date" type="date" className={field} value={f.date} onChange={e => setF({ ...f, date: e.target.value })} />
      <textarea aria-label="Note personnelle" rows={8} className={field} placeholder="Note personnelle" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} />
      <Pick label="Photo" onPick={([photo]) => setF(o => o && { ...o, photo })} />
      <label className="block">PDF <input type="file" accept="application/pdf" onChange={async e => { const x = e.target.files?.[0]; if (!x) return; if (x.size > 1e7) return alert('10 Mo maximum.'); const pdf = await readFile(x); setF(o => o && { ...o, pdf }); }} /></label>
      {f.pdf && <a className="block underline" href={f.pdf} download={f.title + '.pdf'}>Ouvrir le document PDF</a>}
      <button className={btn}>Enregistrer</button>{' '}{f.id && <button type="button" className={btn} onClick={() => { if (confirm('Supprimer cette réussite ?')) { setWins(o => o.filter(x => x.id !== f.id)); setF(undefined); } }}>Supprimer</button>}</form></Modal>}
  </section>;
}
function Moi() {
  const [open, setOpen] = useState(false), [two, setTwo] = useStored('moi-vue', true), [col, setCol] = useStored('moi-couleur', '');
  const style = { '--livre': col || '#4a1720' } as React.CSSProperties;
  return <section style={style} className="space-y-3">
    {open ? <><div className="flex gap-2"><button className={btn} onClick={() => setOpen(false)}>Fermer le livre</button><button className={btn} onClick={() => setTwo(v => !v)}>{two ? 'Vue 1 page' : 'Vue double page'}</button></div><h1 className="titre italic">Moi</h1><div className="livre-moi"><Carnet id="moi" moi two={two} /></div></>
    : <><button onClick={() => setOpen(true)} aria-label="Ouvrir Moi" className="relative mx-auto block w-full max-w-sm overflow-hidden rounded-lg shadow-2xl" style={{ isolation: 'isolate' }}><img src={COVER} alt="" className="block w-full" />
        {col && <span className="absolute inset-0" style={{ background: col, mixBlendMode: 'color', WebkitMaskImage: `url(${LEATHER})`, WebkitMaskSize: '100% 100%' }} />}
        <span className="absolute left-1/2 top-[44%] -translate-x-1/2 rounded border border-or bg-black/60 px-8 py-2 font-serif text-4xl italic text-or">Moi</span></button>
      <details className="carte"><summary>Personnaliser le livre</summary><input type="color" aria-label="Couleur du livre" value={col || '#4a1720'} onChange={e => { const v = e.target.value; setCol(() => v); }} className="h-11 w-16" /> <button className={btn} onClick={() => setCol(() => '')}>Couleur d’origine</button></details></>}
  </section>;
}
const hash = (s: string) => Array.from(s).reduce((t, c) => (t * 31 + c.charCodeAt(0)) >>> 0, 7);
function Shelf({ list, edit, sort, st }: { list: Rec[]; edit: (r: Rec) => void; sort: string; st: string }) {
  const [order, setOrder] = useStored<string[]>('livres-ordre', []);
  const [move, setMove] = useState(false), from = useRef('');
  const pos = (r: Rec) => { const i = order.indexOf(r.id); return i < 0 ? 1e9 : i; };
  const books = [...list].sort((a, b) => sort === 'Mon rangement' ? pos(a) - pos(b) : String(a[sort] || '').localeCompare(String(b[sort] || ''), 'fr')).filter(r => !st || r.Statut === st);
  const drop = (e: React.PointerEvent) => { const to = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-livre]')?.dataset.livre; const a = from.current; from.current = ''; if (!a || !to || a === to) return;
    const ids = [...list].sort((x, y) => pos(x) - pos(y)).map(r => r.id as string), i = ids.indexOf(a), j = ids.indexOf(to); ids.splice(j, 0, ids.splice(i, 1)[0]); setOrder(() => ids); };
  return <>{sort === 'Mon rangement' && <button className={btn} onClick={() => setMove(!move)}>{move ? 'Terminer le rangement' : 'Déplacer les livres'}</button>}
    <div className="etagere" style={{ backgroundImage: `url(${WOOD}), repeating-linear-gradient(#1d0f08 0 182px,#4a2a17 182px 200px)`, backgroundSize: '0 0, auto' }}><img src={LAMP} alt="" className="lanterne" />
      {books.map(r => <button key={r.id} data-livre={r.id} title={r.Titre} className={'dos ' + (move ? 'touch-none ring-1 ring-or' : '')} style={{ background: ['#5a1622', '#1f3a2c', '#1d2a47', '#6b3f1f', '#7a1f2b', '#2d5560'][hash(r.id) % 6], height: 140 + hash(r.id) % 34 }}
        onPointerDown={e => { if (move) { from.current = r.id; e.currentTarget.setPointerCapture(e.pointerId); } }} onPointerUp={drop} onClick={() => !move && edit(r)}><span>{r.Titre}</span></button>)}</div></>;
}
function Library() {
  const [sort, setSort] = useState('Mon rangement'), [st, setSt] = useState('');
  return <><div className="flex gap-2"><select aria-label="Classer par" className={field} value={sort} onChange={e => setSort(e.target.value)}>{['Mon rangement', 'Titre', 'Auteur', 'Genre'].map(x => <option key={x}>{x}</option>)}</select><select aria-label="Statut" className={field} value={st} onChange={e => setSt(e.target.value)}><option value="">Tous</option><option>À lire</option><option>En cours</option><option>Déjà lu</option></select></div>
    <Records k="livres" fields={['Titre', 'Auteur', 'Genre', 'Statut:s:À lire|En cours|Déjà lu', 'Début:d', 'Fin:d', 'Notes:a', 'Résumé:a', 'Citations:a', 'Couverture:p']} view={(list, edit) => <Shelf list={list} edit={edit} sort={sort} st={st} />} /></>;
}
const Sky = () => <Records k="ciel" fields={['Intitulé', 'Date:d', 'État:s:À découvrir|En cours|Appris', 'Notes:a', 'Ressources:a']} view={(list, edit, set) => { const stars = list.filter(r => r.star);
  const toggle = (r: Rec) => { if (r.star && !confirm('Retirer cette étoile ?')) return; set(o => o.map(x => x.id === r.id ? { ...x, star: r.star ? 0 : 1, 'État': r.star ? 'En cours' : 'Appris' } : x)); };
  return <>{list.map(r => <div key={r.id} className="carte flex items-center gap-2"><button className={btn} aria-pressed={!!r.star} onClick={() => toggle(r)}>{r.star ? '★ Appris' : '✓ Marquer appris'}</button><button className={'min-h-[44px] flex-1 text-left ' + (r.star ? 'line-through' : '')} onClick={() => edit(r)}>{r['Intitulé']}</button></div>)}
  <div className="relative h-[34rem] overflow-hidden rounded-lg bg-cover bg-center" style={{ backgroundColor: '#0b0f24', backgroundImage: stars.length ? `url(${SKY})` : undefined }}>
  {stars.map(r => <button key={r.id} onClick={() => edit(r)} className="absolute min-h-[44px] max-w-[30%] truncate text-sm text-white" style={{ left: hash(r.id) % 66 + '%', top: hash(r.id + 'y') % 86 + '%' }}><span className="etoile">✦</span> {r['Intitulé']}</button>)}</div></>; }} />;

type Sourate = [string, string, [string, string, string][]];
type Note = { id: string; ref: string; words: number[]; hl: string; ul: string; symbol: string; note: string; mark: boolean };
let Q: Sourate[];
function Quran() {
  const [ok, setOk] = useState(!!Q), [err, setErr] = useState(false);
  useEffect(() => { if (!Q) fetch('quran.json').then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => { Q = j; setOk(true); }).catch(() => setErr(true)); }, []);
  return ok ? <QuranView /> : <p>{err ? 'Le texte n’a pas pu être chargé. Vérifie que quran.json est en ligne, puis rouvre ce sous-dossier.' : 'Chargement du Coran…'}</p>;
}
function QuranView() {
  const [s, setS] = useStored('coran-sourate', 113), [notes, setNotes] = useStored<Note[]>('annot', []), [known, setKnown] = useStored<string[]>('appris', []);
  const [a, setA] = useState<Note>(), [index, setIndex] = useState(false), [limit, setLimit] = useState(30), [goto, setGoto] = useState('');
  useEffect(() => { if (goto) { document.getElementById('v' + goto)?.scrollIntoView(); setGoto(''); } }, [goto, s, limit]);
  const [name, fr, verses] = Q[s];
  const total = Q.slice(56).reduce((t, x) => t + x[2].length, 0), done = known.filter(k => +k.split(':')[0] >= 57).length;
  const blank = (ref: string): Note => ({ id: '', ref, words: [], hl: '', ul: '', symbol: '', note: '', mark: false });
  const text = (ref: string) => { const [i, v] = ref.split(':').map(Number); return Q[i - 1][2][v - 1][0].split(' '); };
  return <div className="space-y-3"><p>Progression 2027 (An-Nas → Al-Hadid) : {done} / {total} versets appris</p><progress className="w-full" max={total} value={done} />
    <select aria-label="Sourate" className={field} value={s} onChange={e => { const v = +e.target.value; setS(() => v); setLimit(30); }}>{Q.map((x, i) => <option key={i} value={i}>{i + 1}. {x[0]} : {x[1]}</option>)}</select>
    <button className={btn} onClick={() => setIndex(true)}>Index des annotations ({notes.length})</button>
    <h2 className="titre">{name} · {fr}</h2>
    {verses.slice(0, limit).map(([ar, tr, sens], i) => { const ref = `${s + 1}:${i + 1}`, mine = notes.filter(n => n.ref === ref);
      return <article key={ref} id={'v' + ref} className="carte space-y-2"><b>{ref} {mine.map(n => n.symbol + (n.mark ? '🔖' : '')).join(' ')}</b>
        <p dir="rtl" lang="ar" className="text-right text-3xl leading-[2.4]">{ar.split(' ').map((w, j) => { const n = [...mine].reverse().find(x => !x.words.length || x.words.includes(j)); return <React.Fragment key={j}><span style={{ background: n?.hl || undefined, textDecoration: n?.ul ? `underline ${n.ul}` : undefined }}>{w}</span> </React.Fragment>; })}</p>
        <p className="italic">{tr}</p><p>{sens}</p>{mine.map(n => <button key={n.id} className="block text-left underline" onClick={() => setA(n)}>✎ {n.note || 'Annotation'}</button>)}
        <button className={btn} onClick={() => setA(blank(ref))}>Annoter</button> <label className="ml-2"><input type="checkbox" checked={known.includes(ref)} onChange={() => setKnown(k => k.includes(ref) ? k.filter(x => x !== ref) : [...k, ref])} /> Appris</label></article>; })}
    {limit < verses.length && <button className={btn} onClick={() => setLimit(limit + 30)}>Versets suivants</button>}
    <h2 className="titre">Compréhension et étude</h2><Records key={s} k={'etude-' + (s + 1)} fields={['Titre', 'Verset', 'Rubrique:s:Explication du sens|Contexte de révélation|Éléments historiques|Enseignements|Réflexion personnelle|Note personnelle', 'Nature:s:Récit authentifié|Avis de savant|Explication pédagogique|Personnel', 'Source', 'Texte:a']} />
    <small>Texte, translittération et traduction française : paquet quran-json (CC BY-SA 4.0), à vérifier avec un mushaf de référence.</small>
    {a && <Modal close={() => setA(undefined)}><p>Verset {a.ref}. Touche les mots à annoter (aucun = verset entier).</p>
      <p dir="rtl" className="text-right text-2xl leading-loose">{text(a.ref).map((w, j) => <button key={j} className={'mx-1 ' + (a.words.includes(j) ? 'rounded bg-or/40' : '')} onClick={() => setA({ ...a, words: a.words.includes(j) ? a.words.filter(x => x !== j) : [...a.words, j] })}>{w}</button>)}</p>
      <div className="flex gap-2">Surlignage {['', '#fde68a', '#fbcfe8', '#bbf7d0', '#bfdbfe'].map(c => <button key={c} aria-label={c || 'aucun'} className={'h-11 w-11 rounded-full border ' + (a.hl === c ? 'ring-2 ring-bordeaux' : '')} style={{ background: c }} onClick={() => setA({ ...a, hl: c })}>{c ? '' : '∅'}</button>)}</div>
      {([['ul', 'Soulignement', ['', 'solid', 'double', 'dotted', 'dashed', 'wavy', 'solid #721C34', 'solid #C5A059']], ['symbol', 'Symbole', ['', '★', '♡', '✦', '❀', '!', '?']]] as const).map(([k, label, opts]) => <label key={k} className="block">{label}<select className={field} value={a[k]} onChange={e => setA({ ...a, [k]: e.target.value })}>{opts.map(o => <option key={o} value={o}>{o || 'Aucun'}</option>)}</select></label>)}
      <textarea aria-label="Note" className={field} placeholder="Note" value={a.note} onChange={e => setA({ ...a, note: e.target.value })} /><label className="block"><input type="checkbox" checked={a.mark} onChange={e => setA({ ...a, mark: e.target.checked })} /> Marque-page</label>
      <button className={btn} onClick={() => { const n = { ...a, id: a.id || String(Date.now()) }; setNotes(o => [...o.filter(x => x.id !== n.id), n]); setA(undefined); }}>Enregistrer</button> {a.id && <button className={btn} onClick={() => { if (confirm('Supprimer ?')) { setNotes(o => o.filter(x => x.id !== a.id)); setA(undefined); } }}>Supprimer</button>}</Modal>}
    {index && <Modal close={() => setIndex(false)}>{notes.map(n => { const [i, v] = n.ref.split(':').map(Number); return <button key={n.id} className="block min-h-[44px] underline" onClick={() => { setS(() => i - 1); setLimit(Math.max(30, v)); setGoto(n.ref); setIndex(false); }}>{Q[i - 1][0]} {n.ref} {n.symbol} {n.mark && '🔖'} {n.note}</button>; })}</Modal>}
  </div>;
}
type Days = Record<string, string[]>;
export function useLive(k: string) {
  const [v, set] = useState<unknown[]>([]);
  useEffect(() => { const f = () => { get<unknown[]>(k).then(x => set(x || [])); }; f(); addEventListener('saved', f); return () => removeEventListener('saved', f); }, []);
  return v;
}
function Practice() {
  const [sec, setSec] = useState('bonnes');
  const [days, setDays] = useStored<Days>('pratique', {}), [d, setD] = useState(iso(new Date()));
  const known = useLive('appris'), deeds = useLive('bonnes'), figs = useLive('figures');
  const date = new Date(d + 'T12:00:00'), cal = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', o).format(date);
  const hd = parseInt(cal({ day: 'numeric' })), hm = parseInt(cal({ month: 'numeric' }));
  const all = Object.values(days).flat(), count = (p: string) => all.filter(x => x.startsWith(p)).length;
  return <div className="space-y-3"><input type="date" aria-label="Date" className={field} value={d} onChange={e => e.target.value && setD(e.target.value)} />
    <p>{date.toLocaleDateString('fr-FR', { dateStyle: 'full' })} · {new Intl.DateTimeFormat('fr-u-ca-islamic-umalqura', { dateStyle: 'long' }).format(date)} {hd >= 13 && hd <= 15 && hm !== 9 && '· Jour blanc'} {hm === 9 && '· Ramadan'}</p>
    <div className="carte grid grid-cols-2">{['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha', 'Adhkar du matin', 'Adhkar du soir', 'Jeûne', 'Sadaqa'].map(x => <label key={x} className="flex min-h-[44px] items-center gap-2"><input type="checkbox" className="h-6 w-6" checked={!!days[d]?.includes(x)} onChange={() => setDays(o => ({ ...o, [d]: o[d]?.includes(x) ? o[d].filter(y => y !== x) : [...(o[d] || []), x] }))} />{x}</label>)}</div>
    <h2 className="titre">Jardin spirituel</h2><div className="plaine"><div>{'🌴'.repeat(figs.length)}{'🌳'.repeat(deeds.length + count('Sadaqa'))}{'🌿'.repeat(count('Adhkar'))}{'🌸'.repeat(known.length)}</div></div>
    <small>🌸 versets appris · 🌿 adhkars · 🌳 bonnes actions et sadaqa · 🌴 figures étudiées</small>
    <div className="flex flex-wrap gap-2">{[['Bonnes actions', 'bonnes'], ['Invocations', 'invocations'], ['Réflexions personnelles', 'reflexions']].map(([t, k]) => <button key={k} className={btn + (k === sec ? ' ring-2 ring-bordeaux' : '')} onClick={() => setSec(k)}>{t}</button>)}</div><Records key={sec} k={sec} fields={['Titre', 'Date:d', 'Texte:a']} /></div>;
}
const Faith = () => <Subs k="subs-foi" title="Foi & spiritualité" color="#2F4B3C" names={['Mon voyage avec le Coran', 'Figures de l’islam', 'Mon carnet spirituel']}>{i => i === 0 ? <Quran /> : i === 2 ? <Practice /> :
  <Records k="figures" fields={['Nom', 'Catégorie:s:Prophètes|Compagnons et compagnonnes|Épouses du Prophète|Savants|Personnalités historiques', 'Biographie:a', 'Événements importants:a', 'Enseignements:a', 'Références coraniques', 'Notes personnelles:a', 'Images:p', 'Document:f']} />}</Subs>;
function cutout(src: string, done: (s: string) => void) {
  const img = new Image();
  img.onload = () => { const c = document.createElement('canvas'), W = c.width = img.width, H = c.height = img.height, x = c.getContext('2d')!; x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, W, H), p = d.data, bg = [p[0], p[1], p[2]], seen = new Uint8Array(W * H), q: number[] = [];
    const add = (i: number) => { if (!seen[i] && Math.abs(p[i * 4] - bg[0]) + Math.abs(p[i * 4 + 1] - bg[1]) + Math.abs(p[i * 4 + 2] - bg[2]) < 36) { seen[i] = 1; q.push(i); } };
    for (let i = 0; i < W; i++) { add(i); add(W * (H - 1) + i); } for (let j = 0; j < H; j++) { add(j * W); add(j * W + W - 1); }
    while (q.length) { const i = q.pop()!; p[i * 4 + 3] = 0; if (i % W) add(i - 1); if (i % W < W - 1) add(i + 1); if (i >= W) add(i - W); if (i < W * (H - 1)) add(i + W); }
    x.putImageData(d, 0, 0); done(c.toDataURL('image/png')); };
  img.src = src;
}
async function saveBoard(pics: Pic[]) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1536; const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, 2048, 1536);
  for (const p of pics) { const i = new Image(); i.src = p.src; await i.decode(); const w = p.w * 20.48; x.drawImage(i, p.x * 20.48, p.y * 15.36, w, w * i.height / i.width); }
  c.toBlob(b => { if (!b) return alert('Export impossible.'); const file = new File([b], 'vision-board.jpg', { type: 'image/jpeg' });
    const dl = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); };
    if (navigator.canShare?.({ files: [file] })) navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') dl(); }); else dl(); }, 'image/jpeg', 0.92);
}

function App() {
  const [folders, setFolders] = useStored<Folder[]>('folders', NAMES.map((_, i) => ({ color: i % 2 ? '#9C5B44' : '#721C34' })));
  const [page, setPage] = useState<number | 'home' | 'settings' | 'archives'>('home');
  const [edit, setEdit] = useState(-1);
  useEffect(() => { navigator.storage?.persist?.(); }, []);
  const [setup, setSetup] = useState<Setup>(), [wizard, setWizard] = useState(false), [intro, setIntro] = useState(true), [side, setSide] = useState(false);
  useEffect(() => { get<Setup>('setup').then(v => setSetup(v || DEF)).catch(fail); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [page]);
  const exportAll = async () => {
    const file = await backup();
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; }
      catch (e: any) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
  };
  // Préparer le fichier avant le toucher garde le partage iPad autorisé.
  const [ready, setReady] = useState<File>();
  useEffect(() => { setReady(undefined); if (page === 'settings') backup().then(setReady); }, [page]);
  const share = () => {
    if (ready && navigator.canShare?.({ files: [ready] })) navigator.share({ files: [ready] }).catch(e => { if (e.name !== 'AbortError') exportAll(); });
    else exportAll();
  };
  const norm = (l: Folder[]) => l.map((f, i) => ({ ...f, id: f.id ?? i, name: f.name ?? NAMES[i] }));
  const list = norm(folders);
  const [theme, setTheme] = useStored<Th>('theme', { animal: 'Léopard', p: '#721C34', s: '#C5A059' });
  useEffect(() => { ([['--p', theme.p], ['--s', theme.s]] as const).forEach(([k, h]) => { const n = parseInt(h.slice(1), 16); document.documentElement.style.setProperty(k, `${n >> 16} ${(n >> 8) & 255} ${n & 255}`); }); }, [theme]);
  const patch = (id: number, v: Partial<Folder>) => setFolders(o => norm(o).map(x => x.id === id ? { ...x, ...v } : x));
  const grid = <div className="grid grid-cols-2 items-start gap-4 md:grid-cols-3">{list.map(f => { const i = f.id, tex = `url(${TEX[i % 6]})`; return <div key={i}>
    <button onClick={() => setPage(i)} className="block w-full drop-shadow-lg">
      {f.photo ? <img src={f.photo} alt="" className="block w-full object-contain" style={{ aspectRatio: '5/4' }} /> : <span className="relative block w-full overflow-hidden bg-cover bg-center" style={{ isolation: 'isolate', aspectRatio: '5/4', WebkitMaskImage: tex, WebkitMaskSize: '100% 100%', backgroundImage: f.image ? `url(${f.image})` : tex, backgroundSize: f.image ? 'cover' : '100% 100%' }}>
        {f.tint && <><span className="absolute inset-0" style={{ background: f.color, opacity: 0.45 }} /><span className="absolute inset-0" style={{ background: f.color, mixBlendMode: 'color', opacity: 0.7 }} /></>}</span>}
      <span className="mt-1 block font-serif text-lg text-bordeaux">{f.name}</span></button>
    <button className="min-h-[44px] underline" onClick={() => setEdit(edit === i ? -1 : i)}>{edit === i ? 'Fermer' : 'Personnaliser'}</button>
    {edit === i && <><label className="block">Nom<input className={field} value={f.name} onChange={e => patch(i, { name: e.target.value })} /></label>
      <Editor key={f.color} f={f} change={v => patch(i, { color: v.color, image: v.image, tint: (v as Folder).tint })} />
      <div className="mt-2 flex flex-wrap gap-2"><Pick label="Importer une photo (ex. Pinterest)" onPick={([src]) => cutout(src, photo => patch(i, { photo }))} />{f.photo && <button className={btn} onClick={() => patch(i, { photo: undefined })}>Retirer la photo</button>}</div>
      <details className="mt-2"><summary className="py-2">Plus</summary><button className={btn} onClick={() => setFolders(o => [...norm(o), { id: Date.now(), name: 'Nouveau dossier', color: theme.p }])}>Ajouter un dossier</button>
        <button className={btn} onClick={() => { if (confirm(`Supprimer le dossier « ${f.name} » de l’accueil ?`)) { setFolders(o => norm(o).filter(x => x.id !== i)); setEdit(-1); } }}>Supprimer ce dossier</button></details></>}
  </div>; })}</div>;
  const current = list.find(f => f.id === page);
  if (!setup) return null;
  if (intro) return <Intro done={() => setIntro(false)} />;
  if (!setup.done || wizard) return <Setup9 init={setup} folders={grid} done={v => { put('setup', v).then(() => { setSetup(v); setWizard(false); setPage('home'); }).catch(fail); }} />;
  return <div className="flex min-h-screen"><aside className={'sticky top-0 h-screen shrink-0 overflow-y-auto bg-bordeaux p-2 text-creme ' + (side ? 'w-56' : 'w-14')}>
    <button aria-label="Ouvrir ou fermer le menu" aria-expanded={side} className="h-11 w-10 text-2xl" onClick={() => setSide(!side)}>☰</button>
    {side && [['home', 'Accueil'], ...list.map(f => [f.id, f.name]), ['archives', 'Archives PHOENIX'], ['settings', 'Paramètres']].map(([k, n]) => <button key={k} onClick={() => { setPage(k as typeof page); setSide(false); }} className={'block min-h-[44px] w-full rounded px-2 text-left ' + (page === k ? 'border-l-4 border-or bg-white/10' : '')}>{n}</button>)}
  </aside><main className="mx-auto min-w-0 max-w-4xl flex-1 space-y-8 p-4">{page !== 'home' && <button className={btn + ' sticky top-2 z-20 shadow'} onClick={() => setPage('home')}>⌂ Retour à l’accueil</button>}
    {page === 'home' ? <>
      <Header name={setup.name} />
      <div className="traces" aria-label={theme.animal} />
      <Banner />
      <Vision />
      <section><h2 className="titre">Mes dossiers</h2>{grid}</section>
      <Calendar hijri={setup.hijri} />
      <Album />
      <Letter name={setup.name} />
    </> : page === 'settings' ? <section><h2 className="titre">Sauvegarde</h2>
      <div className="flex flex-wrap gap-2">
        <button className={btn} disabled={!ready} onClick={share}>Exporter une sauvegarde</button>
        <button className={btn} onClick={() => setWizard(true)}>Rejouer la configuration</button>
        <button className={btn} onClick={() => setIntro(true)}>Rejouer l’animation</button>
        <label className={btn + ' inline-flex items-center cursor-pointer'}>Restaurer une sauvegarde
          <input type="file" accept=".json,application/json" className="sr-only" onChange={async e => {
            const input = e.currentTarget, f = input.files?.[0]; input.value = '';
            if (!f || !confirm('Remplacer toutes les données actuelles par cette sauvegarde ?')) return;
            try { await restore(f); location.reload(); }
            catch { alert('Restauration impossible : fichier invalide ou espace insuffisant. Rien n’a été modifié.'); }
          }} /></label>
      </div></section>
    : page === 'archives' ? <Archives /> : page === 0 ? <Studies /> : page === 1 ? <Faith /> : page === 2 ? <Feminine /> : page === 3 ? <Culture /> : page === 4 ? <Finances /> : page === 5 ? <Moi /> : <section><h1 className="titre">{current?.name}</h1>{(page as number) > 5 ? <Carnet key={page} id={'folder' + page} /> : <p>Prêt pour le développement de ce dossier à l’étape suivante.</p>}</section>}{page === 'settings' && <ThemeBox t={theme} set={setTheme} />}<div hidden={page !== 'settings'}><Icons /></div><Toast />
  </main></div>;
}
createRoot(document.getElementById('root')!).render(<App />);
