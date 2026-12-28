// Never connects to a production Firestore database.
export async function persistTestOrder(order: {sessionId:string; eventId:string; amount:number; currency:string; test:boolean; paymentLink:string|undefined}) {
 if (!order.test || !/^cs_test_[A-Za-z0-9_]+$/.test(order.sessionId)) throw new Error('Invalid sandbox order');
 const host = process.env.FIRESTORE_EMULATOR_HOST;
 if (!host || !/^(localhost|127\.0\.0\.1):\d+$/.test(host)) throw new Error('Local Firestore emulator required');
 const base = 'http://' + host + '/v1/projects/demo-nowe-imperium/databases/(default)/documents';
 const fields = {sessionId:{stringValue:order.sessionId}, eventId:{stringValue:order.eventId}, amount:{integerValue:String(order.amount)}, currency:{stringValue:order.currency}, paymentLink:{stringValue:order.paymentLink || ''}, status:{stringValue:'paid_pending_review'}, test:{booleanValue:true}};
 const response = await fetch(base + '/advertisingTestOrders?documentId=' + encodeURIComponent(order.sessionId), {method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer owner'},body:JSON.stringify({fields}),signal:AbortSignal.timeout(5000)});
 if (response.status === 409) return 'duplicate';
 if (!response.ok) throw new Error('Order persistence failed');
 return 'created';
}
