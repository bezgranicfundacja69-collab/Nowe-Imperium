import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCatalog,calculatePrice,normalizeRows,moneyToGrosze} from '../src/services/dropshippingCatalog.ts';
const json=JSON.stringify([{sku:"01",name:"Test",price:"100,00",stock:3,currency:"PLN"}]);
test('real JSON records and leading zero SKU',()=>assert.deepEqual(parseCatalog(json,'data.json'),[{sku:'01',name:'Test',costGrosze:10000,stock:3}]));
test('CSV comma and Polish decimal in quoted field; UTF-8 BOM',()=>assert.deepEqual(parseCatalog('\uFEFFsku,name,price,stock\r\n"001","Test, produkt","12,34",7','data.csv'),[{sku:'001',name:'Test, produkt',costGrosze:1234,stock:7}]));
test('semicolon CSV and multiline escaped quotes',()=>assert.equal(parseCatalog('sku;name;price;stock\nX;"Lampka ""LED""\nBiała";10,10;0','data.csv')[0].name,'Lampka "LED"\nBiała'));
test('missing stock, missing price, currency and duplicated IDs rejected',()=>{
 for(const r of [{sku:'x',name:'x',price:'12',stock:''},{sku:'x',name:'x',price:'',stock:'0'},{sku:'x',name:'x',price:'1',stock:1,currency:'EUR'},{sku:'x',name:'x',price:'-1',stock:1}]) assert.throws(()=>normalizeRows([r]));
 assert.throws(()=>normalizeRows([{sku:'x',name:'x',price:1,stock:1},{sku:'x',name:'y',price:2,stock:1}]));
});
test('malformed CSV and noncatalog extension rejected',()=>{assert.throws(()=>parseCatalog('sku;name;price;stock\nX;"R;1;2','a.csv'));assert.throws(()=>parseCatalog(json,'data.txt'));});
test('XML DTD and entities rejected before parsing',()=>assert.throws(()=>parseCatalog('<!DOCTYPE x [<!ENTITY z SYSTEM "file:///etc/passwd">]><x/>','a.xml')));
test('prices round safely and ensure target gross margin',()=>{
 const p=parseCatalog(json,'data.json')[0],c={shippingGrosze:1500,fixedFeeGrosze:500,feePercent:6.5,marginPercent:20};
 const r=calculatePrice(p,c);
 assert.equal(r.totalCostGrosze,12000);
 assert.ok(r.profitGrosze>=Math.ceil(r.saleGrosze*.2));
 assert.equal(r.saleGrosze-r.totalCostGrosze-r.feeGrosze,r.profitGrosze);
 assert.throws(()=>calculatePrice(p,{...c,feePercent:100}));
});
test('money precision exact; reject exponent and excess precision',()=>{assert.equal(moneyToGrosze('12,34'),1234);assert.throws(()=>moneyToGrosze('1e3'));assert.throws(()=>moneyToGrosze('0.001'));});
