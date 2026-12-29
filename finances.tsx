import React, { useState } from 'react';
import { useStored, btn, field, iso, Records } from './App';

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
  return <form className="carte space-y-2" onSubmit={e => { e.preventDefault(); const err = save(v); if (err) alert(err); else close(); }}>
    {fields(v).map(([k, label, t, opts]) => <label key={k} className="block">{label}
      {opts ? <select required className={field} value={v[k]} onChange={e => set({ ...v, [k]: e.target.value })}><option value="">Choisir</option>{opts.map(([o, l]) => <option key={o} value={o}>{l}</option>)}</select>
      : <input className={field} type={t || 'text'} step="any" min={t === 'number' && k !== 'initial' ? 0 : undefined} required={k !== 'label' && k !== 'fee' && k !== 'notes'} value={v[k]} onChange={e => set({ ...v, [k]: e.target.value })} />}</label>)}
    <button className={btn}>Enregistrer</button> <button type="button" className={btn} onClick={close}>Fermer</button> {remove && <button type="button" className={btn} onClick={() => { if (confirm('Supprimer définitivement ?')) { remove(); close(); } }}>Supprimer</button>}</form>;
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

  return <section className="space-y-3"><h1 className="titre">Finances</h1>
    <div className="flex flex-wrap gap-2">{TABS.map(t => <button key={t} className={btn + (t === tab ? ' ring-2 ring-bordeaux' : '')} onClick={() => { setTab(t); setForm(undefined); }}>{t}</button>)}</div>
    <input type="month" aria-label="Mois" className={field} value={month} onChange={e => e.target.value && setMonth(e.target.value)} />
    {form?.t === 'op' && <Form key={form.v.id || form.v.type} init={form.v} fields={opFields} save={saveOp} close={() => setForm(undefined)} remove={form.v.id ? () => setOps(l => l.filter(o => o.id !== form.v.id)) : undefined} />}

    {tab === 'Vue générale' && <><div className="grid grid-cols-2 gap-2">{card('Revenus du mois', sum(inM, o => o.type === 'Revenu'))}{card('Dépenses du mois', sum(inM, o => o.type === 'Dépense'))}{card('Comptes courants', total('Courant'))}{card('Épargne et réserves', total('Réserve'))}{card('Réservé aux enveloppes', reserved)}{card('Disponible non affecté', total('Courant') - reserved)}</div>
      <div className="carte grid grid-cols-2 gap-3">{ENVS.map(e => <Gauge key={e} label={e} value={assigned(inM, e)} max={plan[month + e] || 0} />)}</div>
      <div className="carte grid grid-cols-2 gap-3">{goals.filter(g => !g.done).map(g => <Gauge key={g.id} label={g.name} value={goalKept(g.id)} max={g.target} />)}</div>
      <div className="carte"><b>Évolution {month.slice(0, 4)}</b> <small>revenus (doré), dépenses (couleur principale)</small><svg viewBox="0 0 240 90" className="w-full">{series.map(([r, d], i) => <g key={i}><rect x={i * 20 + 3} y={80 - r / max * 75} width="6" height={r / max * 75} className="fill-or" /><rect x={i * 20 + 10} y={80 - d / max * 75} width="6" height={d / max * 75} className="fill-bordeaux" /><text x={i * 20 + 9} y="89" fontSize="7" textAnchor="middle">{i + 1}</text></g>)}</svg></div></>}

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

    {tab === 'Comptabilité' && <><button className={btn} onClick={() => newOp('Revenu')}>Nouvelle opération</button>{opList(inM)}</>}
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
  </section>;
}
