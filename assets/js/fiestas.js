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
 autism:['Día Mundial de Concienciación sobre el Autismo','#154673','#147e88','∞',''],
 breast:['Día Mundial de la Lucha contra el Cáncer de Mama','#85244f','#df75ac','🎗️',''],
 tree:['Día del Árbol','#075440','#66bb84','❧',''],
 custom:['Celebrá con Gamer Comayagua','#25215e','#ca1645','✦','●']
};
const events=[
 ['flag','Día de la Bandera','hn','09-01'],
 ['kids','Día del Niño','kids','09-10'],
 ['patria','Fiestas Patrias · Honduras','hn','09-15'],
 ['morazan','Día de Francisco Morazán','hn','10-03'],
 ['father','Día del Padre','gift','03-19'],
 ['mother','Día de la Madre','mom','M'],
 ['woman','Día de la Mujer Hondureña','mom','01-25'],
 ['tree','Día del Árbol','tree','05-30'],
 ['teacher','Día del Maestro Hondureño','gift','09-17'],
 ['autism',themes.autism[0],'autism','04-02'],
 ['breast',themes.breast[0],'breast','10-19'],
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
const extra=['woman','tree','teacher','autism','breast'];
function enabled(c,id){return !c.ids||c.ids.includes(id)||(!c.profiles&&extra.includes(id))}
function profile(c,id){
 const calm=['autism','breast','m_autism','m_breast'].includes(id);
 const fallback=calm?{level:0,count:14,size:18,speed:50}:{level:c.level??1,count:c.count??30,size:c.size??22,speed:c.speed??100};
 return {transparency:0,...fallback,...c.profiles?.[id]}
}
function resolve(c,date=today()){
 if(!c||c.mode==='off')return null;
 if(c.mode==='manual'){
  if(!themes[c.theme]||(c.start&&date<c.start)||(c.end&&date>c.end))return null;
  return [c.theme,c.title||themes[c.theme][0],'m_'+c.theme];
 }
 if(c.mode!=='auto'||!Array.isArray(c.ids))return null;
 const md=date.slice(5),y=Number(date.slice(0,4));
 for(const [id,title,key,a,b] of events){
  if(!enabled(c,id))continue;
  const l=dateOf(a,y),r=dateOf(b||a,y);
  if(l<=r?md>=l&&md<=r:md>=l||md<=r)return [key,c.labels?.[id]||title,id];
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
 const n=c.level||['autism','breast'].includes(key)?0:8;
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
const palettes={autism:['#2671af','#228774'],breast:['#c74483','#e68ab4'],tree:['#08704e','#52af62'],
 xmas:['#fff','#bceaff','#79c7ef','#f6fdff'],hn:['#00bce4','#fff','#007da6'],
 kids:['#ff475d','#ffbd14','#00cebc','#875bff'],mom:['#ff99ba','#e34681','#ffd6bc'],
 love:['#ef335a','#ff86a6','#d31255'],night:['#ff941a','#6546a3','#261943'],
 game:['#753dfd','#00cdda','#fb4577'],sale:['#ffb300','#262440','#d78b04'],
 year:['#f5b82c','#ff735e','#09b8ce','#9866ff'],gift:['#518de2','#ffc85c','#253e92']
};
const motion=matchMedia('(prefers-reduced-motion:reduce)');
let stop=()=>{};
function air(key,c,host=document.body){
 stop();stop=()=>{};
 if(!key||!c.level||motion.matches||c.transparency===100)return;
 const demo=host!==document.body,canvas=document.createElement('canvas');
 canvas.id='gcSeasonAir';canvas.setAttribute('aria-hidden','true');
 canvas.style.cssText='position:'+(demo?'absolute':'fixed')+';inset:0;width:100%;height:100%;pointer-events:none;z-index:'+(demo?0:40);
 const ctx=canvas.getContext('2d');if(!ctx)return;
 canvas.style.opacity=String(1-Math.min(100,Math.max(0,Number(c.transparency)||0))/100);host.append(canvas);
 const clamp=(v,min,max,d)=>Math.max(min,Math.min(max,Number(v)||d));
 const count=clamp(c.count,5,150,c.level===2?72:30),size=clamp(c.size,6,44,22),speed=clamp(c.speed,25,300,100)/100;
 const colors=palettes[key]||palettes.kids;
 const parts=Array.from({length:count},(_,i)=>({i,x:(i*.618034+.035)%1,y:(i*.41923+.14)%1,z:.45+.55*((i*.75488+.61)%1),color:colors[i%colors.length]}));
 let w,h,id,last=0,time=0;
 function resize(){
  const d=Math.min(devicePixelRatio||1,1.5);w=canvas.clientWidth;h=canvas.clientHeight;
  canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0);
 }
 resize();const observer=new ResizeObserver(resize);observer.observe(canvas);
 function frame(now){
  id=requestAnimationFrame(frame);
  if(now-last<32||document.hidden)return;
  time+=Math.min(80,now-last)*speed/1000;last=now;ctx.clearRect(0,0,w,h);
  for(const {i,x,y,z,color} of parts){
   const phase=(y+time*(.045+.069*z))%1,r=size*z,angle=i+time*(.5+z);
   let px=x*w+Math.sin(angle)*Math.min(30,w*.045),py=phase*(h+2*size)-size;
   if(key==='love'||key==='game')py=h-py;
   ctx.save();ctx.globalAlpha=(c.level===2?.83:.52)*(.52+.48*z);ctx.fillStyle=ctx.strokeStyle=color;
   if(key==='year'){
    const group=Math.floor(i/15),t=(time*.32+group*.37)%1,a=i*2.4,dist=Math.min(w,h)*.27*Math.sqrt(t);
    ctx.globalAlpha*=1-t;ctx.translate(w*(.13+.74*((group*.62+.22)%1)),h*(.22+.46*((group*.39)%1))+t*t*h*.14);
    ctx.rotate(a);ctx.fillRect(dist,0,r*.55,r*.13);
   }else{
    ctx.translate(px,py);ctx.rotate(key==='xmas'?angle*.48:Math.sin(angle)*.48);
    if(key==='xmas'){
     ctx.shadowColor='#387bad';ctx.shadowBlur=2;
     if(i%4===0){ctx.beginPath();ctx.arc(0,0,r*.15,0,7);ctx.fill()}
     else{ctx.lineWidth=Math.max(1,r*.075);ctx.lineCap='round';ctx.beginPath();
      for(let j=0;j<6;j++){ctx.rotate(Math.PI/3);ctx.moveTo(0,0);ctx.lineTo(0,-r*.49);ctx.moveTo(-r*.12,-r*.4);ctx.lineTo(0,-r*.28);ctx.lineTo(r*.12,-r*.4)}ctx.stroke()}
    }else if(key==='kids'||key==='custom'||(key==='hn'&&i%3)){
     ctx.rotate(angle);ctx.fillRect(-r*.16,-r*.37,r*.32,r*.74*Math.cos(angle));
    }else if(key==='mom'){
     ctx.rotate(angle);ctx.beginPath();ctx.ellipse(0,0,r*.23,r*.46,.6,0,7);ctx.fill()
    }else{
     ctx.font='bold '+r+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
     const glyph={autism:'∞',breast:'♡',tree:'❧',hn:'★',love:'♥',game:i%2?'✚':'◈',night:i%3?'☾':'✦',sale:i%3?'✦':'%',gift:i%2?'◆':'★'}[key]||'✦';
     ctx.fillText(glyph,0,0)
    }
   }
   ctx.restore()
  }
 }
 id=requestAnimationFrame(frame);
 stop=()=>{cancelAnimationFrame(id);observer.disconnect();canvas.remove()};
}
style.textContent+='@media print{#gcSeasonAir{display:none!important}}';
window.GCFestival={themes,events,today,dateOf,resolve,draw,air,enabled,profile};
if(document.getElementById('festivalEditor')||window.parent!==window)return;
let box,config,signature,last=0,busy=false,live=false;
const cacheKey='gc-season-118';
function paint(){
 const result=resolve(config),effect=result&&profile(config,result[2]),sig=JSON.stringify([result,effect,motion.matches]);
 if(sig===signature)return;signature=sig;
 stop();
 if(!result){box?.remove();box=null;return}
 if(!box){box=document.createElement('div');box.id='gcFestival';document.querySelector('header.gc-header')?.after(box)}
 draw(box,effect,result);air(result[0],effect);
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
motion.addEventListener?.("change",paint);refresh();setInterval(refresh,120000);
setInterval(paint,30000);document.addEventListener('visibilitychange',()=>{paint();refresh()});
})();
