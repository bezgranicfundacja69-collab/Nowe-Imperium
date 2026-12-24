import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { enqueue } from '../services/adQueue';
import { ViewProps } from '../types/view';
type Product = {sku:string; name:string; price:number; stock:number};
export function DropshippingHub(_: ViewProps) {
 const {user}=useAuth();
 const [supplier,setSupplier]=useState('Sellteo');
 const [products,setProducts]=useState<Product[]>([]);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 async function load(file:File) {
  setBusy(true);setError('');setProducts([]);
  try {
   if(file.size>5000000) throw new Error('Limit pliku: 5 MB');
   const raw=await file.text();
   let rows: any[];
   if(file.name.toLowerCase().endsWith('.xml')){
    const xml=new DOMParser().parseFromString(raw,'application/xml');
    if(xml.querySelector('parsererror') || /<!DOCTYPE/i.test(raw)) throw new Error('Niepoprawny XML');
    rows=Array.from(xml.querySelectorAll('product')).map(p=>Object.fromEntries(['sku','name','price','stock'].map(k=>[k,p.querySelector(k)?.textContent ?? ''])));
   } else {
    const data=JSON.parse(raw); rows=Array.isArray(data)?data:data.products;
   }
   if(!Array.isArray(rows)||!rows.length) throw new Error('Brak produktów w obsługiwanym formacie');
   const seen=new Set<string>();
   const parsed=rows.map(p=>{
    const sku=String(p.sku??'').trim(),name=String(p.name??'').trim(),price=Number(p.price),stock=Number(p.stock);
    if(!sku||!name||seen.has(sku)||p.price==null||p.stock==null||String(p.price).trim()===''||String(p.stock).trim()===''||!Number.isFinite(price)||price<0||!Number.isInteger(stock)||stock<0) throw new Error('Niepoprawne lub powielone dane SKU: '+sku);
    seen.add(sku);return {sku,name,price,stock};
   });
   setProducts(parsed);
  }catch(e){setError(e instanceof Error?e.message:'Błąd importu');}finally{setBusy(false);}
 }
 return <section className="space-y-6"><h2 className="text-3xl font-bold">Dropshipping – podgląd importu</h2><p>Import lokalny bez publikowania, zamówień i połączeń płatnych. Dostawcy nie są jeszcze połączeni.</p><select value={supplier} onChange={e=>{setSupplier(e.target.value);setProducts([]);}}>{['Sellteo','Bestool','IVON','Dropcom','Home Screen','Inny'].map(s=><option key={s}>{s}</option>)}</select><p>Obsługiwany format: JSON (tablica produktów lub pole products) albo XML z elementami product. Pola: sku, name, price (PLN), stock.</p><input type="file" accept=".xml,.json" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)void load(f);}}/>{error&&<p role="alert">{error}</p>}<button disabled={!user||busy||!products.length} onClick={()=>{if(!user)return;try{for(const p of products.filter(p=>p.stock>0).slice(0,100))enqueue(user.uid,{title:p.name,body:'Dostawca: '+supplier+' | SKU: '+p.sku+' | Cena dostawcy: '+p.price.toFixed(2)+' PLN | Stan: '+p.stock+' | Wymaga weryfikacji ceny sprzedaży',url:'',kind:'Dropshipping'});setError('Przekazano szkice do kolejki reklam.');}catch(e){setError(e instanceof Error?e.message:'Błąd kolejki')}}}>Przekaż dostępne produkty do AutoReklamy</button><p>{busy?'Wczytywanie…':products.length+' produktów w podglądzie'}</p><div className="overflow-auto"><table className="w-full text-left"><thead><tr><th>SKU</th><th>Nazwa</th><th>Cena PLN</th><th>Stan</th></tr></thead><tbody>{products.slice(0,200).map(p=><tr key={p.sku}><td>{p.sku}</td><td>{p.name}</td><td>{p.price.toFixed(2)}</td><td>{p.stock}</td></tr>)}</tbody></table></div>{products.length>200&&<p>Podgląd pierwszych 200 produktów.</p>}</section>;
}
