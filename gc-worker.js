const files=[
  "assets/js/fiestas.js?v=121",
  "data/recargos.js", "assets/js/recargos.js",
  "assets/js/catalogo-comercio.js?v=gc-tarjetas-127",
  "assets/logo-compartir.png",
  "assets/css/catalogo-comercio.css?v=gc-product-photo-focus-20261213",
  "assets/css/store-mobile.css?v=gc-single-53",
  "assets/css/product-photo-focus.css?v=gc-mobile-sheet-46",
  "assets/css/catalogo-compacto.css?v=102",
  "assets/css/compartir.css?v=93",
  "assets/logo-gamer-comayagua.webp",
  "data/live-config.js?v=gc-galeria-descarga-20261213",
  "assets/js/honduras-locations.js",
  "assets/js/comayagua-tarifas.js?v=20261122-colonias",
  "assets/js/marks.js?v=gc-firma-64",
  "assets/js/catalog-export-hd.js?v=gc-fichas-128",
  "data/combo-reference.js?v=20261119c",
  "assets/js/fotos-cotizacion.js?v=gc-preview-101",
  "index.html",
  "manifest.webmanifest",
  "ventas.webmanifest",
  "app-gc.js?v=4",
  "assets/gc-192.png",
  "assets/gc-512.png"
];
const version='gc-shell-32';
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
 if(r.destination==='image'&&!asset){
  e.respondWith((async()=>{
   const cached=await caches.open('gc-catalog-images-v1').then(c=>c.match(r.url)).catch(()=>null)
    ||await caches.open('gc-catalog-lite-v1').then(c=>c.match(r.url)).catch(()=>null);
   if(cached&&!self.navigator.onLine)return cached;
   try{
    const response=await fetch(r);
    return cached&&response.status>=400?cached:response;
   }catch(error){if(cached)return cached;throw error}
  })());
  return;
 }
 if(!home&&!asset)return;
 e.respondWith((async()=>{
  const cache=await caches.open(version);
  const key=home?url('index.html'):r.url;
  const old=await cache.match(key);
  try{
   const res=await fetch(r,r.url===url('data/recargos.js')?{cache:'no-cache'}:{});
   if(res.ok){try{await cache.put(key,res.clone())}catch{}}
   else if(old&&res.status>=500)return old;
   return res;
  }catch(err){if(old)return old;throw err}
 })());
});
