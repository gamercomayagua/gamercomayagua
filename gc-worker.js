const files=[
  "assets/js/catalogo-comercio.js?v=gc-catalogo-95",
  "assets/logo-compartir.png",
  "assets/css/catalogo-comercio.css?v=gc-product-photo-focus-20261213",
  "assets/css/store-mobile.css?v=gc-single-53",
  "assets/css/product-photo-focus.css?v=gc-mobile-sheet-46",
  "assets/css/catalogo-compacto.css?v=83",
  "assets/css/compartir.css?v=93",
  "assets/logo-gamer-comayagua.webp",
  "data/live-config.js?v=gc-galeria-descarga-20261213",
  "assets/js/honduras-locations.js",
  "assets/js/comayagua-tarifas.js?v=20261122-colonias",
  "assets/js/marks.js?v=gc-firma-64",
  "assets/js/catalog-export-hd.js?v=gc-foto-93",
  "data/combo-reference.js?v=20261119c",
  "assets/js/fotos-cotizacion.js?v=gc-single-53",
  "index.html",
  "manifest.webmanifest",
  "ventas.webmanifest",
  "app-gc.js",
  "assets/gc-192.png",
  "assets/gc-512.png"
];
const version='gc-shell-1';
const root=self.registration.scope;
const url=p=>new URL(p,root).href;
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(version);
 await c.addAll(files.map(p=>new Request(url(p),{cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('gc-shell-')&&key!==version)await caches.delete(key);
 await clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET')return;
 const path=r.url.split('?')[0];
 const home=r.mode==='navigate'&&(path===root||path===url('index.html'));
 const asset=files.some(f=>url(f)===r.url);
 const photo=r.destination==='image'&&u.hostname==='phone-depot-cdn.ingeniacode.com';
 if(!home&&!asset&&!photo)return;
 e.respondWith((async()=>{
  const cache=await caches.open(photo?'gc-photos':version);
  const key=home?url('index.html'):r.url;
  const old=await cache.match(key);
  if(photo&&old)return old;
  try{
   const res=await fetch(r);
   if(res.ok||photo&&res.type==='opaque'){
    try{
     if(photo){
      const keys=await cache.keys();
      if(keys.length>=60)await cache.delete(keys[0]);
     }
     await cache.put(key,res.clone());
    }catch{}
   }else if(old&&res.status>=500)return old;
   return res;
  }catch(err){if(old)return old;throw err}
 })());
});
