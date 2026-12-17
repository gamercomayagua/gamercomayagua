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
  signal.textContent=!navigator.onLine?'Sin conexión · '+(date?'Copia '+date:'Sin copia'):ready&&at?'Copia disponible sin internet':'En línea';
  el('copyInfo').textContent=(ready&&date?'Copia del catálogo · '+date:'Aún no se confirmó la copia sin conexión.')+' Confirmá precios y stock antes de vender. Se conservan algunas fotos recientes.';
 }
 window.gcSnapshot=data=>{
  writing=writing.then(async()=>{
   const cache=await caches.open('gc-public-data');
   await cache.put('./ultima',new Response(JSON.stringify(data)));
   at=data.at;status();
  }).catch(()=>{signal.textContent='No se pudo actualizar la copia'});
 };
 if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./gc-worker.js').then(()=>navigator.serviceWorker.ready).then(async()=>{
   ready=true;
   const copy=await (await caches.open('gc-public-data')).match('./ultima');
   if(copy)at=Math.max(at,(await copy.json()).at);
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
