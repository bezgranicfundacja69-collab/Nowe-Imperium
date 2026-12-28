const plans = [
  {name:'Reklama jednorazowa', price:20, vat:'3,74', period:'jednorazowo', url:'https://buy.stripe.com/test_eVq6oH8843W59nkebQgA800'},
  {name:'START', price:49, vat:'9,16', period:'miesięcznie', url:'https://buy.stripe.com/test_4gM5kDgEAdwF9nk7NsgA801'},
  {name:'BIZNES', price:99, vat:'18,51', period:'miesięcznie', url:'https://buy.stripe.com/test_00w8wPbkg8clfLIffUgA802'}
];
export function AdvertisingPayments() {
  if (import.meta.env.VITE_ENABLE_STRIPE_TEST_PAYMENTS !== 'true') return null;
  return <section className="rounded-2xl border bg-white p-6 space-y-4" aria-label="Płatności reklamowe">
    <h2 className="text-xl font-bold">Centrum płatności Nowe Imperium</h2>
    <p role="status">TRYB TESTOWY — nie pobieramy rzeczywistych pieniędzy. Sprzedawca: REMRAK.</p>
    <div className="grid gap-4 md:grid-cols-3">{plans.map(p => <article key={p.name} className="rounded-xl border p-4 space-y-2">
      <h3 className="font-bold">{p.name}</h3><p className="text-2xl">{p.price} zł brutto</p><p>{p.period}</p>
      <p>Przykładowy VAT 23% w Polsce: {p.vat} zł</p>
      <a className="inline-block rounded-lg bg-indigo-700 px-4 py-2 text-white" href={p.url} target="_blank" rel="noopener noreferrer">Testuj płatność kartą</a>
    </article>)}</div>
    <h3 className="font-bold">Faktury i subskrypcje</h3>
    <p>START i BIZNES to testowe subskrypcje miesięczne. Status płatności i dokumenty wymagają potwierdzenia przez Stripe. Sam powrót z płatności nie oznacza zakupu.</p>
    <p>Historia faktur i zarządzanie subskrypcją będą dostępne po bezpiecznej integracji portalu klienta. Obecnie nie są aktywne.</p>
  </section>;
}
