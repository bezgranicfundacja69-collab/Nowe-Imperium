import { useState } from 'react';
import { parseCatalog, calculatePrice, moneyToGrosze, type CatalogProduct, type CostInputs } from '../services/dropshippingCatalog';
import type { ViewProps } from '../types/view';

const SUPPLIERS=['DomOgrodiMy','Seven Polska','Sellteo','Bestool','IVON','Dropcom','Home Screen','Inny'];
const pln=(grosze:number)=>new Intl.NumberFormat('pl-PL',{style:'currency',currency:'PLN'}).format(grosze/100);

export function DropshippingCatalogPreview() {
  const [supplier,setSupplier]=useState(SUPPLIERS[0]);
  const [products,setProducts]=useState<CatalogProduct[]>([]);
  const [filename,setFilename]=useState('');
  const [loadedAt,setLoadedAt]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [gross,setGross]=useState(false);
  const [shipping,setShipping]=useState('');
  const [fixedFee,setFixedFee]=useState('');
  const [fee,setFee]=useState('');
  const [margin,setMargin]=useState('');
  function reset() { setProducts([]);setFilename('');setLoadedAt('');setError('');setGross(false); }
  async function load(file:File) {
    setBusy(true);setError('');setProducts([]);setFilename('');setLoadedAt('');
    try {
      if(file.size>5_000_000) throw new Error('Limit pliku: 5 MB');
      setProducts(parseCatalog(await file.text(),file.name));
      setFilename(file.name);setLoadedAt(new Date().toISOString());
    } catch(e) { setError(e instanceof Error?e.message:'Błąd importu'); }
    finally { setBusy(false); }
  }
  let costs:CostInputs|null=null;
  try {
    if(gross && [shipping,fixedFee,fee,margin].every(v=>v.trim()!=='')) {
      costs={shippingGrosze:moneyToGrosze(shipping),fixedFeeGrosze:moneyToGrosze(fixedFee),feePercent:Number(fee.replace(',','.')),marginPercent:Number(margin.replace(',','.'))};
      if(![costs.feePercent,costs.marginPercent].every(v=>Number.isFinite(v)&&v>=0)||costs.feePercent+costs.marginPercent>=100) costs=null;
    }
  } catch {costs=null;}
  const rows=products.map(p=>{
    try{return {...p,estimate:costs?calculatePrice(p,costs):null};}
    catch{return {...p,estimate:null};}
  });
  const available=rows.filter(p=>p.stock>0);
  function exportDraft() {
    if(!costs||!available.length||available.some(p=>!p.estimate))return;
    const blob=new Blob([JSON.stringify({status:'private-preview',supplier,filename,loadedAt,currency:'PLN',grossCostConfirmed:true,costs,products:available,notice:'Wyłącznie szkic. Zweryfikuj świeżość danych, uprawnienia, podatki, koszty zwrotów i płatności przed publikacją.'},null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download='dropshipping-podglad.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="space-y-6 p-4 md:p-6 bg-white rounded-2xl border border-slate-200">
    <div><h2 className="text-2xl font-bold">Dropshipping – katalog i opłacalność</h2>
      <p className="text-sm text-slate-600 mt-2">Import rzeczywistego pliku dostawcy do lokalnego podglądu. Brak podłączonego feedu, automatycznej publikacji i zamówień.</p></div>
    <div className="grid gap-3 md:grid-cols-2">
      <label className="flex flex-col gap-1 font-medium">Dostawca
        <select className="border rounded-lg p-2" value={supplier} disabled={busy} onChange={e=>{setSupplier(e.target.value);reset();}}>
          {SUPPLIERS.map(s=><option key={s}>{s}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 font-medium">Plik katalogu
        <input key={supplier} className="border rounded-lg p-2" type="file" accept=".xml,.csv,.json" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)void load(f);}}/>
      </label>
    </div>
    <p className="text-sm text-slate-600">Pola: sku, name, price (PLN), stock, opcjonalnie currency. CSV z nagłówkiem, JSON tablica / products, XML elementy product. Maksymalnie 5 MB i 10 000 pozycji.</p>
    {error&&<p role="alert" className="text-red-700">{error}</p>}
    {busy&&<p role="status">Sprawdzam katalog…</p>}
    {filename&&<>
      <p role="status" className="font-medium">{products.length} pozycji, {available.length} dostępnych. Plik: {filename}. Wczytano: {new Date(loadedAt).toLocaleString('pl-PL')}</p>
      <fieldset className="border rounded-xl p-4 space-y-3">
        <legend className="font-bold px-2">Szacunek ceny sprzedaży (brutto)</legend>
        <label className="flex items-start gap-2"><input type="checkbox" checked={gross} onChange={e=>setGross(e.target.checked)}/> Potwierdzam, że cena dostawcy to koszt brutto w PLN.</label>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {([['Dostawa / szt. PLN',shipping,setShipping],['Inne koszty / szt. PLN',fixedFee,setFixedFee],['Prowizje % ceny',fee,setFee],['Docelowa marża %',margin,setMargin]] as const).map(([label,value,setter])=>
            <label key={label} className="flex flex-col gap-1 text-sm font-medium">{label}
              <input inputMode="decimal" className="border rounded-lg p-2 w-full" value={value} onChange={e=>setter(e.target.value)} />
            </label>)}
        </div>
        <p className="text-sm text-slate-600">Wpisz wszystkie koszty, także 0, jeśli faktycznie nie występują. To szacunek przepływu brutto, nie rozliczenie VAT ani zysk netto.</p>
      </fieldset>
      <div className="overflow-x-auto"><table className="w-full min-w-[690px] text-left text-sm">
        <thead><tr>{['SKU','Produkt','Koszt PLN','Stan','Cena szac.','Nadwyżka szac.'].map(x=><th key={x} className="p-2 border-b">{x}</th>)}</tr></thead>
        <tbody>{rows.slice(0,200).map(p=><tr key={p.sku} className="border-b"><td className="p-2">{p.sku}</td><td className="p-2">{p.name}</td><td className="p-2">{pln(p.costGrosze)}</td><td className="p-2">{p.stock}</td><td className="p-2">{p.stock&&p.estimate?pln(p.estimate.saleGrosze):'—'}</td><td className="p-2">{p.stock&&p.estimate?pln(p.estimate.profitGrosze):'—'}</td></tr>)}</tbody>
      </table></div>
      {rows.length>200&&<p className="text-sm">Podgląd 200 pierwszych pozycji. Eksport obejmuje wszystkie dostępne pozycje.</p>}
      <button type="button" disabled={!costs||!available.length||available.some(p=>!p.estimate)} onClick={exportDraft} className="rounded-lg bg-slate-900 text-white p-3 disabled:opacity-40">Eksportuj prywatny szkic JSON</button>
    </>}
  </section>;
}
export function DropshippingHub(_:ViewProps) { return <DropshippingCatalogPreview />; }
