const RATES={2026:{pf:54100,mel:641200,top:777900,tt:2592700,bf:63300,jg:235200,jm:3100},2027:{pf:55700,mel:659900,top:800500,tt:2668200,bf:65200,jg:242100,jm:3200}};
// Skat for et år. g = løn før skat, d = fradragsberettigede udgifter, s = {mode,kom,kirke}
function tax(g,d,s,y){const R=RATES[y],biz=s.mode==='biz';
 d=biz?d:Math.min(d,g*.92);const base=Math.max(0,biz?g-d:g),am=base*.08,pi=Math.max(0,biz?base-am:g-am-d);
 const net=Math.max(0,g-d),bf=Math.min(R.bf,net*.1275),jf=Math.min(R.jm,Math.max(0,net-R.jg)*.045),pf=R.pf,k=(s.kom+s.kirke)/100;
 // Ubrugt personfradrag i den ene skat kan bruges i den anden
 const kom=(pi-bf-jf-pf)*k,bund=(pi-pf)*.1201,low=Math.max(0,kom+bund);
 const prog=Math.max(0,pi-R.mel)*.075+Math.max(0,pi-R.top)*.075+Math.max(0,pi-R.tt)*.05;
 const kk=low?Math.max(0,Math.min(low,kom)):0;
 return{am,kom:kk,stat:low-kk+prog,total:am+low+prog,pi,bf:bf+jf,pf,d}}
const kr=i=>i.kind==='payment'?i.amount:i.amount*(i.rate||0);
const isDK=c=>/^(danmark|denmark|dk|)$/i.test((c||'').trim());
// Samme land kan være stavet forskelligt
const LANDS=new Map(Object.entries({Sydkorea:'syd korea,syd-korea,south korea,korea,republic of korea,kr',Italien:'italy,italia,it',Australien:'australia,au',Frankrig:'france,fr',Spanien:'spain,españa,es',Storbritannien:'england,uk,united kingdom,great britain,gb,skotland,wales',Tyskland:'germany,deutschland,de',Sverige:'sweden,se',Norge:'norway,no',Holland:'nederlandene,netherlands,the netherlands,nl',Belgien:'belgium,be',Schweiz:'switzerland,ch','Østrig':'austria,at',Portugal:'pt',Polen:'poland,pl',USA:'us,united states,amerika',Japan:'jp',Kina:'china,cn'}).flatMap(([n,a])=>[n.toLowerCase(),...a.split(',')].map(x=>[x,n])));
const landName=c=>{const n=(c||'').trim().replace(/\s+/g,' ');return isDK(n)?'Danmark':LANDS.get(n.toLowerCase())||n[0].toUpperCase()+n.slice(1)};
function summary(items,s,y){let g=0,d=0,paid=0;const L={},land=c=>{const n=landName(c);const key=n.toLowerCase();return L[key]||(L[key]={name:n,g:0,d:0,tax:0})};
 for(const i of items){const v=kr(i);if(i.kind==='income'){g+=v;paid+=i.dk||0;const l=land(i.country);l.g+=v;if(!isDK(i.country))l.tax+=(i.tax||0)*(i.rate||0)}else if(i.kind==='expense'){const a=v*(i.pct||0)/100;d+=a;land(i.country).d+=a}else paid+=v}
 const lands=Object.values(L),run=()=>{const t=tax(g,d,s,y),n=lands.reduce((a,l)=>a+Math.max(0,l.g-l.d),0);let credit=0;for(const l of lands)if(l.tax&&n)credit+=Math.min(l.tax,t.total*Math.max(0,l.g-l.d)/n);return{...t,credit,due:Math.max(0,t.total-credit)}};
 // Fast procent af løn minus fradrag, minus skat trukket i udlandet. Aldrig under den beregnede skat.
 const real=run(),q=(s.pct??40)/100,flat=q*Math.max(0,g-d)-lands.reduce((a,l)=>a+Math.min(l.tax,q*Math.max(0,l.g-l.d)),0);
 return{g,d,paid,lands,real,flat,safe:{due:Math.max(0,flat,real.due)},none:tax(g,0,s,y)}}
if(typeof module!=='undefined')module.exports={tax,summary};
