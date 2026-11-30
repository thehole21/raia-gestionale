'use client';
import { useEffect, useRef, useState, useCallback, type SetStateAction } from 'react';
import { seeded, migrateV1, type Store } from './data';
import { cloud } from './supabase';
import { mergeWorkspace } from './workspace-merge';
function assignDemoSerials(store:Store):Store{
 const ledger=JSON.parse(localStorage.getItem('raia_demo_serials')||'{}') as Record<string,number>;
 let high=Math.max(0,...Object.values(ledger),...store.orders.map(order=>order.registrationNumber||0));
 const numbered={...store,orders:store.orders.map(order=>{const serial=ledger[order.id]||order.registrationNumber||++high;ledger[order.id]=serial;return {...order,registrationNumber:serial};})};
 localStorage.setItem('raia_demo_serials',JSON.stringify(ledger));return numbered;
}
export function useWorkspace(demo: boolean) {
  const [db, rawSet] = useState<Store>(demo ? seeded : () => ({ version: 2, clients: [], operators: [], orders: [], drafts: [], activity: [] }));
  const [ready, setReady] = useState(false); const [status, setStatus] = useState('Caricamento…');
  const [failure, setFailure] = useState('');
  const confirmed = useRef(db);
  const current = useRef(db); const revision = useRef(0); const queue = useRef(Promise.resolve()); const blocked = useRef(false);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        let initial: Store;
        if (demo) {
          const saved = localStorage.getItem('raia_workspace_v2_next_demo');
          const legacy = localStorage.getItem('raia_workspace_v1_2026');
          initial = saved ? JSON.parse(saved) : legacy ? migrateV1(JSON.parse(legacy)) || seeded() : seeded();
          if (!initial || initial.version !== 2 || !Array.isArray(initial.orders)) throw new Error('Backup locale non valido.');
          initial=assignDemoSerials(initial);
        } else {
          const { data, error } = await cloud().from('raia_workspace').select('payload,revision').eq('id', 1).single();
          if (error) throw new Error('Database non disponibile. Verifica la configurazione Supabase.');
          initial = data.payload; revision.current = data.revision;
        }
        if (live) { confirmed.current = initial; current.current = initial; rawSet(initial); setReady(true); setStatus(demo ? 'Demo · salvato nel browser' : 'Tutte le modifiche salvate'); }
      } catch (e) { if (live) setFailure(e instanceof Error ? e.message : 'Caricamento non riuscito.'); }
    })();
    return () => { live = false; };
  }, [demo]);
  const pending = useRef(0);
  useEffect(() => { const guard = (e: BeforeUnloadEvent) => { if (pending.current || blocked.current) { e.preventDefault(); e.returnValue = ''; } }; window.addEventListener('beforeunload', guard); return () => window.removeEventListener('beforeunload', guard); }, []);
  useEffect(() => {
    if (demo || !ready) return;
    let live = true;
    let refreshing=false;
    async function refresh() {
      if (refreshing || document.hidden || pending.current || blocked.current) return;
      refreshing=true;
      try {
      const startRevision = revision.current;
      const check=await cloud().from('raia_workspace').select('revision').eq('id',1).single();
      if(!live||check.error||!check.data||check.data.revision<=revision.current||pending.current||blocked.current)return;
      const { data, error } = await cloud().from('raia_workspace').select('payload,revision').eq('id',1).single();
      if (!live || error || !data || pending.current || blocked.current || revision.current !== startRevision) return;
      if (data.revision > revision.current) { confirmed.current = data.payload; revision.current = data.revision; current.current = data.payload; rawSet(data.payload); }
      } catch { /* Retry on the next refresh without disturbing local edits. */ }
      finally { refreshing=false; }
    }
    const timer = setInterval(() => { void refresh(); },15000);
    window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',refresh);
    return () => { live=false;clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh); };
  },[demo,ready]);
  function setDb(action: SetStateAction<Store>) {
    if (!ready || blocked.current) return;
    const base = current.current;
    const next = typeof action === 'function' ? action(current.current) : action;
    if(next===base)return;
    current.current = next; rawSet(next); setStatus('Salvataggio…'); pending.current++;
    queue.current = queue.current.then(async () => {
      if (blocked.current) return;
      try {
        if (demo) {const accepted=assignDemoSerials(next);localStorage.setItem('raia_workspace_v2_next_demo',JSON.stringify(accepted));confirmed.current=accepted;const visible=mergeWorkspace(next,current.current,accepted);current.current=visible;rawSet(visible);}
        else {
          let saved = false;
          for(let attempt=0;attempt<8;attempt++) {
            const candidate = mergeWorkspace(base,next,confirmed.current);
            const {data,error} = await cloud().rpc('raia_save_workspace',{expected_revision:revision.current,next_payload:candidate});
            if(!error) {
              let accepted=candidate,acceptedRevision=data;
              const oldNumbers=new Map(confirmed.current.orders.map(order=>[order.id,order.registrationNumber]));
              if(candidate.orders.some(order=>!oldNumbers.has(order.id)||!order.registrationNumber||order.registrationNumber!==oldNumbers.get(order.id))){
                const assigned=await cloud().from('raia_workspace').select('payload,revision').eq('id',1).single();
                if(assigned.error||!assigned.data)throw Error('Commessa salvata: impossibile recuperare il numero assegnato. Ricarica prima di stampare.');
                accepted=assigned.data.payload;acceptedRevision=assigned.data.revision;
              }
              revision.current=acceptedRevision; confirmed.current=accepted;
              // Rebase changes queued while this request was in flight.
              const visible=mergeWorkspace(next,current.current,accepted);
              current.current=visible;rawSet(visible);
              saved=true;break;
            }
            if(!error.message.includes('CONFLICT'))throw new Error('Salvataggio non riuscito. Esporta le modifiche in sospeso prima di ricaricare.');
            const fresh=await cloud().from('raia_workspace').select('payload,revision').eq('id',1).single();
            if(fresh.error||!fresh.data)throw new Error('Impossibile aggiornare i dati condivisi. Esporta le modifiche prima di ricaricare.');
            confirmed.current=fresh.data.payload;revision.current=fresh.data.revision;
          }
          if(!saved)throw new Error('Molti aggiornamenti contemporanei. Esporta le modifiche in sospeso prima di ricaricare.');
        }
        setStatus(pending.current>1 ? 'Salvataggio…' : demo ? 'Demo · salvato nel browser' : 'Tutte le modifiche salvate');
      } catch (e) { blocked.current = true; setStatus('Modifiche non salvate'); setFailure(e instanceof Error ? e.message : 'Salvataggio non riuscito.'); }
    }).finally(() => { pending.current--; });
  }
  const visibleDb=db;
  const getRevision=useCallback(()=>revision.current,[]);
  return {db:visibleDb,setDb,ready,status,failure,getRevision};
}
