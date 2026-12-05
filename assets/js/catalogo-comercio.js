/* Gamer Comayagua | Catálogo comercial. Precios públicos únicamente. */
(function(){
'use strict';
var $=function(id){return document.getElementById(id);};
var PHONE='50431517755';
var CONFIG={shipping:110,tigo:0.15,cod:0.15,codMin:350};
var catalogReady=false;
var onlyNew=false;
var currentSupplierAdditions=[];
var supplierStockSnapshot=null;
var productCodes=Object.create(null);
var recentProductIds=new Set(), recentProductOrder=new Map();
var incomingLink=new URLSearchParams(location.search);
var catalogRevision=new URL(document.currentScript.src).search;
var requestedProduct=incomingLink.get('producto'),requestedCategory=incomingLink.get('categoria');
var sharePages;
var store={cod:null,watermark:window.GC_BOOT_WATERMARK},selectedCatalog=new Set(),selectingCatalog=false,onlyPromos=false,onlyOwn=incomingLink.get('propios')==='1',all=[],listed=[],offset=24,cart=Object.create(null),shippingMode='national',localZone='',payMode='transfer',currentDialog='';
var money=function(n){return n===null||n===undefined?'Consultar precio':'L '+Number(n).toLocaleString('es-HN',{minimumFractionDigits:Number.isInteger(Number(n))?0:2,maximumFractionDigits:2});};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
var norm=function(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();};
var compact=function(s){return norm(s).replace(/\s+/g,'');};
var cleanUrl=function(v){return /^https:\/\//i.test(String(v||''))?String(v):'';};
var integer=function(v){var x=Number(v);return Number.isFinite(x)&&x>0?Math.round(x*100)/100:null;};
function readCart(){try{var saved=JSON.parse(localStorage.getItem('gc-cart')||'{}');if(saved&&typeof saved==='object'&&!Array.isArray(saved)){Object.keys(saved).slice(0,100).forEach(function(id){if(/^[a-zA-Z0-9_-]{1,50}$/.test(id)){var q=Number(saved[id]);if(Number.isInteger(q)&&q>0&&q<=99)cart[id]=q;}});}}catch(e){}}
function saveCart(){try{localStorage.setItem('gc-cart',JSON.stringify(cart));}catch(e){}renderCounts();}
function renderCounts(){var n=cartItems().reduce(function(s,item){return s+item.qty;},0);$('countTop').textContent=n;$('countFloat').textContent=n;
 $('products').querySelectorAll('.gc-quick-add').forEach(updateQuickAdd);
}
function toast(text){var t=$('toast');t.textContent=text;t.style.display='block';clearTimeout(toast.timeout);toast.timeout=setTimeout(function(){t.style.display='none';},2600);}
function confirmedVendorPrice(code){
 var prices=String(code||'').split(' / ').map(function(entry){
  var pair=entry.match(/C(\d+(?:\.\d+)?)V(\d+(?:\.\d+)?)$/);
  return pair?Number(pair[2]):0;
 });
 return Math.max(0,...prices);
}
function prepare(list){return (Array.isArray(list)?list:[]).filter(function(p){return p&&p.id&&p.name;}).map(function(p){
 var freshStock=supplierStockSnapshot?.units[p.id];
 var verifiedStockAt=Date.parse(p.stockVerifiedAt);
 if(Number.isInteger(freshStock)&&!p.own&&(!Number.isFinite(verifiedStockAt)||verifiedStockAt<Date.parse(supplierStockSnapshot.checkedAt))){
  p=Object.assign({},p,{stock:freshStock,stockVerifiedAt:supplierStockSnapshot.checkedAt});
 }
 var sample=(window.GC_STOCK_SNAPSHOT||{})[p.id];
 if(!Object.prototype.hasOwnProperty.call(p,'stock')&&sample&&Date.now()-Date.parse(sample.verifiedAt)<86400000){
  p=Object.assign({},p,{stock:sample.units,stockVerifiedAt:sample.verifiedAt});
 }
 var stock=p.stock===null||p.stock===undefined||p.stock===''?null:Number(p.stock);
 stock=Number.isInteger(stock)&&stock>=0?stock:null;
 var soldOut=p.soldOut===true||p.status==='AGOTADO'||(stock!==null&&stock<(p.own?3:4));
 var freeShipping=p.freeShipping===true||p.freeShipping==='SI';
 var price=integer(p.price),regularPrice=integer(p.regularPrice);
 var vendorPrice=confirmedVendorPrice(productCodes[p.id]);
 var useAdjustedPrice=vendorPrice>0;
 if(useAdjustedPrice){
  regularPrice=vendorPrice*2;
  price=vendorPrice*1.5;
 }
 if(price!==null)price=Math.max(1,Math.round(price));
 var name=norm(p.name);
 var cable=/^cables?\b/.test(name)&&(
  norm(p.subcategory)==='cables'||/\b(?:usb\s*[abc]?|lightning|tipo c|type c|v8|iphone)\b/.test(name)
 );
 var applyCableMinimum=!useAdjustedPrice&&cable&&price!==null&&price<290;
 if(applyCableMinimum)price=290;
 if(regularPrice!==null)regularPrice=Math.max(1,Math.round(regularPrice));
 if(regularPrice!==null&&regularPrice<=price)regularPrice=null;
 var discount=useAdjustedPrice||applyCableMinimum?0:Number(p.discount)||0;
 if(freeShipping&&!useAdjustedPrice){
  var shippingIncluded=110;
  if(price!==null)price=integer(price+shippingIncluded);
  if(regularPrice!==null)regularPrice=integer(regularPrice+shippingIncluded);
  if(regularPrice>price&&price!==null)discount=Math.round(100*(regularPrice-price)/regularPrice);
 }
 return {id:String(p.id),ref:String(p.ref||p.id),own:p.own===true,name:String(p.name),price:price,regularPrice:regularPrice,discount:discount,vendorOffer:useAdjustedPrice&&regularPrice!==null,promotion:p.promotion===true||regularPrice>price,cod:p.cod!==false,sku:String(p.sku||''),code:String(p.code||''),category:String(p.category||''),subcategory:String(p.subcategory||''),description:String(p.description||''),photo:cleanUrl(p.photo),photoFallback:cleanUrl(p.photoFallback),freeShipping:freeShipping,soldOut:soldOut,stock:stock,stockVerifiedAt:p.stockVerifiedAt?String(p.stockVerifiedAt):null};
});}
function stockText(p){
 if(p.soldOut)return 'AGOTADO · No disponible';
 if(p.stock!==null)return 'Disponible: '+p.stock;
 return 'Existencias por confirmar';
}
function maxQty(p){return Math.min(99,p.stock===null?99:p.stock);}
function updateQuickAdd(button){
 var quantity=cart[button.dataset.product]||0;
 var badge=button.querySelector('.gc-quick-quantity');
 badge.hidden=!quantity;
 badge.textContent=quantity;
 button.setAttribute('aria-label',button.title+(quantity?' · '+quantity+' en tu cotización':''));
}
function add(p){
 p=all.find(function(item){return item.id===p.id;});
 if(!p||p.soldOut||p.price===null){toast('Este artículo debe consultarse antes de cotizar.');return;}
 if((cart[p.id]||0)>=maxQty(p)){toast('Ya agregaste la cantidad máxima disponible.');return;}
 cart[p.id]=(cart[p.id]||0)+1;saveCart();toast('Agregado a tu carrito');
}
var savedCombos=window.GC_COMBOS||[],comboGroup=$('comboGroup'),comboSize=$('comboSize'),comboOrder=$('comboOrder');
var comboPrices='loading',comboPage=0,combosPerPage=6;
var comboReference=prepare(window.GC_COMBO_REFERENCE||[]);
var referenceNames=new Map(comboReference.map(function(p){return [p.id,p.name];}));
var shortLabels={'6139':'Luces verdes','6138':'Luces azules','11305':'Luces blancas de 92 LED','6150':'Luces blancas de 93 LED','5980':'Luces blancas de 92 focos','11312':'Luces blancas de 270 LED','11328':'Luces blancas de 368 LED'};
var extraCombos=(window.GC_EXTRA_COMBOS||[]).flatMap(function(group){
 return group[1].map(function(row){
  var items=row[1].map(function(id){return [id,shortLabels[id]||referenceNames.get(id)||'Ref. '+id];});
  var usedNames=new Set();
  items.forEach(function(item){
   if(usedNames.has(item[1]))item[1]+=' (ref. '+item[0]+')';
   usedNames.add(item[1]);
  });
  var ledTree=row[1].includes('11324')||row[1].includes('11325');
  return {group:group[0],name:row[0],products:items,
   note:ledTree?'Colocá las luces adicionales y los adornos por separado, alrededor del árbol LED.':''};
 });
});
var season=extraCombos.filter(function(combo){return combo.group===savedCombos[0]?.group;});
var combos=savedCombos.slice(0,4).concat(season,savedCombos.slice(4),extraCombos.filter(function(combo){return combo.group!==savedCombos[0]?.group;}));
[...new Set(combos.map(function(combo){return combo.group;}))].forEach(function(group){comboGroup.add(new Option(group,group));});
function comboItems(combo,byId){
 return combo.products.map(function(entry){
  return {p:byId.get(entry[0]),label:entry[1],qty:entry[2]||1};
 });
}
function unavailableComboItem(item){
 return !item.p||item.p.soldOut||item.p.price===null||maxQty(item.p)<item.qty;
}
function addCombo(combo){
 var items=comboItems(combo,new Map(all.map(function(p){return [p.id,p];})));
 if(comboPrices!=='ready'||items.some(unavailableComboItem)){toast('Este combo todavía no está disponible.');return;}
 if(items.some(function(item){return (cart[item.p.id]||0)+item.qty>maxQty(item.p);})){
  toast('El combo supera la cantidad disponible para tu carrito.');return;
 }
 items.forEach(function(item){cart[item.p.id]=(cart[item.p.id]||0)+item.qty;});
 saveCart();toast('Combo agregado a tu carrito');
}
var comboDetail=null,comboDetailTrigger=null;
function comboCost(items){
 if(!items.every(function(item){return item.p?.price!=null;}))return null;
 return items.reduce(function(sum,item){return sum+Math.round(item.p.price*100)*item.qty;},0)/100;
}
function activeCombos(byId){
 var rows=combos.filter(function(combo){return combo.group===comboGroup.value&&(!comboSize.value||combo.products.length===+comboSize.value);});
 if(!comboOrder.value)return rows;
 var direction=comboOrder.value==='low'?1:-1;
 return rows.map(function(combo){return {combo:combo,price:comboCost(comboItems(combo,byId))};})
  .sort(function(a,b){return (a.price===null)-(b.price===null)||direction*((a.price||0)-(b.price||0));})
  .map(function(entry){return entry.combo;});
}
function comboCatalog(){
 var byId=new Map(all.map(function(p){return [p.id,p];}));
 if(comboPrices!=='ready')comboReference.forEach(function(p){byId.set(p.id,p);});
 return byId;
}
function comboSummary(items){
 var blocked=comboPrices!=='ready'||items.some(unavailableComboItem);
 var pending=items.some(function(item){return item.p?.stock===null;});
 var total=comboCost(items),priced=total!==null;
 var status=comboPrices==='loading'?'Actualizando precios':comboPrices==='unavailable'?'Precios por confirmar':blocked?'Combo no disponible':pending?'Existencias por confirmar':'Disponible';
 return {blocked:blocked,priced:priced,total:total,status:status,tone:blocked?'is-out':pending?'':'is-in',reference:comboPrices!=='ready'};
}
function comboTotal(summary){
 return '<div class="gc-combo-total"><div><small>'+(summary.reference?'Precio de referencia':'Total del combo')+'</small><strong>'+money(summary.total)+'</strong></div>'+
  '<span class="gc-combo-stock '+summary.tone+'">'+summary.status+'</span></div>';
}
function comboLinePrice(item,summary){
 return summary.priced?'<span>'+money(Math.round(item.p.price*100)*item.qty/100)+'</span>':'';
}
function comboAddButton(summary){
 return '<button class="btn gc-combo-add" type="button"'+(summary.blocked?' disabled':'')+'>Añadir combo al carrito</button>';
}
function comboThumbnail(item){
 // Vista reducida dentro de un botón, con elementos de texto válidos en el botón.
 return item.p?.photo?photoMarkup(item.p).replace(/<(\/?)div\b/g,'<$1span'):'<span>Sin foto</span>';
}
function comboNote(combo){
 return combo.note?'<p class="gc-combo-note">'+esc(combo.note)+'</p>':'';
}
function comboImageFallback(root){
 root.querySelectorAll('.gc-product-image').forEach(function(img){
  img.onerror=function(){img.parentElement.textContent='Sin foto';};
 });
}
function renderCombos(){
 var grid=$('comboGrid'),byId=comboCatalog();
 var groupCombos=activeCombos(byId),pageCount=Math.ceil(groupCombos.length/combosPerPage);
 var start=comboPage*combosPerPage;
 var status=groupCombos.length+' combos · '+(comboPage+1)+' de '+pageCount;
 ['','Bottom'].forEach(function(suffix){
  $('comboPager'+suffix).hidden=pageCount<=1;
  $('comboPrevious'+suffix).disabled=comboPage===0;
  $('comboNext'+suffix).disabled=comboPage+1>=pageCount;
  $('comboPageStatus'+suffix).textContent=status;
 });
 var cards=groupCombos.slice(start,start+combosPerPage).map(function(combo,index){
  var items=comboItems(combo,byId),summary=comboSummary(items);
  var card=document.createElement('article');card.className='gc-combo-card';
  card.innerHTML='<button class="gc-combo-photos" type="button" aria-label="Ver combo '+esc(combo.name)+'" data-combo-position="'+(start+index)+'">'+items.slice(0,3).map(function(item){
   return '<span class="gc-combo-photo" aria-hidden="true">'+comboThumbnail(item)+'</span>';
  }).join('')+'<span class="gc-combo-view-label">Ver combo'+(items.length>3?' · '+items.length+' artículos':'')+'</span></button><div class="gc-combo-body"><h3>'+esc(combo.name)+'</h3><ul>'+
   items.slice(0,4).map(function(item){return '<li><span>'+item.qty+' × '+esc(item.label)+'</span>'+comboLinePrice(item,summary)+'</li>';}).join('')+
   (items.length>4?'<li class="gc-combo-extra-count">+'+(items.length-4)+' artículos en la ficha</li>':'')+'</ul>'+comboNote(combo)+comboTotal(summary)+comboAddButton(summary)+'</div>';
  comboImageFallback(card);
  card.querySelector('.gc-combo-photos').onclick=function(){
   comboDetailTrigger=start+index;
   comboDetail={list:groupCombos,index:start+index,photo:0};
   renderComboDetail(true);
  };
  card.querySelector('.gc-combo-add').onclick=function(){addCombo(combo);};
  return card;
 });
 grid.replaceChildren(...cards);
 if(!cards.length)grid.textContent='No hay combos disponibles.';
 if(currentDialog==='combo'&&comboDetail)renderComboDetail(false);
}
function renderComboDetail(initial){
 var state=comboDetail,combo=state.list[state.index];
 var items=comboItems(combo,comboCatalog()),summary=comboSummary(items);
 var primary=items[0];
 var box=wrap('<div class="gc-combo-detail"><header><h2 id="comboDetailTitle" tabindex="-1">'+esc(combo.name)+'</h2>'+
  '<nav class="gc-combo-detail-nav" aria-label="Navegar entre combos">'+
  '<button type="button" class="btn outline" data-combo-move="-1"'+(state.index===0?' disabled':'')+'>← Anterior</button>'+
  '<span>Combo '+(state.index+1)+' de '+state.list.length+'</span>'+
  '<button type="button" class="btn outline" data-combo-move="1"'+(state.index+1===state.list.length?' disabled':'')+'>Siguiente →</button></nav></header>'+
  '<div class="gc-combo-detail-layout"><div><figure><div class="gc-combo-photo gc-combo-photo-large"></div><figcaption></figcaption></figure></div>'+
  '<div class="gc-combo-detail-summary"><h3>Qué incluye</h3><ul>'+items.map(function(item,i){
   return '<li><button class="gc-combo-item" data-photo-index="'+i+'" type="button"><span class="gc-combo-photo" aria-hidden="true">'+
    comboThumbnail(item)+'</span><span>'+item.qty+' × '+esc(item.label)+comboLinePrice(item,summary)+'</span></button></li>';
  }).join('')+'</ul>'+comboNote(combo)+comboTotal(summary)+comboAddButton(summary)+
  (combo.individualAction?'<button class="btn outline gc-combo-single" type="button"'+
   (comboPrices!=='ready'||unavailableComboItem(primary)?' disabled':'')+'>'+esc(combo.individualAction)+'</button>':'')+'</div></div></div>');
 var photo=box.querySelector('.gc-combo-photo-large'),caption=box.querySelector('figcaption');
 function selectPhoto(index){
  state.photo=index;
  var item=items[index];
  photo.innerHTML=item.p?.photo?photoMarkup(item.p).replace('loading="lazy"','loading="eager"'):'<span>Sin foto</span>';
  caption.textContent=item.label;
  comboImageFallback(photo);
  box.querySelectorAll('[data-photo-index]').forEach(function(button){
   button.setAttribute('aria-pressed',String(+button.dataset.photoIndex===index));
  });
 }
 selectPhoto(state.photo);
 comboImageFallback(box);
 box.querySelectorAll('[data-photo-index]').forEach(function(button){
  button.onclick=function(){selectPhoto(+button.dataset.photoIndex);photo.scrollIntoView({block:'nearest'});};
 });
 box.querySelectorAll('[data-combo-move]').forEach(function(button){
  button.onclick=function(){state.index+=+button.dataset.comboMove;state.photo=0;renderComboDetail(true);};
 });
 box.querySelector('.gc-combo-add').onclick=function(){addCombo(combo);};
 var single=box.querySelector('.gc-combo-single');
 if(single)single.onclick=function(){add(primary.p);};
 open(box,'combo');
 if(initial){
  $('dialogBody').parentElement.scrollTop=0;
  box.querySelector('h2').focus({preventScroll:true});
 }
}
[comboGroup,comboSize,comboOrder].forEach(function(control){control.onchange=function(){comboPage=0;renderCombos();};});
function moveComboPage(step){
 comboPage+=step;
 renderCombos();
 $('combos').scrollIntoView({block:'start'});
}
$('comboPrevious').onclick=function(){moveComboPage(-1);};
$('comboNext').onclick=function(){moveComboPage(1);};
$('comboPreviousBottom').onclick=function(){moveComboPage(-1);};
$('comboNextBottom').onclick=function(){moveComboPage(1);};
function logoUrl(){return cleanUrl(store.logo)||window.GC_BRAND_LOGO||'';}
function applyLogo(){
 var url=logoUrl(),target=$('brandLogo');
 if(url)target.src=url;
}
async function storeShareUrl(type,key){
 sharePages=sharePages||fetch('data/enlaces.json'+catalogRevision).then(function(response){
  if(!response.ok)throw new Error('Enlaces no disponibles');
  return response.json();
 }).catch(function(){sharePages=null;return {};});
 var pages=(await sharePages)[type==='producto'?'products':'categories']||{};
 var path=Object.hasOwn(pages,key)?pages[key]:'';
 var url=path?new URL(path,location.href):new URL('./',location.href);
 if(!path){
  url.searchParams.set(type,key);
  if(type==='categoria')url.hash='catalogo';
 }
 return url.href;
}
async function shareStoreLink(type,key,title){
 var url=new URL(await storeShareUrl(type,key));
 if(navigator.share){
  try{await navigator.share({title:title+' | Gamer Comayagua',url:url.href});return;}
  catch(error){if(error.name==='AbortError')return;}
 }
 try{await navigator.clipboard.writeText(url.href);toast('Enlace copiado');}
 catch(error){window.prompt('Copiá este enlace para compartirlo',url.href);}
}
function watermarkMarkup(surface){
 var wm=store.watermark;
 if(!wm||wm[surface]===false||!window.GC_MARKS)return '';
 return window.GC_MARKS.markup(surface==='photos'?{...wm,opacity:Math.min(wm.opacity??15,9)}:wm,logoUrl());
}
function handlePhotoError(img,p){
 if(!img)return;
 var fallback=p.photoFallback||window.GC_EXPORT?.exportPhotoUrl(p.photo);
 img.onerror=function(){
  if(fallback&&img.src!==fallback){img.src=fallback;return;}
  var photo=img.parentElement;
  photo.querySelector('.gc-watermark')?.remove();
  var placeholder=Object.assign(document.createElement('span'),{className:'noimg',textContent:'Foto no disponible'});
  img.replaceWith(placeholder);
 };
}
function photoMarkup(p){return p.photo?'<img class="gc-product-image" loading="lazy" decoding="async" alt="'+esc(p.name)+'" src="'+esc(p.photo)+'">'+watermarkMarkup('photos'):'<span class="noimg">📦<br>Imagen no disponible</span>';}
function promoBadge(p){
 if(!p.promotion||p.soldOut||p.price===null)return '';
 var discount=p.discount||(p.regularPrice>p.price?Math.round(100*(p.regularPrice-p.price)/p.regularPrice):0);
 var label=!p.vendorOffer&&discount>0?'−'+discount.toLocaleString('es-HN',{maximumFractionDigits:2})+'%':'OFERTA';
 return '<span class="gc-promo-badge'+(store.promoColor==='yellow'?' gc-promo-yellow':'')+'">'+label+'</span>';
}
function productPrice(p){
 if(p.vendorOffer){
  return '<span class="gc-old-price">NORMAL: '+money(p.regularPrice)+'</span><br><small>OFERTA:</small> '+money(p.price);
 }
 return (p.regularPrice>p.price?'<del class="gc-old-price">'+money(p.regularPrice)+'</del> ':'')+money(p.price);}
var categoryIndex=new WeakMap(),storeCategoryKeys=new Set();
function categoryName(p){
 if(categoryIndex.has(p))return categoryIndex.get(p);
 var category=norm(p.category),sub=norm(p.subcategory),name=norm(p.name);
 var groups=[
  ['Navideño', /navidad|naviden|nacimiento naviden/.test(sub+' '+name)||category==='producto de temporada'&&/arbol.*luces|lluvia estilo arbol/.test(name)],
  ['Escolar', sub==='escolar'],
  ['Verano', sub==='verano'],
  ['Cargadores', /cargador/.test(category+' '+sub)],
  ['Cables y adaptadores', /(^| )(cables?|adaptador|otg)( |$)/.test(category+' '+sub)&&category!=='camaras y seguridad'],
  ['Cobertores', sub==='cobertores'],
  ['Protectores de pantalla', /^(vidrios|hidrogel)$/.test(sub)],
  ['Audífonos y audio', /audifonos|microfonos/.test(sub)||category==='audio'],
  ['Parlantes y bocinas', category==='parlantes'],
  ['Gaming', /gamer|gaming|dedales|kit personalizado/.test(category)||/^(controles|video juego)$/.test(sub)],
  ['Computación', /^(teclado|mouse|mousepad|coolers|memorias microsd)$/.test(category)||/accesorios para computadora|memorias|calculadoras/.test(sub)],
  ['Accesorios para celulares', /accesorios para celulares/.test(category)||/^(soporte|celular)$/.test(category)],
  ['Cámaras y seguridad', category==='camaras y seguridad'],
  ['Cuidado personal', /^(cuidado personal|belleza)$/.test(category)],
  ['Electrodomésticos', /^(electrodomesticos|lavadora)$/.test(category)],
  ['Iluminación', category==='iluminacion'],
  ['Relojes', /^reloj(es)?$/.test(category)],
  ['Automotriz', category==='automotriz'||sub==='accesorios para carro'],
  ['Cocina y comedor', /^(cocina|termos)$/.test(category)||category==='hogar'&&/cocina|ollas|sartenes|vajillas|plato|taza|vaso|bowl|termos|viandas|calderos/.test(sub)],
  ['Mascotas', sub==='mascotas'],
  ['Hogar', category==='hogar'],
  ['Juguetes y entretenimiento', category==='entretenimiento'],
  ['Temporada', category==='producto de temporada']
 ];
 var label=groups.find(function(group){return group[1];})?.[0]||'Tecnología y otros';
 categoryIndex.set(p,label);
 return label;
}
function categoryKey(value){
 return norm(value).replace(/\bnavid(?:ad|en[oa]s?)\b/g,'navideno');
}
function categoryMatches(p,label){
 var key=categoryKey(label);
 return key===categoryKey(categoryName(p))||(!storeCategoryKeys.has(key)&&key===categoryKey(p.category));
}
function subcategoryName(p){
 var category=categoryName(p),name=norm(p.name),sub=norm(p.subcategory);
 if(category==='Navideño'){
  if(/\bestrellas?\b/.test(name))return 'Estrellas';
  if(/^(?:arbol(?:es)?\b|lluvia estilo arbol)/.test(name))return 'Árboles';
  if(/\b(?:luces?|focos?|leds?|lluvia|cascada|bombillos?|lineal)\b/.test(name))return 'Luces navideñas';
  if(/adorno|esferas?|bolas?|flores?|guirnaldas?|moños/.test(name))return 'Adornos';
  if(/regalo/.test(name))return 'Bolsas de regalo';
  return 'Otros navideños';
 }
 if(category==='Audífonos y audio'){
  if(/microfonos?/.test(sub)||/^microfono/.test(name))return 'Micrófonos';
  if(/bluetooth|inalambric|\btws\b/.test(name+' '+sub))return 'Inalámbricos';
  if(/lightning|lighning/.test(name))return 'Lightning';
  if(/usb c|tipo c|type c/.test(name))return 'Tipo C';
  if(/audifon|auricular|headset|con cable/.test(name+' '+sub))return 'Con cable';
  return 'Otros de audio';
 }
 return p.subcategory&&norm(p.subcategory)!==norm(category)?p.subcategory:p.category&&norm(p.category)!==norm(category)?p.category:'Otros';
}
function searchSubcategory(words){
 var phrase=words.join(' ');
 if(words.includes('navideno')&&/\b(?:luces?|focos?|leds?|lluvia|cascada)\b/.test(phrase))return ['Navideño','Luces navideñas',/^(?:navideno|luces?|focos?|leds?|lluvia|cascada)$/];
 if(!/\b(?:audifonos?|auriculares?)\b/.test(phrase))return null;
 var target=/lightning|lighning/.test(phrase)?'Lightning':/\b(?:usb|tipo|type) c\b/.test(phrase)?'Tipo C':/inalambric|bluetooth/.test(phrase)?'Inalámbricos':/\b(?:con )?cable\b/.test(phrase)?'Con cable':'';
 return target?['Audífonos y audio',target,/^(?:audifonos?|auriculares?|lightning|lighning|usb|tipo|type|c|inalambricos?|inalambricas?|bluetooth|con|cable)$/]:null;
}
function syncSubcategories(category){
 var select=$('subcategory'),selected=select.value;
 var labels=category?[...new Set(all.filter(function(p){return categoryMatches(p,category);}).map(subcategoryName))].sort(function(a,b){return a.localeCompare(b,'es');}):[];
 select.replaceChildren(new Option('Todas las subcategorías',''),...labels.map(function(label){return new Option(label,label);}));
 select.value=labels.includes(selected)?selected:'';
 $('subcategoryField').hidden=!labels.length;
 return select.value;
}
var searchIndex=new WeakMap();
function searchKey(value){return compact(value).replace(/(s[0-9]{2})ultra/g,'$1u');}
function searchWords(value){
 return categoryKey(value).replace(/^categoria\s+/, '').replace(/\bs\s*(\d{2})\s*(?:ultra|u)\b/g,'s$1u')
  .replace(/(\d)\s+(?=w\b|mah\b|gb\b)/g,'$1').split(' ').filter(Boolean);
}
function searchScore(p,words,key){
 var entry=searchIndex.get(p);
 if(!entry){
  var name=searchKey(p.name),codes=[p.sku,p.code,p.ref].map(searchKey);
  var primary=searchKey([p.name,p.sku,p.code,p.ref].join(' '));
  entry={name:name,codes:codes,primary:primary,full:primary+searchKey(categoryKey([categoryName(p),subcategoryName(p),p.category,p.subcategory,p.description].join(' ')))};
  searchIndex.set(p,entry);
 }
 if(entry.name===key||entry.codes.includes(key))return 4;
 if(entry.name.includes(key))return 3;
 if(words.every(function(word){return entry.primary.includes(word);}))return 2;
 return words.every(function(word){return entry.full.includes(word);})?1:0;
}
var searchTimer,onlyAvailable=incomingLink.get('disponibles')==='1';
function applySearch(){
 clearTimeout(searchTimer);
 var url=new URL(location.href),query=$('search').value.trim();
 if(query)url.searchParams.set('q',query);
 else url.searchParams.delete('q');
 if(url.href!==location.href)history.replaceState(history.state,'',url.href);
 filter();
}
function selectCategory(){var select=$('category'),value=select.value,choices=[...new Set(all.map(categoryName).filter(Boolean))].sort(function(a,b){return a.localeCompare(b,'es');});storeCategoryKeys=new Set(choices.map(categoryKey));select.replaceChildren(new Option('Todas las categorías',''));choices.forEach(function(x){select.add(new Option(x,x));});if(value&&!choices.includes(value)&&all.some(function(p){return categoryMatches(p,value);}))select.add(new Option(value,value));select.value=Array.from(select.options).some(function(option){return option.value===value;})?value:'';}
function filter(reset){
var q=$('search').value.trim(),words=searchWords(q),key=words.join(''),cat=$('category').value,sort=$('sort').value,scores=new Map();
var sub=syncSubcategories(cat),intent=searchSubcategory(words);
if(intent){words=words.filter(function(word){return !intent[2].test(word);});key=words.join('');}
listed=all.filter(function(p){
 if((onlyNew&&!recentProductIds.has(p.id))||(onlyOwn&&!p.own)||(onlyPromos&&(!p.promotion||p.soldOut))||(onlyAvailable&&(p.soldOut||p.stock===null))||(cat&&!categoryMatches(p,cat)))return false;
 if((sub&&subcategoryName(p)!==sub)||(intent&&(categoryName(p)!==intent[0]||subcategoryName(p)!==intent[1])))return false;
 if(!key)return true;
 var score=searchScore(p,words,key);
 scores.set(p,score);
 return score>0;
});
if(sort==='default')listed.sort(function(a,b){
 var relevance=key?(scores.get(b)||0)-(scores.get(a)||0):0;
 return relevance||(recentProductOrder.get(a.id)??Infinity)-(recentProductOrder.get(b.id)??Infinity)||0;
});
if(sort==='name')listed.sort(function(a,b){return a.name.localeCompare(b.name,'es');});
if(sort==='priceup')listed.sort(function(a,b){return(a.price===null?Infinity:a.price)-(b.price===null?Infinity:b.price);});
if(sort==='pricedown')listed.sort(function(a,b){return(b.price===null?-1:b.price)-(a.price===null?-1:a.price);});
listed.sort(function(a,b){return Number(a.soldOut)-Number(b.soldOut);});
$('categoryLabel').textContent=cat||'Todas las categorías';
var filters=[
 [cat,function(){$('category').value='';$('subcategory').value='';}],
 [sub,function(){$('subcategory').value='';}],
 [sort==='default'?'':$('sort').selectedOptions[0]?.textContent,function(){$('sort').value='default';}],
 [onlyOwn?'Productos propios':'',function(){onlyOwn=false;$('ownOnly').setAttribute('aria-pressed','false');}],
 [onlyAvailable?'En stock confirmado':'',function(){onlyAvailable=false;$('inStockOnly').checked=false;}]
].filter(function(entry){return entry[0];});
$('clearSearch').hidden=!$('search').value;
$('activeFilters').hidden=!filters.length;
$('activeFilterSummary').replaceChildren(...filters.map(function([label,remove]){
 var chip=document.createElement('button');
 chip.type='button';chip.className='gc-filter-chip';
 chip.textContent=label+' ×';chip.setAttribute('aria-label','Quitar filtro: '+label);
 chip.onclick=function(){
  remove();filter();
  ($('activeFilterSummary').firstElementChild||document.querySelector('.gc-search-filters summary')).focus({preventScroll:true});
 };
 return chip;
}));
if(reset!==false)offset=24;render();}
function updateCatalogControls(){
 $('gcSelectCatalog').setAttribute('aria-pressed',String(selectingCatalog));
 $('gcCreateCatalog').disabled=selectedCatalog.size===0;
 $('gcCreateCatalog').textContent=selectedCatalog.size?'Crear catálogo ('+selectedCatalog.size+')':'Crear catálogo';
 $('gcCategoryCatalog').disabled=!all.length;
 $('gcShareCategory').hidden=!$('category').value;
}
function render(){
 var root=$('products');root.replaceChildren();
 var shown=Math.min(offset,listed.length);
 if(catalogReady||all.length)$('resultCount').textContent=(shown<listed.length?'Mostrando '+shown+' de ':'')+listed.length.toLocaleString('es-HN')+(listed.length===1?' producto':' productos');
 if(!listed.length&&catalogReady)root.innerHTML='<div class="empty" style="grid-column:1/-1"><h3>'+(onlyNew?'No hay novedades para estos filtros':onlyPromos?'No hay promociones para estos filtros':'No hay coincidencias')+'</h3><p>Probá otra búsqueda o cambiá los filtros.</p><button type="button" class="btn outline">Restablecer búsqueda y filtros</button></div>';
 if(!listed.length&&catalogReady)root.querySelector('button').onclick=function(){resetFilters();$('search').value='';applySearch();$('search').focus({preventScroll:true});};
 var fragment=document.createDocumentFragment();
 listed.slice(0,offset).forEach(function(p,index){
 var card=document.createElement('article');card.className='product'+(p.soldOut?' gc-soldout':'');
 card.innerHTML='<div class="photo gc-open-product" tabindex="0" role="button" aria-label="Ver '+esc(p.name)+'">'+(p.soldOut?'<span class="gc-sold-badge">AGOTADO</span>':p.freeShipping?'<span class="gc-free-badge">ENVÍO GRATIS</span>':'<span class="tag">'+esc(categoryName(p))+'</span>')+photoMarkup(p)+promoBadge(p)+'</div><div class="details"><p class="category">'+esc(subcategoryName(p))+'</p>'+'<button class="name gc-product-title gc-open-product" type="button">'+esc(p.name)+'</button><button class="price gc-product-price gc-open-product" type="button">'+(p.soldOut?'<span class="gc-out">AGOTADO</span>':productPrice(p))+'</button><p class="gc-stock-line '+(p.soldOut?'is-out':p.stock!==null?'is-in':'')+'">'+esc(stockText(p))+'</p></div>';
 var availability=card.querySelector('.gc-stock-line');
 var purchaseRow=document.createElement('div');
 purchaseRow.className='gc-card-purchase';
 availability.replaceWith(purchaseRow);
 purchaseRow.appendChild(availability);
 if(!p.soldOut&&p.price!==null&&!selectingCatalog){
  var quickAdd=document.createElement('button');
  quickAdd.type='button';
  quickAdd.className='gc-quick-add';
  quickAdd.dataset.product=p.id;
  quickAdd.title='Añadir '+p.name+' al carrito';
  quickAdd.innerHTML='<span aria-hidden="true">🛒</span><span aria-hidden="true" class="gc-quick-quantity" hidden></span>';
  quickAdd.onclick=function(){add(p);};
  updateQuickAdd(quickAdd);
  purchaseRow.appendChild(quickAdd);
 }
 if(selectingCatalog){
  var choice=document.createElement('label');choice.className='gc-catalog-choice';
  var check=document.createElement('input');check.type='checkbox';check.checked=selectedCatalog.has(p.id);
  check.setAttribute('aria-label','Seleccionar '+p.name+' para el catálogo');
  check.onchange=function(){if(check.checked)selectedCatalog.add(p.id);else selectedCatalog.delete(p.id);updateCatalogControls();};
  choice.append(check,document.createTextNode('Seleccionar'));card.prepend(choice);
 }
 var img=card.querySelector('.gc-product-image');
 if(img){
  if(index<2){img.loading='eager';if(index===0)img.fetchPriority='high';}
  handlePhotoError(img,p);
 }
 card.querySelectorAll('.gc-open-product').forEach(function(item){item.onclick=function(){detail(p);};item.onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();detail(p);}};});
 fragment.appendChild(card);
 });root.appendChild(fragment);$('more').style.display=offset<listed.length?'block':'none';updateCatalogControls();
}
var dialogTrigger=null;
function open(node,kind){
 var dialog=$('dialog'),body=$('dialogBody');
 var alreadyOpen=dialog.classList.contains('open');
 if(!alreadyOpen)dialogTrigger=document.activeElement;
 body.replaceChildren(node);
 if(kind==='product')body.scrollTop=0;
 dialog.dataset.view=kind;
 if(kind==='combo')dialog.setAttribute('aria-labelledby','comboDetailTitle');
 else dialog.removeAttribute('aria-labelledby');
 dialog.classList.add('open');document.body.style.overflow='hidden';currentDialog=kind;
 if(!alreadyOpen||!dialog.contains(document.activeElement)){
  var initialFocus=kind==='product'?body.querySelector('.gc-detail-compact'):$('closeDialog');
  initialFocus.focus({preventScroll:true});
 }
}
function close(){
 var restore=currentDialog==='combo'?$('comboGrid').querySelector('[data-combo-position="'+comboDetailTrigger+'"]'):null;
 $('dialog').classList.remove('open');document.body.style.overflow='';currentDialog='';comboDetail=null;comboDetailTrigger=null;
 (restore||dialogTrigger)?.focus({preventScroll:true});
 dialogTrigger=null;
}
function wrap(html){var el=document.createElement('div');el.innerHTML=html;return el;}
function localDestination(){
 return (window.GC_LOCAL_DELIVERIES||[]).find(function(x){return x.id===localZone;})||null;
}
function calc(items,mode,discountCents=0){
 var cents=function(value){return Math.round(value*100);};
 var grossSubtotal=items.reduce(function(sum,i){return sum+cents(i.p.price||0)*i.qty;},0);
 var subtotal=grossSubtotal-discountCents;
 var eligible=items.length>0&&items.every(function(i){return i.p.freeShipping;});
 var zone=mode==='local'?localDestination():null;
 var shipping=mode==='pickup'?0:mode==='local'?(zone?(eligible?0:zone.price):null):(eligible?0:CONFIG.shipping);
 var base=shipping===null?null:subtotal+cents(shipping);
 var codReason=store.cod===false?'Suspendido por la tienda':store.cod===null?'Por confirmar con la tienda':items.some(function(i){return i.p.cod===false;})?'Un producto del pedido no admite este pago':subtotal<cents(CONFIG.codMin)?'Compra mínima L 350 en productos':'';
 var fee=function(rate){return base===null?null:Math.round(base*Math.round(rate*100)/100);};
 var tigoScaled=base===null?null:base*(100+Math.round(CONFIG.tigo*100));
 var tigoTotal=tigoScaled===null?null:Math.ceil(tigoScaled/10000)+Number(tigoScaled%10000!==0);
 var cod=fee(CONFIG.cod);
 return {subtotal:subtotal/100,grossSubtotal:grossSubtotal/100,discount:discountCents/100,shipping:shipping,base:base===null?null:base/100,
  prices:{transfer:base===null?null:base/100,tigo:tigoTotal,cod:base===null||codReason?null:(base+cod)/100},
  tigoFee:tigoTotal===null?null:(tigoTotal*100-base)/100,
  codFee:cod===null||codReason?null:cod/100,codAllowed:!codReason,codReason:codReason,free:eligible,zone:zone};
}
function paymentAmount(amount,method){
 if(amount===null)return 'Por confirmar';
 return method==='tigo'?'L '+amount.toLocaleString('es-HN',{maximumFractionDigits:0}):money(amount);
}
var tigoFeeLabel='Comisión de Tigo Money';
function tigoFeeAmount(q){return q.tigoFee===null?'Por confirmar':money(q.tigoFee);}
function tigoFeeLine(q){
 return '<div class="gc-tigo-fee"><span>'+tigoFeeLabel+'</span><strong>'+tigoFeeAmount(q)+'</strong></div>';
}
function paymentRows(q){var quoteAmount=function(amount){return amount===null?'Por confirmar':money(amount);};return '<div class="gc-paygrid"><div class="gc-payrow"><div><strong>Transferencia</strong><small>Sin comisión</small></div><b>'+quoteAmount(q.prices.transfer)+'</b></div><div class="gc-payrow gc-payrow-tigo"><strong>Tigo Money</strong><b>'+paymentAmount(q.prices.tigo,'tigo')+'</b>'+tigoFeeLine(q)+'</div><div class="gc-payrow '+(!q.codAllowed?'gc-pay-disabled':'')+'"><div><strong>Pagar al recibir</strong><small>'+(q.codAllowed?'Comisión del 15%: '+quoteAmount(q.codFee):esc(q.codReason))+'</small></div><b>'+(q.codAllowed?quoteAmount(q.prices.cod):'NO DISPONIBLE')+'</b></div></div>';}
function displayProductCode(product){
 return String(productCodes[product.id]||(product.own?(product.code||product.ref):'')||'').trim().toUpperCase();
}
function detail(p){
 var displayCode=displayProductCode(p);
 var q=calc([{p:p,qty:1}],'national');
 var image=photoMarkup(p).replace('loading="lazy"','loading="eager"');
 var description=p.description&&norm(p.description)!==norm(p.name)?'<p>'+esc(p.description)+'</p>':'';
 var reference='<dl class="gc-detail-identifiers"><div><dt>Referencia</dt><dd>'+esc(p.ref)+'</dd></div>'+
  (p.code&&p.code!==p.ref?'<div><dt>Código</dt><dd>'+esc(p.code)+'</dd></div>':'')+'</dl>';
 var box=wrap('<div class="gc-detail-compact" tabindex="0" role="region" aria-labelledby="gcProductDetailTitle"><div class="gc-detail-image">'+image+'</div><div class="gc-detail-head"><h2 id="gcProductDetailTitle">'+esc(p.name)+'</h2><div class="gc-detail-meta"><div class="gc-detail-amount"><div class="gc-detail-price">'+(p.soldOut?'AGOTADO':productPrice(p))+'</div>'+(displayCode?'<code class="gc-detail-code">'+esc(displayCode)+'</code>':'')+(p.vendorOffer?'':promoBadge(p))+'</div><div class="gc-detail-info">'+(p.freeShipping?'<div class="gc-detail-free">Envío gratis</div>':'')+'<p class="gc-stock-line '+(p.soldOut?'is-out':p.stock!==null?'is-in':'')+'">'+esc(stockText(p))+'</p></div></div></div><section class="gc-detail-more gc-product-payments"><h3>Pago</h3><p class="gc-payment-caption">Totales con envío nacional</p>'+paymentRows(q)+'</section><div class="gc-detail-actions gc-product-toolbar"><button type="button" class="btn red gc-add" '+(p.soldOut||p.price===null?'disabled':'')+'>Añadir al carrito</button><a class="btn outline gc-whatsapp" target="_blank" rel="noopener">WhatsApp</a></div><footer class="gc-detail-footer">'+reference+description+'</footer></div><div class="gc-detail-menu" role="group" aria-label="Compartir o guardar producto"><button type="button" class="gc-share-ficha">Ficha <small>PNG o PDF</small></button></div>');

 handlePhotoError(box.querySelector('.gc-product-image'),p);
 if(p.soldOut)box.classList.add('gc-soldout-detail');
 box.querySelector('.gc-add').onclick=function(){add(p);};
 var whatsapp=box.querySelector('.gc-whatsapp');
 var direct=new URL('./',location.href);
 direct.searchParams.set('producto',p.id);
 function whatsappUrl(link){
  var message=['Hola, Gamer Comayagua. Quisiera cotizar este producto:','','*'+p.name+'*','Precio: '+money(p.price),'Ref. '+p.ref,'',link].join('\n');
  return 'https://wa.me/'+PHONE+'?text='+encodeURIComponent(message);
 }
 whatsapp.href=whatsappUrl(direct.href);
 storeShareUrl('producto',p.id).then(function(link){whatsapp.href=whatsappUrl(link);}).catch(function(){});

 box.querySelector('.gc-share-ficha').onclick=function(){openCatalog('product',p);};
 var share=wrap('<button type="button" class="gc-share-link">Compartir <small>Enlace</small></button>').firstElementChild;
 share.onclick=function(){shareStoreLink('producto',p.id,p.name);};
 box.querySelector('.gc-detail-menu').appendChild(share);
 [
  ['', 'Imagen', 'Vertical'],
  ['marketplace','Publicar','Cuadrada'],
  ['foto','Solo foto','Con marca']
 ].forEach(function(format){
  var download=wrap('<button type="button">'+format[1]+' <small>'+format[2]+'</small></button>').firstElementChild;
  download.onclick=async function(){
   download.disabled=true;
   try{
    if(!catalogReady){toast('Esperá a que se cargue el catálogo.');return;}
    const product=all.find(function(item){return item.id===p.id;})||p;
    await window.GC_EXPORT.downloadProduct(product,{format:format[0],logo:logoUrl(),watermark:store.watermark,phone:PHONE,money:money,stockText:stockText,productCode:displayProductCode(product)});
   }catch(error){toast(error.message||'No se pudo guardar la imagen');}
   finally{download.disabled=false;}
  };
  box.querySelector('.gc-detail-menu').appendChild(download);
 });
 box.classList.add('gc-fixed-product');
 open(box,'product');
}
function cartItems(){return Object.keys(cart).map(function(id){var p=all.find(function(x){return x.id===id;}),qty=p?Math.min(cart[id],maxQty(p)):0;return p&&!p.soldOut&&p.price!==null?{p:p,qty:qty}:null;}).filter(Boolean);}
function deliveryLabel(q){
 if(shippingMode==='pickup')return 'Retiro en tienda';
 if(shippingMode==='local')return (q.zone?'Entrega local: '+q.zone.name:'Entrega local: destino pendiente')+(q.free&&q.shipping===0?' (envío gratis)':'');
 return q.free?'Envío nacional gratis':'Envío nacional';
}
var paymentNames={transfer:'Transferencia / depósito',tigo:'Tigo Money',cod:'Pagar al recibir'};
function buildMessage(items,q,customer){
 var total=q.prices[payMode];
 var lines=['*GAMER COMAYAGUA*','Solicitud de cotización','','*PRODUCTOS*',''];
 items.forEach(function(item,index){
  lines.push(String(index+1)+'. '+item.p.name);
  lines.push('   '+item.qty+' × '+money(item.p.price)+' = '+money(item.p.price*item.qty),'');
 });
 lines.push('*ENTREGA*',deliveryLabel(q));
 var fields=[['nombre','Cliente'],['telefono','Teléfono'],['departamento','Departamento'],['municipio','Municipio'],['direccion','Referencia']];
 fields.forEach(function(field){
  var value=String(customer[field[0]]||'').trim();
  if(value)lines.push(field[1]+': '+value);
 });

 lines.push('','*PAGO · '+paymentNames[payMode]+'*',
  'Productos: '+money(q.subtotal),
  'Envío: '+(q.shipping===null?'Por confirmar':money(q.shipping)));
 if(payMode==='tigo')lines.push(tigoFeeLabel+': '+tigoFeeAmount(q));
 if(payMode==='cod'&&total!==null){
  lines.push('Comisión pago al recibir (15%): '+money(q.codFee));
 }
 lines.push('',total===null?'*TOTAL POR CONFIRMAR*':'*TOTAL: '+paymentAmount(total,payMode)+'*');
 if(payMode==='cod'&&total!==null){
  lines.push('Anticipo: '+money(q.shipping+q.codFee),'Saldo al recibir: '+money(q.subtotal));
 }
 if(shippingMode==='local'){
  lines.push('','Tarifa base desde Col. Piedras Bonitas. Los servicios adicionales se cotizan por separado.');
 }
 lines.push('','Gracias por su atención.');
 return lines.join('\n');
}
function customerData(draft){
 var fields={nombre:'customerName',telefono:'customerPhone',departamento:'customerDepartment',municipio:'customerMunicipality',direccion:'customerAddress'};
 var data=Object.fromEntries(Object.entries(fields).map(function(pair){return [pair[0],$(pair[1])?.value.trim()||''];}));
 if(draft===true||shippingMode==='national')return data;
 var zone=shippingMode==='local'?localDestination():null;
 data.departamento=zone?.department||'';
 data.municipio=zone?.municipality||'';
 if(shippingMode==='pickup')data.direccion='';
 return data;
}
function quoteReference(now){
 var formatter=new Intl.DateTimeFormat('es-HN',{timeZone:'America/Tegucigalpa',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 var parts=Object.fromEntries(formatter.formatToParts(now).map(function(p){return [p.type,p.value];}));
 var serial=Array.from(crypto.getRandomValues(new Uint8Array(3)),function(n){return n.toString(16).padStart(2,'0');}).join('').toUpperCase();
 return 'GC-'+parts.year+parts.month+parts.day+'-'+parts.hour+parts.minute+parts.second+'-'+serial;
}
function comparativeQuote(q){
 var options=[
  ['Transferencia',q.prices.transfer,'Sin comisión'],
  ['Tigo Money',q.prices.tigo],
  ['Pagar al recibir',q.prices.cod,q.codAllowed?'Comisión del 15%: '+(q.codFee===null?'Por confirmar':money(q.codFee)):esc(q.codReason)]
 ];
 return '<section class="quote-compare"><h2>Comparativo de las 3 formas de pago</h2><div class="quote-methods">'+options.map(function(option,index){
  var allowed=index!==2||q.codAllowed;
  var amount=allowed?paymentAmount(option[1],index===1?'tigo':''):'No disponible';
  return '<div class="box"><strong>'+option[0]+'</strong><b>'+amount+'</b>'+(index===1?tigoFeeLine(q):'<small>'+option[2]+'</small>')+
    (index===2&&allowed&&q.prices.cod!==null?'<small>Anticipo: '+money(q.shipping+q.codFee)+' · Saldo al recibir: '+money(q.subtotal)+'</small>':'')+'</div>';
 }).join('')+'</div></section>';
}
function printQuote(items,q,comparative){
 var labels={transfer:'Transferencia',tigo:'Tigo Money',cod:'Pagar al recibir'},
 customer=customerData(),now=new Date(),reference=quoteReference(now),
 date=new Intl.DateTimeFormat('es-HN',{timeZone:'America/Tegucigalpa',dateStyle:'long',timeStyle:'short'}).format(now),
 rows=items.map(function(i){
  return '<tr><td>'+esc(i.p.name)+'</td><td>'+i.qty+'</td><td>'+money(i.p.price)+'</td><td class="last">'+money(i.p.price*i.qty)+'</td></tr>';
 }).join('');
 var quoteLogo=logoUrl()?'<img class="quote-logo" alt="" src="'+esc(new URL(logoUrl(),location.href).href)+'">':'';
 var marks=watermarkMarkup('quotes');
 var win=window.open('','_blank');
 if(!win){toast('Permití ventanas emergentes para guardar la cotización');return;}
 var pay=labels[payMode],fee=payMode==='cod'?q.codFee:0;
 var subtotal=money(q.grossSubtotal),total=q.prices[payMode]===null?'Por confirmar':paymentAmount(q.prices[payMode],payMode);
 var shipping=q.shipping===null?'Por confirmar':q.shipping===0?'GRATIS':money(q.shipping);
 var customerInfo=[customer.nombre,customer.telefono,customer.departamento,customer.municipio,customer.direccion].filter(Boolean).map(esc).join(' · ');
 var comparison=comparative?comparativeQuote(q):'';
 var full='<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+reference+' | Gamer Comayagua</title>'+
 '<style>'+(window.GC_MARKS?window.GC_MARKS.styles:'')+'*.gc-tigo-fee{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:2px 8px;font-variant-numeric:tabular-nums}.gc-tigo-fee strong{white-space:nowrap}.quote-methods .gc-tigo-fee{font-size:.75rem;color:#344764;margin-top:6px}*{box-sizing:border-box}.quote-logo{width:48px;height:48px;object-fit:contain;vertical-align:middle;margin-right:10px}.content{position:relative}.content> :not(.gc-watermark){position:relative;z-index:2}body{background:#eff3f8;color:#182847;font-family:Arial,Helvetica,sans-serif;margin:0;padding:24px;font-size:12px}.wrap{max-width:810px;margin:auto;background:white;border-radius:16px;overflow:hidden;box-shadow:0 12px 40px #15253e1a}.head{background:#fff;color:#182847;border-bottom:4px solid #b8273c;padding:22px 28px;display:flex;justify-content:space-between;align-items:center;gap:18px}.brand{font-size:23px;font-weight:900;letter-spacing:.01em}.label{font-size:10px;text-transform:uppercase;letter-spacing:.12em;color:#afc4e3;margin-bottom:6px}.headerinfo{text-align:right;font-size:11px;line-height:1.7;color:#516482}.content{padding:30px 34px}.intro{display:flex;justify-content:space-between;gap:15px;margin-bottom:24px}.intro h1{font-size:22px;margin:2px 0 5px}.muted{color:#6e7e98}.badge{border:1px solid #cce5d8;color:#116b45;background:#f0f9f4;border-radius:8px;padding:8px 10px;font-size:10px;font-weight:bold;align-self:flex-start}.table{width:100%;border-collapse:collapse;margin:14px 0 24px}.table thead{background:#edf2f8}.table th{text-align:left;font-size:10px;color:#516482;text-transform:uppercase;letter-spacing:.05em;padding:11px 9px}.table td{padding:12px 9px;border-bottom:1px solid #e8edf4;line-height:1.4}.table th:last-child,.table td.last{text-align:right}.n{color:#a4afbf;font-weight:bold;font-size:10px;margin-right:7px}.sumgrid{display:grid;grid-template-columns:1fr .95fr;gap:22px}.box{border:1px solid #e1e8f0;border-radius:11px;padding:16px}.boxtitle{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#7384a0;font-weight:bold;margin:0 0 12px}.line{display:flex;justify-content:space-between;gap:10px;padding:5px 0}.line strong{text-align:right}.grand{background:#fae9ec;color:#901c2d;padding:15px 16px;border-radius:9px;display:flex;justify-content:space-between;align-items:center;font-size:14px;margin-top:12px}.grand strong{font-size:21px}.data{font-size:11px;line-height:1.65;color:#536782;overflow-wrap:anywhere}.foot{margin-top:22px;padding-top:13px;border-top:1px solid #e5ebf3;color:#7e8ba0;font-size:10px;line-height:1.5}.quote-ref{display:block;font-size:15px;font-weight:bold;color:#182847}.quote-kind{display:block;font-weight:bold;color:#526683}.quote-compare{margin-top:16px;break-inside:avoid}.quote-compare h2{font-size:15px;margin:0 0 8px}.quote-methods{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.quote-methods .box{padding:10px}.quote-methods b{display:block;font-size:17px;color:#9e1b33;margin:5px 0}.quote-methods small{display:block;line-height:1.4;margin-top:3px}.tools{text-align:center;padding-bottom:18px}.tools button{font-weight:bold;background:#df354c;color:white;border:0;border-radius:9px;padding:12px 21px;font-size:13px}.note{padding:9px 11px;background:#f6f8fb;border-radius:8px;color:#5f6e88;font-size:10px;margin-top:11px}@page{size:letter;margin:12mm}@media print{body{background:white;margin:0;padding:0}.wrap{max-width:none;box-shadow:none;border-radius:0}.head{padding:20px 24px!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}.content{padding:22px 24px}.tools{display:none}.grand{-webkit-print-color-adjust:exact;print-color-adjust:exact}.badge{-webkit-print-color-adjust:exact;print-color-adjust:exact}.box,.grand,.intro,tbody tr{break-inside:avoid}}@media screen and (max-width:620px){body{padding:8px}.head{padding:14px;display:grid;gap:8px}.brand{font-size:17px}.quote-logo{width:34px;height:34px}.content{padding:12px}.intro{display:block}.badge{display:inline-block;margin:10px 0}.sumgrid{grid-template-columns:minmax(0,1fr) minmax(0,.9fr);gap:5px}.sumgrid .box{padding:8px}.boxtitle{font-size:9px;margin-bottom:6px}.line{gap:4px;font-size:10px}.quote-compare h2{font-size:14px}.quote-methods{gap:4px}.quote-methods .box{padding:7px 5px;min-width:0;overflow-wrap:anywhere}.quote-methods strong{display:block;font-size:10px;line-height:1.25;min-height:2.5em}.quote-methods b{font-size:clamp(11px,3.1vw,16px);line-height:1.2;font-variant-numeric:tabular-nums}.quote-methods small{font-size:9px}.quote-ref{font-size:12px}.table td{padding:8px 5px;font-size:11px}.table th{padding:8px 5px;font-size:9px}.grand strong{font-size:19px}.headerinfo{font-size:10px;text-align:left}.table{margin-bottom:14px}.table td:not(:first-child){white-space:nowrap}.data{font-size:10px}}</style>'+
 '</head><body><div class="tools"><button type="button" onclick="window.print()">Imprimir / Guardar PDF</button></div><div class="wrap"><header class="head"><div><div class="brand">'+quoteLogo+'GAMER COMAYAGUA</div></div><div class="headerinfo"><span class="quote-kind">'+(comparative?'Cotización · 3 formas de pago':'Cotización')+'</span><span class="quote-ref">'+reference+'</span><time datetime="'+now.toISOString()+'">'+esc(date)+' · Honduras</time></div></header><main class="content">'+marks+'<div class="intro"><div><h1>Cotización</h1></div></div><table class="table"><thead><tr><th>Producto</th><th>Cant.</th><th>Unitario</th><th>Importe</th></tr></thead><tbody>'+rows+'</tbody></table><div class="sumgrid"><div class="box"><div class="boxtitle">ENTREGA Y CLIENTE</div><div class="data"><strong>'+esc(deliveryLabel(q))+'</strong><br>Costo de envío: '+shipping+'<br><br>'+(customerInfo||'Datos de entrega pendientes de confirmar')+'</div></div><div class="box"><div class="boxtitle">RESUMEN DEL PEDIDO</div><div class="line"><span>Productos</span><strong>'+subtotal+'</strong></div>'+(q.discount?'<div class="line"><span>Descuento</span><strong>− '+money(q.discount)+'</strong></div><div class="line"><span>Productos con descuento</span><strong>'+money(q.subtotal)+'</strong></div>':'')+'<div class="line"><span>Envío</span><strong>'+shipping+'</strong></div>'+(comparative?'':'<div class="line"><span>Forma de pago</span><strong>'+pay+'</strong></div>'+(payMode==='tigo'?'<div class="line gc-tigo-fee"><span>'+tigoFeeLabel+'</span><strong>'+tigoFeeAmount(q)+'</strong></div>':'<div class="line"><span>Comisión'+(payMode==='cod'?' (15%)':'')+'</span><strong>'+(fee===null?'Por confirmar':money(fee))+'</strong></div>')+'<div class="grand"><span>TOTAL</span><strong>'+total+'</strong></div>')+'</div></div>'+comparison+'<p class="note">Los precios y existencias se confirman al realizar el pedido. '+(!comparative&&payMode==='cod'&&q.prices.cod!==null?'Anticipo: '+money(q.shipping+q.codFee)+' · Saldo al recibir: '+money(q.subtotal)+'. ':'')+'Consulta o confirma tu pedido por WhatsApp al +504 3151-7755.</p><footer class="foot">Gamer Comayagua · Envíos a toda Honduras · Este documento no constituye una factura ni una confirmación de existencias.</footer></main></div></body></html>';
 win.document.open();win.document.write(full);win.document.close();
}
function showBankAccounts(root){
 var groups=[
  {title:'Cuentas bancarias',rows:[
   ['Banpaís','213450118392'],['BAC Honduras','755925871'],['Banco Atlántida','2020666940'],
   ['Banco Ficohsa','200021495637'],['Banco de Occidente','217020233253'],
   ['Banco Azteca','75080117613318'],['Banrural','500840002420']
  ]},
  {title:'Billeteras electrónicas',rows:[
   ['Kash','gabrielguerrerohn'],['Tengo','9474-6828']
  ]},
  {title:'Tigo Money',rows:[
   ['Número','9474-6828'],['DNI','0301-1993-03922']
  ]}
 ];
 var holder='Renee Gabriel Guerrero Coello';
 var panel=document.createElement('dialog');panel.className='gc-bank-panel';
 panel.setAttribute('aria-labelledby','gcBankHeading');
 var copyValues=[];
 function copyButton(label,value,context,short,primary){
  var index=copyValues.push(value)-1;
  return '<button type="button" class="'+(short?'gc-bank-action'+(primary?' gc-bank-action-primary':''):'btn outline gc-bank-copy-one')+'" data-copy="'+index+'" aria-label="'+esc(label+' · '+context)+'">'+(short||label)+'</button>';
 }
 var allText=['Gamer Comayagua','Titular: '+holder].concat(groups.flatMap(function(group){
  return ['',group.title].concat(group.rows.map(function(row){return row.join(': ');}));
 })).join('\n');
 panel.innerHTML='<header><div><h2 id="gcBankHeading">Datos de pago</h2><p>Gamer Comayagua</p><p role="status" class="gc-bank-status"></p></div>'+
  '<form method="dialog"><button class="btn outline" aria-label="Cerrar datos de pago">×</button></form></header>'+
  '<div class="gc-bank-content"><p class="gc-bank-holder"><span>Titular</span><strong>'+holder+'</strong></p>'+
  groups.map(function(group){
   return '<section class="gc-bank-group"><h3>'+group.title+'</h3><dl>'+
    group.rows.map(function(row){
     var tigo=group.title==='Tigo Money';
     var context=tigo?group.title+' · '+row[0]:row[0];
     var details=(tigo?group.title:row[0])+' · '+holder;
     var valueLabel=row[0]==='DNI'?'Copiar DNI':row[0]==='Kash'?'Copiar usuario':'Copiar número';
     return '<div><dt>'+row[0]+'</dt><dd>'+row[1]+'</dd><dd class="gc-bank-row-actions">'+
      (row[0]==='DNI'?'':copyButton('Copiar nombre y titular',details,context,'Titular'))+
      copyButton(valueLabel,row[1],context,valueLabel.slice(7),true)+
      (group.title==='Cuentas bancarias'?copyButton('Copiar cuenta completa',details+'\n'+row[1],context,'Todo de esta cuenta'):'')+'</dd></div>';
    }).join('')+
    '</dl></section>';
  }).join('')+
  '<div class="gc-bank-share-actions">'+copyButton('Copiar todos',allText,'Datos de pago')+
  '<a class="btn gc-bank-whatsapp" href="https://wa.me/?text='+encodeURIComponent(allText)+'" target="_blank" rel="noopener">Compartir por WhatsApp</a></div></div>';
 panel.addEventListener('click',async function(event){
  var button=event.target.closest('[data-copy]');
  if(!button)return;
  var status=panel.querySelector('.gc-bank-status');
  try{
   await navigator.clipboard.writeText(copyValues[Number(button.dataset.copy)]);
   status.textContent='Copiado al portapapeles.';
  }catch(error){status.textContent='Podés seleccionar los datos y copiarlos manualmente.';}
 });
 panel.addEventListener('close',function(){panel.remove();});
 root.appendChild(panel);
 panel.showModal();
}
['bankTop','bankNav'].forEach(function(id){$(id).onclick=function(){showBankAccounts(document.body);};});
function cartView(refresh){
 var previous=refresh===true?customerData(true):null;
 var removed=previous?cartView.removed:null;
 cartView.removed=removed;
 var previousScroll=previous?$('gcCartScroll')?.scrollTop||0:0;
 var previousSearch=previous?$('gcLocalSearch')?.value||'':'';
 var previousPdfDiscount=previous?[$('gcPdfDiscountMode')?.value,$('gcPdfDiscountValue')?.value]:null;
 var previousTab=previous?$('gcCartTabs')?.querySelector('[aria-pressed=true]')?.dataset.cartTarget:null;
 var previousPanels=previous?['gcPaymentCompare'].filter(function(id){return $(id)?.open;}):[];
 currentDialog='cart';
 var root=wrap(`<div class="gc-checkout"><header class="gc-cart-head"><img alt="" src="${esc(logoUrl())}"><div><h2>Mi cotización</h2><p id="gcCartCount"></p></div></header>
 <div class="gc-cart-scroll" id="gcCartScroll">
  <label class="gc-step-picker">Paso de la cotización<select id="gcStepSelect"></select></label>
  <nav class="gc-cart-jumps" id="gcCartTabs" aria-label="Secciones de la cotización">
   <button class="btn outline" type="button" data-cart-target="gcItemsSection">Productos</button>
   <button class="btn outline" type="button" data-cart-target="gcDeliverySection">Envío</button>
   <button class="btn outline" type="button" data-cart-target="gcPaymentSection">Pago</button>
   <button class="btn outline" type="button" data-cart-target="gcCustomerDetails">Datos</button>
   <button class="btn outline" type="button" data-cart-target="gcQuoteTools">PDF</button>
   <button class="btn outline" type="button" data-cart-target="gcReviewSection">Revisar</button>
  </nav>
<div class="gc-cart-layout"><div class="gc-cart-main">
<section class="gc-section" id="gcItemsSection"><h3>Productos</h3><div class="gc-cart-undo" id="gcCartUndo" hidden><span role="status">Producto quitado</span><button type="button" class="btn outline">Deshacer</button></div><div id="gcCartItems"></div></section>
<section class="gc-section" id="gcDeliverySection"><h3>Entrega y envío</h3><div class="gc-ship-choices"><label><input type="radio" name="gcShipping" value="national"><span>Envío nacional <small>L 110 (o gratis si aplica)</small></span></label><label><input type="radio" name="gcShipping" value="local"><span>Comayagua y alrededores <small>Tarifa según destino</small></span></label><label><input type="radio" name="gcShipping" value="pickup"><span>Retiro en tienda <small>Sin costo</small></span></label></div><div id="gcLocalField" class="gc-local-chooser" hidden>
 <div class="gc-local-fields"><label for="gcLocalSearch">Buscar barrio, colonia o destino<input id="gcLocalSearch" type="search" placeholder="Ej. Lomas del Río, Suyapa, Lejamaní" autocomplete="off"></label>
 <label for="gcLocalZone">Zona de entrega<select id="gcLocalZone"><option value="">Seleccioná un destino</option></select></label></div>
 <div id="gcLocalSummary" class="gc-local-summary" aria-live="polite"><div><strong id="gcLocalName">Elegí tu zona de entrega</strong><span id="gcLocalPlace">El costo se agrega a tu cotización.</span></div><b id="gcLocalCost" hidden></b></div>
 <details class="gc-local-terms"><summary>Condiciones de entrega local</summary><p>Salida desde Col. Piedras Bonitas. Incluye 10 min de cortesía. Si solicitás espera adicional (L 15–20), una parada extra (L 15 en la ciudad o L 20 fuera) o entrega calle adentro en Jarín (L 5–10), acordaremos el cargo antes del cobro. Sin servicio local en Siguatepeque ni La Libertad.</p></details>
</div></section>
<section class="gc-section" id="gcCustomerDetails"><h3 id="gcCustomerHeading">Datos de entrega</h3><div class="gc-customer-grid">
 <label>Nombre<input id="customerName" placeholder="Nombre del cliente" autocomplete="name" maxlength="100"></label>
 <label>Celular<input id="customerPhone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+504..." maxlength="30"></label>
 <label id="gcDepartmentField">Departamento<select id="customerDepartment"></select></label>
 <label id="gcMunicipalityField">Municipio<select id="customerMunicipality"></select></label>
 <label id="gcAddressField" class="gc-full"><span id="gcAddressLabel">Barrio, colonia o referencia</span><input id="customerAddress" maxlength="160" placeholder="Dirección para la entrega"></label>
</div></section></div>
<aside class="gc-cart-summary">
 <section class="gc-section" id="gcPaymentSection"><h3>Forma de pago</h3>
  <div class="gc-pay-choices"><label><input type="radio" name="gcPayment" value="transfer"> Transferencia</label><label><input type="radio" name="gcPayment" value="tigo"> Tigo Money</label><label><input type="radio" name="gcPayment" value="cod"> Pagar al recibir</label></div>
  <dl id="gcPriceBreakdown" class="gc-price-breakdown"></dl>
  <p id="gcSelectedTotal" class="gc-payment-note"></p><button type="button" id="gcPaymentBanks" class="btn outline gc-payment-banks">Ver datos de pago</button>
  <details class="gc-cart-compare" id="gcPaymentCompare"><summary>Comparar las formas de pago</summary><div id="gcCompare"></div></details>
 </section>
 <section class="gc-section" id="gcQuoteTools"><h3>PDF y otras acciones</h3>
  <fieldset class="gc-pdf-discount"><legend>Descuento para el PDF</legend>
   <label>Aplicar por<select id="gcPdfDiscountMode"><option value="percent">Porcentaje (%)</option><option value="amount">Precio final de productos (L)</option></select></label>
   <label>Valor<input type="number" id="gcPdfDiscountValue" inputmode="decimal" step="0.01" min="0" placeholder="Sin descuento" aria-describedby="gcPdfDiscountHelp"></label>
   <small id="gcPdfDiscountHelp">Se aplica solo al PDF. El envío y las comisiones se calculan aparte.</small>
  </fieldset>
  <div class="gc-cart-actions"><button type="button" id="gcPrint" class="btn gc-quote-button">Cotización en PDF<small>Pago seleccionado</small></button><button type="button" id="gcPrintCompare" class="btn gc-quote-button">Comparativa en PDF<small>3 formas de pago</small></button><button type="button" id="gcBank" class="btn outline">Datos de pago</button><button type="button" id="gcClear" class="btn outline">Vaciar carrito</button></div>
 </section>
 <section class="gc-section" id="gcReviewSection" hidden>
  <h3>Revisá tu cotización</h3>
  <dl class="gc-review-context">
   <div><dt>Entrega</dt><dd id="gcReviewDelivery"></dd><button type="button" class="btn outline" data-review-edit="gcDeliverySection" aria-label="Cambiar entrega">Cambiar</button></div>
   <div><dt>Pago</dt><dd id="gcReviewPayment"></dd><button type="button" class="btn outline" data-review-edit="gcPaymentSection" aria-label="Cambiar forma de pago">Cambiar</button></div>
  </dl>
  <dl class="gc-price-breakdown" id="gcReviewBreakdown"></dl>
 </section>
 <p class="hint">Los importes son de referencia y están sujetos a existencias y confirmación de Gamer Comayagua.</p>
</aside></div></div>
<footer class="gc-cart-bottom"><div><span id="gcQuickLabel">Total estimado</span><strong id="gcQuickTotal" aria-live="polite"></strong><small id="gcQuickBreakdown"></small></div><button type="button" id="gcWhatsapp" class="btn red">Continuar por WhatsApp</button></footer>
</div>`);
var itemsBox=root.querySelector('#gcCartItems'),compare=root.querySelector('#gcCompare'),
 breakdown=root.querySelector('#gcPriceBreakdown'),paymentNote=root.querySelector('#gcSelectedTotal'),
 whatsapp=root.querySelector('#gcWhatsapp'),
 localField=root.querySelector('#gcLocalField'),localSearch=root.querySelector('#gcLocalSearch'),localSelect=root.querySelector('#gcLocalZone'),
 localName=root.querySelector('#gcLocalName'),localPlace=root.querySelector('#gcLocalPlace'),localCost=root.querySelector('#gcLocalCost');
function fillLocations(){
 var terms=norm(localSearch.value).split(' ').filter(Boolean),groups=new Map();
 var matches=(window.GC_LOCAL_DELIVERIES||[]).filter(function(zone){
  var words=norm([zone.name,zone.aliases,zone.sector,zone.municipality].join(' '));
  return terms.every(function(term){return words.includes(term);});
 });
 var selected=localDestination();
 var placeholder=new Option(matches.length?'Seleccioná una colonia o destino':'Sin resultados para esa búsqueda','');
 localSelect.replaceChildren(placeholder);
 if(selected&&!matches.includes(selected))matches.unshift(selected);
 matches.forEach(function(zone){
  if(!groups.has(zone.sector)){
   var group=document.createElement('optgroup');
   group.label=zone.sector;localSelect.appendChild(group);groups.set(zone.sector,group);
  }
  groups.get(zone.sector).appendChild(new Option(zone.name+' — L '+zone.price,zone.id));
 });
 localSelect.value=localZone;
}
function updateDeliveryFields(){
 var local=shippingMode==='local',national=shippingMode==='national',zone=local?localDestination():null;
 localField.hidden=!local;
 root.querySelector('#gcDepartmentField').hidden=!national;
 root.querySelector('#gcMunicipalityField').hidden=!national;
 root.querySelector('#gcAddressField').hidden=!national&&!local;
 root.querySelector('#gcCustomerHeading').textContent=local||national?'Datos de entrega':'Datos de contacto';
 root.querySelector('#gcAddressLabel').textContent=local?'Dirección y referencia':'Barrio, colonia o referencia';
 root.querySelector('#customerAddress').placeholder=local?'Ej. Casa azul frente al parque':'Dirección para la entrega';
 localName.textContent=zone?zone.name:'Elegí tu zona de entrega';
 localPlace.textContent=zone?[zone.municipality,zone.department].join(', '):'El costo se agrega a tu cotización.';
 localCost.hidden=!zone;
}
localSearch.addEventListener('input',fillLocations);
localSelect.addEventListener('change',function(){localZone=localSelect.value;updateDeliveryFields();totalsRender();});
localSearch.value=previousSearch;fillLocations();updateDeliveryFields();
var undo=root.querySelector('#gcCartUndo');
undo.querySelector('button').onclick=function(){
 var product=all.find(function(item){return item.id===removed.id;});
 if(product&&!product.soldOut&&product.price!==null){
  cart[product.id]=Math.min(maxQty(product),(cart[product.id]||0)+removed.qty);
  saveCart();
 }else toast('El producto ya no está disponible');
 cartView.removed=removed=null;
 itemRender();totalsRender();
 itemsBox.querySelector('button,a')?.focus({preventScroll:true});
};
function itemRender(){
 undo.hidden=!removed;
 itemsBox.replaceChildren();
 var items=cartItems(),count=items.reduce(function(sum,i){return sum+i.qty;},0);
 root.querySelector('#gcCartCount').textContent=count===1?'1 artículo':count+' artículos';
 root.querySelector('#gcCartScroll').classList.toggle('gc-cart-empty',!items.length);
 if(!items.length){
  root.querySelector('#gcItemsSection').hidden=false;
  itemsBox.innerHTML='<div class="gc-cart-empty-message"><strong>Tu cotización está vacía</strong><p>Abrí un producto y tocá Añadir para preparar tu cotización.</p><a class="btn outline" href="#catalogo">Explorar productos</a></div>';
  itemsBox.querySelector('a').addEventListener('click',close);return;
 }
 items.forEach(function(i,index){
  var row=wrap(`<div class="gc-item">
   <div class="gc-quote-item">${i.p.photo?'<img src="'+esc(i.p.photo)+'" alt="" loading="lazy">':''}<div><strong>${esc(i.p.name)}</strong><small>${money(i.p.price)} por unidad</small></div></div>
   <div class="gc-item-side">
    <div class="qty" role="group" aria-label="Cantidad de ${esc(i.p.name)}"><button type="button" class="gc-dec" aria-label="Disminuir cantidad">−</button><span>${i.qty}</span><button type="button" class="gc-inc" aria-label="Aumentar cantidad">+</button></div>
    <div class="gc-line-total"><small>Importe</small><b>${money(i.p.price*i.qty)}</b></div>
    <button type="button" class="gc-remove-item" aria-label="Quitar ${esc(i.p.name)}" title="Quitar producto"><span aria-hidden="true">🗑</span></button>
   </div>
  </div>`);
  function changeQty(quantity,button){
   var restoreFocus=document.activeElement===button;
   cart[i.p.id]=Math.min(maxQty(i.p),quantity);
   if(cart[i.p.id]<=0){cartView.removed=removed={id:i.p.id,qty:i.qty};delete cart[i.p.id];}
   saveCart();itemRender();totalsRender();
   if(restoreFocus){
    var next=itemsBox.children[Math.min(index,itemsBox.children.length-1)];
    var target=(quantity<=0?undo.querySelector('button'):null)||next?.querySelector('.'+button.className+':not(:disabled)')||next?.querySelector('.gc-dec, a');
    target?.focus({preventScroll:true});
   }
  }
  var minus=row.querySelector('.gc-dec'),plus=row.querySelector('.gc-inc');
  minus.onclick=function(){changeQty(i.qty-1,minus);};
  plus.disabled=i.qty>=maxQty(i.p);
  plus.onclick=function(){changeQty(i.qty+1,plus);};
  var remove=row.querySelector('.gc-remove-item');
  remove.onclick=function(){changeQty(0,remove);};
  itemsBox.appendChild(row.firstElementChild);
 });
}
function totalsRender(){var items=cartItems(),q=calc(items,shippingMode);if(q.zone)localCost.textContent=q.shipping===0?'Envío gratis':money(q.shipping);
var cod=root.querySelector('input[name=gcPayment][value=cod]');cod.disabled=!q.codAllowed;if(!q.codAllowed&&payMode==='cod')payMode='transfer';
root.querySelector('input[name=gcPayment][value='+payMode+']').checked=true;
var chosen=q.prices[payMode],fee=payMode==='cod'?q.codFee:0;
var needsZone=q.shipping===null;
compare.innerHTML=paymentRows(q);
breakdown.innerHTML='<div><dt>Subtotal de productos</dt><dd>'+money(q.subtotal)+'</dd></div><div><dt>Envío</dt><dd>'+(needsZone?'Pendiente de zona':q.shipping===0?(shippingMode==='pickup'?'Sin costo':'Gratis'):money(q.shipping))+'</dd></div>'+(payMode==='tigo'?'<div><dt>'+tigoFeeLabel+'</dt><dd>'+tigoFeeAmount(q)+'</dd></div>':'<div><dt>Comisión de pago</dt><dd>'+(fee===null?'Por calcular':fee===0?'Sin comisión':money(fee))+'</dd></div>');
var review=root.querySelector('#gcReviewBreakdown');
review.innerHTML=breakdown.innerHTML+'<div class="gc-review-total"><dt>Total</dt><dd>'+paymentAmount(chosen,payMode)+'</dd></div>';
if(payMode==='cod'&&chosen!==null)review.insertAdjacentHTML('beforeend','<div><dt>Anticipo</dt><dd>'+money(q.shipping+fee)+'</dd></div><div><dt>Saldo al recibir</dt><dd>'+money(q.subtotal)+'</dd></div>');
root.querySelector('#gcReviewDelivery').textContent=deliveryLabel(q);
root.querySelector('#gcReviewPayment').textContent=paymentNames[payMode];
paymentNote.textContent=needsZone?'Elegí tu colonia o destino para calcular el total.':payMode==='cod'?'Anticipo '+money(q.shipping+fee)+' · Saldo al recibir '+money(q.subtotal):'';
paymentNote.hidden=!paymentNote.textContent;
root.querySelector('#gcQuickLabel').textContent=needsZone?'Subtotal sin envío':payMode==='transfer'?'Total con transferencia':payMode==='tigo'?'Total con Tigo Money':'Total con pago al recibir';
root.querySelector('#gcQuickTotal').textContent=chosen===null?money(q.subtotal):paymentAmount(chosen,payMode);
root.querySelector('#gcQuickBreakdown').textContent='Productos '+money(q.subtotal)+' · '+(needsZone?'Envío por calcular':q.shipping===0?(shippingMode==='pickup'?'Retiro sin costo':'Envío gratis'):'Envío '+money(q.shipping));
whatsapp.disabled=!items.length;
whatsapp.textContent=needsZone?'Elegir zona de entrega':nextSteps[activeTab]?.label||(activeTab==='gcReviewSection'?'Continuar por WhatsApp':'Revisar cotización');
return q;}
root.querySelectorAll('input[name=gcShipping]').forEach(function(input){input.checked=input.value===shippingMode;input.onchange=function(){shippingMode=this.value;updateDeliveryFields();totalsRender();};});
root.querySelectorAll('input[name=gcPayment]').forEach(function(input){input.checked=input.value===payMode;input.onchange=function(){payMode=this.value;totalsRender();};});
if(window.GC_HONDURAS)window.GC_HONDURAS.bind(root.querySelector('#customerDepartment'),root.querySelector('#customerMunicipality'));
else {root.querySelector('#customerDepartment').outerHTML='<input id="customerDepartment" placeholder="Departamento">';root.querySelector('#customerMunicipality').outerHTML='<input id="customerMunicipality" placeholder="Municipio">';}
root.querySelector('#gcClear').onclick=function(){if(!cartItems().length||!window.confirm('¿Vaciar todos los productos de la cotización?'))return;cartView.removed=removed=null;cart=Object.create(null);saveCart();itemRender();totalsRender();};
whatsapp.onclick=function(){var items=cartItems();if(!items.length)return;var q=totalsRender();if(shippingMode==='local'&&!q.zone){showCartTab('gcDeliverySection');localSelect.focus();return;}if(activeTab!=='gcReviewSection'){showCartTab(nextSteps[activeTab]?.id||'gcReviewSection');return;}if(!catalogReady){toast('Espera a que se actualicen los precios.');return;}var url='https://wa.me/'+PHONE+'?text='+encodeURIComponent(buildMessage(items,q,customerData()));window.open(url,'_blank','noopener');};
function pdfDiscountCents(raw,mode,subtotal){
 if(raw==='')return 0;
 var value=Number(raw),gross=Math.round(subtotal*100);
 if(!Number.isFinite(value)||value<0)return null;
 if(mode==='percent')return value<=100?Math.round(gross*value/100):null;
 var target=Math.round(value*100);
 return target<=gross?gross-target:null;
}
function openQuote(comparative){
 if(!catalogReady){toast('Espera a que se actualicen los precios.');return;}
 var items=cartItems();
 if(!items.length){toast('Primero agregá productos');return;}
 var q=totalsRender();
 if(shippingMode==='local'&&!q.zone){toast('Elegí el destino antes de imprimir');showCartTab('gcDeliverySection');localSelect.focus();return;}
 var discountInput=root.querySelector('#gcPdfDiscountValue');
 var discount=pdfDiscountCents(discountInput.value,root.querySelector('#gcPdfDiscountMode').value,q.subtotal);
 if(discount===null||discountInput.validity.badInput){
  toast('Ingresá un porcentaje de 0 a 100 o un monto que no supere el subtotal.');
  discountInput.focus();
  return;
 }
 printQuote(items,discount?calc(items,shippingMode,discount):q,comparative);
}
root.querySelector('#gcPrint').onclick=function(){openQuote(false);};
root.querySelector('#gcPrintCompare').onclick=function(){openQuote(true);};
['gcBank','gcPaymentBanks'].forEach(function(id){root.querySelector('#'+id).onclick=function(){showBankAccounts(root);};});
var cartTabs=Array.from(root.querySelectorAll('[data-cart-target]'));
var activeTab=previousTab||'gcItemsSection';
var nextSteps={
 gcItemsSection:{id:'gcDeliverySection',label:'Elegir envío'},
 gcDeliverySection:{id:'gcPaymentSection',label:'Elegir pago'},
 gcPaymentSection:{id:'gcCustomerDetails',label:'Datos de entrega'},
 gcCustomerDetails:{id:'gcReviewSection',label:'Revisar cotización'}
};
var stepSelect=root.querySelector('#gcStepSelect');
cartTabs.forEach(function(button,index){
 stepSelect.add(new Option((index+1)+' de '+cartTabs.length+' · '+button.textContent,button.dataset.cartTarget));
});
stepSelect.onchange=function(){showCartTab(stepSelect.value);};
function showCartTab(id){
 activeTab=id;
 stepSelect.value=id;
 cartTabs.forEach(function(button){
  var active=button.dataset.cartTarget===id;
  button.setAttribute('aria-pressed',String(active));
  root.querySelector('#'+button.dataset.cartTarget).hidden=!active;
 });
 root.querySelector('#gcCartScroll').scrollTop=0;
 totalsRender();
}
cartTabs.forEach(function(button){
 button.setAttribute('aria-controls',button.dataset.cartTarget);
 button.onclick=function(){showCartTab(button.dataset.cartTarget);};
});
root.querySelectorAll('[data-review-edit]').forEach(function(button){
 button.onclick=function(){
  var section=button.dataset.reviewEdit;
  showCartTab(section);
  (stepSelect.getClientRects().length?stepSelect:cartTabs.find(function(tab){return tab.dataset.cartTarget===section;}))?.focus({preventScroll:true});
 };
});
itemRender();open(root,'cart');showCartTab(activeTab);
if(previous){
 if(previousPdfDiscount?.[0]){
  $('gcPdfDiscountMode').value=previousPdfDiscount[0];
  $('gcPdfDiscountValue').value=previousPdfDiscount[1]||'';
 }
 previousPanels.forEach(function(id){$(id).open=true;});
 $('gcCartScroll').scrollTop=previousScroll;
 $('customerName').value=previous.nombre;$('customerPhone').value=previous.telefono;
 $('customerDepartment').value=previous.departamento;$('customerDepartment').dispatchEvent(new Event('change'));
 $('customerMunicipality').value=previous.municipio;$('customerAddress').value=previous.direccion;
}}
async function fetchStatic(){var meta=await fetch('data/meta.json',{cache:'no-store'}).then(function(r){if(!r.ok)throw Error('Catálogo no disponible');return r.json();});
var chunks=await Promise.all(meta.parts.map(function(path){return fetch(path,{cache:"no-cache"}).then(function(r){if(!r.ok)throw Error('Archivo faltante: '+path);return r.json();});}));
currentSupplierAdditions=chunks.flatMap(function(c){return c.supplemental?c.products||[]:[];});
currentSupplierAdditions.forEach(function(p){recentProductIds.add(String(p.id));});
 meta.parts.map(function(path,index){
  return {date:path.match(/catalogo-(\d{8})-novedades\.json/)?.[1],index:index};
 }).filter(function(part){return part.date;}).sort(function(a,b){return b.date.localeCompare(a.date);}).forEach(function(part){
  (chunks[part.index].products||[]).forEach(function(product){
   var id=String(product.id);
   if(!recentProductOrder.has(id))recentProductOrder.set(id,recentProductOrder.size);
  });
 });
return chunks.flatMap(function(c){return c.products||[];});}
function jsonp(url,params){return new Promise(function(resolve,reject){var callback='gcPublic_'+Math.random().toString(36).slice(2),tag=document.createElement('script'),timer=setTimeout(function(){finish(Error('Demasiado tiempo sin respuesta'));},18000);
function finish(err,data){clearTimeout(timer);tag.remove();try{delete window[callback];}catch(e){}if(err)reject(err);else resolve(data);}
window[callback]=function(data){finish(null,data);};tag.onerror=function(){finish(Error('No fue posible actualizar'));};tag.src=url+(url.includes('?')?'&':'?')+new URLSearchParams(Object.assign({},params,{callback:callback}));document.head.appendChild(tag);});}
function catalogUrl(){
 var url=String(window.GC_LIVE_ENDPOINT||'').trim();
 return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)?url:'';
}
function updateStore(next){
 if(!next)return;
 var oldMark=JSON.stringify([store.watermark,store.logo]);
 store=Object.assign({},store,next);
 applyLogo();
 try{localStorage.setItem('gc-mark-config',JSON.stringify({watermark:store.watermark,logo:store.logo}));}catch(error){}
 if(oldMark===JSON.stringify([store.watermark,store.logo]))return;
 document.querySelectorAll('.photo,.gc-detail-image,.gc-combo-photo').forEach(function(frame){
  frame.querySelector('.gc-watermark')?.remove();
  if(frame.querySelector('.gc-product-image'))frame.insertAdjacentHTML('beforeend',watermarkMarkup('photos'));
 });
}
async function fetchLive(url,first){
 var initial=await first;
 if(!initial.ok||!Array.isArray(initial.products))throw Error('Respuesta inválida');
 var total=Number(initial.total);
 if(!Number.isInteger(total)||total<=0||total>20000)throw Error('Total inválido');
 var limit=400;
 var positions=Array.from({length:Math.ceil(total/limit)-1},function(_,i){return String((i+1)*limit);});
 var parts=await Promise.all(positions.map(function(offset){return jsonp(url,{offset:offset,limit:String(limit)});}));
 if(parts.some(function(part){return !part.ok||!Array.isArray(part.products);}))throw Error('Página incompleta');
 return initial.products.concat(parts.flatMap(function(part){return part.products;}));
}
var ownEndpoint='https://script.google.com/macros/s/AKfycbyXFSUVkTIstSCDjBxkignIdsqoiQKgV1_5Y68nMEMSmJ-2aTPjcgjgCBjIL6xokFs/exec';
var oldSite='https://sdcomayagua.github.io/sdcomayagua/';
function ownPhoto(product,mirrors){
 var mirror=mirrors[product.id],image=product.image;
 var path=mirror&&mirror.source===image?mirror.path:image;
 return /^assets\/(?:catalog|products)\/[\w.-]+\.(?:webp|jpg|jpeg|png)$/i.test(path)?new URL(path,oldSite).href:cleanUrl(path);
}
function ownProducts(rows,mirrors){
 var ids=new Set();
 return prepare(rows.flatMap(function(p){
  if(!p||p.active!==true||!p.name||!/^[a-zA-Z0-9_-]{1,43}$/.test(p.id||'')||ids.has(p.id))return [];
  ids.add(p.id);
  if(p.pricingCode)productCodes['propio-'+p.id]=String(p.pricingCode);
  var regular=integer(p.price),offer=integer(p.promoPrice),discounted=offer!==null&&offer<regular;
  return [{id:'propio-'+p.id,ref:p.code||p.id,own:true,code:p.code,name:p.name,category:p.category,
   price:discounted?offer:regular,regularPrice:discounted?regular:null,promotion:discounted||Boolean(p.promoText),
   photo:ownPhoto(p,mirrors),photoFallback:mirrors[p.id]?.source===p.image?cleanUrl(p.image):'',stock:p.stock,description:p.description,cod:p.codAllowed===true,freeShipping:p.freeShipping===true}];
 }));
}
function catalogKey(p){return p.code?compact(p.code)+'|'+norm(p.name):'';}
async function init(){
 try{var local=JSON.parse(localStorage.getItem('gc-mark-config')||'null');if(local)store=Object.assign({},store,local);}catch(error){}
 applyLogo();
 var supplier=[],own=[],mirrors={},publishedOwn=[];
 function updateCatalog(){
  var ownKeys=new Set(own.map(catalogKey).filter(Boolean));
  all=own.concat(supplier.filter(function(p){return !ownKeys.has(catalogKey(p));}));
  var retained=all.some(function(p){return p.own;});
  renderCounts();
  $('ownOnly').hidden=!retained;
  $('ownOnly').setAttribute('aria-pressed',String(onlyOwn));
  if(!retained&&catalogReady){onlyOwn=false;$('ownOnly').setAttribute('aria-pressed','false');}
  selectCategory();
  if(requestedCategory&&all.some(function(product){return categoryMatches(product,requestedCategory);})){
   var choice=Array.from($('category').options).find(function(option){return categoryKey(option.value)===categoryKey(requestedCategory);});
   if(!choice){choice=new Option(requestedCategory,requestedCategory);$('category').add(choice);}
   $('category').value=choice.value;
   syncSubcategories(choice.value);
   $('subcategory').value=incomingLink.get('subcategoria')||'';
   requestedCategory=null;
   $('catalogo').scrollIntoView({block:'start',behavior:'instant'});
  }
  filter(false);renderCombos();
  if(requestedProduct){
   var linked=all.find(function(product){return product.id===requestedProduct;});
   if(!linked){
    var duplicate=supplier.find(function(product){return product.id===requestedProduct;});
    var key=duplicate&&catalogKey(duplicate);
    if(key)linked=own.find(function(product){return catalogKey(product)===key;});
   }
   if(linked){requestedProduct=null;detail(linked);}
  }
  if(currentDialog==='cart')cartView(true);
 }
 var url=catalogUrl(),first=url?jsonp(url,{offset:'0',limit:'400'}):null;
 if(first)first.then(function(data){if(data.ok)updateStore(data.store);},function(){});
 var supplierLive=first?fetchLive(url,first).then(function(rows){return rows;},function(){return null;}):Promise.resolve(null);
 var codesSnapshot=fetch('data/codigos-productos.json'+catalogRevision,{cache:'no-cache'}).then(function(response){
  if(!response.ok)throw Error('Códigos no disponibles');
  return response.json();
 }).then(function(data){Object.assign(productCodes,data);comboReference=prepare(window.GC_COMBO_REFERENCE||[]);}).catch(function(){});
 var ownSnapshot=fetch('data/productos-propios.json'+catalogRevision).then(function(response){
  if(!response.ok)throw Error('Copia de productos propios no disponible');
  return response.json();
 }).then(async function(data){
  await codesSnapshot;
  mirrors=data.mirrors||{};
  publishedOwn=data.products.filter(function(p){return p.publishedByStore===true;});
  own=ownProducts(data.products,mirrors);updateCatalog();
 }).catch(console.error);
 var controller=new AbortController();
 var timeout=setTimeout(function(){controller.abort();},15000);
 var refreshOwn=fetch(ownEndpoint+'?action=publicCatalog',{signal:controller.signal}).then(function(response){
  if(!response.ok)throw Error('Productos propios no disponibles');
  return response.json();
 }).then(async function(data){
  if(!data.ok||data.catalogSchemaVersion!==2||!Array.isArray(data.products))throw Error('Catálogo propio inválido');
  await ownSnapshot;
  var current=new Map(data.products.map(function(p){return [p.id,p];}));
  publishedOwn.forEach(function(p){
   var live=current.get(p.id);
   current.set(p.id,live?Object.assign({},p,{stock:live.stock,active:live.active,codAllowed:live.codAllowed}):p);
  });
  own=ownProducts(Array.from(current.values()),mirrors);updateCatalog();
 }).catch(function(){}).finally(function(){clearTimeout(timeout);});
 var inventorySnapshot=fetch('data/stock-proveedor.json'+catalogRevision,{cache:'no-cache'}).then(function(response){
  if(!response.ok)throw Error('Inventario no disponible');
  return response.json();
 }).then(function(data){supplierStockSnapshot=data;}).catch(function(){});
 var supplierSnapshot=Promise.all([fetchStatic(),inventorySnapshot,codesSnapshot]).then(function([rows]){
  supplier=prepare(rows);updateCatalog();
  $('syncStatus').textContent='Catálogo Gamer Comayagua';
 }).catch(function(e){console.error(e);if(!all.length)$('resultCount').textContent='Catálogo no disponible';});
 var refreshSupplier=Promise.all([supplierLive,supplierSnapshot]).then(function(results){
  if(results[0]?.length){comboPrices='ready';var liveIds=new Set(results[0].map(function(p){return String(p.id);}));var priceOverrides=new Map(currentSupplierAdditions.filter(function(p){return p.storePriceOverride;}).map(function(p){return [String(p.id),p];}));
  var liveProducts=results[0].map(function(p){
   var override=priceOverrides.get(String(p.id));
   return override?{...p,price:override.price,regularPrice:null,discount:0,promotion:override.promotion===true,storePriceOverride:true}:p;
  });
  supplier=prepare(currentSupplierAdditions.filter(function(p){return !liveIds.has(String(p.id));}).concat(liveProducts));updateCatalog();$('syncStatus').textContent='✓ Precios del proveedor actualizados';}
  else{comboPrices='unavailable';renderCombos();}
 });
 await Promise.all([ownSnapshot,supplierSnapshot]);
 catalogReady=true;
 filter(false);
 await Promise.all([refreshOwn,refreshSupplier]);
 if(requestedProduct){toast('Este producto ya no aparece en el catálogo');requestedProduct=null;}
}
function openCatalog(source,product){
 if(!window.GC_EXPORT)return;
 var category=$('category').value, query=$('search').value.trim();
 var choices=Array.from($('category').options).filter(function(o){return o.value;}).map(function(o){return o.value;});
 var selected=source==='product'?[product]:source==='selected'?all.filter(function(p){return selectedCatalog.has(p.id);}):null;
 window.GC_EXPORT.open({
  source:source,selected:selected,getSelected:function(){if(source==='product')return [all.find(function(p){return p.id===product.id;})||product];return all.filter(function(p){return selectedCatalog.has(p.id);});},categories:choices,category:category,subcategory:$('subcategory').value,query:query,
  categoryLabel:categoryName,allProducts:function(){return all;},results:function(){return listed;},
  publicLink:function(scope){
   var url=new URL('./',location.href);
   url.searchParams.set('disponibles','1');
   if(scope.startsWith('category:'))url.searchParams.set('categoria',scope.slice(9));
   if(scope==='result'){
    if(query)url.searchParams.set('q',query);
    if(category)url.searchParams.set('categoria',category);
    if($('subcategory').value)url.searchParams.set('subcategoria',$('subcategory').value);
    var view=new URLSearchParams(location.search).get('vista');
    if(view==='nuevo'||view==='promociones')url.searchParams.set('vista',view);
    if(onlyOwn)url.searchParams.set('propios','1');
   }
   return url.href;
  },byCategory:function(name){return all.filter(function(p){return categoryMatches(p,name);});},
  logo:logoUrl(), getWatermark:function(){return store.watermark;}, phone:PHONE, money:money, stockText:stockText, productCode:source==='product'?displayProductCode(product):null,
  canExport:function(){return catalogReady;},
  show:function(root){open(root,'catalogue');},close:close
 });
}
$('gcSelectCatalog').onclick=function(){selectingCatalog=!selectingCatalog;render();};
$('gcCreateCatalog').onclick=function(){openCatalog('selected');};
$('gcCategoryCatalog').onclick=function(){openCatalog('category');};
$('gcShareCategory').onclick=function(){
 var category=$('category').value;
 if(category)shareStoreLink('categoria',category,category);
};
$('ownOnly').onclick=function(){onlyOwn=!onlyOwn;this.setAttribute('aria-pressed',String(onlyOwn));filter();};
function renderStoreView(){
 $('search').value=new URLSearchParams(location.search).get('q')||'';
 var view=new URLSearchParams(location.search).get('vista');
 if(!view && location.hash==='#combos')view='combos';
 if(view!=='combos'&&view!=='promociones'&&view!=='nuevo')view='todos';
 onlyPromos=view==='promociones';
 onlyNew=view==='nuevo';
 $('catalogo').hidden=view==='combos';
 $('combos').hidden=view!=='combos';
 document.querySelectorAll('[data-store-view]').forEach(function(link){
  if(link.dataset.storeView===view)link.setAttribute('aria-current','page');
  else link.removeAttribute('aria-current');
 });
 $('resultsTitle').textContent=onlyNew?'Lo nuevo':onlyPromos?'Promociones':'Productos';
 filter();
}
document.querySelectorAll('[data-store-view]').forEach(function(link){
 link.onclick=function(event){
  if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  var url=new URL(link.href);
  if($('search').value.trim())url.searchParams.set('q',$('search').value.trim());
  if(location.href!==url.href)history.pushState(null,'',url);
  renderStoreView();
  window.scrollTo({top:0,behavior:'instant'});
 };
});
window.addEventListener('popstate',renderStoreView);
$('catalogSearchForm').onsubmit=function(event){
 event.preventDefault();
 $('search').blur();
 applySearch();
};
var categoryPicker=$('categoryPicker');
if(typeof categoryPicker.showModal==='function'){
 var categorySelect=$('category'),categoryTrigger=$('categoryTrigger'),categoryLookup=$('categoryLookup');
 function renderCategoryChoices(){
  var query=categoryKey(categoryLookup.value).replace(/^categoria\s+/, '');
  var options=Array.from(categorySelect.options).filter(function(option){
   return categoryKey(option.textContent).includes(query);
  });
  $('categoryChoices').replaceChildren();
  options.forEach(function(option){
   var button=document.createElement('button');
   button.type='button';
   button.textContent=option.textContent;
   if(!option.value)button.classList.add('gc-category-all');
   button.setAttribute('aria-pressed',String(option.value===categorySelect.value));
   button.onclick=function(){
    if(categorySelect.value!==option.value)$('subcategory').value='';
    categorySelect.value=option.value;
    filter();
    categoryPicker.close();
   };
   $('categoryChoices').appendChild(button);
  });
  $('categoryEmpty').hidden=!!options.length;
 }
 categorySelect.hidden=true;
 categoryTrigger.hidden=false;
 categoryTrigger.onclick=function(){
  categoryLookup.value='';
  renderCategoryChoices();
  categoryPicker.showModal();

 };
 categoryLookup.oninput=renderCategoryChoices;
 categoryPicker.addEventListener('close',function(){categoryTrigger.focus({preventScroll:true});});
}
$('clearSearch').onclick=function(){
 $('search').value='';
 applySearch();
 $('search').focus({preventScroll:true});
};
function resetFilters(){
 $('category').value='';
 $('subcategory').value='';
 $('sort').value='default';
 onlyOwn=false;
 $('ownOnly').setAttribute('aria-pressed','false');
 onlyAvailable=false;
 $('inStockOnly').checked=false;
}
$('clearFilters').onclick=function(){
 resetFilters();
 filter();
 document.querySelector('.gc-search-filters summary').focus({preventScroll:true});
};
$('inStockOnly').checked=onlyAvailable;
$('inStockOnly').onchange=function(){onlyAvailable=this.checked;filter();};
$('search').addEventListener('input',function(){
 $('clearSearch').hidden=!this.value;
 clearTimeout(searchTimer);
 searchTimer=setTimeout(applySearch,140);
});$('category').addEventListener('change',function(){$('subcategory').value='';filter();});$('subcategory').addEventListener('change',filter);$('sort').addEventListener('change',filter);$('more').onclick=function(){
 var firstNew=offset;
 offset+=24;render();
 $('products').children[firstNew]?.querySelector('.gc-open-product')?.focus();
};
$('cartFloat').onclick=cartView;$('cartTop').onclick=cartView;$('closeDialog').onclick=close;$('dialog').onclick=function(event){if(event.target===$('dialog'))close();};document.addEventListener('keydown',function(event){if(!currentDialog||categoryPicker.open)return;
 if(event.key==='Escape'){close();return;}
 if(event.key==='Tab'){
  var controls=Array.from($('dialog').querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]')).filter(function(el){return el.getClientRects().length;});
  var edge=event.shiftKey?controls[0]:controls.at(-1);
  if(document.activeElement===edge){event.preventDefault();(event.shiftKey?controls.at(-1):controls[0])?.focus();}
 }});
if(window.GC_MARKS)window.GC_MARKS.applyStyles();
readCart();renderCounts();renderStoreView();renderCombos();init();
})();
