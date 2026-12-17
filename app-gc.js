(()=>{
 const signal=document.querySelector('#appSignal'),open=document.querySelector('#appOpen');
 const modal=document.createElement('dialog');
 document.body.append(modal);
 modal.id='gcInstall';
 modal.innerHTML=`<style>
 #gcInstall{margin:auto;border:none;border-radius:22px;padding:22px;width:min(430px,92vw);max-height:85dvh;color:#122746;background:white;font:15px/1.5 system-ui;overflow:auto}
 #gcInstall::backdrop{background:#061528aa}
 #gcInstall :is(button,a,input){display:block;width:100%;box-sizing:border-box;padding:12px;border:0;background:#eaf0f9;color:#15294b;font:600 15px system-ui;text-align:center;border-radius:12px;margin:10px 0}
 #gcInstall .main{background:#a9193b;color:white}
 #gcInstall p{margin:12px 0}
 #gcInstall pre{white-space:pre-wrap;font:14px/1.55 system-ui;border-top:1px solid #ddd;padding-top:10px}
 </style><h2>${gcSales?'GC Ventas':'Gamer Comayagua'}</h2>
 <p id="copyInfo"></p><button class="main" id="installGC">Instalar aplicación</button>
 <h3>Fotos sin conexión</h3>
 <p role="status" id="photoReport">Leyendo catálogo…</p>
 <progress id="photoBar" style="display:block;width:100%;height:9px;accent-color:#a9193b" aria-label="Fotos guardadas"></progress>
 <button id="downloadPhotos" disabled>Descargar fotos pendientes</button>
 <small id="photoHint">Las fotos principales de productos propios se guardan automáticamente. Para descargar el resto, usá wifi.</small>
 <p id="how" hidden>En iPhone, abrí esta página en Safari y elegí Compartir → Agregar a inicio. En Android o PC, buscá Instalar aplicación en el menú de Chrome o Edge.</p>
 <section id="salesGC" hidden>
 <a href="admin.html" target="_blank" rel="noopener">Abrir administrador en línea ↗</a>
 <h3>Ventas pendientes</h3>
 <p>Usá Mi cotización para elegir productos. Guardá aquí el importe final. Solo queda en este dispositivo. Registrá cada venta en el panel al reconectar.</p>
 <input id="keyGC" type="password" autocomplete="off" placeholder="Clave local de 10 caracteres o más" aria-label="Clave local">
 <small>Elegí una clave al guardar la primera venta. Si la perdés o borrás los datos del navegador, no podrás recuperar los registros.</small>
 <button id="unlockGC">Ver pendientes</button>
 <pre id="itemsGC"></pre><input id="totalGC" type="number" min="1" step="1" placeholder="Total en lempiras" aria-label="Total en lempiras">
 <button class="main" id="saveGC">Guardar venta pendiente</button>
 <p role="status" id="msgGC"></p><div id="listGC"></div>
 </section><button id="closeGC">Cerrar</button>`;
 const el=id=>modal.querySelector('#'+id);
 let install,ready=false,at=0,writing=Promise.resolve();
 function status(){
  const date=at?new Date(at).toLocaleString('es-HN',{dateStyle:'short',timeStyle:'short'}):'';
  signal.textContent=!navigator.onLine?'Sin conexión · '+(date?'Copia '+date:'Sin copia'):ready&&at?'Catálogo guardado':'En línea';
  el('copyInfo').textContent=(ready&&date?'Copia del catálogo · '+date:'Aún no se confirmó la copia sin conexión.')+' Confirmá precios y stock antes de vender.';
 }
 const photoStore='gc-catalog-images-v1';
 const download=el('downloadPhotos'),report=el('photoReport');
 const waiting=new Set(),complete=new Set(),busy=new Set(),tried=new Set();
 let own=[],all=[],bulk=false,paused=false;
 window.gcLocalImage=async src=>{
  if(!src||!window.caches)return null;
  const hit=await (await caches.open(photoStore)).match(src);
  return hit?hit.blob():null;
 };
 function progress(){
  const n=own.filter(x=>complete.has(x)).length;
  const total=all.filter(x=>complete.has(x)).length;
  el('photoBar').max=all.length||1;
  el('photoBar').value=total;
  report.textContent=all.length?'Propias '+n+' de '+own.length+' · '+total+' de '+all.length+' ('+Math.floor(total*100/all.length)+'%)'+
   (!navigator.onLine?' · Sin conexión':busy.size||waiting.size&&!paused?' · Guardando…':total===all.length?' · Listas':' · '+(all.length-total)+' pendientes'):'Leyendo catálogo…';
  download.disabled=!navigator.onLine||!all.length||total===all.length;
  download.textContent=bulk?'Pausar descarga':'Descargar fotos pendientes';
 }
 function enqueue(src,retry=false){
  if(src&&!complete.has(src)&&!busy.has(src)&&(retry||!tried.has(src)))waiting.add(src);
 }
 function decode(src){
  return new Promise((resolve,reject)=>{
   const img=new Image(),timer=setTimeout(()=>{img.src='';reject()},10000);
   img.crossOrigin='anonymous';
   img.onload=()=>{clearTimeout(timer);resolve(img)};
   img.onerror=()=>{clearTimeout(timer);reject()};
   img.src=src;
  });
 }
 // Avoid re-encoding compact supplier images on the phone.
 let storePromise;
 const imagesDB=()=>storePromise??=caches.open(photoStore).catch(e=>{storePromise=null;throw e});
 const routes=new Map();
 async function supplierImage(src,proxy,cache){
  const variants=[src];
  if(proxy){
   const small=new URL(proxy);
   small.searchParams.set('w','720');
   small.searchParams.set('h','720');
   variants.push(small.href,small.href.replace('wsrv.nl','images.weserv.nl'));
  }
  const now=Date.now();
  const score=url=>routes.get(new URL(url).hostname)>now?1:0;
  variants.sort((a,b)=>score(a)-score(b));
  for(const url of variants){
   if(!navigator.onLine||paused)return false;
   const host=new URL(url).hostname,controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),8000);
   let blob;
   try{
    const res=await fetch(url,{credentials:'omit',signal:controller.signal});
    if(!res.ok||!/^image\/(webp|jpeg|png|avif|gif)/i.test(res.headers.get('Content-Type')||'')){
     if([403,429,503].includes(res.status))routes.set(host,Date.now()+60000);
     continue;
    }
    blob=await res.blob();
    if(blob.size<100)continue;
    if(blob.size>180000){
     const local=URL.createObjectURL(blob);
     try{blob=await compact(await decode(local))}finally{URL.revokeObjectURL(local)}
     if(!blob?.size)continue;
    }else if(window.createImageBitmap){
     const check=await createImageBitmap(blob,{resizeWidth:16,resizeHeight:16});
     check.close();
    }
    routes.delete(host);
   }catch{
    routes.set(host,Date.now()+45000);
    continue;
   }finally{clearTimeout(timer)}
   await cache.put(src,new Response(blob,{headers:{'Content-Type':blob.type,'Access-Control-Allow-Origin':'*'}}));
   return true;
  }
  return false;
 }
 async function compact(img){
  const canvas=document.createElement('canvas');
  const scale=Math.min(1,800/Math.max(img.naturalWidth,img.naturalHeight));
  canvas.width=Math.round(img.naturalWidth*scale);
  canvas.height=Math.round(img.naturalHeight*scale);
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  return new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.87));
 }
 function limit(){
  const net=navigator.connection;
  if(!bulk||net?.saveData||/2g/.test(net?.effectiveType||''))return 3;
  if(net?.effectiveType==='3g'||navigator.deviceMemory<=2)return 5;
  return navigator.hardwareConcurrency>=8?12:8;
 }
 let refreshTimer;
 function refresh(){
  if(refreshTimer)return;
  refreshTimer=setTimeout(()=>{refreshTimer=null;progress()},250);
 }
 async function saveImage(src){
  const cache=await imagesDB();
  if(complete.has(src))return true;
  const proxy=window.GC_EXPORT?.exportPhotoUrl(src);
  const candidates=[src];
  const u=new URL(src);
  if(u.hostname==='phone-depot-cdn.ingeniacode.com'){
   return supplierImage(src,proxy,cache);
  }
  if(u.hostname==='drive.google.com'&&u.searchParams.has('id')){
   candidates.unshift('https://lh3.googleusercontent.com/d/'+encodeURIComponent(u.searchParams.get('id'))+'=w800');
  }
  if(proxy)candidates.push(proxy,proxy.replace('wsrv.nl','images.weserv.nl'));
  for(const url of candidates){
   if(!navigator.onLine)return false;
   try{
    const img=await decode(url);
    if(Math.min(img.naturalWidth,img.naturalHeight)<16)continue;
    const bytes=await compact(img);
    if(!bytes?.size)continue;
    await cache.put(src,new Response(bytes,{headers:{'Content-Type':bytes.type,'Access-Control-Allow-Origin':'*'}}));
    return true;
   }catch(err){if(err?.name==='QuotaExceededError'){paused=true;el('photoHint').textContent='No queda espacio. Liberá espacio y reintentá.';return false}}
  }
  return false;
 }
 function pump(){
  while(navigator.onLine&&!paused&&waiting.size&&busy.size<limit()){
   const src=waiting.values().next().value;
   waiting.delete(src);busy.add(src);tried.add(src);
   saveImage(src).then(ok=>{if(ok!==false)complete.add(src)}).catch(err=>{
    if(err.name==='QuotaExceededError'){paused=true;el('photoHint').textContent='No queda espacio. Liberá espacio y reintentá.'}
   }).finally(()=>{busy.delete(src);pump()});
  }
  if(!navigator.onLine||paused||!waiting.size&&!busy.size)bulk=false;
  if(busy.size)refresh();else progress();
 }
 async function photos(data){
  const main=rows=>rows.map(p=>p.photo).filter(s=>/^https:\/\//i.test(s));
  own=[...new Set(main(data.own))];
  all=[...new Set([...own,...main(data.supplier)])];
  const keys=await (await caches.open(photoStore)).keys();
  keys.forEach(r=>complete.add(r.url));
  if(navigator.onLine){
   const basket=new Set((window.gcBasket?.()||[]).map(i=>i.id));
   for(const p of [...data.own,...data.supplier])if(basket.has(p.id))enqueue(p.photo);
   own.forEach(s=>enqueue(s));
   document.querySelectorAll('img.gc-product-image').forEach(img=>{if(img.complete&&all.includes(img.src))enqueue(img.src)});
   if(bulk)all.forEach(s=>enqueue(s));
  }
  pump();
 }
 document.addEventListener('load',e=>{
  const img=e.target;
  if(navigator.onLine&&img.classList?.contains('gc-product-image')&&all.includes(img.src)){enqueue(img.src);pump()}
 },true);
 download.onclick=()=>{
  if(bulk){paused=true;bulk=false;progress();return}
  if(!confirm('Se descargarán las fotos principales que faltan. Usá wifi y mantené la app abierta. ¿Continuar?'))return;
  paused=false;bulk=true;
  all.forEach(s=>enqueue(s,true));pump();progress();
 };
 addEventListener('online',()=>{own.forEach(s=>enqueue(s,true));pump()});
 addEventListener('offline',progress);
 window.gcSnapshot=data=>{
  writing=writing.then(async()=>{
   const cache=await caches.open('gc-public-data');
   await cache.put('./ultima',new Response(JSON.stringify(data)));
   at=data.at;status();photos(data).catch(()=>progress());
  }).catch(()=>{signal.textContent='No se pudo actualizar la copia'});
 };
 if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./gc-worker.js').then(()=>navigator.serviceWorker.ready).then(async()=>{
   ready=true;
   const copy=await (await caches.open('gc-public-data')).match('./ultima');
   if(copy){const data=await copy.json();if(data.at>=at){at=data.at;await photos(data)}}
   status();
  }).catch(()=>{signal.textContent='Copia sin conexión no disponible'});
 }
 addEventListener('beforeinstallprompt',e=>{e.preventDefault();install=e});
 addEventListener('offline',status);addEventListener('online',status);status();
 el('installGC').onclick=async()=>{if(!install){el('how').hidden=false;return}await install.prompt();install=null};
 el('closeGC').onclick=()=>modal.close();
 modal.onclose=()=>{el('keyGC').value='';el('listGC').replaceChildren();el('msgGC').textContent=''};
 const fmt=n=>'L '+n.toLocaleString('es-HN');
 const lines=items=>items.map(i=>i.qty+' × '+i.name+' · '+fmt(i.qty*i.price)).join('\n');
 let items=[];
 if(gcSales){open.textContent='Ventas · App';el('salesGC').hidden=false}
 open.onclick=()=>{
  items=window.gcBasket?.()||[];
  el('itemsGC').textContent=lines(items)||'Agregá productos a Mi cotización.';
  el('totalGC').value=items.length?Math.ceil(items.reduce((v,i)=>v+i.price*i.qty,0)):'';
  el('saveGC').disabled=!items.length;
  modal.showModal();
 };
 if(!gcSales)return;
 const enc=new TextEncoder(),random=n=>crypto.getRandomValues(new Uint8Array(n));
 async function records(change){
  const pass=el('keyGC').value,box=el('listGC'),msg=el('msgGC');
  box.replaceChildren();msg.textContent='';
  if(pass.length<10){msg.textContent='Ingresá al menos 10 caracteres.';return}
  try{
   const name='gc-sales-v1',raw=localStorage.getItem(name),saved=JSON.parse(raw);
   const salt=saved?new Uint8Array(saved.salt):random(16);
   const base=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
   const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
   const rows=saved?JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(saved.iv)},key,new Uint8Array(saved.data)))):[];
   if(!modal.open)return;
   if(change){
    change(rows);
    const iv=random(12),data=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(rows))));
    if(localStorage.getItem(name)!==raw)throw Error();
    localStorage.setItem(name,JSON.stringify({salt:[...salt],iv:[...iv],data:[...data]}));
   }
   if(!modal.open)return;
   msg.textContent='Pendientes en este dispositivo · '+rows.length;
   rows.forEach(row=>{
    const pre=document.createElement('pre'),done=document.createElement('button');
    pre.textContent=row.date+' · '+row.id.slice(0,8)+'\n'+lines(row.items)+'\nTotal '+fmt(row.total);
    done.textContent='Ya la registré en el panel';
    done.onclick=()=>{if(confirm('¿Eliminar esta copia local?'))records(arr=>{const i=arr.findIndex(x=>x.id===row.id);if(i>=0)arr.splice(i,1)})};
    box.append(pre,done);
   });
  }catch{msg.textContent='No se pudo abrir o guardar. Revisá la clave y el almacenamiento.'}
 }
 el('unlockGC').onclick=()=>records();
 el('saveGC').onclick=async()=>{
  const total=Number(el('totalGC').value);
  if(!Number.isSafeInteger(total)||total<1||!items.length){el('msgGC').textContent='Revisá el total en lempiras enteros.';return}
  if(!confirm('¿Guardar venta por '+fmt(total)+'? La cotización seguirá abierta.'))return;
  el('saveGC').disabled=true;
  await records(rows=>rows.unshift({id:crypto.randomUUID(),date:new Date().toLocaleString('es-HN'),items,total}));
  el('saveGC').disabled=false;
 };
})();
