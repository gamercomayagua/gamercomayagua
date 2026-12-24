(()=>{
'use strict';
const themes={
 hn:['Fiestas Patrias · Honduras','#007c9d','#00c5d8','★','★'],
 gift:['Día del Padre','#15336b','#368fde','◆','✦'],
 mom:['Día de la Madre','#95184a','#ed6790','♥','✿'],
 kids:['Día del Niño','#5035ac','#ffc346','★','●'],
 love:['Amor y amistad','#a31246','#ff778c','♥','♥'],
 game:['Día del Gamer','#382187','#8566ff','✦','◆'],
 night:['Halloween','#31194f','#ff8a25','☾','★'],
 sale:['Black Friday','#101723','#d6a335','✦','◆'],
 xmas:['¡Feliz Navidad!','#085448','#ca2645','❄','✦'],
 year:['¡Feliz Año Nuevo!','#15264f','#e8b652','✦','★'],
 custom:['Celebrá con Gamer Comayagua','#25215e','#ca1645','✦','●']
};
const events=[
 ['flag','Día de la Bandera','hn','09-01'],
 ['kids','Día del Niño','kids','09-10'],
 ['patria','Fiestas Patrias · Honduras','hn','09-15'],
 ['morazan','Día de Francisco Morazán','hn','10-03'],
 ['father','Día del Padre','gift','03-19'],
 ['mother','Día de la Madre','mom','M'],
 ['love','Amor y amistad','love','02-14'],
 ['game','Día del Gamer','game','08-29'],
 ['night','Halloween','night','10-31'],
 ['sale','Black Friday','sale','B'],
 ['xmas','¡Feliz Navidad!','xmas','12-24','12-25'],
 ['year','¡Feliz Año Nuevo!','year','12-31','01-01']
];
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Tegucigalpa',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function dateOf(code,y){
 if(code!=='M'&&code!=='B')return code;
 const m=code==='M'?4:10,day=new Date(Date.UTC(y,m,1)).getUTCDay();
 const n=code==='M'?8+(7-day)%7:23+(11-day)%7;
 return (m===4?'05-':'11-')+String(n).padStart(2,'0');
}
function resolve(c,date=today()){
 if(!c||c.mode==='off')return null;
 if(c.mode==='manual'){
  if(!themes[c.theme]||(c.start&&date<c.start)||(c.end&&date>c.end))return null;
  return [c.theme,c.title||themes[c.theme][0]];
 }
 if(c.mode!=='auto'||!Array.isArray(c.ids))return null;
 const md=date.slice(5),y=Number(date.slice(0,4));
 for(const [id,title,key,a,b] of events){
  if(!c.ids.includes(id))continue;
  const l=dateOf(a,y),r=dateOf(b||a,y);
  if(l<=r?md>=l&&md<=r:md>=l||md<=r)return [key,c.labels?.[id]||title];
 }
 return null;
}
function draw(box,c,result){
 box.replaceChildren();box.hidden=!result;if(!result)return;
 const [key,title]=result,[,bg,accent,a,b]=themes[key];
 box.style.setProperty('--fbg',bg);box.style.setProperty('--fac',accent);
 box.className='gcFiesta '+(key==='hn'?'patria':'');
 const line=document.createElement('strong');line.textContent=title;box.append(line);
 for(let side=0;side<2;side++){
  const mark=document.createElement('i');mark.setAttribute('aria-hidden','true');
  mark.textContent=key==='hn'?'★   ★\n  ★  \n★   ★':a+' '+b;box.append(mark);
 }
 const n=Number(c.level)===2?26:12;
 for(let i=0;i<n;i++){
  const flake=document.createElement('span');flake.setAttribute('aria-hidden','true');
  flake.textContent=i%2?a:b;
  flake.style.cssText='left:'+((i*37+2)%100)+'%;animation-delay:-'+(i*1.67)+'s;animation-duration:'+(5+i%5)+'s;font-size:'+(9+i%7)+'px';
  if(!Number(c.level))flake.style.animation='none';
  box.append(flake);
 }
}
const style=document.createElement('style');
style.textContent=`
.gcFiesta[hidden]{display:none!important}
.gcFiesta{box-sizing:border-box;position:relative;isolation:isolate;overflow:hidden;display:flex;align-items:center;justify-content:center;min-height:46px;padding:9px 60px;background:linear-gradient(114deg,var(--fac) -50%,var(--fbg) 30% 70%,var(--fac) 150%);color:#fff;text-align:center;pointer-events:none;user-select:none}
.gcFiesta strong{position:relative;z-index:1;font:750 clamp(13px,1.65vw,17px)/1.3 system-ui;color:white;overflow-wrap:anywhere;text-shadow:0 1px 3px #0004}
.gcFiesta i{position:absolute;left:5%;font:20px/1 system-ui;white-space:pre;color:white}
.gcFiesta i+i{left:auto;right:5%}
.gcFiesta.patria{border-block:5px solid #009dc0;background:linear-gradient(100deg,#d7f7ff,white 42% 58%,#d7f7ff)}
.gcFiesta.patria strong,.gcFiesta.patria i{color:#006487;text-shadow:none}
.gcFiesta.patria i{font:bold 10px/.89 monospace}
.gcFiesta span{position:absolute;top:25%;opacity:.22;animation:gcDrift 7s linear infinite;z-index:-1}
.gcFiesta.patria span{color:#008db3}
@keyframes gcDrift{from{transform:translate(-10px,-42px) rotate(0)}to{transform:translate(18px,76px) rotate(160deg)}}
@media(prefers-reduced-motion:reduce){.gcFiesta span{animation:none}}
@media(max-width:490px){.gcFiesta{padding-inline:46px}.gcFiesta i{left:3%;font-size:14px}.gcFiesta i+i{left:auto;right:3%}}
@media print{.gcFiesta{display:none!important}}`;
document.head.append(style);
window.GCFestival={themes,events,today,dateOf,resolve,draw};
if(document.getElementById('festivalEditor')||window.parent!==window)return;
let box,config,signature,last=0,busy=false,live=false;
const cacheKey='gc-season-118';
style.textContent+=`
#gcSeasonAir{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:40}
#gcSeasonAir b{position:absolute;top:-36px;animation:gcSnow linear infinite;opacity:.67;text-shadow:0 1px 4px #123c5f42}
@keyframes gcSnow{to{transform:translate(10px,calc(100vh + 72px)) rotate(240deg)}}
@media print,(prefers-reduced-motion:reduce){#gcSeasonAir{display:none}}`;
function air(key){
 if(!config.level)return;
 const wrap=document.createElement('div');wrap.id='gcSeasonAir';wrap.setAttribute('aria-hidden','true');
 const n=config.level===2?24:10;
 for(let i=0;i<n;i++){
 const item=document.createElement('b');
 item.textContent=themes[key][3+i%2];
 const color=key==='xmas'?(i%2?'#62b5d9':'white'):themes[key][1+i%2];
 item.style.cssText='color:'+color+';left:'+(i%2?94+i%5:0.3+i%5)+'%;font-size:'+(12+i%10)+'px;animation-duration:'+(8+i%7)+'s;animation-delay:-'+(i*2.39)+'s';
 wrap.append(item)}
 document.body.append(wrap);
}
function paint(){
 const result=resolve(config),sig=JSON.stringify([result,config?.level]);
 if(sig===signature)return;signature=sig;
 document.getElementById('gcSeasonAir')?.remove();
 if(!result){box?.remove();box=null;return}
 if(!box){box=document.createElement('div');box.id='gcFestival';document.querySelector('header.gc-header')?.after(box)}
 draw(box,config,result);air(result[0]);
}
function apply(c){
 if(!c||!['auto','manual','off'].includes(c.mode))return;
 config=c;paint();
 try{localStorage.setItem(cacheKey,JSON.stringify({c,time:Date.now()}))}catch{}
}
window.gcSeason=c=>{if(!live)apply(c)};
try{const old=JSON.parse(localStorage.getItem(cacheKey));if(old&&Date.now()-old.time<3600000){config=old.c;paint()}}catch{}
function refresh(){
 if(!window.GC_OWN_LIVE_ENDPOINT||document.hidden||busy||Date.now()-last<60000)return;
 last=Date.now();busy=true;
 const cb='gcPublic_'+Math.random().toString(36).slice(2),script=document.createElement('script');
 const done=()=>{clearTimeout(timer);script.remove();delete window[cb];busy=false};
 const timer=setTimeout(done,18000);
 window[cb]=r=>{done();if(r?.ok&&r.festival){live=true;apply(r.festival)}};
 script.onerror=done;script.src=window.GC_OWN_LIVE_ENDPOINT+'?action=festival&callback='+cb;
 document.head.append(script);
}
refresh();setInterval(refresh,120000);
setInterval(paint,30000);document.addEventListener('visibilitychange',()=>{paint();refresh()});
})();
