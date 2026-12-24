import { useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { readAds, writeAds, enqueue, eligible, type AdDraft } from '../services/adQueue';
type Ad = { title:string; body:string; url:string; kind:string };
const initial:Ad[]=[{title:'Nowe Imperium',body:'Poznaj Marketplace',url:'',kind:'Własna'},{title:'Wspieraj Nowe Imperium',body:'Dobrowolne wsparcie przez Buycoffee.to',url:'https://buycoffee.to/nowe-imperium',kind:'Wsparcie'}];
export function AutoReklama(){
 const {user}=useAuth();
 const uid=user?.uid;
 const [queue,setQueue]=useState<AdDraft[]>([]);
 const [now,setNow]=useState(Date.now());
 useEffect(()=>{const refresh=()=>setQueue(uid?readAds(uid):[]);refresh();window.addEventListener('nowe-ad-queue',refresh);window.addEventListener('storage',refresh);return()=>{window.removeEventListener('nowe-ad-queue',refresh);window.removeEventListener('storage',refresh)}},[uid]);
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),10000);return()=>clearInterval(t)},[]);
 const ads=[...initial,...eligible(queue,now)];
 function change(id:string,patch:Partial<AdDraft>){if(uid)writeAds(uid,readAds(uid).map(a=>a.id===id?{...a,...patch}:a));}

 const [index,setIndex]=useState(0);
 const [running,setRunning]=useState(true);
 const [kind,setKind]=useState('Afiliacja');
 const [title,setTitle]=useState('');
 const [url,setUrl]=useState('');
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 useEffect(()=>{if(!running)return;const id=setInterval(()=>setIndex(i=>(i+1)%ads.length),10000);return()=>clearInterval(id)},[running,ads.length]);
 function add(){try{const u=new URL(url);if(u.protocol!=='https:'||!title.trim())throw new Error();if(!uid)throw new Error('Zaloguj się');enqueue(uid,{title:title.trim(),body:kind==='Afiliacja'?'Materiał reklamowy – link afiliacyjny':'Oferta do weryfikacji',url:u.href,kind});setTitle('');setUrl('');setMessage('Dodano lokalny szkic.');}catch{setMessage('Zaloguj się i podaj nazwę oraz poprawny adres HTTPS.');}}
 async function pay(plan:string){setBusy(true);try{const r=await fetch('/api/advertising-checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({plan})});const d=await r.json();if(!r.ok||!d.url)throw new Error(d.error||'Brak sesji');const u=new URL(d.url);if(u.protocol!=='https:'||u.hostname!=='checkout.stripe.com')throw new Error('Niepoprawny adres Stripe');window.location.assign(u.href);}catch(e){setMessage(e instanceof Error?e.message:'Błąd płatności');}finally{setBusy(false);}}
 const ad=ads[index%ads.length];
 return <section className="mx-auto max-w-7xl p-6 space-y-4 border rounded-2xl"><h2 className="text-2xl font-bold">AutoReklama – tryb roboczy</h2><p>Rotacja lokalna podczas otwarcia strony. Bez publikacji, płatnych reklam i wywołań AI.</p><button onClick={()=>setRunning(v=>!v)}>{running?'Zatrzymaj rotację':'Uruchom rotację podglądu'}</button><div className="bg-slate-900 text-white p-6 rounded-xl"><small>{ad.kind} · podgląd</small><h3>{ad.title}</h3><p>{ad.body}</p>{ad.url&&<a href={ad.url} onClick={()=>{if("id" in ad){const a=ad as AdDraft;change(a.id,{clicks:a.clicks+1})}}} target="_blank" rel="noopener noreferrer sponsored">Otwórz ofertę</a>}</div><div className="flex flex-wrap gap-3"><select value={kind} onChange={e=>setKind(e.target.value)}>{['Afiliacja','Dropshipping','Własna'].map(k=><option key={k}>{k}</option>)}</select><input placeholder="Nazwa oferty" value={title} onChange={e=>setTitle(e.target.value)}/><input placeholder="Link HTTPS" value={url} onChange={e=>setUrl(e.target.value)}/><button onClick={add}>Dodaj szkic</button></div><h3>Kolejka reklam – lokalne zatwierdzanie</h3>{queue.map(a=><div key={a.id} className="border rounded p-3"><strong>{a.title}</strong><p>{a.kind} · Kliknięcia lokalne: {a.clicks}</p><label>Start <input type="datetime-local" onChange={e=>{const t=new Date(e.target.value).getTime();if(Number.isFinite(t))change(a.id,{start:t})}}/></label><button onClick={()=>change(a.id,{approved:!a.approved})}>{a.approved?'Cofnij zatwierdzenie':'Zatwierdź do podglądu'}</button></div>)}<h3>Pakiety reklamowe – płatności testowe</h3><div className="flex gap-4 flex-wrap">{[{id:'basic',price:20},{id:'standard',price:49},{id:'premium',price:99}].map(p=><button key={p.id} disabled={busy} onClick={()=>void pay(p.id)}>Test Stripe {p.price} zł</button>)}</div><p role="status">{message}</p></section>;
}
