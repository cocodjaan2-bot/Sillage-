import React, { useState } from 'react';
import { useStored, useLive, btn, field, iso, Records } from './App';

type Acc = { id: string; bank: string; name: string; cur: string; kind: string; initial: number };
type Op = { id: string; date: string; type: string; acc: string; to: string; amount: number; received: number; fee: number; env: string; cat: string; goal: string; label: string; fx: number };
type Rate = { cur: string; value: number; date: string; source: string };
type Goal = { id: string; name: string; target: number; notes: string; done: boolean };
const ENVS = ['Famille', 'Épargne', 'Objectifs', 'Dépenses'];
const TABS = ['Vue générale', 'Répartition', 'Dépenses', 'Épargne', 'Objectifs', 'Comptabilité', 'Calendrier', 'Banque'];
const n = (v: number, c = 'FCFA') => (Math.round(v * 100) / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' ' + c;
const id = () => String(Date.now());

type F = [string, string, string?, [string, string][]?];
function Form({ init, fields, save, remove, close }: { init: any; fields: (v: any) => F[]; save: (v: any) => string | void; remove?: () => void; close: () => void }) {
  const [v, set] = useState(init);
  return <form className="carte grid grid-cols-2 gap-2 text-left md:grid-cols-3" onSubmit={e => { e.preventDefault(); const err = save(v); if (err) alert(err); else close(); }}>
    {fields(v).map(([k, label, t, opts]) => <label key={k} className="block">{label}
      {opts ? <select required className={field} value={v[k]} onChange={e => set({ ...v, [k]: e.target.value })}><option value="">Choisir</option>{opts.map(([o, l]) => <option key={o} value={o}>{l}</option>)}</select>
      : <input className={field} type={t || 'text'} step="any" min={t === 'number' && k !== 'initial' ? 0 : undefined} required={k !== 'label' && k !== 'fee' && k !== 'notes'} value={v[k]} onChange={e => set({ ...v, [k]: e.target.value })} />}</label>)}
    <button className={btn}>Enregistrer</button><button type="button" className={btn} onClick={close}>Fermer</button> {remove && <button type="button" className={btn} onClick={() => { if (confirm('Supprimer définitivement ?')) { remove(); close(); } }}>Supprimer</button>}</form>;
}
function Gauge({ label, value, max }: { label: string; value: number; max: number }) {
  const p = max > 0 ? Math.min(1, value / max) : 0;
  return <div className="text-center"><svg viewBox="0 0 80 80" className="mx-auto w-24 -rotate-90"><circle cx="40" cy="40" r="32" fill="none" stroke="#eadfce" strokeWidth="9" /><circle cx="40" cy="40" r="32" fill="none" className="text-bordeaux" stroke="currentColor" strokeWidth="9" strokeDasharray={`${p * 201} 201`} /></svg><b>{label}</b><p>{Math.round(p * 100)} %</p><small>{n(value)} / {n(max)}</small></div>;
}

export default function Finances() {
  const [accs, setAccs] = useStored<Acc[]>('fin-comptes', []);
  const [ops, setOps] = useStored<Op[]>('fin-ops', []);
  const [plan, setPlan] = useStored<Record<string, number>>('fin-prevu', {});
  const [goals, setGoals] = useStored<Goal[]>('fin-objectifs', []);
  const [cats, setCats] = useStored<string[]>('fin-categories', []);
  const [rates, setRates] = useStored<Rate[]>('fin-taux', [{ cur: 'EUR', value: 655.957, date: '1999-01-01', source: 'Parité fixe euro / franc CFA' }]);
  const [tab, setTab] = useState(TABS[0]), [month, setMonth] = useState(iso(new Date()).slice(0, 7)), [target, setTarget] = useState('FCFA');
  const agenda = useLive('fin-agenda') as any[];
  const [form, setForm] = useState<{ t: string; v: any }>();

  const rate = (c: string) => c === 'FCFA' ? 1 : rates.find(r => r.cur === c)?.value || 0;
  const acc = (i: string) => accs.find(a => a.id === i);
  const moves = (a: string, list = ops) => list.reduce((t, o) => t
    + (o.acc === a ? (o.type === 'Revenu' ? o.amount - o.fee : o.type === 'Affectation' ? 0 : -o.amount - o.fee) : 0)
    + (o.type === 'Transfert' && o.to === a ? o.received : 0), 0);
  const bal = (a: Acc) => a.initial + moves(a.id);
  const reserve = (i: string) => acc(i)?.kind === 'Réserve';
  const inM = ops.filter(o => o.date.startsWith(month)), upTo = ops.filter(o => o.date.slice(0, 7) <= month);
  const sum = (l: Op[], f: (o: Op) => boolean) => l.filter(f).reduce((t, o) => t + o.amount * o.fx, 0);
  // Mise de côté réelle : entrées dans une réserve moins sorties.
  const kept = (l: Op[], f: (o: Op) => boolean) => l.filter(f).reduce((t, o) => t
    + (o.type === 'Transfert' && reserve(o.to) && !reserve(o.acc) ? o.received * rate(acc(o.to)!.cur) : 0)
    - (o.type === 'Transfert' && reserve(o.acc) && !reserve(o.to) ? o.amount * o.fx : 0)
    - (o.type === 'Dépense' && reserve(o.acc) ? (o.amount + o.fee) * o.fx : 0), 0);
  const assigned = (l: Op[], env: string) => sum(l, o => o.type === 'Affectation' && o.env === env);
  const executed = (env: string) => env === 'Famille' ? sum(inM, o => o.type === 'Don famille') : env === 'Dépenses' ? sum(inM, o => o.type === 'Dépense' && !!o.cat) : kept(inM, o => o.env === env);
  const catBal = (c: string, l = upTo) => sum(l, o => o.type === 'Affectation' && o.cat === c) - l.filter(o => o.type === 'Dépense' && o.cat === c).reduce((t, o) => t + (o.amount + o.fee) * o.fx, 0);
  const catsTotal = cats.reduce((t, c) => t + catBal(c), 0);
  const available = (env: string) => env === 'Dépenses' ? catsTotal : assigned(inM, env) - executed(env);
  const total = (kind: string) => accs.filter(a => a.kind === kind).reduce((t, a) => t + bal(a) * rate(a.cur), 0);
  const reserved = ENVS.reduce((t, e) => t + Math.max(0, available(e)), 0);
  const curs = ['FCFA', ...rates.map(r => r.cur)];
  const goalKept = (g: string) => kept(ops, o => o.goal === g);
  const accOpts = accs.map(a => [a.id, `${a.bank} · ${a.name} (${a.cur})`] as [string, string]);
  const same = (l: string[]) => l.map(x => [x, x] as [string, string]);

  const newOp = (type: string, extra = {}) => setForm({ t: 'op', v: { id: '', date: iso(new Date()), type, acc: '', to: '', amount: '', received: '', fee: '', env: '', cat: '', goal: '', label: '', ...extra } });
  const opFields = (v: any): F[] => {
    const goalOpts = goals.map(g => [g.id, g.name] as [string, string]);
    const f: F[] = [['date', 'Date', 'date'], ['type', 'Type', '', same(['Revenu', 'Dépense', 'Transfert', 'Don famille', 'Affectation'])]];
    if (v.type === 'Affectation') f.push(['env', 'Enveloppe', '', same(ENVS)], ['amount', 'Montant (FCFA)', 'number']);
    else f.push(['acc', 'Compte', '', accOpts], ['amount', 'Montant (devise du compte)', 'number'], ['fee', 'Frais', 'number']);
    if (v.type === 'Affectation' && v.env === 'Dépenses' || v.type === 'Dépense') f.push(['cat', 'Catégorie', '', same(cats)]);
    if (v.type === 'Affectation' && v.env === 'Objectifs') f.push(['goal', 'Objectif', '', goalOpts]);
    if (v.type === 'Transfert') { f.push(['to', 'Vers le compte', '', accOpts.filter(a => a[0] !== v.acc)]);
      if (acc(v.to) && acc(v.to)!.cur !== acc(v.acc)?.cur) f.push(['received', `Montant reçu (${acc(v.to)!.cur})`, 'number']);
      f.push(['env', 'Enveloppe exécutée', '', same(['Aucune', 'Épargne', 'Objectifs'])]); if (v.env === 'Objectifs') f.push(['goal', 'Objectif', '', goalOpts]); }
    if (v.type === 'Dépense' && reserve(v.acc)) f.push(['goal', 'Puisé dans', '', [['aucun', 'Épargne générale'], ...goalOpts]]);
    f.push(['label', 'Libellé']); return f;
  };
  const saveOp = (v: any) => {
    const a = acc(v.acc), cur = v.type === 'Affectation' ? 'FCFA' : a?.cur || 'FCFA';
    if (!(+v.amount > 0)) return 'Le montant doit être positif.';
    if (!rate(cur) || (v.type === 'Transfert' && !rate(acc(v.to)!.cur))) return 'Ajoute d’abord le taux de change dans Banque.';
    const old = ops.find(o => o.id === v.id);
    const o: Op = { ...v, id: v.id || id(), amount: +v.amount, fee: +v.fee || 0, received: v.type === 'Transfert' ? (acc(v.to)!.cur === cur ? +v.amount : +v.received) : 0, fx: old && old.acc === v.acc ? old.fx : rate(cur) };
    setOps(l => [...l.filter(x => x.id !== o.id), o]);
  };
  const opList = (l: Op[]) => [...l].sort((a, b) => b.date.localeCompare(a.date)).map(o => <button key={o.id} className="carte block w-full text-left" onClick={() => setForm({ t: 'op', v: { ...o } })}>{o.date} · <b>{o.type}</b> · {n(o.amount, acc(o.acc)?.cur)} {o.fee > 0 && `(frais ${n(o.fee, acc(o.acc)?.cur)})`} · {o.label || o.cat || o.env}</button>);
  const months = Array.from({ length: 12 }, (_, i) => month.slice(0, 4) + '-' + String(i + 1).padStart(2, '0'));
  const series = months.map(m => [sum(ops, o => o.type === 'Revenu' && o.date.startsWith(m)), sum(ops, o => o.type === 'Dépense' && o.date.startsWith(m))]);
  const max = Math.max(1, ...series.flat());
  const card = (label: string, v: number) => <div className="carte"><small>{label}</small><p className={'font-serif text-xl ' + (v < 0 ? 'text-red-700' : 'text-bordeaux')}>{n(v)}</p></div>;

  const C = ['#721C34', '#C5A059', '#d9808c', '#ecd0ad'];
  const has = accs.length > 0, m$ = (v: number) => has || v ? n(v) : '-- --';
  const Ring = ({ parts, center }: { parts: number[]; center: string }) => { const t = parts.reduce((a, b) => a + b, 0); let off = 0; return <svg viewBox="0 0 80 80" className="w-24 shrink-0"><circle cx="40" cy="40" r="30" fill="none" stroke="#f0e2d3" strokeWidth="11" />{t > 0 && parts.map((p, i) => { const len = p / t * 188.5, el = <circle key={i} cx="40" cy="40" r="30" fill="none" stroke={C[i]} strokeWidth="11" strokeDasharray={`${len} 188.5`} strokeDashoffset={-off} transform="rotate(-90 40 40)" />; off += len; return el; })}<text x="40" y="45" textAnchor="middle" fontSize="14" fontWeight="bold" fill="#721C34">{center}</text></svg>; };
  const stat = (title: string, a: number, b: number, l1: string, l2: string) => <div className="fin-carte"><b className="font-serif">{title}</b><div className="flex items-center gap-2"><Ring parts={b > 0 ? [Math.min(a, b), 0, 0, Math.max(0, b - a)] : []} center={b > 0 ? Math.round(a / b * 100) + '%' : '--'} /><small><span className="text-bordeaux">●</span> {l1}<br /><span className="text-or">●</span> {l2}</small></div></div>;
  const rev = sum(inM, o => o.type === 'Revenu'), spent = sum(inM, o => o.type === 'Dépense');
  const budget = cats.reduce((t, c) => t + catBal(c, ops.filter(o => o.date.slice(0, 7) < month)), 0) + assigned(inM, 'Dépenses');
  const points = months.filter(m => has && m <= iso(new Date()).slice(0, 7)).map(m => accs.reduce((t, a) => t + (a.initial + moves(a.id, ops.filter(o => o.date.slice(0, 7) <= m))) * rate(a.cur), 0));
  const hi = Math.max(1, ...points), lo = Math.min(0, ...points), px = (i: number) => 10 + i * 20, py = (v: number) => 75 - (v - lo) / (hi - lo) * 65;
  const expected = agenda.filter(e => e.Type === 'Revenu attendu' && String(e.Date).startsWith(month)).reduce((t, e) => t + (+e.Montant || 0), 0);
  const curTotal = (c: string) => accs.filter(a => a.cur === c).reduce((t, a) => t + bal(a), 0);

  return <section className="fin md:flex"><nav className="flex flex-wrap gap-1 bg-bordeaux p-2 text-creme md:w-40 md:shrink-0 md:flex-col"><p className="p-2 font-serif text-2xl italic text-or">Sillage</p>
    {TABS.map((t, i) => <button key={t} className={'min-h-[48px] rounded-lg px-2 text-left ' + (t === tab ? 'border border-or bg-white/10' : '')} onClick={() => { setTab(t); setForm(undefined); }}>{['⌂', '◔', '▣', '◉', '◎', '▤', '▦', '♜'][i]} {t}</button>)}</nav>
    <div className="min-w-0 flex-1 space-y-3 p-3"><header><h1 className="font-serif text-3xl italic text-bordeaux">Finances</h1><p className="font-serif">{tab} — {month.slice(0, 4)}</p></header>
    <input type="month" aria-label="Mois" className={field} value={month} onChange={e => e.target.value && setMonth(e.target.value)} />
    {form?.t === 'op' && tab !== 'Comptabilité' && <Form key={form.v.id || form.v.type} init={form.v} fields={opFields} save={saveOp} close={() => setForm(undefined)} remove={form.v.id ? () => setOps(l => l.filter(o => o.id !== form.v.id)) : undefined} />}

    {tab === 'Vue générale' && <><div className="grid grid-cols-2 gap-2">{stat('Argent réparti', ENVS.reduce((t, e) => t + assigned(inM, e), 0), rev, 'Réparti', 'Restant')}{stat('Dépenses utilisées', spent, budget, 'Utilisé', 'Restant')}{stat('Épargne', executed('Épargne'), plan[month + 'Épargne'] || 0, 'Épargné', 'À atteindre')}{stat('Objectifs atteints', goals.filter(g => goalKept(g.id) >= g.target).length, goals.length, 'Atteints', 'À venir')}</div>
      <div className="fin-carte"><b className="font-serif">Répartition du budget</b><div className="flex items-center gap-4"><Ring parts={ENVS.map(e => assigned(inM, e))} center="" /><div>{ENVS.map((e, i) => <p key={e}><span style={{ color: C[i] }}>●</span> {e} : {m$(assigned(inM, e))}</p>)}</div></div></div>
      <div className="fin-carte"><b className="font-serif">Évolution financière</b> <small>solde total des comptes, en FCFA</small><svg viewBox="0 0 240 90" className="w-full"><polyline fill="none" stroke="#721C34" strokeWidth="1.5" points={points.map((v, i) => px(i) + ',' + py(v)).join(' ')} />{points.map((v, i) => <circle key={i} cx={px(i)} cy={py(v)} r="2" fill="#721C34" />)}{'JFMAMJJASOND'.split('').map((l, i) => <text key={i} x={px(i)} y="88" fontSize="7" textAnchor="middle">{l}</text>)}</svg></div>
      <div className="fin-carte"><b className="font-serif">Budget prévu / Réel</b><div className="grid grid-cols-2 gap-2">{([['Revenus', expected, rev], ['Dépenses', plan[month + 'Dépenses'] || 0, spent], ['Épargne', plan[month + 'Épargne'] || 0, executed('Épargne')], ['Objectifs', plan[month + 'Objectifs'] || 0, executed('Objectifs')]] as const).map(([l, p, r]) => <div key={l}><b>{l}</b><p><span className="text-bordeaux">●</span> {m$(p)}</p><p><span className="text-or">●</span> {m$(r)}</p></div>)}</div></div>
      <div className="fin-carte"><b className="font-serif">Mes enveloppes mensuelles</b><div className="grid grid-cols-2 gap-2">{ENVS.map((e, i) => <button key={e} onClick={() => setTab(e === 'Dépenses' || e === 'Épargne' || e === 'Objectifs' ? e : 'Répartition')} className="rounded-lg border border-or/40 p-2 text-left"><b className="font-serif">{e}</b><p>Prévu : {m$(plan[month + e] || 0)}</p><p>Réel : {m$(executed(e))}</p><p>Disponible : {m$(available(e))}</p><span className="mt-1 block h-2 rounded-full" style={{ background: C[i] }} /></button>)}</div><small>Seule l’enveloppe Dépenses reporte les soldes non utilisés.</small></div>
      <div className="fin-carte"><b className="font-serif">Banque</b><div className="grid grid-cols-2 gap-2">{['FCFA', 'EUR'].map((c, i) => <button key={c} onClick={() => setTab('Banque')} className="rounded-lg p-3 text-left text-white" style={{ background: C[i] }}><b>{c}</b><p>Solde : {accs.some(a => a.cur === c) ? n(curTotal(c), c) : '-- --'}</p></button>)}</div><p className="mt-2 text-center"><b>Total converti : {has ? n(total('Courant') + total('Réserve')) : '-- --'}</b><br /><small>1 EUR = {rate('EUR')} FCFA · disponible non affecté : {m$(total('Courant') - reserved)}</small></p></div></>}

    {tab === 'Répartition' && <>{ENVS.map(e => <div key={e} className="carte"><b className="font-serif text-xl">{e}</b><label className="block">Prévu (FCFA)<input type="number" min="0" className={field} value={plan[month + e] || ''} onChange={x => { const v = +x.target.value; setPlan(p => ({ ...p, [month + e]: v })); }} /></label>
      <p>Affecté ce mois : {n(assigned(inM, e))}</p><p>{e === 'Famille' ? 'Donné' : e === 'Dépenses' ? 'Dépensé' : 'Transféré en réserve'} : {n(executed(e))}</p><p><b>Disponible : {n(available(e))}</b></p><button className={btn} onClick={() => newOp('Affectation', { env: e })}>Affecter</button></div>)}
      <small>Famille, Épargne et Objectifs ne sont pas reportés d’un mois à l’autre.</small></>}

    {tab === 'Dépenses' && <><button className={btn} onClick={() => { const c = prompt('Nom de la catégorie')?.trim(); if (c && !cats.includes(c)) setCats(l => [...l, c]); }}>Nouvelle catégorie</button> <button className={btn} onClick={() => newOp('Dépense')}>Saisir une dépense</button>
      {cats.map(c => <div key={c} className="carte"><b>{c}</b><p>Report précédent : {n(catBal(c, ops.filter(o => o.date.slice(0, 7) < month)))}</p><p>Allocation du mois : {n(sum(inM, o => o.type === 'Affectation' && o.cat === c))}</p><p className={catBal(c) < 0 ? 'text-red-700' : ''}><b>Disponible : {n(catBal(c))}</b></p><button className={btn} onClick={() => newOp('Affectation', { env: 'Dépenses', cat: c })}>Allouer</button>{!ops.some(o => o.cat === c) && <button className={btn} onClick={() => setCats(l => l.filter(x => x !== c))}>Retirer</button>}</div>)}{opList(inM.filter(o => o.type === 'Dépense'))}</>}

    {tab === 'Épargne' && <><div className="grid grid-cols-2 gap-2">{card('Prévu ce mois', plan[month + 'Épargne'] || 0)}{card('Affecté ce mois', assigned(inM, 'Épargne'))}{card('Transféré ce mois', executed('Épargne'))}{card('Solde réel des réserves', total('Réserve'))}</div><button className={btn} onClick={() => newOp('Transfert', { env: 'Épargne' })}>Transférer en réserve</button>{opList(inM.filter(o => o.env === 'Épargne'))}</>}

    {tab === 'Objectifs' && <><button className={btn} onClick={() => setForm({ t: 'goal', v: { id: '', name: '', target: '', notes: '', done: false } })}>Nouvel objectif</button>
      {form?.t === 'goal' && <Form key={form.v.id} init={form.v} fields={() => [['name', 'Nom'], ['target', 'Montant cible (FCFA)', 'number'], ['notes', 'Notes']]} close={() => setForm(undefined)} save={v => setGoals(l => [...l.filter(g => g.id !== v.id), { ...v, id: v.id || id(), target: +v.target }])} />}
      {goals.map(g => <div key={g.id} className="carte"><b className="font-serif text-xl">{g.name}{g.done && ' (terminé)'}</b><Gauge label="Conservé" value={goalKept(g.id)} max={g.target} /><p>Affecté au total : {n(sum(ops, o => o.type === 'Affectation' && o.goal === g.id))}</p><p>{g.notes}</p>
        <button className={btn} onClick={() => setForm({ t: 'goal', v: g })}>Modifier</button><button className={btn} onClick={() => setGoals(l => l.map(x => x.id === g.id ? { ...x, done: !x.done } : x))}>{g.done ? 'Rouvrir' : 'Terminer'}</button>{!g.done && <><button className={btn} onClick={() => newOp('Affectation', { env: 'Objectifs', goal: g.id })}>Affecter</button><button className={btn} onClick={() => newOp('Transfert', { env: 'Objectifs', goal: g.id })}>Mettre de côté</button></>}</div>)}</>}

    {tab === 'Comptabilité' && (() => {
      const names = [...new Set(['2026-12', ...months, ...ops.map(o => o.date.slice(0, 7)), month])].sort();
      const tot = (t: string) => sum(inM, o => o.type === t), fees = inM.reduce((t, o) => t + o.fee * o.fx, 0);
      const editor = form?.t === 'op' && <tr><td colSpan={8}><Form key={form.v.id || 'new'} init={form.v} fields={opFields} save={saveOp} close={() => setForm(undefined)} remove={form.v.id ? () => setOps(l => l.filter(o => o.id !== form.v.id)) : undefined} /></td></tr>;
      return <><div className="flex gap-1 overflow-x-auto pb-1">{names.map(m => <button key={m} className={btn + (m === month ? ' ring-2 ring-bordeaux' : '')} onClick={() => { setMonth(m); setForm(undefined); }}>{new Date(m + '-15').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</button>)}</div>
        <button className={btn} onClick={() => newOp('Dépense', { date: month === iso(new Date()).slice(0, 7) ? iso(new Date()) : month + '-01' })}>+ Ajouter une ligne</button>
        <div className="overflow-x-auto"><table className="tableur"><thead><tr>{['Date', 'Type', 'Compte', 'Libellé', 'Catégorie', 'Montant', 'Frais', ''].map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>
          {[...inM].sort((a, b) => a.date.localeCompare(b.date)).map(o => <React.Fragment key={o.id}><tr><td>{o.date.slice(8)}/{o.date.slice(5, 7)}</td><td>{o.type}</td><td>{acc(o.acc)?.name}{o.to && acc(o.to) ? ' → ' + acc(o.to)!.name : ''}</td><td>{o.label}</td><td>{o.cat || o.env}</td><td className="text-right">{n(o.amount, o.type === 'Affectation' ? 'FCFA' : acc(o.acc)?.cur)}</td><td className="text-right">{o.fee ? n(o.fee, acc(o.acc)?.cur) : ''}</td><td><button className="min-h-[44px] px-2" aria-label="Modifier la ligne" onClick={() => setForm({ t: 'op', v: { ...o } })}>✎</button></td></tr>{form?.v.id === o.id && editor}</React.Fragment>)}
          {!inM.length && <tr><td colSpan={8}>Aucune opération ce mois.</td></tr>}{form && !form.v.id && editor}</tbody></table></div>
        <div className="fin-carte grid grid-cols-2 gap-1"><p>Revenus : {n(tot('Revenu'))}</p><p>Dépenses : {n(tot('Dépense'))}</p><p>Dons famille : {n(tot('Don famille'))}</p><p>Frais : {n(fees)}</p><b>Solde du mois : {n(tot('Revenu') - tot('Dépense') - tot('Don famille') - fees)}</b><small>Transferts et affectations exclus des totaux.</small></div></>;
    })()}
    {tab === 'Calendrier' && <><p>Prévisions seulement : elles ne modifient aucun solde.</p><Records k="fin-agenda" fields={['Titre', 'Date:d', 'Type:s:Date importante|Revenu attendu|Échéance|Dépense prévue|Objectif financier', 'Montant:n', 'Notes:a']} /><h2 className="titre">Opérations du mois</h2>{opList(inM)}</>}

    {tab === 'Banque' && <><button className={btn} onClick={() => setForm({ t: 'acc', v: { id: '', bank: '', name: '', cur: '', kind: '', initial: '' } })}>Ajouter un compte</button> <button className={btn} onClick={() => setForm({ t: 'rate', v: { cur: '', value: '', date: iso(new Date()), source: '' } })}>Ajouter un taux ou une devise</button>
      {form?.t === 'acc' && <Form key={form.v.id} init={form.v} fields={() => [['bank', 'Établissement'], ['name', 'Nom du compte'], ['cur', 'Devise', '', same(curs)], ['kind', 'Usage', '', same(['Courant', 'Réserve'])], ['initial', 'Solde actuel', 'number']]} close={() => setForm(undefined)}
        save={v => { if (v.id && acc(v.id)!.cur !== v.cur && ops.some(o => o.acc === v.id || o.to === v.id)) return 'La devise d’un compte avec des opérations ne peut pas changer.'; const i = v.id || id(); setAccs(l => [...l.filter(a => a.id !== i), { ...v, id: i, initial: +v.initial - moves(i) }]); }}
        remove={form.v.id ? () => { if (ops.some(o => o.acc === form.v.id || o.to === form.v.id)) alert('Ce compte a des opérations : supprime-les d’abord.'); else setAccs(l => l.filter(a => a.id !== form.v.id)); } : undefined} />}
      {form?.t === 'rate' && <Form key={form.v.cur} init={form.v} fields={() => [['cur', 'Code de la devise (ex. USD)'], ['value', '1 unité = combien de FCFA', 'number'], ['date', 'Date du taux', 'date'], ['source', 'Source']]} close={() => setForm(undefined)}
        save={v => { const c = v.cur.trim().toUpperCase(); if (c === 'FCFA' || !(+v.value > 0)) return 'Devise ou taux invalide.'; setRates(l => [...l.filter(r => r.cur !== c), { ...v, cur: c, value: +v.value }]); }} />}
      {accs.map(a => <button key={a.id} className="carte block w-full text-left" onClick={() => setForm({ t: 'acc', v: { ...a, initial: bal(a) } })}>{a.bank} · {a.name} ({a.kind}) : <b>{n(bal(a), a.cur)}</b></button>)}
      <div className="carte"><label>Total converti en <select className={field} value={target} onChange={e => setTarget(e.target.value)}>{curs.map(c => <option key={c}>{c}</option>)}</select></label><p className="font-serif text-2xl text-bordeaux">{n((total('Courant') + total('Réserve')) / rate(target), target)}</p></div>
      {rates.map(r => <button key={r.cur} className="block min-h-[44px] underline" onClick={() => setForm({ t: 'rate', v: { ...r } })}>1 {r.cur} = {r.value} FCFA · {r.date} · {r.source}</button>)}</>}
  </div></section>;}
