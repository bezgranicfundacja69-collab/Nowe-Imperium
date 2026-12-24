export type AdDraft={id:string;title:string;body:string;url:string;kind:string;approved:boolean;start:number;end:number|null;clicks:number};
const key=(uid:string)=>'nowe.adQueue.v1.'+uid;
export function readAds(uid:string):AdDraft[]{try{const a=JSON.parse(localStorage.getItem(key(uid))||'[]');return Array.isArray(a)?a:[]}catch{return []}}
export function writeAds(uid:string,ads:AdDraft[]){localStorage.setItem(key(uid),JSON.stringify(ads));window.dispatchEvent(new CustomEvent('nowe-ad-queue',{detail:uid}));}
export function enqueue(uid:string,input:Pick<AdDraft,'title'|'body'|'url'|'kind'>){const url=input.url?new URL(input.url):null;if(url&&url.protocol!=='https:')throw new Error('Wymagany HTTPS');if(!input.title.trim())throw new Error('Brak nazwy');const ads=readAds(uid);if(ads.length>=500)throw new Error('Limit 500 szkiców');if(ads.some(a=>a.title===input.title&&a.url===input.url&&a.kind===input.kind))return;writeAds(uid,[...ads,{...input,id:crypto.randomUUID(),approved:false,start:Date.now(),end:null,clicks:0}]);}
export function eligible(ads:AdDraft[],now:number){return ads.filter(a=>a.approved&&a.start<=now&&(a.end===null||a.end>now));}
