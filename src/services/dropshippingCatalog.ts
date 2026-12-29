/** Read-only catalog staging. No network, order, stock, price or listing writes. */
export type CatalogProduct = { sku: string; name: string; costGrosze: number; stock: number };
export type CostInputs = { shippingGrosze: number; fixedFeeGrosze: number; feePercent: number; marginPercent: number };
const MAX_ROWS = 10000;
const MAX_CHARS = 5_000_000;

export function moneyToGrosze(value: unknown): number {
  const s = String(value ?? '').trim();
  if (!/^\d{1,8}(?:[.,]\d{1,2})?$/.test(s)) throw new Error('Niepoprawna kwota PLN: ' + s);
  const [whole, fraction = ''] = s.replace(',', '.').split('.');
  const n = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(n)) throw new Error('Kwota poza zakresem');
  return n;
}
export function normalizeRows(rows: unknown): CatalogProduct[] {
  if (!Array.isArray(rows) || !rows.length || rows.length > MAX_ROWS) throw new Error('Katalog musi mieć 1–10 000 produktów');
  const seen = new Set<string>();
  return rows.map((row, i) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Niepoprawny wiersz ' + (i + 1));
    const r = row as Record<string, unknown>;
    if (typeof r.sku !== 'string' || typeof r.name !== 'string') throw new Error('Brak tekstowego SKU lub nazwy w wierszu ' + (i + 1));
    const sku = r.sku.trim(), name = r.name.trim();
    if (!sku || sku.length > 128 || !name || name.length > 300 || seen.has(sku)) throw new Error('Brak danych lub powielone SKU: ' + sku);
    if (r.currency != null && String(r.currency).trim() && String(r.currency).trim().toUpperCase() !== 'PLN') throw new Error('Nieobsługiwana waluta: ' + sku);
    const costGrosze = moneyToGrosze(r.price);
    const stockText = String(r.stock ?? '').trim();
    if (!/^\d{1,9}$/.test(stockText) || costGrosze <= 0) throw new Error('Brak dodatniej ceny lub całkowitego stanu: ' + sku);
    const stock = Number(stockText);
    seen.add(sku);
    return {sku, name, costGrosze, stock};
  });
}
function csvRecords(raw: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false, closed = false;
  const finishCell = () => { row.push(cell); cell = ''; closed = false; };
  const finishRow = () => { finishCell(); if (row.some(x => x.trim())) rows.push(row); row = []; if (rows.length > MAX_ROWS + 1) throw new Error('Za dużo wierszy'); };
  for (let i=0; i<raw.length; i++) {
    const ch=raw[i];
    if (quoted) {
      if (ch === '"') {
        if (raw[i+1] === '"') { cell += '"'; i++; }
        else { quoted = false; closed = true; }
      } else cell += ch;
      continue;
    }
    if (ch === separator) { finishCell(); continue; }
    if (ch === '\n' || ch === '\r') { if (ch === '\r' && raw[i+1] === '\n') i++; finishRow(); continue; }
    if (closed) throw new Error('Niepoprawny zapis cudzysłowów w CSV');
    if (ch === '"') {
      if (cell.length) throw new Error('Niepoprawny zapis cudzysłowów w CSV');
      quoted = true;
    } else cell += ch;
  }
  if (quoted) throw new Error('Niezamknięte pole CSV');
  if (row.length || cell.length || closed) finishRow();
  return rows;
}
export function parseCsv(raw: string): Record<string, string>[] {
  const s=raw.replace(/^\uFEFF/, '');
  const header = s.split(/\r?\n/, 1)[0];
  const separator = [';', '\t', ','].find(x => header.includes(x));
  if (!separator) throw new Error('CSV: brak separatora ; , lub tabulatora');
  const [fields, ...rows] = csvRecords(s, separator);
  if (!fields?.length) throw new Error('CSV: brak nagłówków');
  const keys=fields.map(x=>x.trim().toLowerCase());
  if (new Set(keys).size !== keys.length || !['sku','name','price','stock'].every(k=>keys.includes(k))) throw new Error('CSV: wymagane unikatowe nagłówki sku,name,price,stock');
  return rows.map(row=>{
    if (row.length!==keys.length) throw new Error('CSV: liczba pól niezgodna z nagłówkiem');
    return Object.fromEntries(keys.map((k,i)=>[k,row[i]]));
  });
}
export function parseCatalog(raw: string, filename: string): CatalogProduct[] {
  if (raw.length > MAX_CHARS) throw new Error('Limit katalogu: 5 MB');
  const clean=raw.replace(/^\uFEFF/, '');
  if (/\.csv$/i.test(filename)) return normalizeRows(parseCsv(clean));
  if (/\.json$/i.test(filename)) {
    const json: unknown = JSON.parse(clean);
    const rows = Array.isArray(json) ? json : json && typeof json==='object' ? (json as Record<string, unknown>).products : null;
    return normalizeRows(rows);
  }
  if (/\.xml$/i.test(filename)) {
    if (/<!\s*(DOCTYPE|ENTITY)/i.test(clean)) throw new Error('XML: DTD i encje są niedozwolone');
    const doc = new DOMParser().parseFromString(clean, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('Niepoprawny XML');
    const products=Array.from(doc.querySelectorAll('product'));
    if (products.length>MAX_ROWS) throw new Error('Za dużo produktów');
    return normalizeRows(products.map(product => Object.fromEntries(['sku','name','price','stock','currency'].map(key=>{
      const nodes=Array.from(product.children).filter(el=>el.localName===key);
      if (nodes.length>1) throw new Error('Powielone pole XML: '+key);
      return [key,nodes[0]?.textContent??''];
    }))));
  }
  throw new Error('Dozwolone są wyłącznie XML, CSV i JSON');
}
export function calculatePrice(product: CatalogProduct, costs: CostInputs) {
  const {shippingGrosze, fixedFeeGrosze, feePercent, marginPercent}=costs;
  if (![shippingGrosze,fixedFeeGrosze].every(v=>Number.isSafeInteger(v)&&v>=0) ||
      ![feePercent,marginPercent].every(v=>Number.isFinite(v)&&v>=0) || feePercent+marginPercent>=100) {
    throw new Error('Uzupełnij poprawne koszty; suma marży i prowizji musi być poniżej 100%');
  }
  const totalCostGrosze=product.costGrosze+shippingGrosze+fixedFeeGrosze;
  // Gross cash-flow estimate; does not determine VAT, tax or legal obligations.
  const feeRate=feePercent/100, marginRate=marginPercent/100;
  let saleGrosze=Math.ceil(totalCostGrosze/(1-feeRate-marginRate));
  if (!Number.isSafeInteger(saleGrosze)) throw new Error('Cena poza zakresem');
  // Fee rounds up to full grosz. Enforce the requested gross margin after rounding.
  for (let n=0; n<1000; n++) {
    const feeGrosze=Math.ceil(saleGrosze*feeRate);
    const profitGrosze=saleGrosze-totalCostGrosze-feeGrosze;
    if (profitGrosze>=Math.ceil(saleGrosze*marginRate)) return {saleGrosze,profitGrosze,totalCostGrosze,feeGrosze};
    saleGrosze++;
  }
  throw new Error('Nie udało się bezpiecznie wyliczyć ceny');
}
