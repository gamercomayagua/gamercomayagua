/* Gamer Comayagua | Catálogo comercial. Precios públicos únicamente. */
(function(){
'use strict';
var $=function(id){return document.getElementById(id);};
var PHONE='50431517755';
try{const rates=JSON.parse(localStorage.getItem('gc-rates-v1'));if(rates&&['tigo','cod'].every(k=>window.gcFee(k,100,rates)!==null))window.GC_RECARGOS=rates}catch(e){}
var CONFIG={shipping:110,codMin:350};
var catalogReady=false;
var onlyNew=false,onlyCombos=false;
var freshItems=[],currentSupplierAdditions=[], withdrawn=new Set(), inventoryReady=false;
try{withdrawn=new Set(JSON.parse(localStorage.getItem('gc-withdrawn-v1')||'[]'));}catch(error){}
function stampedPhotos(p){return Array.isArray(p.stampedImages)?p.stampedImages:[];}
var supplierStockSnapshot=null,ownOffline=false,ownCheckedAt=0;
function showSyncNotice(){
 var el=$('gcCatalogNotice');
 if(el)el.hidden=!ownOffline;
}
var productCodes=Object.create(null);
var fixedPrices=new Set();
var supplierMarkup=Number(window.GC_SUPPLIER_MARKUP_FALLBACK)||0;
var manualSupplierPrices=Object.create(null);
var supplierEdits=new Map(),stockById=new Map();
// Fichas públicas adicionales que no se incluyen en la hoja de administración.
// Una consulta posterior del catálogo tiene prioridad. null indica falta de oferta.
const extraCheckedAt='2026-12-23T08:21:05.732Z';
const extraAvailability=Object.freeze({"3766":9,"11280":4,"11286":6,"11291":26,"11502":3,"11503":null,"11504":188,"11505":96,"11506":180,"11507":128,"11508":257,"11510":7,"11511":115});
function readConfirmedInventory(rows){
 if(!Array.isArray(rows))return false;
 let changed=false;
 for(const r of rows){
  if(!Array.isArray(r)||!Number.isFinite(r[2])||r[2]<1||r[2]>Date.now()+300000)continue;
  if(!['absent','pending'].includes(r[4])&&(!Number.isInteger(r[1])||r[1]<0))continue;
  const previous=stockById.get(String(r[0]));
  if(!previous||previous[2]<r[2]||previous[2]===r[2]&&(previous[1]!==r[1]||previous[3]!==r[3]||previous[4]!==r[4])){
   stockById.set(String(r[0]),r);changed=true;
  }
 }
 return changed;
}
function readSupplierEdits(items){
 if(!Array.isArray(items))return;
 var cards=new Map();
 items.forEach(function(item){
  if(!item||!/^[-a-zA-Z0-9_]{1,65}$/.test(item.id)||typeof item.name!=='string'||!item.name.trim()||!Array.isArray(item.images))return;
  var images=Array.from(new Set(item.images.map(cleanUrl).filter(Boolean))).slice(0,7);
  cards.set(String(item.id),{id:String(item.id),name:item.name.trim(),description:String(item.description||''),photo:images[0]||'',images:images,photoFallback:''});
 });
 supplierEdits=cards;
}
var recentProductIds=new Set(), recentProductOrder=new Map();
var incomingLink=new URLSearchParams(location.search);
var catalogRevision=new URL(document.currentScript.src).search;
var requestedProduct=incomingLink.get('producto'),requestedCategory=incomingLink.get('categoria');
var sharePages;
var pageProductId=requestedProduct;
var productPageMode=Boolean(pageProductId);
// undefined: waiting for pricing. null: original catalog settings.
var codPolicy;
function readCodPolicy(value){
 if(value===null){codPolicy=null;return}
 if(!value||!['all','only','off'].includes(value.mode)||!Array.isArray(value.ids))return;
 codPolicy={mode:value.mode,keys:new Set(value.ids)};
}
function paymentBlock(items){
 if(codPolicy===undefined)return 'Por confirmar con la tienda';
 if(!codPolicy){
  if(store.cod===false)return 'Suspendido por la tienda';
  if(store.cod==null)return 'Por confirmar con la tienda';
  return items.some(i=>i.p.cod===false)?'Un producto del pedido no admite este pago':'';
 }
 if(codPolicy.mode==='off')return 'Suspendido por la tienda';
 if(codPolicy.mode==='all')return '';
 return items.every(({p})=>codPolicy.keys.has(p.own?'own:'+String(p.id).replace(/^propio-/,''):'supplier:'+p.id))?'':'Un producto del pedido no admite este pago';
}
var store={cod:null,watermark:window.GC_BOOT_WATERMARK},selectedCatalog=new Set(),selectingCatalog=false,onlyPromos=false,onlyOwn=incomingLink.get('propios')==='1',all=[],listed=[],offset=24,cart=Object.create(null),shippingMode='national',localZone='',payMode='all',currentDialog='';
var money=function(n){return n===null||n===undefined?'Consultar precio':'L '+Number(n).toLocaleString('es-HN',{minimumFractionDigits:Number.isInteger(Number(n))?0:2,maximumFractionDigits:2});};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
var norm=function(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();};
var compact=function(s){return norm(s).replace(/\s+/g,'');};
var cleanUrl=function(v){return /^https:\/\//i.test(String(v||''))?String(v):'';};
function wholePrice(value){
 var amount=Number(value);
 return Number.isFinite(amount)&&amount>0?Math.ceil(amount):null;
}
function readCart(){try{var saved=JSON.parse(localStorage.getItem('gc-cart')||'{}');if(saved&&typeof saved==='object'&&!Array.isArray(saved)){Object.keys(saved).slice(0,100).forEach(function(id){if(/^[a-zA-Z0-9_-]{1,50}$/.test(id)){var q=Number(saved[id]);if(Number.isInteger(q)&&q>0&&q<=99)cart[id]=q;}});}}catch(e){}}
function saveCart(){try{localStorage.setItem('gc-cart',JSON.stringify(cart));}catch(e){}renderCounts();}
function renderCounts(){var n=cartItems().reduce(function(s,item){return s+item.qty;},0);$('countTop').textContent=n;$('countFloat').textContent=n;
 const amount=money(calc(cartItems(),'national').grossSubtotal);
 const top=$('cartTop');
 top.querySelector('.gc-header-cart-label').textContent=n?amount:'Mi cotización';
 top.title=n?'Subtotal sin envío '+amount:'Mi cotización';
 top.setAttribute('aria-label','Abrir mi cotización'+(n?', '+n+(n===1?' artículo':' artículos')+', subtotal sin envío '+amount:''));
 top.classList.toggle('gc-filled',n>0);
 document.querySelectorAll('.gc-order-controls').forEach(group=>group.refreshQty?.());
 const mobile=$('cartFloat');
 mobile.querySelector('.gc-app-label').textContent=n?amount:'Cotizar';
 mobile.setAttribute('aria-label','Abrir mi cotización'+(n?', subtotal sin envío '+amount:''));
 mobile.classList.toggle('gc-filled',n>0);
 mobile.title=n?'Subtotal sin envío '+amount:'Mi cotización';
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
 var snapshotDate=supplierStockSnapshot?.verifiedAt?.[p.id]||supplierStockSnapshot?.checkedAt;
 var verifiedBarcode=supplierStockSnapshot?.barcodes?.[p.id];
 if(Number.isInteger(freshStock)&&!p.own&&(!verifiedBarcode||verifiedBarcode===String(p.code||'').trim())&&(!Number.isFinite(verifiedStockAt)||verifiedStockAt<Date.parse(snapshotDate))){
  p=Object.assign({},p,{stock:freshStock,stockVerifiedAt:snapshotDate});
 }
 var observation=!p.own&&supplierStockSnapshot?.observations?.[p.id];
 if(observation){
  var productChecked=Date.parse(p.stockVerifiedAt);
  if(observation.barcode!==String(p.code||'').trim() || (Number.isFinite(productChecked)&&Date.parse(observation.at)<productChecked))observation=null;
 }
 var sample=(window.GC_STOCK_SNAPSHOT||{})[p.id];
 if(!Object.prototype.hasOwnProperty.call(p,'stock')&&sample&&Date.now()-Date.parse(sample.verifiedAt)<86400000){
  p=Object.assign({},p,{stock:sample.units,stockVerifiedAt:sample.verifiedAt});
 }
 // La revisión más reciente prevalece también al abrir una ficha desde el catálogo local.
 if(!p.own&&Object.prototype.hasOwnProperty.call(extraAvailability,p.id)&&
   !(Date.parse(p.stockVerifiedAt)>=Date.parse(extraCheckedAt))&&!(Date.parse(observation?.at)>=Date.parse(extraCheckedAt))){
  const units=extraAvailability[p.id];
  observation=units===null?{status:'unlisted',at:extraCheckedAt}:null;
  p=Object.assign({},p,{stock:units,stockVerifiedAt:extraCheckedAt,soldOut:units===null||p.soldOut===true});
 }
 var check=!p.own&&stockById.get(String(p.id));
 if(check&&!(Date.parse(p.stockVerifiedAt)>check[2]+1000)&&!(Date.parse(observation?.at)>check[2]+1000)){
  var issue=check[4],at=new Date(check[2]).toISOString();
  observation=issue?{status:issue==='absent'?'unlisted':'pending',at:at}:null;
  var stop=check[3]===1||issue==='absent'||check[1]===0;
  p=Object.assign({},p,{stock:issue?null:check[1],stockVerifiedAt:at,soldOut:stop,status:stop?'AGOTADO':'DISPONIBLE'});
 }
 var stock=p.stock===null||p.stock===undefined||p.stock===''?null:Number(p.stock);
 stock=Number.isInteger(stock)&&stock>=0?stock:null;
 var soldOut=p.soldOut===true||p.status==='AGOTADO'||stock===0;
 var freeShipping=p.freeShipping===true||p.freeShipping==='SI';
 var price=wholePrice(p.price),regularPrice=wholePrice(p.regularPrice);
 var key=p.own?'own:'+String(p.id).replace(/^propio-/,''):'supplier:'+p.id;
 var productMarkup=fixedPrices.has(key)?0:supplierMarkup;
 var vendorPrice=!p.own&&!p.storePriceOverride?confirmedVendorPrice(productCodes[p.id]):0;
 var manualPrice=!p.own&&!p.storePriceOverride?manualSupplierPrices[p.id]:null;
 var useAdjustedPrice=vendorPrice>0&&!manualPrice;
 if(manualPrice){
  price=wholePrice(manualPrice.price);
  regularPrice=wholePrice(manualPrice.regularPrice);
 }else if(useAdjustedPrice){
  price=wholePrice(Math.round(vendorPrice*100)*(10000+Math.round(productMarkup*100))/1000000);
  regularPrice=null;
 }
 var name=norm(p.name);
 var cable=/^cables?\b/.test(name)&&(
  norm(p.subcategory)==='cables'||/\b(?:usb\s*[abc]?|lightning|tipo c|type c|v8|iphone)\b/.test(name)
 );
 var applyCableMinimum=!p.own&&!p.storePriceOverride&&!useAdjustedPrice&&!manualPrice&&cable&&price!==null&&price<290;
 if(applyCableMinimum)price=290;
 if(!useAdjustedPrice){
  const adjust=value=>value===null?null:wholePrice(Math.round(value*100)*(10000+Math.round(productMarkup*100))/1000000);
  price=adjust(price);regularPrice=adjust(regularPrice);
 }
 if(regularPrice!==null&&regularPrice<=price)regularPrice=null;
 var discount=useAdjustedPrice||manualPrice||applyCableMinimum?0:Number(p.discount)||0;
 if(freeShipping&&!useAdjustedPrice){
  var shippingIncluded=110;
  if(price!==null)price+=shippingIncluded;
  if(regularPrice!==null)regularPrice+=shippingIncluded;
  if(regularPrice>price&&price!==null)discount=Math.round(100*(regularPrice-price)/regularPrice);
 }
 // El ID y el código de inventario no dependen de la ficha comercial.
 var card=!p.own&&supplierEdits.get(String(p.id));
 if(card)p=Object.assign({},p,card);
 var photos=Array.from(new Set([p.photo].concat(Array.isArray(p.images)?p.images:[]).map(cleanUrl).filter(Boolean))).slice(0,7);
 return {id:String(p.id),ref:String(p.ref||p.id),own:p.own===true,name:String(p.name),price:price,regularPrice:regularPrice,discount:discount,vendorOffer:useAdjustedPrice&&regularPrice!==null,promotion:(!useAdjustedPrice&&!manualPrice&&p.promotion===true)||regularPrice>price,cod:p.cod!==false,sku:String(p.sku||''),code:String(p.code||''),category:String(p.category||''),subcategory:String(p.subcategory||''),description:String(p.description||''),photo:photos[0]||cleanUrl(p.photo),images:photos,stampedImages:stampedPhotos(p),watermarked:stampedPhotos(p).includes(photos[0]),photoFallback:cleanUrl(p.photoFallback),freeShipping:freeShipping,soldOut:soldOut,stock:stock,stockObservation:observation||null,stockVerifiedAt:p.stockVerifiedAt?String(p.stockVerifiedAt):null};
});}
function confirmedStock(p){
 if(p.stockObservation||!Number.isInteger(p.stock)||p.stock<0||!navigator.onLine)return false;
 if(p.own)return !ownOffline&&catalogReady&&Date.now()-ownCheckedAt<180000;
 var age=Date.now()-Date.parse(p.stockVerifiedAt);
 return age>=-300000&&age<=86400000;
}
var stockRefreshPending=navigator.onLine;
function checkingUnits(p){return stockRefreshPending&&!p.own&&!p.soldOut&&!confirmedStock(p);}
function unavailableLabel(p){
 if(p.stockObservation?.status==='unlisted')return 'Sin oferta';
 if(p.stock===0&&confirmedStock(p))return 'Agotado';
 return 'No disponible';
}
function stockTone(p){
 if(p.soldOut)return 'is-out';
 return !confirmedStock(p)?'is-pending':p.stock<4?'is-low':'is-in';
}
function stockStamp(p){
 if(p.own||!p.stockVerifiedAt||!Number.isFinite(Date.parse(p.stockVerifiedAt)))return '';
 var time=new Intl.DateTimeFormat('es-HN',{timeZone:'America/Tegucigalpa',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}).format(new Date(p.stockVerifiedAt));
 return '<small class="gc-stock-time">'+(confirmedStock(p)?'Verificado · ':'Última consulta · ')+esc(time)+' · Honduras</small>';
}
const stockDate=new Intl.DateTimeFormat('es-HN',{timeZone:'America/Tegucigalpa',day:'numeric',month:'short'});
function historicStock(p){
 const date=Date.parse(p.stockVerifiedAt);
 if(p.stockObservation||!Number.isInteger(p.stock)||!Number.isFinite(date)||date>Date.now()+300000)return 'Consultar stock';
 return 'Último dato: '+p.stock+' · '+stockDate.format(date);
}
function cardStock(p){
 if(!navigator.onLine)return 'Sin conexión';
 if(checkingUnits(p)&&!p.stockObservation)return 'Verificando…';
 if(p.stockObservation?.status==='variants'&&Date.now()-Date.parse(p.stockObservation.at)<=86400000)return 'Ver variantes';
 if(p.soldOut)return unavailableLabel(p);
 if(!confirmedStock(p))return historicStock(p);
 return p.stock===1?'Última unidad':p.stock<4?'Solo quedan '+p.stock:p.stock+' disponibles';
}
function stockText(p){
 if(!navigator.onLine)return 'Sin conexión · Consultar stock';
 if(checkingUnits(p)&&!p.stockObservation)return 'Verificando existencias…';
 var observation=p.stockObservation;
 if(observation){
  var recent=Date.now()-Date.parse(observation.at)<=86400000;
  if(!recent)return 'Existencias por confirmar';
  if(observation.status==='unlisted')return 'Sin oferta publicada';
  if(observation.status==='pending')return 'Disponibilidad por confirmar';
  if(observation.status==='variants')return 'Disponible por variante: '+Object.entries(observation.variants).map(function(entry){return entry[0]+' ('+entry[1]+')';}).join(' · ');
 }
 if(p.stock===null)return p.soldOut?'No disponible':'Existencias por confirmar';
 if(!confirmedStock(p))return historicStock(p);
 if(p.soldOut)return p.stock===0?'Agotado':'Venta suspendida';
 if(p.stock===1)return 'Última unidad';
 if(p.stock<4)return 'Quedan '+p.stock+' unidades';
 return 'Disponible: '+p.stock;
}
function maxQty(p){return p.soldOut?0:confirmedStock(p)?Math.min(99,p.stock):99;}
function updateQuickAdd(button){
 var quantity=cart[button.dataset.product]||0;
 var badge=button.querySelector('.gc-quick-quantity');
 badge.hidden=true;
 var step=button.closest('.gc-qty-step');
 if(step){
  step.classList.toggle('has-qty',!!quantity);
  step.querySelector('output').textContent=quantity;
  button.disabled=quantity>=Number(button.dataset.limit);
 }
 button.setAttribute('aria-label',button.title+(quantity?' · '+quantity+' en tu cotización':''));
}
function removeUnit(id){
 if(!cart[id])return;
 if(--cart[id]<=0)delete cart[id];
 saveCart();showPhoneNav();
 if(!cart[id])toast('Producto quitado de tu cotización');
}
function add(p,quiet=false){
 p=all.find(function(item){return item.id===p.id;});
 if(p&&checkingUnits(p)){toast('Verificando existencias…');return;}
 if(!p||p.soldOut||p.price===null){toast('Este artículo debe consultarse antes de cotizar.');return;}
 if((cart[p.id]||0)>=maxQty(p)){toast('Ya agregaste la cantidad máxima disponible.');return;}
 cart[p.id]=(cart[p.id]||0)+1;saveCart();showPhoneNav();if(!quiet)toast('Agregado a tu carrito');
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
 var rows=combos.filter(function(combo){return inventoryReady&&!combo.products.some(function(entry){return withdrawn.has(String(entry[0]));})&&combo.group===comboGroup.value&&(!comboSize.value||combo.products.length===+comboSize.value);});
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
 var url=type==='categoria'&&$('subcategory').value?selectionUrl():new URL(await storeShareUrl(type,key));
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
 var settings=surface==='photos'?{...wm,opacity:wm.photoOpacity??wm.opacity}:{...wm};
 // Some saved admin configurations arrive with only the first word. Pass explicit lines so every renderer shows the full brand.
 if(/^gamer$/i.test(String(settings.text||'').trim()))settings.text='Gamer\nComayagua\n3151-7755';
 return window.GC_MARKS.markup(settings,logoUrl());
}
function alignMark(img){
 const frame=img.parentElement,mark=frame?.querySelector('.gc-watermark');
 if(!mark||!img.naturalWidth||!img.clientWidth||getComputedStyle(img).objectFit!=='contain')return;
 const ratio=Math.min(img.clientWidth/img.naturalWidth,img.clientHeight/img.naturalHeight);
 const w=img.naturalWidth*ratio,h=img.naturalHeight*ratio;
 Object.assign(mark.style,{inset:'auto',width:w+'px',height:h+'px',left:(img.offsetLeft+(img.clientWidth-w)/2)+'px',top:(img.offsetTop+(img.clientHeight-h)/2)+'px'});
}
document.addEventListener('load',function(e){if(e.target.classList?.contains('gc-product-image'))alignMark(e.target);},true);
function alignVisibleMarks(){document.querySelectorAll('.gc-product-image').forEach(alignMark);}
window.addEventListener('resize',alignVisibleMarks);
function handlePhotoError(img,p){
 if(!img)return;
 var candidates=[...new Set([p.photoFallback,...(p.images||[]),window.GC_EXPORT?.exportPhotoUrl(p.photo)].filter(x=>x&&x!==p.photo))];
 img.onerror=function(){
  if(candidates.length){img.src=candidates.shift();return;}
  const tile=img.closest('#products .product');
  if(tile&&navigator.onLine){tile.style.display='none';return;}
  var photo=img.parentElement;
  photo.querySelector('.gc-watermark')?.remove();
  var placeholder=Object.assign(document.createElement('span'),{className:'noimg',textContent:'Foto no disponible'});
  img.replaceWith(placeholder);
 };
}
function photoMarkup(p){return p.photo?'<img class="gc-product-image" data-gc-watermark-target="'+(p.watermarked?'false':'true')+'" loading="lazy" decoding="async" alt="'+esc(p.name)+'" src="'+esc(p.photo)+'">'+(p.watermarked?'':watermarkMarkup('photos')):'<span class="noimg">📦<br>Imagen no disponible</span>';}
 function productPhotos(p){return Array.from(new Set([p&&p.photo].concat(Array.isArray(p&&p.images)?p.images:[]).map(cleanUrl).filter(Boolean))).slice(0,7)}
 function productGalleryMarkup(p,photos){
  var image=photoMarkup(Object.assign({},p,{photo:photos[0]||p.photo})).replace('loading="lazy"','loading="eager"');
  var controls=photos.length>1?'<button type="button" class="gc-gallery-arrow prev" data-gallery-move="-1" aria-label="Foto anterior">‹</button><button type="button" class="gc-gallery-arrow next" data-gallery-move="1" aria-label="Foto siguiente">›</button><span class="gc-gallery-count">1 / '+photos.length+'</span>':'';
  var thumbs=photos.length>1?'<div class="gc-gallery-thumbs" aria-label="Fotos del producto">'+photos.map(function(url,index){return '<button type="button" class="gc-gallery-thumb" data-gallery-index="'+index+'" aria-label="Ver foto '+(index+1)+'" aria-pressed="'+(index===0)+'"><img loading="lazy" src="'+esc(url)+'" alt=""></button>'}).join('')+'</div>':'';
  return '<div class="gc-product-gallery"><div class="gc-detail-image gc-gallery-main">'+image+controls+'</div>'+thumbs+'</div>';
 }
 function initProductGallery(box,p,photos){
  if(photos.length<2)return;
  var image=box.querySelector('.gc-gallery-main .gc-product-image'),counter=box.querySelector('.gc-gallery-count'),index=0;
  function choose(next){index=(next+photos.length)%photos.length;image.src=photos[index];
   var frame=image.parentElement,needsMark=!(p.stampedImages||[]).includes(photos[index]);
   image.dataset.gcWatermarkTarget=String(needsMark);
   frame.querySelector('.gc-watermark')?.remove();
   if(needsMark)frame.insertAdjacentHTML('beforeend',watermarkMarkup('photos'));
   image.alt=p.name+' · Foto '+(index+1);counter.textContent=(index+1)+' / '+photos.length;handlePhotoError(image,Object.assign({},p,{photo:photos[index],photoFallback:''}));box.querySelectorAll('[data-gallery-index]').forEach(function(button){button.setAttribute('aria-pressed',String(Number(button.dataset.galleryIndex)===index));});}
  box.querySelectorAll('[data-gallery-move]').forEach(function(button){button.onclick=function(){choose(index+Number(button.dataset.galleryMove));};});
  box.querySelectorAll('[data-gallery-index]').forEach(function(button){button.onclick=function(){choose(Number(button.dataset.galleryIndex));};});
 }
function promoBadge(p){
 if(!p.promotion||p.soldOut||p.price===null)return '';
 var discount=p.discount||(p.regularPrice>p.price?Math.round(100*(p.regularPrice-p.price)/p.regularPrice):0);
 var label=!p.vendorOffer&&discount>0?'−'+discount.toLocaleString('es-HN',{maximumFractionDigits:2})+'%':'OFERTA';
 return '<span class="gc-promo-badge'+(store.promoColor==='yellow'?' gc-promo-yellow':'')+'">'+label+'</span>';
}
function productPrice(p){
 if(p.vendorOffer){
  return '<span class="gc-v-price"><span class="gc-v-offer"><span class="gc-sr-only">Precio de oferta: </span>'+money(p.price)+'</span><span class="gc-v-normal"><span class="gc-sr-only">Precio normal: </span><del>'+money(p.regularPrice)+'</del></span></span>';
 }
 return (p.regularPrice>p.price?'<del class="gc-old-price">'+money(p.regularPrice)+'</del> ':'')+money(p.price);}
var categoryGroups=new Map(),branchCounts=new Map();
var categoryIndex=new WeakMap(),storeCategoryKeys=new Set();
// La función principal del artículo tiene prioridad sobre palabras como «portátil» o «con cable».
function classifyProduct(category,sub,name){
 // Algunos accesorios llegan con etiquetas de audio del proveedor.
 if(/^(?:(?:mini|base|kit|doble|soporte) )?(?:ventilador|enfriador|cooler|disipador|base enfriadora)/.test(name)){
  if(/\b(laptop|notebook|portatil pc|pc|computadora)\b/.test(name))return 'Computación';
  if(/\b(celular(?:es)?|movil|telefono|smartphone|iphone|memo|phone)\b/.test(name))return 'Gaming';
  if(/^(mini )?ventilador/.test(name))return 'Electrodomésticos';
 }
 if(/^humidificador/.test(name))return 'Electrodomésticos';
 if(/^soporte para proyector/.test(name))return 'TV y controles';
 if(/^(tripode|soporte) (para |de )?(bocina|parlante|microfono)/.test(name))return 'Audio';
 if(/^(estuche|funda|cover) (para |de )?(airpods|audifonos)/.test(name))return 'Audio';
 if(/^(?:mini |kit de |kit |set de |doble |par de )?(?:microfon|parlante|altavoz|audif|auricular|bocina|orejera|air ?pods|earbuds|manos libres|headset|diadema bluetooth|barra de sonido|walkie talkie)/.test(name))return 'Audio';
 if(/^(teclado|mouse|monitor (gaming|gamer|para pc)|keyboard|mini teclado|set de teclado)/.test(name))return 'Computación';
 if(/^(cover |cobertor |funda )(?!para (tv|moto|carro|almohada|ventilador|dedos))/.test(name)&&/iphone|samsung|magsafe|antigolpe|silicon|redmi|xiaomi|\bip\s*\d/.test(name))return 'Cobertores';
 if(/^(hervidor|licuadora|freidora|batidora|cafetera|aspiradora|ventilador de pedestal)/.test(name))return 'Electrodomésticos';
 if(/^(picador|afilador de cuchillos|cortador de verduras)/.test(name))return 'Cocina y comedor';
 if(/^(cosmetiquera|exfoliante|rasuradora|secador de cabello|plancha de cabello)/.test(name))return 'Cuidado personal';
 if(/^(?:camara (?:ip|wifi|de seguridad)|dvr |nvr )/.test(name))return 'Cámaras y seguridad';
 const seasonal=category==='producto de temporada';
 if(/mobilador|^kit gamer|^kit personalizado|^dedales|^gatillos|^gamepad|^(enfriador|cooler) (memo|para celular)|^ventilador para celular|^guantes hilo de plata/.test(name)||/^(mobilador|dedales|articulos gamer|kit gamer|kit personalizado|combos)$/.test(category))return 'Gaming';
 if(/^(microfonos|audifonos para celulares|audifonos bluetooth|orejeras)$/.test(sub)||/^(parlantes|audifonos|bocinas|microfonos|audio)$/.test(category))return 'Audio';
 if(/navidad|navii?den/.test(name+' '+sub)||seasonal&&/arbol|guirnalda|^bola|^adorno|cascada|lineas|lineal|led|foco|luz manguera|figuras? (de )?neon|estrella|^92l/.test(name))return 'Navideño';
 if(sub==='escolar'||/^agenda 20|mochila escolar/.test(name)||seasonal&&/mochila|boligraf|lapiz|lapices|borrador|resaltador|corrector|cinta adhesiva|exactos|geometria|marcador|regla|tijera|cuaderno|utiles escolares/.test(name))return 'Escolar';
 if(sub==='verano'||/^(paragua|base para paragua|cooler plastico)/.test(name)||seasonal&&/flotante|flotador|inflable|player[ao]|pelota|piscina|tranpolin/.test(name))return 'Verano';
 if(sub==='cobertores')return 'Cobertores';
 if(/^(vidrios|hidrogel)$/.test(sub))return 'Protectores de pantalla';
 if(category==='camaras y seguridad')return 'Cámaras y seguridad';
 if(category==='parlantes'||/^(parlante|bocina|radio recargable)/.test(name))return 'Audio';
 if(/^reloj(es)?$/.test(category)||/^(reloj|smart ?watch)\b/.test(name))return 'Relojes';
 if(/^(controles|video juego|carro)$/.test(sub)&&/consola|play [345]|xbox|nintendo|control gamer|juego de video|game 500|player game/.test(name))return 'Gaming';
 if(sub==='controles'||sub==='televisor'||/^cover para tv/.test(name)||sub==='accesorios para tv'&&!/^cable/.test(name))return 'TV y controles';
 if(sub==='accesorios para reparacion'||/^sunchos|^navaja|^escalera/.test(name))return 'Herramientas y reparación';
 if(/^power bank|bateria power bank/.test(name))return 'Cargadores';
 if(/^regleta|^extension electrica/.test(name)||/^(extensiones y protectores de voltaje|baterias)$/.test(sub)&&!/cargador/.test(name))return 'Electricidad y baterías';
 if(/^(cargador|kit cargador|juego de cargador|base de cargador)/.test(name)||sub==='cargadores'||/^cargador/.test(category))return 'Cargadores';
 if(/^(bola de yoga|bicicleta|patineta)/.test(name))return 'Deportes';
 if(sub==='carro'||sub==='triciclo y patinetas'||/^cometas? |^juego con proyector/.test(name))return 'Juguetes y entretenimiento';
 if(sub==='accesorios para carro'||category==='automotriz'||/^(abanico carro|funda para moto)|\b(para|de) (carro|auto|moto|vehiculo)\b/.test(name))return 'Automotriz';
 if(/^(llaver|maleta|cangurera|cofre joyero|collar de acero)/.test(name))return 'Llaveros y accesorios';
 if(/^(cuerda (de|para) celular|pop socket|expansor de pantalla|soporte para tablet|tripode selfie)/.test(name)||sub==='holders')return 'Accesorios para celulares';
 if(/^celular /.test(name)||category==='celular')return 'Celulares';
 if(/^(porta cepillo|raqueta mata|mata mosquito|mata insectos|petate plastico)/.test(name))return 'Hogar';
 if(/^(lampara de mesa|aro de luz)/.test(name))return 'Iluminación';
 if(category==='iluminacion')return 'Iluminación';
 if(/^(cuidado personal|belleza)$/.test(category))return 'Cuidado personal';
 if(/^(electrodomesticos|lavadora)$/.test(category))return 'Electrodomésticos';
 if(sub==='mascotas'||/\b(mascotas?|perros?|gatos?)\b/.test(name))return 'Mascotas';
 if(/^(cocina|termos)$/.test(category)||category==='hogar'&&(/cocina|ollas|sartenes|vajillas|plato|taza|vaso|bowl|termos|viandas|calderos/.test(sub)||/^(batidor|colador|condimentero|cucharon|escurridor|exprimidor|horquillero|jarra|moledor|palillos|plato\b|porta (cubiertos|vasos)|servilletero|taza|termo|tetera|vaso|lonchera)/.test(name)))return 'Cocina y comedor';
 if(category==='hogar')return 'Hogar';
 if(seasonal)return 'Temporada';
 if(/^(audif|auricular|orejera|airpods|estuche para air|manos libres|headset)/.test(name)||/^(microfonos|audifonos para celulares|audifonos bluetooth|orejeras)$/.test(sub)||category==='audio')return 'Audio';
 if(/^(mouse|teclado|mini teclado|set de teclado|lector de memoria|mini impresora|repetidor wifi|switch ethernet|adaptador (de red|wifi|usb wifi))/.test(name))return 'Computación';
 if(/^(cables?|adaptador|otg|hub)\b/.test(category)||sub==='cables'||/^(cable|adaptador|otg|hub|convertidor|acoplador|extensor hdmi|descripcion cable)\b/.test(name))return 'Cables y adaptadores';
 if(/^(accesorios para computadora|memorias|calculadoras)$/.test(sub)||/\b(mouse|mousepad|teclado|keyboard|computadora|laptop|memoria|microsd|impresora)\b/.test(name+' '+category))return 'Computación';
 if(/vidrio templado|protector de pantalla|hidrogel/.test(name))return 'Protectores de pantalla';
 if(/gamer|gaming|coolers?/.test(category)||sub==='video juego'||/consola|videojuego|control gamer/.test(name))return 'Gaming';
 if(category==='entretenimiento')return 'Juguetes y entretenimiento';
 if(/accesorios para celulares|soporte/.test(category))return 'Accesorios para celulares';
 return 'Tecnología y otros';
}
const gcClasses=new Map();
function gcManual(p){return gcClasses.get(p.own?'own:'+String(p.id).replace(/^propio-/,''):'supplier:'+p.id)}
function gcReadClasses(rows){
 if(!Array.isArray(rows))return;
 gcClasses.clear();searchIndex=new WeakMap();
 for(const row of rows){
  if(!row||typeof row.key!=='string'||typeof row.c!=='string'||typeof row.s!=='string'||!Array.isArray(row.t))continue;
  const c=row.c.trim(),s=row.s.trim(),t=[...new Set(row.t.filter(v=>typeof v==='string'&&v.trim()).map(v=>v.trim()))];
  if(c&&s&&c.length<=80&&s.length<=80&&t.length<=20&&![c,s,...t].some(v=>/[<>]/.test(v)))gcClasses.set(row.key,{key:row.key,c,s,t});
 }
}
try{gcReadClasses(JSON.parse(localStorage.getItem('gc-classes-1')))}catch(e){}
function categoryName(p){
 if(gcManual(p))return gcManual(p).c;
 if(!categoryIndex.has(p))categoryIndex.set(p,classifyProduct(norm(p.category),norm(p.subcategory),norm(p.name)));
 return categoryIndex.get(p);
}
function categoryKey(value){
 return norm(value).replace(/\bnavid(?:ad|en[oa]s?)\b/g,'navideno');
}
function categoryMatches(p,label){
 var key=categoryKey(label);
 if(gcManual(p))return key===categoryKey(gcManual(p).c);
 if(key==='audifonos y audio'||key==='parlantes y bocinas')return categoryName(p)==='Audio'&&(key!=='parlantes y bocinas'||subcategoryName(p)==='Parlantes');
 return key===categoryKey(categoryName(p))||(!storeCategoryKeys.has(key)&&key===categoryKey(p.category));
}
function subcategoryName(p){
 if(gcManual(p))return gcManual(p).s;
 var category=categoryName(p),name=norm(p.name),sub=norm(p.subcategory);
 if(category==='Iluminación'){
  if(/^aro de luz/.test(name))return 'Aros de luz';
  if(/^lampara de mesa/.test(name))return 'Lámparas de mesa';
  if(sub==='cintas led')return 'Cintas LED';
 }
 if(category==='Cuidado personal'&&sub==='basculas')return 'Básculas';
 if(category==='Gaming'){
  if(/mobilador/.test(name))return 'Kits Mobilador';
  if(/dedales|guantes/.test(name))return 'Dedales y guantes';
  if(/enfriador|cooler|ventilador|disipador/.test(name))return 'Enfriadores para celular';
  if(/gatillos|control|gamepad/.test(name))return 'Controles y gatillos';
  return /kit/.test(name)?'Kits y accesorios gamer':'Consolas y videojuegos';
 }
 if(category==='TV y controles')return /proyector/.test(name)?'Proyectores y accesorios':sub==='televisor'?'Televisores':/control|remote/.test(name)?'Controles remotos':/soporte/.test(name)?'Soportes para TV':'Accesorios de TV';
 if(category==='Deportes')return /bicicleta/.test(name)?'Bicicletas':/patineta/.test(name)?'Patinetas':'Yoga';
 if(category==='Herramientas y reparación')return /soldar|estano|multimetro/.test(name)?'Electrónica y soldadura':'Herramientas';
 if(category==='Llaveros y accesorios')return /^llaver/.test(name)?'Llaveros':/maleta|cangurera/.test(name)?'Maletas y cangureras':'Accesorios personales';
 if(category==='Juguetes y entretenimiento')return sub==='carro'||/triciclo|scooter|montable/.test(name)?'Vehículos infantiles':/ajedrez/.test(name)?'Juegos de mesa':'Juguetes';
 if(category==='Accesorios para celulares')return /tripode/.test(name)?'Trípodes':/cuerda/.test(name)?'Correas para celular':/pop socket/.test(name)?'PopSockets':/expansor/.test(name)?'Amplificadores de pantalla':'Soportes';
 if(category==='Temporada')return 'Regalos y celebraciones';
 if(category==='Verano')return /paragua/.test(name)?'Paraguas y sombrillas':/hielera|cooler/.test(name)?'Hieleras':/flot|piscina|inflable|salvavidas|surf|buceo/.test(name)?'Piscinas y flotadores':'Accesorios de playa';
 if(category==='Escolar')return /mochila/.test(name)?'Mochilas':/agenda|cuaderno/.test(name)?'Agendas y cuadernos':/lapiz|lapices|boligrafo|marcador|resaltador/.test(name)?'Escritura y dibujo':'Útiles escolares';
 if(category==='Electricidad y baterías')return /bateria/.test(name)?'Pilas y baterías':/protector/.test(name)?'Protectores de voltaje':/generador/.test(name)?'Generadores':'Extensiones y regletas';
 if(category==='Relojes')return /pared/.test(name)?'Relojes de pared':sub==='accesorios'?'Correas y accesorios':/smart|inteligente/.test(name+' '+sub)?'Relojes inteligentes':/digital/.test(name+' '+sub)?'Relojes digitales':'Relojes analógicos';
 if(category==='Cobertores'){
  if(/\bip\s*(?:\d|xr|xs|x\b)|iphone/.test(name))return 'iPhone';
  if(/redmi|xiaomi|\brm\s*(?:\d|note)|red note|poco /.test(name))return 'Xiaomi y Redmi';
  if(/samsung|galaxy|\b[as]\d{2}/.test(name))return 'Samsung';
  if(/motorola|moto |\bg[0-9]+ power/.test(name))return 'Motorola';
  if(/tecno|spark go/.test(name))return 'Tecno';
  if(/huawei|honor/.test(name))return 'Huawei y Honor';
  if(/otterbox|antigolpe/.test(name))return 'Otros antigolpe';
  if(/magsafe|carga inalambrica/.test(name))return 'Magnéticos y carga inalámbrica';
  return 'Otros modelos';
 }
 if(category==='Hogar'){
  if(/basurero|trapeador|limpieza|escoba|balde|basura|recogedor/.test(name))return 'Limpieza';
  if(/jabonera|urinario|porta cepillo/.test(name))return 'Baño';
  if(/alfombra|cortina|mantel|sabana|edredon|almohada|cojin|forro/.test(name))return 'Textiles y alfombras';
  if(/organiza|estante|gancho|canasta|percha|cesto|zapater|tendedero/.test(name)||sub==='organizador')return 'Organización';
  if(/silla|mesa |banco plastico/.test(name))return 'Muebles';
  if(/macet|manguera|cesped|jardin|rociador/.test(name))return 'Jardín';
  if(/mosquit|mata insectos/.test(name))return 'Control de insectos';
  return 'Accesorios del hogar';
 }
 if(category==='Cocina y comedor'){
  if(/termos|termica/.test(sub)||/^termo/.test(name))return 'Termos y botellas';
  if(/vianda|lonchera|recipiente/.test(name+' '+sub))return 'Recipientes y loncheras';
  if(/sarten|caldero|ollas/.test(sub))return 'Ollas y sartenes';
  if(/taza|vaso|jarra/.test(sub+' '+name))return 'Tazas, vasos y jarras';
  if(/plato|vajilla|bowl/.test(sub)||/^plato /.test(name))return 'Platos y vajillas';
  if(/escurridor|horquillero|porta cubiertos/.test(name))return 'Organización de cocina';
  return 'Utensilios de cocina';
 }
 if(category==='Navideño'){
  if(/\bestrellas?\b/.test(name))return 'Estrellas';
  if(/^(?:arbol(?:es)?\b|lluvia estilo arbol)/.test(name))return 'Árboles';
  if(/\b(?:luces?|focos?|leds?|lluvia|cascada|bombillos?|lineal)\b/.test(name))return 'Luces navideñas';
  if(/adorno|esferas?|bolas?|flores?|guirnaldas?|monos/.test(name))return 'Adornos';
  if(/bolsa|regalo/.test(name))return 'Bolsas de regalo';
  return 'Otros navideños';
 }
 if(category==='Audio'){
  if(/^(radio\b|walkie|mini radio\b)/.test(name))return 'Radios';
  if(/^(soporte|tripode)/.test(name))return 'Accesorios de audio';
  if(/^(audif|auricular|orejera|air ?pods|headset|earbuds|manos libres)/.test(name))return 'Audífonos';
  if(/^(estuche|funda|cover)|tripode|soporte para (parlante|microfono)/.test(name))return 'Accesorios de audio';
  if(/^(parlante|bocina|altavoz|mini parlante|mini bocina)/.test(name)||/bocina recargable|columnas/.test(sub))return 'Parlantes';
  if(/microfon/.test(sub)||/microfon/.test(name)&&!/audif|orejera|headset|auricular/.test(name))return 'Micrófonos';
  if(/radio|walkie/.test(name+' '+sub))return 'Radios';
  if(/barra de sonido|mini componente/.test(name+' '+sub))return 'Equipos de sonido';
  if(/parlante|bocina|altavoz/.test(name+' '+norm(p.category)))return 'Parlantes';
  return 'Audífonos';
 }
 if(category==='Cámaras y seguridad')return /kit|dvr|nvr/.test(name)?'Grabadores y kits':/cable/.test(sub)?'Cableado':/acceso/.test(sub)?'Control de acceso':/complemento/.test(sub)?'Instalación':'Cámaras';
 if(category==='Cuidado personal'){
  if(/exfoliante|cosmetiquera|espejo|maquillaje/.test(name))return 'Belleza y maquillaje';
  if(/rasur|afeit|cortadora|barber|trimmer/.test(name))return 'Barbería y afeitado';
  if(/secador|rizador|plancha|cabello/.test(name+' '+sub))return 'Cabello';
  if(/lente/.test(name+' '+sub))return 'Lentes';
  return 'Cuidado e higiene';
 }
 if(category==='Electrodomésticos'){
  if(/humidificador|ventilador|abanico|aire acondicionado|enfriador de aire/.test(name+' '+sub))return 'Ventilación y clima';
  if(/lavadora|plancha|aspiradora/.test(name+' '+sub))return 'Lavado y limpieza';
  if(/microondas|horno|estufa|freidora|arrocera/.test(name+' '+sub))return 'Cocción';
  if(/licuadora|batidora|picadora/.test(name+' '+sub))return 'Licuadoras y batidoras';
  if(/cafe|tetera|hervidor|dispensador/.test(name+' '+sub))return 'Café y bebidas';
  if(/refriger|congelador/.test(name+' '+sub))return 'Refrigeración';
  return 'Pequeños electrodomésticos';
 }
 if(category==='Iluminación')return /solar/.test(name+' '+sub)?'Luces solares':/bombillo|foco/.test(name+' '+sub)?'Bombillos':/linterna|de mano/.test(name+' '+sub)?'Linternas':/decorativ|neon/.test(name+' '+sub)?'Decoración':/recargable/.test(name)?'Lámparas recargables':'Lámparas y focos';
 if(category==='Celulares')return /iphone/.test(name)?'iPhone':/samsung/.test(name)?'Samsung':'Otros celulares';
 if(category==='Computación'&&/^monitor/.test(name))return 'Monitores';
 return otherType(p,category,name,sub);
}
const featureCache=new WeakMap();
let chosenFeatures=[],featureScope='';
function features(p){
 if(gcManual(p))return gcManual(p).t;
 if(featureCache.has(p))return featureCache.get(p);
 const group=categoryName(p),sub=subcategoryName(p),n=norm(p.name),raw=norm(p.subcategory);
 const t=n+' '+(p.own?norm(p.description).slice(0,250):'');
 const a=[],add=(label,yes)=>{if(yes)a.push(label)};
 const hp=sub==='Audífonos',peripheral=['Mouse','Teclados'].includes(sub);
 const wireless=/\b(inalambric\w*|wireless|bluetooth|bluethoot|bluethooth|tws|air ?pods|galaxy buds|sin cable|2 4 ?g(?:hz)?)\b/.test(n)||hp&&raw==='audifonos bluetooth'&&!/con cable|alambrico|tipo c|usb c/.test(n);
 const typeC=/\b(usb|tipo|type) ?c\b|de cable tc\b/.test(n);
 const jack=/\b3 5 ?mm\b|\b3 5$|\bjack 3 5\b|\baux 3 5\b/.test(n);
 const lightning=/lightning|lighning/.test(n);
 if(peripheral||group==='Audio'){
  add('Inalámbricos',wireless);
  add('Con cable',/\b(con cable|de cable|alambricos?|wired|wire keyboard)\b/.test(t)||hp&&(jack||!wireless&&(typeC||lightning)));
  add('Bluetooth',/bluetooth|bluethoot|bluethooth/.test(n+' '+raw)&&wireless);
  add('2.4 GHz',/\b2 4 ?g(hz)?\b/.test(n));
  add('Gamer',/\b(gamer|gamers|gaming)\b/.test(t));
 }
 if(hp){
  add('In-Ear',/\bin ?ear\b|intraauricular|air ?pods pro/.test(t));
  add('Diadema',/diadema|orejera|headset|\b(on|over) ?ear\b/.test(n+' '+raw));
  add('On-Ear',/\bon ?ear\b|supraaural/.test(t));
  add('Over-Ear',/\bover ?ear\b|circumaural/.test(t));
  add('Con micrófono',/\bmicrofono\b/.test(t));
 }
 if(hp||peripheral||['Cables y adaptadores','Cargadores'].includes(group)||sub==='Micrófonos'){
  add('USB-C',typeC&&(!hp||!wireless));
  add('Jack 3.5 mm',jack);
  add('Lightning',lightning&&(!hp||!wireless));
  add('Micro USB',/micro ?usb/.test(n));
  add('USB',peripheral&&/\busb\b(?! c\b)/.test(n));
 }
 if(peripheral){
  add('Ergonómico',/ergonomic/.test(t));
  add('RGB',/\brgb\b/.test(t));
  add('Con iluminación',/rgb|luces|retroilumin/.test(t));
  add('Mecánico',/\bmecanic[oa]\b/.test(n));
  add('Teclado + mouse',/mouse/.test(n)&&sub==='Teclados');
 }
 if(sub==='Parlantes'||sub==='Micrófonos'){
  add('Recargables',/recargable/.test(n+' '+raw));
  add('Con micrófono',sub==='Parlantes'&&/microfono/.test(n));
  add('De solapa',/solapa/.test(n));
 }
 if(group==='Cargadores'||group==='Cables y adaptadores'){
  add('Carga rápida',/carga rapida|fast charg|quick charg/.test(n));
  for(const w of [20,25,30,45,60,65,100])add(w+' W',new RegExp('\\b'+w+' ?w\\b').test(n));
 }
 if(group==='Cámaras y seguridad'||group==='Iluminación'||group==='Electrodomésticos'||group==='Computación'){
  add('Wi-Fi',/wi ?fi/.test(n));add('Recargables',/recargable/.test(n));add('Solares',/\bsolar\b/.test(n));
 }
 featureCache.set(p,a);return a;
}
function featureUrl(url){
 const sub=$('subcategory').value;
 if(sub)url.searchParams.set('subcategoria',sub);
 for(const v of chosenFeatures)url.searchParams.append('tipo',v);
 return url;
}
function selectionUrl(){
 const url=new URL('./',location.href);
 url.searchParams.set('categoria',$('category').value);
 for(const id of ['gcMin','gcMax','gcQtyMin','sort']){
  const val=$(id).value;if(val&&val!=='default')url.searchParams.set(id,val);
 }
 if($('gcFree').checked)url.searchParams.set('gratis','1');
 if(onlyAvailable)url.searchParams.set('disponibles','1');
 if(showSoldOut)url.searchParams.set('agotados','1');
 if($('search').value.trim())url.searchParams.set('q',$('search').value.trim());
 if(onlyOwn)url.searchParams.set('propios','1');
 if(onlyNew||onlyPromos)url.searchParams.set('vista',onlyNew?'nuevo':'promociones');
 return featureUrl(url);
}
function refineFeatures(rows,cat,sub){
 const panel=$('gcFeatures'),scope=cat+'|'+sub;
 if(scope!==featureScope){chosenFeatures=[];featureScope=scope;}
 panel.hidden=true;
 if(!cat||!sub)return rows;
 const counts=new Map();
 for(const p of rows){
  const tags=features(p);
  if(chosenFeatures.every(x=>tags.includes(x)))for(const tag of tags)counts.set(tag,(counts.get(tag)||0)+1);
 }
 const order=['Inalámbricos','Con cable','Bluetooth','2.4 GHz','USB-C','Jack 3.5 mm','Lightning','In-Ear','Diadema','On-Ear','Over-Ear'];
 const labels=[...new Set([...chosenFeatures,...counts.keys()])].sort((a,b)=>(order.includes(a)?order.indexOf(a):99)-(order.includes(b)?order.indexOf(b):99));
 if(!labels.length)return rows;
 panel.hidden=false;
 $('gcResetTypes').hidden=!chosenFeatures.length;
 const buttons=$('gcFeatureBtns'),sig=JSON.stringify([scope,chosenFeatures,[...counts]]);
 if(buttons.dataset.key!==sig){
  buttons.dataset.key=sig;buttons.replaceChildren();
  for(const label of labels){
   const on=chosenFeatures.includes(label),b=document.createElement('button');
   b.type='button';b.setAttribute('aria-pressed',String(on));b.dataset.tag=label;
   if(!on&&!counts.has(label)){b.disabled=true;b.title='Sin modelos con este ajuste confirmado';}
   b.textContent=(on?'✓ ':'')+label;
   const count=document.createElement('small');count.textContent=counts.get(label)||0;b.append(count);
   b.onclick=()=>{
    chosenFeatures=on?chosenFeatures.filter(x=>x!==label):chosenFeatures.concat(label);
    filter();[...buttons.children].find(x=>x.dataset.tag===label)?.focus({preventScroll:true});
   };
   buttons.append(b);
  }
 }
 return chosenFeatures.length?rows.filter(p=>chosenFeatures.every(v=>features(p).includes(v))):rows;
}
$('gcResetTypes').onclick=()=>{chosenFeatures=[];filter();$('gcFeatureBtns').firstElementChild?.focus({preventScroll:true})};
$('gcCopyTypes').onclick=async()=>{
 const url=selectionUrl().href;
 try{await navigator.clipboard.writeText(url);toast('Enlace copiado para el cliente');}
 catch(e){window.prompt('Copiá el enlace',url);}
};
function otherType(p,category,name,sub){
 if(category==='Computación'){
  if(/teclado|keyboard/.test(name))return 'Teclados';
  if(/mouse ?pad/.test(name))return 'Mousepads';
  if(/(^| )mouse( |$)/.test(name))return 'Mouse';
  if(/wifi|wi fi|ethernet|adaptador de red/.test(name))return 'Redes y Wi-Fi';
  if(/captur|video capture/.test(name))return 'Capturadoras de video';
  if(/impresora/.test(name))return 'Impresoras';
  if(/microsd|memoria/.test(name+' '+sub))return 'Memorias y almacenamiento';
  if(/cooler|ventilador|enfriador|disipador|base enfriadora/.test(name))return 'Enfriamiento';
  if(/calculadora/.test(name+' '+sub))return 'Calculadoras';
  return 'Accesorios de computación';
 }
 if(category==='Cargadores')return /power bank/.test(name)?'Baterías externas':/carro|auto|fm/.test(name)?'Cargadores para carro':/reloj|iwatch/.test(name)?'Para reloj':/inalambrico|magnetico/.test(name)?'Inalámbricos':'Cargadores de pared';
 if(category==='Cables y adaptadores')return /hub/.test(name)?'Hubs USB':/otg/.test(name)?'Adaptadores OTG':/adaptador|convertidor|extensor|acoplador/.test(name)?'Adaptadores y convertidores':/hdmi|vga|rca|auxiliar|audio/.test(name)?'Audio y video':/de red|ethernet/.test(name)?'Cables de red':'Carga y datos';
 if(category==='Protectores de pantalla')return /hidrogel/.test(name+' '+sub)?'Hidrogel':/camara/.test(name)?'Protectores de cámara':/tablet/.test(name)?'Vidrios para tablet':'Vidrios templados';
 if(category==='Automotriz')return /camara|dash cam|monitor|pantalla/.test(name)?'Cámaras y pantallas para carro':/holder|soporte/.test(name)?'Soportes para celular':/player|radio|receptor/.test(name)?'Audio para carro':'Accesorios para vehículos';
 if(category==='Parlantes y bocinas')return /tripode|soporte/.test(name)?'Trípodes y soportes':/microfono/.test(name)?'Con micrófono':/radio/.test(name+' '+sub)?'Radios':'Parlantes y bocinas';
 if(category==='Mascotas')return /cama/.test(name)?'Camas para mascotas':/collar/.test(name)?'Collares para mascotas':'Accesorios para mascotas';
 const label=String(p.subcategory||'').trim();
 return label && sub!==norm(category)?label.charAt(0).toUpperCase()+label.slice(1).replace('ampara','ámpara'):'Otros';
}
function searchSubcategory(words){
 var phrase=words.join(' ');
 if(words.includes('navideno')&&/\b(?:luces?|focos?|leds?|lluvia|cascada)\b/.test(phrase))return ['Navideño','Luces navideñas',/^(?:navideno|luces?|focos?|leds?|lluvia|cascada)$/];
 if(!/\b(?:audifonos?|auriculares?)\b/.test(phrase))return null;
 var target=/lightning|lighning/.test(phrase)?'Lightning':/\b(?:usb|tipo|type) c\b/.test(phrase)?'USB-C':/inalambric|bluetooth/.test(phrase)?'Inalámbricos':/\b(?:con )?cable\b/.test(phrase)?'Con cable':'';
 return target?['Audio',target,/^(?:audifonos?|auriculares?|lightning|lighning|usb|tipo|type|c|inalambricos?|inalambricas?|bluetooth|con|cable)$/]:null;
}
function syncSubcategories(category){
 var select=$('subcategory'),selected=select.value;
 var labels=category?(categoryGroups.get(category)||[...new Set(all.filter(p=>categoryMatches(p,category)).map(subcategoryName))]):[];
 select.replaceChildren(new Option('Todas las subcategorías',''),...labels.map(function(label){return new Option(label,label);}));
 select.value=labels.includes(selected)?selected:'';
 $('subcategoryField').hidden=labels.length<2&&!select.value;
 const branches=$('gcBranches');
 branches.hidden=!category||!labels.length;
 if(!branches.hidden){
  const counts=branchCounts.get(category),current=select.value,signature=JSON.stringify([category,labels,current,counts&&[...counts]]);
  if(branches.dataset.view!==signature){
   branches.dataset.view=signature;branches.replaceChildren();
   for(const label of ['',...labels]){
    const b=document.createElement('button');b.type='button';b.textContent=label||'Todo · '+category;
    if(counts?.has(label)){
     const amount=document.createElement('span');amount.textContent=counts.get(label);
     amount.setAttribute('aria-hidden','true');b.append(amount);
     b.title=counts.get(label)+' productos en el catálogo';
    }
    b.setAttribute('aria-pressed',String(current===label));
    b.onclick=()=>{select.value=label;filter();branches.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})};
    branches.append(b);
   }
   const active=branches.querySelector('[aria-pressed=true]');
   requestAnimationFrame(()=>{if(active?.isConnected)branches.scrollLeft=active.offsetLeft-branches.offsetLeft-12});
  }
 }
 return select.value;
}
var searchIndex=new WeakMap();
function searchKey(value){return compact(value).replace(/(s[0-9]{2})ultra/g,'$1u');}
function searchWords(value){
 return categoryKey(value).replace(/^categoria\s+/, '').replace(/\bs\s*(\d{2})\s*(?:ultra|u)\b/g,'s$1u')
  .replace(/(\d)\s+(?=w\b|mah\b|gb\b)/g,'$1').replace(/\bkeyboards?\b/g,'teclado').replace(/\bheadphones?\b/g,'audifono').replace(/\bearphones?\b/g,'audifono').replace(/\bheadsets?\b/g,'audifono')
  .replace(/\binalambric[oa]s?\b/g,'inalambrico').replace(/\b(?:type|tipo) c\b/g,'usb c')
  .replace(/\b(enfriadores|coolers?|disipadores?)\b/g,'enfriador').replace(/\bventiladores\b/g,'ventilador').replace(/\bcelulares\b/g,'celular')
  .replace(/\bteclados\b/g,'teclado').replace(/\bmousepads\b/g,'mousepad').replace(/\bcomputadoras\b/g,'computadora').replace(/\blaptops\b/g,'laptop').replace(/\bportatiles\b/g,'portatil').replace(/\bmemorias\b/g,'memoria').replace(/\bcargadores\b/g,'cargador').replace(/\bcables\b/g,'cable').replace(/\badaptadores\b/g,'adaptador').replace(/\baudifonos\b/g,'audifono').replace(/\bauriculares\b/g,'auricular').replace(/\bmicrofonos\b/g,'microfono').replace(/\bbocinas\b/g,'bocina').replace(/\bparlantes\b/g,'parlante').replace(/\brelojes\b/g,'reloj').replace(/\bmascotas\b/g,'mascota').split(' ').filter(Boolean);
}
function searchCategoryIntent(words){
 var groups=new Set();
 words.forEach(function(word){
  if(/^(teclado|mouse|mousepad|computadora|laptop|memoria|microsd|calculadora)$/.test(word))groups.add('Computación');
  else if(/^(audifono|auricular|headset|orejera|microfono)$/.test(word))groups.add('Audio');
  else if(/^cargador$/.test(word))groups.add('Cargadores');
  else if(/^(cable|adaptador|otg|hub)$/.test(word))groups.add('Cables y adaptadores');
  else if(/^(vidrio|hidrogel)$/.test(word))groups.add('Protectores de pantalla');
  else if(/^(bocina|parlante|radio)$/.test(word))groups.add('Audio');
  else if(/^(reloj|smartwatch)$/.test(word))groups.add('Relojes');
  else if(/^(perro|gato|mascota)$/.test(word))groups.add('Mascotas');
 });
 return groups.size===1?groups.values().next().value:'';
}
const gcCodeIndex=new WeakMap();
function displayedCodeScore(p,key){
 if(!key)return 0;
 var code=displayProductCode(p);
 let cached=gcCodeIndex.get(p);
 if(!cached||cached.code!==code){cached={code,short:compact(code)};gcCodeIndex.set(p,cached)}
 if(cached.short===key)return 8;
 const series=key.match(/^mobilador(?:v)?(\d+)$/);
 if(series&&cached.short==='mobilador'+String(Number(series[1])).padStart(3,'0'))return 8;
 if(!/^gc[0-9]{3,}/.test(key))return 0;
 var parts=code.split(/\s+\/\s+/).map(compact);
 if(parts.includes(key))return 8;
 return parts.some(function(part){return part.startsWith(key);})?6:0;
}
function searchEntry(p){
 var entry=searchIndex.get(p);
 if(!entry){
  var name=norm(p.name),codes=[p.sku,p.code,p.ref].map(searchKey),taxonomy=searchWords(categoryName(p)+' '+subcategoryName(p)).join(' ');
  if(subcategoryName(p)==='Enfriadores para celular')taxonomy+=' ventilador enfriador celular';
  taxonomy+=' '+searchWords(features(p).join(' ')).join(' ');
  var nameWords=name.split(' ');
  entry={name:name,nameCompact:compact(name),nameWords:nameWords,codes:codes,taxonomy:taxonomy.split(" ")};
  searchIndex.set(p,entry);
 }
 return entry;
}
function warmSearch(rows){
 if(!window.requestIdleCallback)return;
 let i=0;
 function next(deadline){
  if(rows!==all)return;
  let limit=60;
  while(i<rows.length&&limit--&&deadline.timeRemaining()>2)searchEntry(rows[i++]);
  if(i<rows.length)requestIdleCallback(next);
 }
 requestIdleCallback(next);
}
function searchScore(p,words,key){
 var match=displayedCodeScore(p,key);
 if(match)return match;
 if(/^mobiladorv?\d+$/.test(key)&&/^MOBILADOR-\d+$/.test(displayProductCode(p)))return 0;
 var entry=searchEntry(p);
 if(entry.name===norm(key)||entry.codes.includes(searchKey(key)))return 5;
 var compactQuery=compact(key);
 if(compactQuery&&entry.nameCompact.includes(compactQuery))return 5;
 if(entry.name.startsWith(norm(key)+' '))return 4;
 if(words.every(function(word){return entry.nameWords.some(function(nameWord){return nameWord===word||(word.length>=2&&nameWord.startsWith(word));});}))return 3;
 if(words.every(function(word){return entry.taxonomy.includes(word);}))return 1;
 return 0;
}
var searchTimer,onlyAvailable=incomingLink.get('disponibles')==='1',showSoldOut=incomingLink.get('agotados')==='1';
// Rotate the unfiltered storefront once per page load, not on each render.
var frontOrder=new Map(),homeRanks=new Map(),previousHomeFront={};
try{previousHomeFront=JSON.parse(sessionStorage.getItem('gc-home-front')||'{}')||{};}catch(error){}
function homeRank(p){
 if(!homeRanks.has(p.id))homeRanks.set(p.id,Math.random());
 return homeRanks.get(p.id);
}
function homeStockPriority(p){
 return p.soldOut?3:confirmedStock(p)?0:p.stock!==null?1:2;
}
function rotateHome(list,view){
 var previous=new Set(Array.isArray(previousHomeFront[view])?previousHomeFront[view]:[]);
 const priorities=new Map(list.map(p=>[p,homeStockPriority(p)]));
 list.sort(function(a,b){
  var pinned=view==='todos'?((frontOrder.get(a.id)??100)-(frontOrder.get(b.id)??100)):0;
  return pinned||priorities.get(a)-priorities.get(b)||
   Number(previous.has(a.id))-Number(previous.has(b.id))||
   homeRank(a)-homeRank(b);
 });
 // Distribuir modelos de una familia sin alterar búsquedas ni el orden por precio.
 const families=new Set();
 for(let i=0;i<Math.min(12,list.length);i++){
  const family=p=>norm(p.name).split(/\s+/).slice(0,2).join(' ');
  let j=i;
  while(j<list.length && homeStockPriority(list[j])===homeStockPriority(list[i]) && families.has(family(list[j])))j++;
  if(j>i&&j<list.length&&homeStockPriority(list[j])===homeStockPriority(list[i]))list.splice(i,0,list.splice(j,1)[0]);
  families.add(family(list[i]));
 }
 if(catalogReady&&list.length){
  try{
   var stored=JSON.parse(sessionStorage.getItem('gc-home-front')||'{}')||{};
   stored[view]=list.filter(function(p){return !p.soldOut&&p.stock!==null;}).slice(0,4).map(function(p){return p.id;});
   sessionStorage.setItem('gc-home-front',JSON.stringify(stored));
  }catch(error){}
 }
}


// Coincidencias rápidas reutilizan el mismo orden, reglas de inventario y filtros del catálogo.
var quickQuery='',quickReady=false;
function closeQuickResults(){
 var box=$('gcMatches');if(!box)return;
 box.hidden=true;$('search').setAttribute('aria-expanded','false');
}
function showQuickResults(){
 var input=$('search'),box=$('gcMatches');
 if(!input||!box||document.activeElement!==input||!quickReady||quickQuery!==input.value.trim()||quickQuery.length<2||selectingCatalog||currentDialog||!listed.length){closeQuickResults();return;}
 box.replaceChildren();
 var head=document.createElement('div');head.className='gc-match-head';
 var label=document.createElement('b');label.textContent='Resultados rápidos';
 var finish=document.createElement('button');finish.type='button';finish.textContent='Ver resultados ('+listed.length+')';
 finish.onclick=function(){closeQuickResults();input.blur();$('products').scrollIntoView({block:'start'});$('products').querySelector('.gc-open-product')?.focus({preventScroll:true});};
 head.append(label,finish);box.appendChild(head);
 listed.slice(0,3).forEach(function(p){
  var option=document.createElement('button');option.type='button';option.className='gc-match-item';
  var photo=document.createElement('span');photo.className='gc-match-image';
  if(p.photo){photo.innerHTML=photoMarkup(p);var img=photo.querySelector('img');img.alt='';handlePhotoError(img,p);}
  else photo.textContent='GC';
  var info=document.createElement('span'),name=document.createElement('strong'),state=document.createElement('small');
  name.textContent=p.name;state.textContent=stockText(p);state.className=stockTone(p);info.append(name,state);
  var price=document.createElement('b');price.textContent=p.price==null?'Consultar':money(p.price);
  option.append(photo,info,price);option.onclick=function(){
   closeQuickResults();input.blur();detail(all.find(item=>item.id===p.id)||p);
  };box.append(option);
 });
 box.hidden=false;input.setAttribute('aria-expanded','true');
}
(function(){
 var input=$('search'),box=$('gcMatches');if(!box)return;
 input.addEventListener('focus',function(){if(input.value.trim().length>1)applySearch();});
 input.addEventListener('input',function(){quickReady=false;closeQuickResults();});
 input.addEventListener('keydown',function(e){
  if(e.key==='Escape'&&!box.hidden){e.preventDefault();closeQuickResults();}
  if(e.key==='ArrowDown'&&!box.hidden){e.preventDefault();box.querySelector('.gc-match-item')?.focus({preventScroll:true});}
 });
 box.addEventListener('keydown',function(e){
  var list=Array.from(box.querySelectorAll('.gc-match-item')),pos=list.indexOf(e.target);
  if(e.key==='Escape'){e.preventDefault();input.focus({preventScroll:true});closeQuickResults();return;}
  if(pos>=0&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();var i=pos+(e.key==='ArrowUp'?-1:1);(i<0?input:list[Math.min(i,list.length-1)]).focus({preventScroll:true});}
 });
 function outside(e){if(e.target!==input&&!box.contains(e.target))closeQuickResults();}
 document.addEventListener('pointerdown',outside);document.addEventListener('focusin',outside);
 $('catalogSearchForm').addEventListener('submit',closeQuickResults);
})();

function applySearch(){
 clearTimeout(searchTimer);
 var url=new URL(location.href),query=$('search').value.trim();
 if(query)url.searchParams.set('q',query);
 else url.searchParams.delete('q');
 try{if(url.href!==location.href)history.replaceState(history.state,'',url.href);}catch(error){}
 filter();
}
function selectCategory(){
 categoryGroups.clear();branchCounts.clear();
 for(const p of all){
  const cat=categoryName(p);
  if(!categoryGroups.has(cat))categoryGroups.set(cat,new Set());
  const branch=subcategoryName(p);
  categoryGroups.get(cat).add(branch);
  if(!branchCounts.has(cat))branchCounts.set(cat,new Map());
  const counts=branchCounts.get(cat);
  for(const key of new Set(['',branch]))counts.set(key,(counts.get(key)||0)+1);
 }
 for(const [cat,subs] of categoryGroups)categoryGroups.set(cat,Array.from(subs).sort((a,b)=>a.localeCompare(b,'es')));
 var select=$('category'),value=select.value,choices=Array.from(categoryGroups.keys()).sort(function(a,b){return a.localeCompare(b,'es');});storeCategoryKeys=new Set(choices.map(categoryKey));select.replaceChildren(new Option('Todas las categorías',''));choices.forEach(function(x){select.add(new Option(x,x));});if(value&&!choices.includes(value)&&all.some(function(p){return categoryMatches(p,value);}))select.add(new Option(value,value));select.value=Array.from(select.options).some(function(option){return option.value===value;})?value:'';}
window.addEventListener('pageshow',function(event){if(event.persisted)location.reload();});
var photoOnly=false,onlySaved=false,saved=new Set();
try{saved=new Set(JSON.parse(localStorage.getItem('gc-favorites-v1')||'[]'));}catch(e){}
const savedKey=p=>(p.own?'own:':'supplier:')+p.id;
const heart='<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><path d="M12 21 3 12C-3 4 7 -1 12 6C17 -1 27 4 21 12Z"/></svg>';
const savedButton=$('gcSaved');
function syncSaved(){
 savedButton.innerHTML=heart+'<span>Favoritos</span> '+saved.size;
 savedButton.setAttribute('aria-pressed',String(onlySaved));
 savedButton.setAttribute('aria-label','Favoritos ('+saved.size+')');
}
savedButton.onclick=()=>{onlySaved=!onlySaved;filter();};
function attachHeart(card,p){
 const key=savedKey(p),b=document.createElement('button');
 b.type='button';b.className='gc-heart';b.innerHTML=heart;
 function refresh(){
  b.setAttribute('aria-pressed',String(saved.has(key)));
  b.title=saved.has(key)?'Quitar de favoritos':'Guardar en favoritos';
  b.setAttribute('aria-label',b.title+' '+p.name);
 }
 b.onclick=()=>{
  if(saved.has(key))saved.delete(key);else saved.add(key);
  try{localStorage.setItem('gc-favorites-v1',JSON.stringify([...saved]));}
  catch(e){toast('Los favoritos solo se guardarán durante esta visita.');}
  refresh();syncSaved();
  if(onlySaved){filter();savedButton.focus({preventScroll:true});}
 };
 refresh();card.append(b);
}
var photoToggle=document.createElement('button');
photoToggle.type='button';photoToggle.className='gc-photo-toggle';photoToggle.textContent='Solo con foto';photoToggle.setAttribute('aria-pressed','false');
var quickFilters=document.createElement('div');
quickFilters.className='gc-quick-filters';
var stockToggle=document.querySelector('.gc-stock-toggle'),catalogTools=document.querySelector('.gc-catalog-options');
if(stockToggle&&catalogTools){
 const pickShortcut=wrap('<button type="button" id="gcQuickPick" aria-label="Seleccionar para descargar fichas"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg><span>Fichas</span></button>').firstElementChild;
 pickShortcut.onclick=function(){catalogTools.open=false;$('gcSelectCatalog').click()};
 const views=wrap('<div class="gc-layout" role="group" aria-label="Vista del catálogo">'+
  '<button type="button" data-mode="grid" title="Cuadrícula" aria-label="Cuadrícula" aria-controls="products"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/></svg><span>Cuadrícula</span></button>'+
  '<button type="button" data-mode="list" title="Lista compacta" aria-label="Lista compacta" aria-controls="products"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 5h2m5 0h11M3 12h2m5 0h11M3 19h2m5 0h11"/></svg><span>Lista</span></button></div>').firstElementChild;
 const setMode=mode=>{
  $('products').classList.toggle('gc-list',mode==='list');
  for(const button of views.children)button.setAttribute('aria-pressed',String(button.dataset.mode===mode));
 };
 let mode='grid';
 try{if(localStorage.getItem('gc-catalog-layout')==='list')mode='list'}catch{}
 setMode(mode);
 for(const button of views.children)button.onclick=()=>{
  setMode(button.dataset.mode);
  try{localStorage.setItem('gc-catalog-layout',button.dataset.mode)}catch{}
 };
 pickShortcut.title='Seleccionar para descargar fichas';
 quickFilters.append(stockToggle,pickShortcut,views);
 catalogTools.before(quickFilters);
}

// Dejar libre el catálogo al bajar y recuperar el menú al subir o añadir.
var phoneNav=document.querySelector('.gc-mobile-app-nav');
var phoneWidth=matchMedia('(max-width:650px)');
var scrollAnchor=window.scrollY;
function showPhoneNav(){
 scrollAnchor=window.scrollY;
 if(phoneNav)phoneNav.classList.remove('gc-nav-away');
}
if(phoneNav)phoneNav.addEventListener('focusin',showPhoneNav);
if(phoneWidth.addEventListener)phoneWidth.addEventListener('change',showPhoneNav);
window.addEventListener('scroll',function(){
 if(!phoneNav||!phoneWidth.matches)return;
 var y=Math.max(0,window.scrollY);
 if(y<40||y<scrollAnchor-8){showPhoneNav();return;}
 if(y>scrollAnchor+18){
  scrollAnchor=y;
  phoneNav.classList.add('gc-nav-away');
 }
},{passive:true});
photoToggle.onclick=function(){photoOnly=!photoOnly;filter();};
function filter(reset){
 syncSaved();
 const low=Math.max(0,Number($('gcMin').value)),high=$('gcMax').value===''?Infinity:Math.max(0,Number($('gcMax').value));
 const qtyMode=$('gcQtyMin').value,minimum=Number(qtyMode)||0;
 const hnDay=ms=>Math.floor((ms-21600000)/86400000);
 const today=hnDay(Date.now());
 const freeOnly=$('gcFree').checked;
 $('gcRangeError').hidden=low<=high;
 for(const b of caps)b.setAttribute('aria-pressed',String(b.dataset.cap===$('gcMax').value));
 photoToggle.setAttribute('aria-pressed',String(photoOnly));
 if($('inStockOnly'))$('inStockOnly').checked=onlyAvailable;
var q=$('search').value.trim(),words=searchWords(q),key=words.join(''),cat=$('category').value,sort=$('sort').value,scores=new Map();
var sub=syncSubcategories(cat),intent=searchSubcategory(words);
if(intent){words=words.filter(function(word){return !intent[2].test(word);});key=words.join('');}
listed=all.filter(function(p){
 if(qtyMode){
  if(!confirmedStock(p)||p.soldOut||p.stock<Math.max(1,minimum))return false;
  if(qtyMode==='last'&&p.stock!==1||qtyMode==='low'&&p.stock>3)return false;
  if(qtyMode==='today'&&hnDay(Date.parse(p.stockVerifiedAt))!==today)return false;
 }
 if(freeOnly&&!p.freeShipping)return false;
 if((low>0||isFinite(high))&&(!(p.price>0)||p.price<low||p.price>high))return false;
 if(onlySaved&&!saved.has(savedKey(p)))return false;
 if(photoOnly&&!p.photo)return false;
 if((!showSoldOut&&p.soldOut&&displayedCodeScore(p,key)!==8)||(onlyNew&&!recentProductIds.has(p.id))||(onlyCombos&&(!p.own||norm(p.category)!=='combos'||p.soldOut))||(onlyOwn&&!p.own)||(onlyPromos&&(!p.promotion||p.soldOut))||(onlyAvailable&&(p.soldOut||!confirmedStock(p)))||(cat&&!categoryMatches(p,cat)))return false;
 if((sub&&subcategoryName(p)!==sub)||(intent&&(categoryName(p)!==intent[0]||(intent[0]==='Audio'?(subcategoryName(p)!=='Audífonos'||!features(p).includes(intent[1])):subcategoryName(p)!==intent[1]))))return false;
 if(!key)return true;
 var score=searchScore(p,words,key);
 scores.set(p,score);
 return score>0;
});
listed=refineFeatures(listed,cat,sub);
var rotateInitial=!qtyMode&&sort==='default'&&!q&&!cat&&!sub&&!onlyOwn&&!onlyPromos&&!onlyCombos&&!onlyAvailable&&!showSoldOut;
if(rotateInitial)rotateHome(listed,onlyNew?'nuevo':'todos');
else if(sort==='default')listed.sort(function(a,b){
 var relevance=key?(scores.get(b)||0)-(scores.get(a)||0):0;
 return relevance||(recentProductOrder.get(a.id)??Infinity)-(recentProductOrder.get(b.id)??Infinity)||0;
});
if(sort==='few'){
 const units=p=>confirmedStock(p)&&p.stock>0?p.stock:Infinity;
 listed.sort((a,b)=>units(a)-units(b));
}
if(sort==='units')listed.sort(function(a,b){return (confirmedStock(b)?b.stock:-1)-(confirmedStock(a)?a.stock:-1);});
if(sort==='name')listed.sort(function(a,b){return a.name.localeCompare(b.name,'es');});
if(sort==='priceup')listed.sort(function(a,b){return(a.price===null?Infinity:a.price)-(b.price===null?Infinity:b.price);});
if(sort==='pricedown')listed.sort(function(a,b){return(b.price===null?-1:b.price)-(a.price===null?-1:a.price);});
listed.sort(function(a,b){return Number(a.soldOut)-Number(b.soldOut);});
$('categoryLabel').textContent=cat||'Todas las categorías';
var filters=[
 [minimum?'Al menos '+minimum+(minimum===1?' unidad':' unidades'):qtyMode?$('gcQtyMin').selectedOptions[0].textContent:'',function(){$('gcQtyMin').value='';}],
 [low?'Desde '+money(low):'',function(){$('gcMin').value='';}],
 [isFinite(high)?'Hasta '+money(high):'',function(){$('gcMax').value='';}],
 [freeOnly?'Envío gratis':'',function(){$('gcFree').checked=false;}],
 [onlySaved?'Favoritos':'',function(){onlySaved=false;}],
 [photoOnly?'Solo con foto':'',function(){photoOnly=false;}],
 [cat,function(){$('category').value='';$('subcategory').value='';}],
 ...chosenFeatures.map(v=>[v,()=>{chosenFeatures=chosenFeatures.filter(x=>x!==v);}]),
 [sub,function(){$('subcategory').value='';}],
 [sort==='default'?'':$('sort').selectedOptions[0]?.textContent,function(){$('sort').value='default';}],
 [onlyOwn?'Productos propios':'',function(){onlyOwn=false;$('ownOnly').setAttribute('aria-pressed','false');}],
 [onlyAvailable?'En stock confirmado':'',function(){onlyAvailable=false;$('inStockOnly').checked=false;}],
 [showSoldOut?'Incluye agotados':'',function(){showSoldOut=false;$('showSoldOut').checked=false;}]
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
if(reset!==false)offset=24;render();quickReady=true;quickQuery=q;showQuickResults();}
function updateCatalogControls(){
 $('gcSelectCatalog').textContent=selectingCatalog?'Salir de selección':'Seleccionar productos';
 if($('gcPickBar')){
 $('gcPickBar').hidden=!selectingCatalog;
 $('gcPickCount').textContent=selectedCatalog.size?selectedCatalog.size+(selectedCatalog.size===1?' seleccionado':' seleccionados'):'Tocá una tarjeta';
 $('gcPickGo').disabled=!selectedCatalog.size;
 $('gcPickCards').disabled=!selectedCatalog.size;
 $('gcPickAll').disabled=!listed.length;
 $('gcPickAll').textContent=listed.length&&listed.every(p=>selectedCatalog.has(p.id))?'Desmarcar':'Todos ('+listed.length+')';
 }
 $('gcCreateCatalog').hidden=selectingCatalog&&!!$('gcPickBar');
 $('gcCategoryCatalog').hidden=selectingCatalog;
 document.body.classList.toggle('gc-picking',selectingCatalog);
 $('gcSelectCatalog').setAttribute('aria-pressed',String(selectingCatalog));
 $('gcCreateCatalog').disabled=selectedCatalog.size===0;
 $('gcCreateCatalog').textContent=selectedCatalog.size?'Crear catálogo ('+selectedCatalog.size+')':'Crear catálogo';
 $('gcCategoryCatalog').disabled=!all.length;
 $('gcShareCategory').hidden=selectingCatalog||!$('category').value;
}
function render(){
 var root=$('products');root.replaceChildren();
 if(listed.length&&!performance.getEntriesByName('gc-first-products').length)performance.mark('gc-first-products');
 if(!listed.length&&!catalogReady){
  $('resultCount').textContent='Buscando productos…';
  root.innerHTML='<div class="gc-placeholder" aria-hidden="true"><i></i><b></b><b></b></div>'.repeat(8);
  $('more').style.display='none';
  return;
 }
 var shown=Math.min(offset,listed.length);
 if(catalogReady||all.length)$('resultCount').textContent=(shown<listed.length?'Mostrando '+shown+' de ':'')+listed.length.toLocaleString('es-HN')+(listed.length===1?' producto':' productos');
 if(!catalogReady&&listed.length)$('resultCount').textContent='Verificando precios y stock…';
 if(!listed.length&&catalogReady)root.innerHTML='<div class="empty" style="grid-column:1/-1"><h3>'+(onlyCombos?'Próximamente nuevos combos':onlyNew?'No hay novedades para estos filtros':onlyPromos?'No hay promociones para estos filtros':'No hay coincidencias')+'</h3><p>Probá otra búsqueda o cambiá los filtros.</p><button type="button" class="btn outline">Restablecer búsqueda y filtros</button></div>';
 if(!listed.length&&catalogReady&&ownOffline&&!onlyCombos){
  root.querySelector('h3').textContent='Búsqueda parcial';
  root.querySelector('p').textContent='Aún faltan productos por verificar. Volvé a intentar la conexión.';
 }
 if(!listed.length&&catalogReady)root.querySelector('button').onclick=function(){resetFilters();$('search').value='';applySearch();$('search').focus({preventScroll:true});};
 if(onlySaved&&!saved.size&&catalogReady){
  root.querySelector('h3').textContent='Todavía no tenés favoritos';
  root.querySelector('p').textContent='Tocá el corazón de un producto para guardarlo en este dispositivo.';
 }
 var fragment=document.createDocumentFragment();
 listed.slice(0,offset).forEach(function(p,index){
 var card=document.createElement('article');card.className='product'+(p.soldOut?' gc-soldout':'');
 var photoBadge=p.soldOut?'<span class="gc-sold-badge">'+unavailableLabel(p).toUpperCase()+'</span>':p.freeShipping?'<span class="gc-free-badge">ENVÍO GRATIS</span>':'';
 card.innerHTML='<div class="photo gc-open-product" tabindex="0" role="button" aria-label="Ver '+esc(p.name)+'">'+photoBadge+photoMarkup(p)+promoBadge(p)+'</div>'+
  '<div class="details"><p class="category">'+esc([...new Set([categoryName(p),subcategoryName(p)])].filter(v=>v&&v!=='Otros').join(' › '))+'</p>'+
  '<button class="name gc-product-title gc-open-product" type="button">'+esc(p.name)+'</button>'+
  '<div class="gc-card-purchase"><button class="price gc-product-price gc-open-product" type="button">'+productPrice(p)+'</button></div>'+
  '<p class="gc-stock-line '+stockTone(p)+'">'+esc(cardStock(p))+'</p></div>';
 const line=card.querySelector('.gc-stock-line');
 line.title=stockText(p);
 card.querySelector('.gc-card-purchase').append(line);
 if(!selectingCatalog)attachHeart(card,p);
 var purchaseRow=document.createElement('div');purchaseRow.className='gcBuyActions';
 if(!p.soldOut&&p.price!==null&&!selectingCatalog){
  var quickAdd=document.createElement('button');
  quickAdd.type='button';
  quickAdd.className='gc-quick-add';
  quickAdd.dataset.product=p.id;
  quickAdd.title='Añadir '+p.name+' al carrito';
  quickAdd.setAttribute('aria-label','Añadir '+p.name+' a la cotización');
  quickAdd.innerHTML='<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg><span aria-hidden="true" class="gc-quick-quantity" hidden></span>';
  quickAdd.onclick=function(){add(p);};
  quickAdd.dataset.limit=checkingUnits(p)?0:maxQty(p);
  if(checkingUnits(p))quickAdd.title='Verificando existencias';
  var step=document.createElement('div');
  step.className='gc-qty-step';
  step.setAttribute('role','group');
  step.setAttribute('aria-label','Cantidad de '+p.name);
  var less=document.createElement('button');
  less.type='button';less.className='gc-less';less.textContent='−';
  less.setAttribute('aria-label','Quitar una unidad de '+p.name);
  var units=document.createElement('output');
  units.setAttribute('aria-live','polite');
  less.onclick=function(){
   removeUnit(p.id);
   if(!cart[p.id])quickAdd.focus({preventScroll:true});
  };
  step.append(less,units,quickAdd);
  purchaseRow.appendChild(step);
  updateQuickAdd(quickAdd);
 }
 if(selectingCatalog){
  card.classList.add('gc-pickable');
  for(const child of card.children)child.inert=true;
  var check=document.createElement('input');check.type='checkbox';check.checked=selectedCatalog.has(p.id);
  check.setAttribute('aria-label','Seleccionar '+p.name+' para el catálogo');
  check.onchange=function(){if(check.checked)selectedCatalog.add(p.id);else selectedCatalog.delete(p.id);updateCatalogControls();};
  check.className='gc-pick-input';
  check.onkeydown=function(e){if(e.key==='Enter'){e.preventDefault();if(!e.repeat)check.click();}};
  var tick=document.createElement('span');tick.className='gc-pick-tick';tick.setAttribute('aria-hidden','true');
  card.append(check,tick);
 }
 var img=card.querySelector('.gc-product-image');
 if(img&&index<4){img.loading='eager';if(index<2)img.fetchPriority='high';}
 if(!selectingCatalog&&catalogReady&&!p.soldOut){
  const link=document.createElement('a');link.className='gcAsk';link.target='_blank';link.rel='noopener';
  link.title='Consultar por WhatsApp';
  link.innerHTML='<svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M12 1a11 11 0 0 0-9.56 16.44L1 23l5.7-1.48A11 11 0 1 0 12 1Zm0 2a9 9 0 1 1-4.67 16.7l-.36-.22-3.19.83.84-3.1-.24-.38A9 9 0 0 1 12 3Z"/><path d="M8.2 6.5c-.4 0-.7.2-1 .5-.5.5-1 1.3-1 2.4 0 1.4 1 2.9 2.5 4.6 1.9 2.1 4.6 3.4 6.3 3.5 1.2.1 2.4-.8 2.7-1.6.2-.6.2-1.1.1-1.3l-3-1.5c-.3-.1-.5 0-.7.3l-1 1.2c-.2.2-.4.2-.7.1a8.4 8.4 0 0 1-3.3-3c-.2-.3-.2-.5.1-.8l.8-1c.1-.2.1-.5 0-.7L9 6.8c-.1-.3-.4-.3-.8-.3Z"/></svg><span>WhatsApp</span>';link.setAttribute('aria-label','Consultar por WhatsApp sobre '+p.name);
  link.href='https://wa.me/'+PHONE+'?text='+encodeURIComponent('Hola, me interesa '+p.name+'. ¿Me confirman disponibilidad y envío?\n'+new URL('./?producto='+encodeURIComponent(p.id),location.href));
  link.onclick=e=>e.stopPropagation();purchaseRow.append(link);
 }
 if(purchaseRow.childElementCount)card.querySelector('.details').append(purchaseRow);
 if(img){
  handlePhotoError(img,p);
 }
 if(!selectingCatalog)card.querySelectorAll('.gc-open-product').forEach(function(item){item.onclick=function(){detail(p);};item.onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();detail(p);}};});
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
 else if(kind==='cart')dialog.setAttribute('aria-labelledby','gcCartTitle');
 else dialog.removeAttribute('aria-labelledby');
 dialog.classList.add('open');document.body.classList.add('gc-dialog-open');document.body.style.overflow='hidden';currentDialog=kind;
 if(!alreadyOpen||!dialog.contains(document.activeElement)){
  var initialFocus=kind==='product'?body.querySelector('.gc-detail-compact'):$('closeDialog');
  initialFocus.focus({preventScroll:true});
 }
}
function close(){
 if(currentDialog==='cart'&&$('gcCartScroll')){
  cartView.saved=Object.keys(cart).length?{
   customer:customerData(true),localSearch:$('gcLocalSearch').value,
   discount:[$('gcPdfDiscountMode').value,$('gcPdfDiscountValue').value],
   panels:['gcCustomerDetails','gcPaymentCompare','gcQuoteDiscount'].filter(id=>$(id).open)
  }:null;
 }
 var restore=currentDialog==='combo'?$('comboGrid').querySelector('[data-combo-position="'+comboDetailTrigger+'"]'):null;
 $('dialog').classList.remove('open');document.body.classList.remove('gc-dialog-open');document.body.style.overflow='';currentDialog='';comboDetail=null;comboDetailTrigger=null;
 (restore||dialogTrigger)?.focus({preventScroll:true});
 dialogTrigger=null;
}
function wrap(html){var el=document.createElement('div');el.innerHTML=html;return el;}
function localDestination(){
 return (window.GC_LOCAL_DELIVERIES||[]).find(function(x){return x.id===localZone;})||null;
}
function calc(items,mode,discountCents=0,deliveryZone=null){
 var cents=function(value){return Math.round(value*100);};
 var grossSubtotal=items.reduce(function(sum,i){return sum+cents(i.p.price||0)*i.qty;},0);
 var subtotal=grossSubtotal-discountCents;
 var eligible=items.length>0&&items.every(function(i){return i.p.freeShipping;});
 var zone=mode==='local'?(deliveryZone||localDestination()):null;
 var shipping=mode==='pickup'?0:mode==='local'?(zone?(eligible?0:zone.price):null):(eligible?0:CONFIG.shipping);
 var base=shipping===null?null:subtotal+cents(shipping);
 var codReason=paymentBlock(items)||(subtotal<cents(CONFIG.codMin)?'Compra mínima L 350 en productos':'');
 var localPay=mode==='pickup'||mode==='local';
 var tigoFee=localPay?null:window.gcFee('tigo',base);
 var tigoTotal=tigoFee===null?null:(base+tigoFee)/100;
 var cod=localPay?null:window.gcFee('cod',base);
 if(base!==null&&cod===null&&!codReason)codReason='Recargo por confirmar';
 return {subtotal:subtotal/100,grossSubtotal:grossSubtotal/100,discount:discountCents/100,shipping:shipping,base:base===null?null:base/100,
  prices:{transfer:base===null?null:base/100,tigo:tigoTotal,cod:cod===null?null:(base+cod)/100},
  tigoFee:tigoFee===null?null:tigoFee/100,
  localPay,codDeposit:cod===null?null:(cents(shipping)+cod)/100,codCash:subtotal/100,
  codFee:cod===null?null:cod/100,codAllowed:!codReason,codReason:codReason,free:eligible,zone:zone};
}
function paymentAmount(amount,method){
 if(amount===null)return 'Por confirmar';
 return money(amount);
}
var tigoFeeLabel='Recargo Tigo Money:';
function tigoFeeAmount(q){return q.tigoFee===null?'Por confirmar':money(q.tigoFee);}
var localMethods='Efectivo / Transferencia / Depósito';
function splitCod(q){
 return ['Recargo: '+money(q.codFee),'Depositar: '+money(q.codDeposit)+' (envío + recargo)','Pagar en efectivo: '+money(q.codCash)];
}
function localCard(q){
 return '<div style="grid-column:1/-1;padding:16px;border-radius:15px;background:#e6f7f1;color:#075c4c"><strong style="display:block;font-size:22px">'+paymentAmount(q.base)+'</strong><div style="margin:6px 0;font-weight:700">'+localMethods+'</div>Sin comisión</div>';
}
function paymentComparison(q){
 function extra(method){
  if(q.prices[method]===null||q.prices.transfer===null)return 'Importe por confirmar';
  var difference=Math.round((q.prices[method]-q.prices.transfer)*100)/100;
  return 'Recargo: '+money(difference);
 }
 return [
  ['Depósito / Transferencia',paymentAmount(q.prices.transfer,'transfer'),'','transfer'],
  ['Tigo Money',paymentAmount(q.prices.tigo,'tigo'),extra('tigo'),'tigo'],
  ['Pagar al recibir',paymentAmount(q.prices.cod,'cod'),q.codAllowed?splitCod(q).join('\n'):'No disponible','cod',q.codAllowed?'':'NO DISPONIBLE']
 ];
}
function paymentComparisonMarkup(q,displayOnly=false){
 if(q.localPay)return localCard(q);
 const paths={transfer:'M3 9h18L12 3 3 9Zm2 3v5m5-5v5m4-5v5m5-5v5M3 21h18',tigo:'M7 2h10v20H7zM10 5h4m-3 14h2',cod:'M2 5h12v12H8m-5 0H2V5m12 4h4l4 5v3h-1m-5 0h-2M8 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm13 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z'};
 const allMethods=displayOnly||payMode==='all';
 const choices=paymentComparison(q).filter(row=>allMethods||row[3]===payMode).map(function([label,amount,note,id]){
  const off=id==='cod'&&!q.codAllowed,locked=displayOnly||off||q.shipping===null||!allMethods;
  const title=id==='transfer'?'Depósito o transferencia':label;
  const icon='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[id]+'"/></svg>';
  const hint=off?q.codReason:id==='transfer'?'Sin recargo':note.replace('Recargo: ','Recargo de ');
  const info='<span class="paTitle">'+icon+esc(title)+'</span>';
  let body='<span class="paMain">'+info+'<strong>'+esc(amount)+'</strong><small>'+esc(hint.split('\n')[0])+'</small></span>';
  if(off){
   body='<span class="paMain">'+info+'<small>'+esc(q.codReason)+'</small></span><span class="paUnavailable">'+(q.prices.cod==null?'':'<s>'+esc(amount)+'</s>')+'<b>No disponible</b></span>';
  }else if(id==='cod'){
   body+='<span class="paParts"><span><span>Depositar<small>Envío + recargo</small></span><b>'+money(q.codDeposit)+'</b></span>'+
    '<span><span>En efectivo<small>Al recibir</small></span><b>'+money(q.codCash)+'</b></span></span>';
  }
  const cls='class="paCard pa-'+id+(off?' paOff':'')+'"';
  return locked?'<div '+cls+'>'+body+'</div>':'<button type="button" '+cls+' data-method="'+id+'">'+body+'</button>';
 }).join('');
 const header=displayOnly?'':'<div class="gc-method-heading"><b>'+(allMethods?'Opciones de pago':'Total a pagar')+'</b>'+
 (!allMethods?'<button type="button" data-method="all">Comparar de nuevo</button>':'')+'</div>';
 return header+'<div class="paWrap"><div class="paGrid">'+choices+'</div></div>'+
 (!displayOnly&&allMethods&&q.shipping!==null?'<small class="gc-method-help">Tocá una opción para cotizar solo con ese pago.</small>':'');
}
function tigoFeeLine(q){
 return '<div class="gc-tigo-fee"><span>'+tigoFeeLabel+'</span><strong>'+tigoFeeAmount(q)+'</strong></div>';
}
function paymentRows(q){return '<div class="gc-paygrid paView">'+paymentComparisonMarkup(q,true)+'</div>';}
function displayProductCode(product){
 return [productCodes[product.id],product.code,product.sku,product.ref,product.id].map(function(code){return String(code||'').trim();}).find(Boolean)?.toUpperCase()||'';
}
function productDescriptionHtml(raw){
 // Accept both multiline descriptions and text flattened by the catalog feed.
 const text=String(raw||'').replace(/\r\n?/g,'\n').trim();
 const groups=[];
 let current={label:'',kind:'intro',rows:[]};
 groups.push(current);
 const seen=new Set();
 const sections=text.replace(/(^|[.!?]\s+|\n[ \t]*|[ \t]+(?=(?:nota|compatibilidad)\s*:))((?:qué\s+)?incluye|contenido del (?:kit|paquete)|características(?: principales)?|especificaciones(?: técnicas)?|compatibilidad|nota(?: importante)?|importante|beneficios|recomendaciones|medidas|materiales)(?:[ \t]*:[ \t]*|[ \t]*(?=[•●▪\n]))/gim,
  (_,before,title)=>before+'\n'+title+':\n');
 for(const line of sections.split('\n')){
  const value=line.trim();
  if(!value)continue;
  const heading=value.match(/^((?:qué\s+)?incluye|contenido del (?:kit|paquete)|características(?: principales)?|especificaciones(?: técnicas)?|compatibilidad|nota(?: importante)?|importante|beneficios|recomendaciones|medidas|materiales)\s*:$/i);
  if(heading){
   const key=norm(heading[1]);
   const kind=/incluye|^contenido/.test(key)?'parts':/^(nota|importante|compatibilidad)/.test(key)?'note':'info';
   current={label:kind==='parts'?'Incluye':heading[1][0].toUpperCase()+heading[1].slice(1).toLowerCase(),kind,rows:[]};
   groups.push(current);continue;
  }
  value.split(/(?=[•●▪])/).forEach(chunk=>{
   const item=chunk.trim(),bullet=/^(?:[•●▪]|[-–*]\s+)/.test(item);
   const body=item.replace(/^(?:[•●▪]|[-–*]\s+)\s*/,'').trim();
   if(!body)return;
   if(current.kind==='parts'){
    const id=body.toLowerCase().replace(/^1\s*[×x]\s*/,'').replace(/\s+/g,' ').trim();
    if(seen.has(id))return;
    seen.add(id);
   }
   current.rows.push({body,bullet});
  });
 }
 let partsShown=false;
 const html=groups.filter(g=>g.rows.length&&!(currentDialog==='cart'&&shippingMode!=='national'&&g.title==='Tigo Money')).map(g=>{
  let content='',list=false;
  g.rows.forEach(row=>{
   if(row.bullet!==list){list=row.bullet;content+=list?'<ul>':'</ul>';}
   content+=list?'<li>'+esc(row.body)+'</li>':'<p>'+esc(row.body)+'</p>';
  });
  if(list)content+='</ul>';
  if(g.kind==='parts'){
   if(partsShown)return '<details class="gc-desc-extra"><summary>Ver desglose de piezas</summary>'+content+'</details>';
   partsShown=true;
  }
  return '<section class="gc-desc-'+g.kind+'">'+(g.label?'<h4>'+esc(g.label)+'</h4>':'')+content+'</section>';
 }).join('');
 return html?'<article class="gc-description"><h3>Descripción</h3>'+html+'</article>':'';
}
// Solo identificadores, separados por origen y limitados a esta sesión.
let viewed=[];
try{const entries=JSON.parse(sessionStorage.getItem('gc-viewed')||'[]');if(Array.isArray(entries))viewed=entries.slice(0,12);}catch{}
function storeViews(){
 try{sessionStorage.setItem('gc-viewed',JSON.stringify(viewed));}catch{}
}
$('gcViewed').onclick=function(){
 const box=wrap('<section class="gc-history"><h2>Vistos recientemente</h2><p>Hasta 12 productos de esta pestaña.</p></section>').firstElementChild;
 const rows=viewed.map(key=>all.find(p=>savedKey(p)===key)).filter(Boolean);
 if(!rows.length)box.querySelector('p').textContent='Abrí un producto para volver a encontrarlo aquí.';
 for(const item of rows){
  const row=document.createElement('button');
  row.type='button';
  row.innerHTML='<span>'+esc(item.name)+'</span><strong>'+esc(item.soldOut?unavailableLabel(item):item.price===null?'Consultar':money(item.price))+'</strong>';
  row.onclick=()=>detail(item);box.append(row);
 }
 if(viewed.length){
  const clear=document.createElement('button');clear.type='button';clear.textContent='Borrar historial';clear.className='gc-clear-views';
  clear.onclick=()=>{viewed=[];storeViews();close();};box.append(clear);
 }
 open(box,'history');
};
// La ficha y las tarjetas comparten la misma cantidad y el límite vigente.
function detailControls(box,p){
 const buy=box.querySelector('.gc-add'),price=box.querySelector('.gc-pinned-price');
 if(buy.disabled)return;
 const locationPicker=wrap('<div class="gc-estimate" role="group" aria-label="Simular entrega de este producto"><button type="button" data-mode="national" aria-pressed="true">Con envío</button><button type="button" data-mode="pickup" aria-pressed="false">Retiro en tienda</button></div>').firstElementChild;
 let estimateMode='national';
 box.querySelector('.gc-product-payments h3').replaceWith(locationPicker);
 locationPicker.onclick=e=>{
  const option=e.target.closest('button[data-mode]');if(!option)return;
  estimateMode=option.dataset.mode;
  for(const b of locationPicker.children)b.setAttribute('aria-pressed',String(b===option));
  group.refreshQty();
 };
 const group=wrap('<div class="gc-order-controls" role="group" aria-label="Cantidad en tu cotización">'+
  '<button type="button" class="gc-order-minus" aria-label="Quitar una unidad">−</button>'+
  '<output aria-live="polite"></output></div>').firstElementChild;
 const less=group.firstElementChild,count=group.lastElementChild;
 const link=wrap('<button type="button" class="gc-see-cart"><span>Ver cotización</span><b></b></button>').firstElementChild;
 buy.before(link,group);
 group.append(buy);
 const defaultLabel=buy.textContent;
 group.refreshQty=()=>{
  const item=all.find(x=>x.id===p.id);
  const valid=item&&!item.soldOut&&item.price!==null&&!checkingUnits(item);
  const n=valid?Math.min(cart[p.id]||0,maxQty(item)):0;
  group.classList.toggle('gc-has-units',n>0);
  link.hidden=!n;
  if(price)price.hidden=!!n;
  if(n){
   link.lastElementChild.textContent=n+' × '+money(item.price);
   link.setAttribute('aria-label','Ver cotización. '+n+' de este producto a '+money(item.price)+' cada uno');
  }
  count.textContent=n;
  if(valid){
   const qty=n||1,quote=calc([{p:item,qty}],estimateMode);
   box.querySelector('.gc-payment-caption').textContent=qty+(qty===1?' unidad':' unidades')+' · '+(estimateMode==='pickup'?'Retiro sin costo':quote.free?'Envío gratis':'Incluye envío nacional de '+money(quote.shipping));
   box.querySelector('.gc-paygrid').replaceWith(wrap(paymentRows(quote)).firstElementChild);
  }
  buy.textContent=n?'＋':defaultLabel;
  buy.disabled=!valid||n>=maxQty(item);
  buy.setAttribute('aria-label',buy.disabled&&n?'Máximo disponible':n?'Añadir una unidad':'Añadir al carrito');
  buy.title=buy.getAttribute('aria-label');
 };
 less.onclick=()=>{removeUnit(p.id);if(!cart[p.id])buy.focus({preventScroll:true})};
 link.onclick=()=>cartView();
 group.refreshQty();
}
function detail(p,asPage){
 const viewedKey=savedKey(p);
 viewed=[viewedKey,...viewed.filter(key=>key!==viewedKey)].slice(0,12);storeViews();
 detail.lastId=p.id;
 detail.pendingId=catalogReady&&!stockRefreshPending?null:p.id;
 var displayCode=displayProductCode(p);
 var q=calc([{p:p,qty:1}],'national');
 var photos=productPhotos(p);
 var gallery=productGalleryMarkup(p,photos);
 var description=p.description&&norm(p.description)!==norm(p.name)?productDescriptionHtml(p.description):'';
 var identifiers=[['Referencia',p.ref],['Código',p.code]].filter(function(entry,i){
  return entry[1]&&norm(entry[1])!==norm(displayCode)&&(!i||norm(entry[1])!==norm(p.ref));
 });
 var reference=identifiers.length?'<dl class="gc-detail-identifiers">'+identifiers.map(function(entry){
  return '<div><dt>'+entry[0]+'</dt><dd>'+esc(entry[1])+'</dd></div>';
 }).join('')+'</dl>':'';
 var box=wrap('<div class="gc-detail-compact" tabindex="0" role="region" aria-labelledby="gcProductDetailTitle">'+gallery+'<div class="gc-detail-head"><h2 id="gcProductDetailTitle">'+esc(p.name)+'</h2><div class="gc-detail-meta"><div class="gc-detail-amount"><div class="gc-detail-price">'+productPrice(p)+'</div>'+(displayCode?'<code class="gc-detail-code">'+esc(displayCode)+'</code>':'')+(p.vendorOffer?'':promoBadge(p))+'</div><div class="gc-detail-info">'+(p.freeShipping?'<div class="gc-detail-free">Envío gratis</div>':'')+'<p class="gc-stock-line '+stockTone(p)+'">'+esc(stockText(p))+'</p>'+stockStamp(p)+'</div></div></div><section class="gc-detail-more gc-product-payments"><h3>Pago</h3><p class="gc-payment-caption">Totales con envío nacional</p>'+paymentRows(q)+'</section><div class="gc-detail-actions gc-product-toolbar"><button type="button" class="btn red gc-add" '+(p.soldOut||p.price===null?'disabled':'')+'>Añadir al carrito</button><a class="btn outline gc-whatsapp" target="_blank" rel="noopener"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 16a9 9 0 1 1 4 4l-6 2 2-6Zm4-8c0 4 4 8 8 8l1-2-3-1-1 1-3-3 1-1-1-3Z"/></svg>Consultar por WhatsApp</a></div><footer class="gc-detail-footer">'+reference+description+'</footer></div><div class="gc-detail-menu" role="group" aria-label="Compartir o guardar producto"><button type="button" class="gc-share-ficha">Ficha <small>PNG o PDF</small></button></div>');

 handlePhotoError(box.querySelector('.gc-gallery-main .gc-product-image')||box.querySelector('.gc-product-image'),Object.assign({},p,{photo:photos[0]||p.photo,photoFallback:''}));
 const codeEl=box.querySelector('.gc-detail-code');
 if(codeEl){
  const copy=wrap('<button type="button" class="gc-copy-ref" aria-label="Copiar código"><svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V3H3v12h2"/></svg>Copiar</button>').firstElementChild;
  codeEl.append(copy);
  copy.onclick=async function(){
   try{await navigator.clipboard.writeText(displayCode);toast('Código copiado · '+displayCode)}
   catch(e){const range=document.createRange();range.selectNodeContents(codeEl.firstChild);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);toast('Código seleccionado para copiar')}
  };
 }
 initProductGallery(box,p,photos);
 if(p.soldOut)box.classList.add('gc-soldout-detail');
 var addButton=box.querySelector('.gc-add');
 if(checkingUnits(p))addButton.disabled=true;
 addButton.onclick=function(){add(p,true);};
 var whatsapp=box.querySelector('.gc-whatsapp');
 var direct=new URL('./',location.href);
 direct.searchParams.set('producto',p.id);
 function whatsappUrl(link){
  var message=['Hola, Gamer Comayagua. Quisiera cotizar este producto:','','*'+p.name+'*','Precio: '+money(p.price),'Ref. '+p.ref,'',link].join('\n');
  return 'https://wa.me/'+PHONE+'?text='+encodeURIComponent(message);
 }
 if(!catalogReady){
  whatsapp.hidden=true;
  box.querySelector('.gc-detail-head').insertAdjacentHTML('afterbegin','<small>Actualizando precio y existencias…</small>');
 }
 whatsapp.href=whatsappUrl(direct.href);
 storeShareUrl('producto',p.id).then(function(link){whatsapp.href=whatsappUrl(link);}).catch(function(){});

 var downloadAll=wrap('<button type="button" class="gc-download-all" aria-label="Descargar todas las imágenes con marca de agua"><span>DESCARGAR TODAS LAS IMÁGENES</span><small>PNG individuales</small></button>').firstElementChild;
 downloadAll.onclick=()=>openCards([all.find(item=>item.id===p.id)||p],true);
 box.querySelector('.gc-detail-menu').appendChild(downloadAll);
 box.querySelector('.gc-share-ficha').onclick=function(){openCatalog('product',p);};
 var share=wrap('<button type="button" class="gc-share-link">Compartir <small>Enlace</small></button>').firstElementChild;
 share.onclick=function(){shareStoreLink('producto',p.id,p.name);};
 box.querySelector('.gc-detail-menu').appendChild(share);
 [
  ['', 'Imagen', 'Vertical'],
  ['marketplace','Cuadrada','Marketplace'],
  ['foto','Solo foto','Con marca']
 ].forEach(function(format){
  var download=wrap('<button type="button">'+format[1]+' <small>'+format[2]+'</small></button>').firstElementChild;
  download.onclick=async function(){
   download.disabled=true;
   try{
    if(!catalogReady){toast('Esperá a que se cargue el catálogo.');return;}
    const product=all.find(function(item){return item.id===p.id;})||p;
    await window.GC_EXPORT.downloadProduct(product,{format:format[0],logo:logoUrl(),watermark:product.watermarked?{enabled:false}:store.watermark,phone:PHONE,money:money,stockText:stockText,productCode:displayProductCode(product)});
   }catch(error){toast(error.message||'No se pudo guardar la imagen');}
   finally{download.disabled=false;}
  };
  box.querySelector('.gc-detail-menu').appendChild(download);
 });
 // Consistent line icons and descriptive labels for the fixed product action bar.
 var detailActions=[
  ['M6 3h8l4 4v14H6z M14 3v5h5 M9 13h6 M9 17h6','Ficha de producto','PNG o PDF'],
  ['M12 3v11 M8 10l4 4 4-4 M5 17v3h14v-3','Descargar todas las imágenes','PNG individuales'],
  ['M8 12h8 M8 8l-4 4 4 4 M16 8l4 4-4 4','Compartir','Enlace'],
  ['M7 3h10v18H7z M10 8h4 M10 16h4','Vertical','Historia'],
  ['M4 4h16v16H4z M8 16l3-4 2 2 3-4','Cuadrada','Marketplace'],
  ['M3 5h18v14H3z M7 15l4-4 3 3 3-4 M8 9h.01','Solo foto','Con marca']
 ];
 box.querySelectorAll('.gc-detail-menu button').forEach(function(button,i){
  var action=detailActions[i];
  if(!action)return;
  button.innerHTML='<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+action[0]+'"/></svg><span>'+(['Ficha','Todas las fotos','Compartir','Vertical','Cuadrada','Solo foto'][i])+'</span><small>'+action[2]+'</small>';
  button.setAttribute('aria-label',action[1]+' · '+action[2]);
  if(i===4)button.classList.add('gc-publish-square');
 });
 var detailMenu=box.querySelector('.gc-detail-menu');
 var secondaryButtons=[downloadAll].concat(Array.from(detailMenu.querySelectorAll('button')).filter(function(button){return button!==downloadAll;}));
 var primaryActions=wrap('<div class="gc-detail-primary"></div>').firstElementChild;
 var secondaryActions=wrap('<div class="gc-detail-secondary" id="gcDetailMoreActions" hidden></div>').firstElementChild;
 var moreToggle=wrap('<button type="button" class="gc-detail-options-toggle" aria-expanded="false" aria-controls="gcDetailMoreActions"><span>Más opciones</span><small>Descargas, ficha y formatos</small></button>').firstElementChild;
 detailMenu.replaceChildren(primaryActions,secondaryActions);
 if(!asPage){
  const price=document.createElement('strong'),buy=box.querySelector('.gc-add');
  price.className='gc-pinned-price';
  price.textContent=p.price===null?'Consultar':money(p.price);
  buy.textContent=p.soldOut?unavailableLabel(p):'Añadir';
  buy.setAttribute('aria-label',p.soldOut?unavailableLabel(p):'Añadir al carrito');
  moreToggle.querySelector('span').textContent='Descargas';
  moreToggle.setAttribute('aria-label','Descargas, ficha y formatos');
  primaryActions.append(price,buy);
 }
 primaryActions.append(moreToggle);
 detailControls(box,p);
 var cards=wrap('<button type="button" class="gc-card-download"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 3v11 M8 10l4 4 4-4 M5 17v3h14v-3"/></svg><span>Crear fichas</span><small>Elegí las fotos y si incluís el envío</small></button>').firstElementChild;
 cards.onclick=function(){openCards([all.find(item=>item.id===p.id)||p]);};
 cards.querySelector('svg').innerHTML='<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 15l5-5 5 5 3-3 5 5M8 7h.01"/>';
 secondaryActions.appendChild(cards);
 secondaryButtons.forEach(function(button){secondaryActions.appendChild(button);});
 moreToggle.onclick=function(){
  var expanded=moreToggle.getAttribute('aria-expanded')==='true';
  moreToggle.setAttribute('aria-expanded',String(!expanded));
  secondaryActions.hidden=expanded;
  box.classList.toggle('gc-actions-expanded',!expanded);
 };
 box.classList.add('gc-fixed-product');
 if(asPage){
  box.classList.remove('gc-fixed-product');
  $('productPageBody').replaceChildren(box);
  document.title=p.name+' | Gamer Comayagua';
 }else open(box,'product');
}
function cartItems(){return Object.keys(cart).map(function(id){var p=all.find(function(x){return x.id===id;}),qty=p?Math.min(cart[id],maxQty(p)):0;return p&&!p.soldOut&&p.price!==null?{p:p,qty:qty}:null;}).filter(Boolean);}
function deliveryLabel(q){
 if(shippingMode==='pickup')return 'Retiro en tienda';
 if(shippingMode==='local')return (q.zone?'Entrega local: '+q.zone.name:'Entrega local: destino pendiente')+(q.free&&q.shipping===0?' (envío gratis)':'');
 return q.free?'Envío nacional gratis':'Envío nacional';
}
function adminQuoteTransfer(reference,items,quote,payment){
 return 'GC1:'+JSON.stringify({
  id:reference,delivery:deliveryLabel(quote),shipping:quote.shipping,discount:quote.discount,payment:payment,
  items:items.map(function(item){return {name:item.p.name,qty:item.qty,price:item.p.price,code:displayProductCode(item.p).slice(0,120)};})
 });
}
var paymentNames={transfer:'Depósito / Transferencia',tigo:'Tigo Money',cod:'Pagar al recibir'};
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
function quoteDocument(items,q,customer,draft){
 var now=draft.date;
 var details=[['Entrega',deliveryLabel(q)],['Cliente',customer.nombre],['Celular',customer.telefono],['Departamento',customer.departamento],['Municipio',customer.municipio],['Dirección',customer.direccion]];
 var totals=[['Productos',money(q.grossSubtotal)]];
 if(q.discount)totals.push(['Descuento','− '+money(q.discount)],['Productos con descuento',money(q.subtotal)]);
 totals.push(['Envío',money(q.shipping)]);
 if(q.localPay)totals.push(['Forma de pago',localMethods]);
 else if(payMode==='all'){
  totals.push(...paymentComparison(q).map(function(row){return row.slice(0,3).concat(row[4]?[row[4]]:[]);}));
 }else totals.push(['Forma de pago',paymentNames[payMode]]);
 if(payMode==='tigo')totals.push([tigoFeeLabel,tigoFeeAmount(q)]);
 if(payMode==='cod')totals.push(['Recargo',money(q.codFee)],['Depositar (envío + recargo)',money(q.codDeposit)],['Pagar en efectivo',money(q.codCash)]);
 return {reference:draft.reference,
  date:new Intl.DateTimeFormat('es-HN',{timeZone:'America/Tegucigalpa',dateStyle:'medium',timeStyle:'short'}).format(now),
  items:items.map(function(item){return [item.p.name,item.qty+' × '+money(item.p.price),money(Math.round(item.p.price*100)*item.qty/100),item.p.photo||item.p.images?.[0]||''];}),
  details:details.filter(function(field){return field[1];}),totals:totals,paymentOptions:payMode==='all',total:payMode==='all'?'':paymentAmount(q.prices[payMode],payMode)};
}
function whatsappCustomerPhone(raw){
 var input=String(raw||'').trim();
 if(!/^(?:\+|00)?[\d\s().-]+$/.test(input))return '';
 var digits=input.replace(/\D/g,'');
 var international=/^(?:\+|00)/.test(input);
 if(input.startsWith('00'))digits=digits.slice(2);
 if(!international&&digits.length===8)digits='504'+digits;
 if(digits.startsWith('504'))return /^504[1-9]\d{7}$/.test(digits)?digits:'';
 return international&&/^[1-9]\d{7,14}$/.test(digits)?digits:'';
}
function whatsappQuoteText(quote){
 var message=['*Gamer Comayagua*','Cotización '+quote.reference,''];
 quote.items.forEach(function(item){
  message.push('• '+item[0], '  '+item[1]+' = '+item[2]);
 });
 message.push('', '*Resumen del pedido*');
 quote.totals.forEach(function(row){
  if(row[3]==='NO DISPONIBLE'){message.push(row[0]+': ~'+row[1]+'~ · No disponible');return}
  message.push(row[0].replace(/:$/,'')+': '+row[1]+(row[4]?' · '+row[4]:'')+(row[2]?' · '+row[2]:''));
 });
 if(quote.total)message.push('*Total: '+quote.total+'*');
 message.push('', '*Datos de entrega*');
 quote.details.forEach(function(row){if(row[3]==='NO DISPONIBLE'){message.push(row[0]+': ~'+row[1]+'~ · No disponible');return}
  message.push(row[0].replace(/:$/,'')+': '+row[1]);});
 return message.join('\n');
}
function whatsappCustomerUrl(phone,message){
 return 'https://wa.me/'+phone+'?text='+encodeURIComponent(message);
}
var bankDirectoryRequest,bankCache,bankTime=0;
function bankDirectory(refresh){
 if(!refresh&&bankCache&&Date.now()-bankTime<120000)return Promise.resolve(bankCache);
 if(bankDirectoryRequest)return bankDirectoryRequest;
 var controller=new AbortController(),timeout=setTimeout(function(){controller.abort()},16000);
 bankDirectoryRequest=fetch(ownEndpoint+'?action=publicCatalog',{cache:'no-store',signal:controller.signal})
 .then(function(response){if(!response.ok)throw Error();return response.json()})
 .then(function(data){
  if(!data.ok||!Array.isArray(data.banks))throw Error();
  bankCache=data.banks.filter(item=>item&&item.visible===true&&item.account&&item.bank);
  bankTime=Date.now();return bankCache;
 }).catch(function(){return []}).finally(function(){clearTimeout(timeout);bankDirectoryRequest=null});
 return bankDirectoryRequest;
}
var lastBankWarm=0;
function warmBanks(){
 if(document.visibilityState!=='visible'||!ownEndpoint||Date.now()-lastBankWarm<15000)return;
 if(bankCache&&Date.now()-bankTime<90000)return;
 lastBankWarm=Date.now();bankDirectory(true);
}
document.addEventListener('visibilitychange',warmBanks);
document.addEventListener('pointerdown',warmBanks,{passive:true});
document.addEventListener('keydown',warmBanks);
setTimeout(warmBanks,450);
['bankNav','bankTop'].forEach(function(id){['focus','pointerenter','pointerdown'].forEach(evt=>$(id).addEventListener(evt,warmBanks))});
async function showBankAccounts(root,customerPhone){
 if(root.querySelector('.gc-bank-panel'))return;
 var pending=document.createElement('dialog');
 pending.className='gc-bank-panel gc-bank-pending';
 pending.innerHTML='<header><div><h2>Datos de pago</h2><p role="status">Actualizando cuentas…</p></div><form method="dialog"><button class="btn outline" aria-label="Cerrar">×</button></form></header>';
 pending.onclose=function(){pending.remove();};
 var ready=bankCache&&Date.now()-bankTime<120000;
 if(!ready){root.appendChild(pending);pending.showModal();}
 var data=ready?bankCache:await bankDirectory();
 if(!ready){if(!pending.open)return;pending.close();pending.remove();}
 if(!root.isConnected||root.querySelector('.gc-bank-panel'))return;
 var groups=[
  {title:'Cuentas bancarias',rows:[]},
  {title:'Billeteras electrónicas',rows:[]},
  {title:'Tigo Money',rows:[]}
 ];
 for(const item of data){
  if(item?.visible!==true||!item.account||!item.bank)continue;
  var key=norm(item.bank);
  var group=key==='tigo money'?2:key==='kash'||key==='tengo'?1:0;
  var label=group===2?'Número':key==='kash'?'Kash':key==='banpais'?'Banpaís':String(item.bank);
  groups[group].rows.push([label,String(item.account),key==='banpais'?'Cuenta de ahorro en lempiras':'',String(item.owner||'')]);
 }
 var banks=groups[0].rows;
 var visibleGroups=groups.filter(g=>g.rows.length&&!(currentDialog==='cart'&&shippingMode!=='national'&&g.title==='Tigo Money'));
 var labels=['Bancos','Billeteras','Tigo Money'];
 if(!groups.some(function(group){return group.rows.length;})){
  toast('Datos de pago no disponibles. Escribinos por WhatsApp.');
  return;
 }
 function identity(owner,withDni){
  if(!withDni||owner!=='Renee Gabriel Guerrero Coello'||!panel)return '';
  var digits=panel.querySelector('#gcShareDni')?.value.replace(/\D/g,'')||'';
  return digits.length===13?'\nDNI: '+digits.slice(0,4)+'-'+digits.slice(4,8)+'-'+digits.slice(8):'';
 }
 function ownerName(row){
  var owner=row[3].trim();
  return norm(owner)==='renee gabriel guerrero coello'?'Renee Gabriel Guerrero Coello':owner;
 }
 function heading(owner,withDni){
  if(!owner)return 'Cuenta de Ahorro en Lempiras';
  return 'Cuenta de Ahorro en Lempiras a nombre de:\n'+owner.replace(/\.+$/,'')+'.'+identity(owner,withDni);
 }
 function bankMessage(rows,withDni=false){
  var grouped=new Map();
  rows.forEach(function(row){
   var name=ownerName(row);
   if(!grouped.has(name))grouped.set(name,[]);
   grouped.get(name).push(row[0].toUpperCase()+': *'+row[1].trim()+'*');
  });
  return Array.from(grouped,function(pair){return heading(pair[0],withDni)+'\n\n'+pair[1].join('\n\n')}).join('\n\n');
 }
 function completeBank(bank){return bankMessage([bank])}
 var allBanks=bankMessage(banks);
 var commonOwner=banks.length&&banks.every(row=>ownerName(row)===ownerName(banks[0]))?ownerName(banks[0]):'';
 var panel=document.createElement('dialog');panel.className='gc-bank-panel';
 panel.setAttribute('aria-labelledby','gcBankHeading');
 var copyValues=[];
 var copyIcon='<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>';
 function copyButton(label,value,context,short,primary){
  var index=copyValues.push(value)-1;
  return '<button type="button" class="gc-bank-action'+(primary?' gc-bank-action-primary':'')+'" data-copy="'+index+'" aria-label="'+esc(label+' · '+context)+'">' +copyIcon+'<span>'+(short||label)+'</span></button>';
 }
 panel.innerHTML='<header><div><h2 id="gcBankHeading">Datos de pago</h2><p>Elegí un método y copiá los datos que necesitás.</p></div>'+
  '<form method="dialog"><button class="btn outline" aria-label="Cerrar datos de pago">×</button></form></header>'+
  '<div class="gc-bank-content" id="gcBankDirectory">'+
  (visibleGroups.length>1?'<div class="gc-pay-tabs" role="group" aria-label="Método de pago">'+visibleGroups.map((g,i)=>'<button type="button" data-method="'+i+'" aria-pressed="'+(i===0)+'">'+labels[groups.indexOf(g)]+'</button>').join('')+'</div>':'')+
  visibleGroups.map(function(group,i){
   return '<section class="gc-bank-group" data-kind="'+groups.indexOf(group)+'"'+(i?' hidden':'')+'><h3>'+group.title+'</h3>'+(group===groups[0]&&commonOwner?'<div class="gc-pay-owner gc-common-owner">Cuenta de Ahorro en Lempiras a nombre de:'+copyButton('Copiar titular',commonOwner,'Bancos',esc(commonOwner)+'.')+esc(identity(commonOwner))+'</div>':'')+'<dl>'+
    group.rows.map(function(row){
     var tigo=group.title==='Tigo Money',shared=group===groups[0]&&commonOwner;
     var context=tigo?group.title+' · '+row[0]:row[0];
     var valueLabel=row[0]==='Kash'?'Copiar usuario':'Copiar número';
     return '<div><dt>'+esc(tigo?'Tigo Money':row[0])+(!shared&&row[2]?'<small>'+esc(row[2])+'</small>':'')+'</dt><dd class="gc-bank-account-number"><strong>'+esc(row[1])+'</strong></dd>'+(!shared&&row[3]?'<dd class="gc-pay-owner">'+copyButton('Copiar titular',row[3],context,esc(row[3]))+'</dd>':'')+'<dd class="gc-bank-row-actions">'+
      (group.title==='Cuentas bancarias'?copyButton('Copiar cuenta completa',completeBank(row),context,'Copiar cuenta'):'')+
      copyButton(valueLabel,row[1],context,'Copiar '+valueLabel.slice(7).toLowerCase(),true)+'</dd></div>';
    }).join('')+
    '</dl></section>';
  }).join('')+
  '</div><div class="gc-bank-content gc-bank-sender" id="gcBankSender" hidden>'+
  '<button type="button" class="gc-bank-back">← Volver a las cuentas</button>'+
  '<div class="gc-bank-fields"><label>WhatsApp del cliente (opcional)<input id="gcBankPhone" type="tel" inputmode="tel" autocomplete="off" placeholder="Ej. 9876-5432" maxlength="30" aria-describedby="gcBankPhoneHelp"></label>'+
  '<label>Banco<select id="gcBankSelect">'+banks.map(function(bank,index){return '<option value="'+index+'">'+esc(bank[0])+'</option>';}).join('')+'<option value="all">Todos los bancos ('+banks.length+')</option></select></label></div>'+
  '<div id="gcDniField"><label for="gcShareDni">DNI del titular · Solo al compartir todos</label><input id="gcShareDni" type="text" inputmode="numeric" autocomplete="off" placeholder="0000-0000-00000"><small>Opcional. Si lo guardás, cualquier persona que use este navegador podrá verlo.</small><div><button type="button" id="gcDniSave">Guardar en este navegador</button> <button type="button" id="gcDniForget" hidden>Olvidar DNI</button></div></div>'+
  '<p id="gcBankPhoneHelp" hidden>Ingresá 8 dígitos de Honduras o un número internacional con +.</p>'+
  '<div class="gc-bank-preview" aria-live="polite"><p id="gcBankProgress"></p><strong id="gcBankMessageTitle"></strong><p id="gcBankMessageBody"></p></div>'+
  '<p class="gc-bank-instructions">El número del cliente es opcional. También podés elegir el contacto en WhatsApp.</p></div>'+
  '<footer class="gc-bank-footer"><p role="status" class="gc-bank-status"></p><div id="gcBankListActions" class="gc-bank-share-actions">'+
  (banks.length?copyButton('Copiar todos los bancos',allBanks,'Bancos','Copiar todos ('+banks.length+')',true):'')+'<button type="button" class="btn gc-bank-whatsapp" id="gcBankStart">Compartir todos</button></div>'+
  '<div id="gcBankSendActions" class="gc-bank-share-actions" hidden><button type="button" class="btn outline" id="gcBankPrevious">Copiar</button>'+
  '<a class="btn gc-bank-whatsapp" id="gcBankOpen" target="_blank" rel="noopener noreferrer"></a></div></footer>';
 var directory=panel.querySelector('#gcBankDirectory'),sender=panel.querySelector('#gcBankSender');
 var phoneInput=sender.querySelector('#gcBankPhone'),bankSelect=sender.querySelector('#gcBankSelect');
 var launch=panel.querySelector('#gcBankOpen'),previous=panel.querySelector('#gcBankPrevious');
 var start=panel.querySelector('#gcBankStart');
 var status=panel.querySelector('.gc-bank-status');
 var currentText='';
 start.hidden=!banks.length;
 bankSelect.value='all';
 var dniKey='gc.bankShare.ownerDni.v1',dniInput=sender.querySelector('#gcShareDni');
 var saveDni=sender.querySelector('#gcDniSave'),forgetDni=sender.querySelector('#gcDniForget');
 function savedDni(){
  try{return localStorage.getItem(dniKey)||''}catch(_){return ''}
 }
 saveDni.onclick=function(){
  if(!identity('Renee Gabriel Guerrero Coello',true)||dniInput.getAttribute('aria-invalid')==='true'){
   status.textContent='Ingresá los 13 dígitos del DNI para guardarlo.';dniInput.focus();return;
  }
  try{
   localStorage.setItem(dniKey,dniInput.value);
   resetMessages();status.textContent='DNI guardado solo en este navegador.';
  }catch(_){status.textContent='Este navegador no permitió guardar el DNI.'}
 };
 forgetDni.onclick=function(){
  try{localStorage.removeItem(dniKey);dniInput.value='';resetMessages();status.textContent='DNI eliminado de este navegador.'}
  catch(_){status.textContent='No se pudo eliminar el DNI.'}
 };
 function resetMessages(){
  panel.querySelector('.gc-copy-fallback')?.remove();
  status.textContent='';
  var all=bankSelect.value==='all',bank=banks[Number(bankSelect.value)];
  var dni=sender.querySelector('#gcShareDni'),includeDni=all&&banks.some(row=>ownerName(row)==='Renee Gabriel Guerrero Coello');
  sender.querySelector('#gcDniField').hidden=!includeDni;
  
  var incomplete=includeDni&&dni.value!==''&&!/^(?:\d{13}|\d{4}-\d{4}-\d{5})$/.test(dni.value);
  dni.setAttribute('aria-invalid',String(incomplete));
  forgetDni.hidden=!savedDni();
  saveDni.textContent=savedDni()?'Actualizar DNI':'Guardar en este navegador';
  previous.disabled=incomplete;
  if(incomplete)status.textContent='Completá los 13 dígitos del DNI o dejalo vacío.';
  currentText=all?bankMessage(banks,true):completeBank(bank);
  var phone=whatsappCustomerPhone(phoneInput.value),invalid=Boolean(phoneInput.value.trim()&&!phone);
  phoneInput.setAttribute('aria-invalid',String(invalid));sender.querySelector('#gcBankPhoneHelp').hidden=!invalid;
  sender.querySelector('#gcBankProgress').textContent=all?banks.length+' cuentas · Un solo mensaje':'Cuenta seleccionada';
  sender.querySelector('#gcBankMessageTitle').textContent=all?'Depósito / Transferencia':bank[0];
  sender.querySelector('#gcBankMessageBody').innerHTML=esc(currentText).replace(/\*([0-9 -]+)\*/g,'<strong>$1</strong>').replace(/\n/g,'<br>');

  previous.textContent=all?'Copiar todos':'Copiar cuenta';
  launch.textContent='WhatsApp';
  if(invalid||incomplete)launch.removeAttribute('href');
  else launch.href=phone?whatsappCustomerUrl(phone,currentText):'https://wa.me/?text='+encodeURIComponent(currentText);
  launch.setAttribute('aria-disabled',String(invalid||incomplete));
 }
 function showSender(open){
  if(!open){sender.querySelector('#gcShareDni').value='';resetMessages();}
  panel.querySelector('.gc-copy-fallback')?.remove();
  directory.hidden=open;
  sender.hidden=!open;
  panel.querySelector('#gcBankListActions').hidden=open;
  panel.querySelector('#gcBankSendActions').hidden=!open;
  status.textContent='';
  panel.querySelector('#gcBankHeading').textContent=open?'Enviar cuentas por WhatsApp':'Datos de pago';
  panel.querySelector('header p').textContent=open?'Copiá o compartí los datos completos en un solo mensaje.':'Elegí un método y copiá los datos que necesitás.';
  if(open){
   bankSelect.value='all';dniInput.value=savedDni();
   resetMessages();
   sender.scrollTop=0;bankSelect.focus({preventScroll:true});
  }else start.focus();
 }
 phoneInput.value=customerPhone||'';
 directory.querySelectorAll('[data-method]').forEach(function(tab){
  tab.onclick=function(){
   directory.querySelectorAll('[data-method]').forEach(b=>b.setAttribute('aria-pressed',String(b===tab)));
   directory.querySelectorAll('section').forEach((section,i)=>section.hidden=i!==Number(tab.dataset.method));
   directory.scrollTop=0;
   panel.querySelector('#gcBankListActions').hidden=directory.querySelector('section:not([hidden])').dataset.kind!=='0';
   status.textContent='';
  };
 });
 start.onclick=function(){showSender(true);};
 sender.querySelector('.gc-bank-back').onclick=function(){showSender(false);};
 bankSelect.onchange=resetMessages;
 sender.querySelector('#gcShareDni').oninput=resetMessages;
 phoneInput.oninput=resetMessages;
 async function copyBank(value,button,label){
  if(!value)return;
  var old=panel.querySelector('.gc-copy-fallback');if(old)old.remove();
  var ok=false;
  try{await navigator.clipboard.writeText(value);ok=true}catch(e){}
  if(!ok&&panel.open){
   var field=document.createElement('textarea');field.className='gc-copy-fallback';field.value=value;field.readOnly=true;field.setAttribute('aria-label','Texto listo para copiar');
   status.before(field);field.focus();field.select();field.setSelectionRange(0,value.length);
   try{ok=document.execCommand('copy')}catch(e){}
   if(ok){field.remove();button.focus({preventScroll:true})}
   else{status.textContent='Texto seleccionado. Mantené presionado y elegí Copiar.';return;}
  }
  status.textContent=label;
  if(!button.closest('.gc-pay-owner')){
   button.classList.add('is-copied');clearTimeout(button.gcTimer);
   button.gcTimer=setTimeout(function(){button.classList.remove('is-copied')},1500);
  }
 }
 previous.onclick=()=>copyBank(currentText,previous,bankSelect.value==='all'?'Se copiaron las '+banks.length+' cuentas.':'Cuenta copiada.');
 launch.onclick=function(e){if(!launch.hasAttribute('href')){e.preventDefault();phoneInput.focus()}};
 panel.addEventListener('click',function(event){
  var button=event.target.closest('[data-copy]');if(!button)return;
  var value=copyValues[Number(button.dataset.copy)];
  copyBank(value,button,button.closest('#gcBankListActions')?'Se copiaron las '+banks.length+' cuentas completas.':'Datos copiados.');
 });
 panel.addEventListener('close',function(){panel.remove();});
 root.appendChild(panel);
 panel.showModal();
}
['bankTop','bankNav'].forEach(function(id){$(id).onclick=function(){showBankAccounts(document.body);};});
function cartView(refresh){
 var previous=refresh===true?customerData(true):cartView.saved?.customer||null;
 var reopening=refresh!==true&&!!previous;
 var activeField=refresh===true&&currentDialog==='cart'?document.activeElement:null;
 var focusedId=activeField?.id, caret=activeField?.selectionStart;
 if(!previous||!cartView.draft){
  var date=new Date();
  cartView.draft={date:date,reference:quoteReference(date)};
 }
 var removed=previous?cartView.removed:null;
 cartView.removed=removed;
 var previousScroll=previous&&!reopening?$('gcCartScroll')?.scrollTop||0:0;
 var previousSearch=reopening?cartView.saved.localSearch:previous?$('gcLocalSearch')?.value||'':'';
 var previousPdfDiscount=reopening?cartView.saved.discount:previous?[$('gcPdfDiscountMode')?.value,$('gcPdfDiscountValue')?.value]:null;
 var previousPreviewFormat=previous?$('gcPreviewFormat')?.value:null;
 var previousTab=previous&&!reopening&&$('gcItemsSection')?.hidden?'gcReviewSection':'gcItemsSection';
 var previousPanels=reopening?cartView.saved.panels:previous?['gcPaymentCompare','gcCustomerDetails','gcQuoteDiscount','gcPreviewDetails'].filter(function(id){return $(id)?.open;}):[];
 currentDialog='cart';
 var root=wrap(`<div class="gc-checkout"><header class="gc-cart-head"><img alt="" src="${esc(logoUrl())}"><div><h2 id="gcCartTitle">Mi cotización</h2><p id="gcCartCount"></p></div></header>
 <ol class="gc-quote-steps" aria-label="Pasos de la cotización">
  <li aria-current="step"><span aria-hidden="true">1</span> <button type="button">Productos</button></li>
  <li><span aria-hidden="true">2</span> <button type="button">Entrega y pago</button></li>
 </ol>
 <div class="gc-cart-scroll" id="gcCartScroll">
<div class="gc-cart-layout"><div class="gc-cart-main">
<section class="gc-section" id="gcItemsSection" data-cart-group="gcItemsSection"><div class="gc-item-heading"><h3>Productos</h3><button type="button" id="gcKeepShopping">＋ Seguir comprando</button></div>
<div class="gc-find"><input id="gcCartFind" type="search" autocomplete="off" placeholder="Agregar por nombre o código" aria-label="Buscar para agregar a la cotización"><div id="gcCartMatches" hidden></div></div>
<div class="gc-cart-undo" id="gcCartUndo" hidden><span role="status">Producto quitado</span><button type="button" class="btn outline">Deshacer</button></div><div id="gcCartItems"></div><button id="gcClear" type="button" class="btn outline">Vaciar carrito</button></section>
<section class="gc-section gc-cart-settings" id="gcReviewSection" data-cart-group="gcReviewSection" hidden>
 <button class="gc-cart-back" id="gcCartBack" type="button">Volver a productos</button>
 <h3>Entrega y pago</h3>
 <div class="gc-cart-fields">
  <label>Entrega<select id="gcCartShipping"><option value="national">Envío nacional</option><option value="local">Comayagua y alrededores</option><option value="pickup">Retiro en tienda</option></select></label>
  <label>Pago<select id="gcCartPayment"><option value="transfer">Depósito / Transferencia</option><option value="tigo">Tigo Money</option><option value="cod">Pagar al recibir</option><option value="all">Comparar</option></select></label>
 </div><div id="gcLocalField" class="gc-local-chooser" hidden>
 <div class="gc-local-fields"><label for="gcLocalSearch">Buscar barrio, colonia o destino<input id="gcLocalSearch" type="search" placeholder="Ej. Lomas del Río, Suyapa, Lejamaní" autocomplete="off"></label>
 <label for="gcLocalZone">Zona de entrega<select id="gcLocalZone"><option value="">Seleccioná un destino</option></select></label></div>
 <div id="gcLocalSummary" class="gc-local-summary" aria-live="polite"><div><strong id="gcLocalName">Elegí tu zona de entrega</strong><span id="gcLocalPlace">El costo se agrega a tu cotización.</span></div><b id="gcLocalCost" hidden></b></div>
 <details class="gc-local-terms"><summary>Condiciones de entrega local</summary><p>Salida desde Col. Piedras Bonitas. Incluye 10 min de cortesía. Si solicitás espera adicional (L 15–20), una parada extra (L 15 en la ciudad o L 20 fuera) o entrega calle adentro en Jarín (L 5–10), acordaremos el cargo antes del cobro. Sin servicio local en Siguatepeque ni La Libertad.</p></details>
</div>
 <p id="gcSelectedTotal" class="gc-payment-note" role="status" hidden></p>
 <details class="gc-cart-compare" id="gcPaymentCompare"><summary>Bancos y formas de pago</summary>
  <div id="gcCompare"></div>
  <button type="button" id="gcPaymentBanks" class="btn outline gc-payment-banks">Ver datos bancarios</button>
 </details>
 </section></div>
<aside class="gc-cart-summary">
 <details class="gc-section" id="gcCustomerDetails" data-cart-group="gcReviewSection"><summary id="gcCustomerHeading">Datos de entrega (opcional)</summary><div class="gc-customer-grid">
 <label>Nombre<input id="customerName" placeholder="Nombre del cliente" autocomplete="name" maxlength="100"></label>
 <label>Celular<input id="customerPhone" type="tel" inputmode="tel" autocomplete="tel" placeholder="Ej. 9876-5432" maxlength="30" aria-describedby="gcPhoneHelp"><small id="gcPhoneHelp" hidden>Usá 8 dígitos de Honduras o un número internacional con +.</small></label>
 <label id="gcDepartmentField">Departamento<select id="customerDepartment"></select></label>
 <label id="gcMunicipalityField">Municipio<select id="customerMunicipality"></select></label>
 <label id="gcAddressField" class="gc-full"><span id="gcAddressLabel">Barrio, colonia o referencia</span><input id="customerAddress" maxlength="160" placeholder="Dirección para la entrega"></label>
</div></details>
 <section class="gc-section" id="gcQuoteSummary" data-cart-group="gcReviewSection" hidden>
  <header class="gc-quote-summary-head">
   <h3>Resumen</h3><button type="button" id="gcCopyRef">Copiar referencia</button>
   <p><span>${esc(cartView.draft.reference)}</span></p>
  </header>
  <details id="gcQuoteDiscount"><summary>Aplicar descuento</summary>
   <fieldset class="gc-pdf-discount" aria-label="Descuento de la cotización">
    <label>Aplicar por<select id="gcPdfDiscountMode"><option value="amount">Descuento en lempiras (L)</option><option value="percent">Porcentaje (%)</option></select></label>
    <label><span id="gcDiscountUnit">Cantidad a descontar (L)</span><input type="text" id="gcPdfDiscountValue" inputmode="decimal" maxlength="14" placeholder="Ej. 130"></label>
   </fieldset>
  </details>
  <dl class="gc-price-breakdown" id="gcReviewBreakdown"></dl><section id="gcMethodCards" aria-label="Totales por forma de pago"></section>
  <label class="gc-omit"><input type="checkbox" id="gcOmit" ${cartView.draft.omit?'checked':''}> Ocultar datos del cliente en texto y archivos</label>
  <div class="gc-share-row"><button type="button" id="gcStoreWa" disabled>WhatsApp a la tienda</button><button type="button" id="gcCopyText" disabled>Copiar texto</button></div>
  <small id="gcCopyFeedback" role="status"></small>
  <textarea id="gcCopyFallback" readonly hidden aria-label="Texto de la cotización"></textarea>
  <details id="gcPreviewDetails" class="gc-quote-preview" aria-labelledby="gcPreviewTitle"><summary id="gcPreviewTitle">Vista previa</summary>
   <div class="gc-preview-head"><label>Formato <select id="gcPreviewFormat"><option value="pdf">PDF</option><option value="png">Imagen</option></select></label><button id="gcZoom" type="button" disabled>Ampliar</button></div>
   <p id="gcPreviewStatus" role="status">Preparando vista previa…</p>
   <div id="gcPreviewPages" class="gc-preview-pages"></div>
  </details>
  <div id="gcCustomerWhatsApp" class="gc-customer-wa" hidden>
   <h3>Enviar por WhatsApp</h3><p id="gcWaRecipient"></p>
   <div class="gc-wa-choices"><button type="button" id="gcWaText" disabled>Enviar texto</button><button type="button" id="gcWaImage" disabled>Enviar imagen</button></div>
   <p id="gcWaHandoff" hidden><span></span> <a target="_blank" rel="noopener noreferrer">Abrir chat del cliente</a></p>
  </div>
  <details id="gcFileOptions" open><summary hidden>Descargar o compartir archivo</summary>
  <div class="gc-cart-actions">
   <button type="button" id="gcShareImage" class="btn red"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V2m-5 5 5-5 5 5M5 11H3v10h18V11h-2"/></svg>Compartir imagen</button>
   <button type="button" id="gcSharePdf" class="btn red"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V2m-5 5 5-5 5 5M5 11H3v10h18V11h-2"/></svg>Compartir PDF</button>
   <button type="button" id="gcDownloadPng" class="btn outline"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5"/></svg>Bajar imagen</button>
   <button type="button" id="gcDownloadPdf" class="btn outline"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5"/></svg>Bajar PDF</button>
  </div>
  </details>
  <p id="gcExportFeedback" role="status"></p>
  <details class="gc-section" id="gcAdminQuoteTools">
   <summary>Guardar en el administrador</summary>
   <p>Copiá el código y pegalo en Administrar tienda → Cotizaciones → Importar desde Mi cotización.</p>
   <button type="button" id="gcCopyAdminQuote" class="btn outline" disabled>Copiar código</button>
   <p id="gcAdminQuoteStatus" class="hint" role="status"></p>
   <label id="gcAdminQuoteFallback" hidden>Código para copiar<textarea id="gcAdminQuoteCode" class="input" rows="3" readonly></textarea></label>
  </details>
  <p id="gcQuoteStatus" class="hint" role="status"></p>
 </section>
</aside></div></div>
<footer class="gc-cart-bottom"><div><span id="gcQuickLabel">Total estimado</span><strong id="gcQuickTotal" aria-live="polite"></strong></div><button type="button" id="gcCartNext" class="btn red">Entrega y pago</button></footer>
</div>`);
var itemsBox=root.querySelector('#gcCartItems'),compare=root.querySelector('#gcCompare'),
 shippingSelect=root.querySelector('#gcCartShipping'),paymentSelect=root.querySelector('#gcCartPayment'),paymentNote=root.querySelector('#gcSelectedTotal'),
 nextButton=root.querySelector('#gcCartNext'),
 discountInput=root.querySelector('#gcPdfDiscountValue'),discountMode=root.querySelector('#gcPdfDiscountMode'),quoteStatus=root.querySelector('#gcQuoteStatus'),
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
 root.querySelector('#gcCustomerHeading').textContent=local||national?'Datos de entrega (opcional)':'Datos de contacto (opcional)';
 root.querySelector('#gcAddressLabel').textContent=local?'Dirección y referencia':'Barrio, colonia o referencia';
 root.querySelector('#customerAddress').placeholder=local?'Ej. Casa azul frente al parque':'Dirección para la entrega';
 localName.textContent=zone?zone.name:'Elegí tu zona de entrega';
 localPlace.textContent=zone?[zone.municipality,zone.department].join(', '):'El costo se agrega a tu cotización.';
 localCost.hidden=!zone;
}
localSearch.addEventListener('input',fillLocations);
localSelect.addEventListener('change',function(){localZone=localSelect.value;updateDeliveryFields();totalsRender();});
localSearch.value=previousSearch;fillLocations();updateDeliveryFields();
root.querySelector('#gcKeepShopping').onclick=close;
var findInput=root.querySelector('#gcCartFind'),matches=root.querySelector('#gcCartMatches');
function matchCart(){
 var words=searchWords(findInput.value.trim()),key=words.join('');
 matches.replaceChildren();matches.hidden=!key;
 if(!key)return;
 var results=[];
 for(var p of all){
  if(p.soldOut||p.price===null)continue;
  var score=searchScore(p,words,key);
  if(score>0)results.push({p,score});
 }
 results.sort((a,b)=>b.score-a.score).slice(0,5).forEach(({p})=>{
  var button=document.createElement('button');
  button.type='button';
  button.disabled=checkingUnits(p)||(cart[p.id]||0)>=maxQty(p);
  button.innerHTML=(p.photo?'<img alt="" src="'+esc(p.photo)+'">':'<i></i>')+'<span>'+esc(p.name)+'<small>'+money(p.price)+' · '+esc(displayProductCode(p))+'</small></span><b>'+(checkingUnits(p)?'…':button.disabled?'Máx.':'＋')+'</b>';
  button.onclick=function(){
   add(p);findInput.value='';matchCart();itemRender();totalsRender();
  };
  matches.append(button);
 });
 if(!results.length)matches.textContent=catalogReady?'Sin coincidencias disponibles.':'Buscando en el catálogo…';
}
findInput.value=previous&&!reopening?$('gcCartFind')?.value||'':'';
if(findInput.value)matchCart();
var findTimer;
findInput.oninput=function(){clearTimeout(findTimer);findTimer=setTimeout(matchCart,130);};
findInput.onkeydown=function(e){if(e.key==='Enter'){e.preventDefault();clearTimeout(findTimer);matchCart();matches.querySelector('button')?.focus();}};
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
 root.querySelector('#gcClear').hidden=!items.length;
 var lineCount=items.length===1?'1 producto':items.length+' productos';
 root.querySelector('#gcCartCount').textContent=count?lineCount+(count===items.length?'':' · '+count+' unidades'):'Sin productos';
 root.querySelector('#gcCartScroll').classList.toggle('gc-cart-empty',!items.length);
 if(!items.length){
  root.querySelector('#gcItemsSection').hidden=false;
  if(!catalogReady&&Object.keys(cart).length){itemsBox.textContent='Actualizando los productos guardados…';return;}
  itemsBox.innerHTML='<div class="gc-cart-empty-message"><strong>Tu cotización está vacía</strong><p>Abrí un producto y tocá Añadir para preparar tu cotización.</p><a class="btn outline" href="#catalogo">Explorar productos</a></div>';
  itemsBox.querySelector('a').addEventListener('click',close);return;
 }
 items.forEach(function(i,index){
  var limit=maxQty(i.p),atLimit=i.qty>=limit;
  var availability=i.p.stock===null?stockText(i.p):(atLimit&&limit<i.p.stock?'Límite de '+limit+' por cotización':stockText(i.p));
  var row=wrap(`<div class="gc-item">
   <div class="gc-quote-item">${i.p.photo?'<img src="'+esc(i.p.photo)+'" alt="" loading="lazy">':''}<div><strong>${esc(i.p.name)}</strong><small>${money(i.p.price)} por unidad</small>${availability?'<small class="gc-item-stock'+(atLimit?' gc-item-stock-limit':'')+'">'+esc(availability)+'</small>':''}</div></div>
   <div class="gc-item-side">
    <div class="qty" role="group" aria-label="Cantidad de ${esc(i.p.name)}"><button type="button" class="gc-dec" aria-label="Disminuir cantidad">−</button><input class="gc-item-quantity" type="text" maxlength="2" inputmode="numeric" aria-label="Cantidad de ${esc(i.p.name)}" value="${i.qty}"><button type="button" class="gc-inc" aria-label="Aumentar cantidad">+</button></div>
    <div class="gc-line-total"><small>Importe</small><b>${money(i.p.price*i.qty)}</b></div>
    <button type="button" class="gc-remove-item" aria-label="Quitar ${esc(i.p.name)}" title="Quitar producto"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg></button>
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
  var quantity=row.querySelector('.gc-item-quantity');
  quantity.onfocus=function(){this.select();};
  quantity.oninput=function(){
   this.value=this.value.replace(/[^0-9]/g,'').slice(0,2);
   var n=Number(this.value);
   if(!n)return;
   i.qty=cart[i.p.id]=Math.min(n,limit);
   if(n>limit){this.value=String(limit);toast('Máximo disponible: '+limit);}
   plus.disabled=i.qty>=limit;
   plus.title=plus.disabled?'Cantidad máxima alcanzada':'';
   this.closest('.gc-item').querySelector('.gc-item-stock')?.classList.toggle('gc-item-stock-limit',plus.disabled);
   this.closest('.gc-item').querySelector('.gc-line-total b').textContent=money(i.qty*i.p.price);
   saveCart();totalsRender();
  };
  quantity.onblur=function(){this.value=String(i.qty);};
  quantity.onkeydown=function(e){if(e.key==='Enter')this.blur();};
  minus.onclick=function(){changeQty(i.qty-1,minus);};
  plus.disabled=atLimit;
  if(atLimit)plus.title='Cantidad máxima alcanzada';
  plus.onclick=function(){changeQty(i.qty+1,plus);};
  var remove=row.querySelector('.gc-remove-item');
  remove.onclick=function(){changeQty(0,remove);};
  itemsBox.appendChild(row.firstElementChild);
 });
}
function totalsRender(){var items=cartItems(),base=calc(items,shippingMode);
 var units=items.reduce((sum,item)=>sum+item.qty,0);
 root.querySelector('#gcCartCount').textContent=units?items.length+(items.length===1?' producto':' productos')+' · '+units+(units===1?' unidad':' unidades'):'Sin productos';
root.querySelector('#gcDiscountUnit').textContent=discountMode.value==='percent'?'Porcentaje a descontar (%)':'Cantidad a descontar (L)';
var discount=quoteDiscountCents(discountInput.value,discountMode.value,base.subtotal);
var q=discount?calc(items,shippingMode,discount):base;if(q.zone)localCost.textContent=q.shipping===0?'Envío gratis':money(q.shipping);
var cod=paymentSelect.querySelector('option[value=cod]');
if(q.localPay!==paymentSelect.hasAttribute('data-local')){
 paymentSelect.toggleAttribute('data-local',q.localPay);
 payMode=q.localPay?'transfer':'all';
}
for(const o of paymentSelect.options){
 o.hidden=q.localPay&&o.value!=='transfer';
 if(o.value==='transfer')o.textContent=q.localPay?localMethods:'Depósito / Transferencia';
}
if(q.localPay)payMode='transfer';
cod.disabled=!q.codAllowed;
if(cod.disabled&&payMode==='cod')payMode='transfer';
paymentSelect.value=payMode;
var chosen=q.prices[payMode==='all'?'transfer':payMode],fee=payMode==='cod'?q.codFee:0;
var needsZone=q.shipping===null;
compare.innerHTML=paymentRows(q);
var review=root.querySelector('#gcReviewBreakdown');
review.innerHTML='<div class="gc-summary-half"><dt>Productos</dt><dd>'+money(q.grossSubtotal)+'</dd></div>'+
 (q.discount?'<div><dt>Descuento</dt><dd>− '+money(q.discount)+'</dd></div><div><dt>Subtotal con descuento</dt><dd>'+money(q.subtotal)+'</dd></div>':'')+
 '<div class="gc-summary-half"><dt>Valor del envío</dt><dd>'+(needsZone?'Elegí una zona':q.shipping===0?'Sin costo':money(q.shipping))+'</dd></div>';
root.querySelector('#gcMethodCards').innerHTML=paymentComparisonMarkup(q);
if(items.length&&payMode==='tigo')review.insertAdjacentHTML('beforeend','<div><dt>'+tigoFeeLabel+'</dt><dd>'+tigoFeeAmount(q)+'</dd></div>');
if(payMode==='cod'&&chosen!==null)review.insertAdjacentHTML('beforeend','<div><dt>Depositar (envío + recargo)</dt><dd>'+money(q.shipping+fee)+'</dd></div><div><dt>Pagar en efectivo</dt><dd>'+money(q.subtotal)+'</dd></div>');
paymentNote.textContent=needsZone?'Elegí tu colonia o destino para calcular el total.':payMode==='cod'&&!q.codAllowed?q.codReason:'';
paymentNote.hidden=!paymentNote.textContent;
root.querySelector('#gcQuickLabel').textContent='Subtotal · sin envío';
root.querySelector('#gcQuickTotal').textContent=money(q.grossSubtotal);
nextButton.disabled=!items.length||!catalogReady;
nextButton.textContent=catalogReady?'Entrega y pago':'Actualizando…';
quoteStatus.textContent=discount===null?'Ingresá un descuento válido que no supere el subtotal de productos.':payMode==='cod'&&!q.codAllowed?q.codReason:'';
var result={items:items,q:q,discount:discount};updateQuoteOutputs(result);return result;}
shippingSelect.value=shippingMode;
shippingSelect.onchange=function(){shippingMode=this.value;updateDeliveryFields();totalsRender();};
paymentSelect.onchange=function(){payMode=this.value;totalsRender();};
root.querySelector('#gcMethodCards').onclick=function(e){
 const button=e.target.closest('button[data-method]');if(!button)return;
 const prior=payMode;
 paymentSelect.value=button.dataset.method;
 paymentSelect.onchange();
 const focus=this.querySelector('[data-method="'+prior+'"]')||this.querySelector('button');
 focus?.focus({preventScroll:true});
};
if(window.GC_HONDURAS)window.GC_HONDURAS.bind(root.querySelector('#customerDepartment'),root.querySelector('#customerMunicipality'));
else {root.querySelector('#customerDepartment').outerHTML='<input id="customerDepartment" placeholder="Departamento">';root.querySelector('#customerMunicipality').outerHTML='<input id="customerMunicipality" placeholder="Municipio">';}
root.querySelector('#gcClear').onclick=function(){
 if(!cartItems().length||!window.confirm('¿Vaciar el carrito y borrar los datos de esta cotización?'))return;
 cartView.removed=cartView.saved=cartView.draft=null;
 cart=Object.create(null);shippingMode='national';localZone='';payMode='all';saveCart();cartView();
};
function quoteDiscountCents(raw,mode,subtotal){
 raw=raw.trim();
 if(raw==='')return 0;
 if(!/^\d+(?:[.,]\d{0,2})?$/.test(raw))return null;
 var value=Number(raw.replace(',','.')),gross=Math.round(subtotal*100);
 if(!Number.isFinite(value)||value<0)return null;
 if(mode==='percent')return value<=100?Math.ceil(gross*Math.round(value*100)/1000000)*100:null;
 var target=Math.ceil(value)*100;
 return target<=gross?target:null;
}
discountInput.oninput=discountMode.onchange=totalsRender;
function showCartTab(id,focus){
 root.querySelectorAll('[data-cart-group]').forEach(function(section){section.hidden=section.dataset.cartGroup!==id;});
 var reviewing=id==='gcReviewSection';
 root.querySelector('.gc-cart-bottom').hidden=reviewing;
 var steps=root.querySelectorAll('.gc-quote-steps li');
 steps[0].classList.toggle('gc-done',reviewing);
 steps[reviewing?0:1].removeAttribute('aria-current');
 steps[reviewing?1:0].setAttribute('aria-current','step');
 root.querySelector('#gcCartScroll').scrollTop=0;
 totalsRender();
 if(focus)(reviewing?shippingSelect:nextButton).focus({preventScroll:true});
}
nextButton.onclick=function(){showCartTab('gcReviewSection',true);};
root.querySelector('#gcCartBack').onclick=function(){showCartTab('gcItemsSection',true);};
root.querySelectorAll('.gc-quote-steps button').forEach(function(button,i){
 button.onclick=function(){
  if(!button.closest('li').hasAttribute('aria-current'))(i?nextButton:root.querySelector('#gcCartBack')).click();
 };
});
root.querySelector('#gcCopyRef').onclick=async function(){
 var ref=root.querySelector('.gc-quote-summary-head span');
 try{
  await navigator.clipboard.writeText(ref.textContent);
  this.textContent='¡Copiada!';
  setTimeout(()=>{this.textContent='Copiar referencia';},1700);
 }catch(e){window.getSelection().selectAllChildren(ref);this.textContent='Copiá la selección';}
};
root.querySelector('#gcOmit').onchange=function(){
 cartView.draft.omit=this.checked;
 root.querySelector('#gcCopyFallback').value='';
 totalsRender();
};
var exportButtons=['gcSharePdf','gcDownloadPdf','gcDownloadPng','gcShareImage'].map(function(id){return root.querySelector('#'+id);});
var previewDetails=root.querySelector('#gcPreviewDetails'),previewFormat=root.querySelector('#gcPreviewFormat'),
 previewPages=root.querySelector('#gcPreviewPages'),previewStatus=root.querySelector('#gcPreviewStatus');
var previewTimer,previewVersion=0,previewKey=null,exportBusy=false,availableQuote=null;
var waBox=root.querySelector('#gcCustomerWhatsApp'),waHandoff=root.querySelector('#gcWaHandoff');
var waButtons=[root.querySelector('#gcWaText'),root.querySelector('#gcWaImage')];
var fileOptions=root.querySelector('#gcFileOptions');
var adminCopyButton=root.querySelector('#gcCopyAdminQuote');
var adminCopyStatus=root.querySelector('#gcAdminQuoteStatus');
var adminCopyFallback=root.querySelector('#gcAdminQuoteFallback');
var adminCopyText=root.querySelector('#gcAdminQuoteCode');
var adminQuoteCode='';
adminCopyButton.onclick=async function(){
 if(!adminQuoteCode)return;
 try{
  await navigator.clipboard.writeText(adminQuoteCode);
  adminCopyFallback.hidden=true;
  adminCopyStatus.textContent='Código copiado. Pegalo en Cotizaciones dentro del administrador.';
 }catch(error){
  adminCopyText.value=adminQuoteCode;
  adminCopyFallback.hidden=false;
  adminCopyText.focus();
  adminCopyText.select();
  adminCopyStatus.textContent='Copiá el código seleccionado.';
 }
};

var waContext=null,waKey=null;
function setWhatsAppState(quote){
 var phoneInput=root.querySelector('#customerPhone');
 var key=JSON.stringify([phoneInput.value,quote]);
 if(key===waKey)return;
 waKey=key;
 var phone=whatsappCustomerPhone(phoneInput.value);
 var invalid=!!phoneInput.value.trim()&&!phone;
 root.querySelector('#gcPhoneHelp').hidden=!invalid;
 phoneInput.setAttribute('aria-invalid',String(invalid));
 var fileSummary=fileOptions.querySelector('summary');
 var prioritizeFiles=!phone;
 if(fileSummary.hidden!==prioritizeFiles){
  fileSummary.hidden=prioritizeFiles;
  fileOptions.open=prioritizeFiles;
 }
 waBox.hidden=!phone;
 root.querySelector('#gcWaRecipient').textContent=phone?'Cliente · +'+phone:'';
 waContext=phone&&quote?{phone:phone,quote:quote}:null;
 waButtons.forEach(function(button){button.disabled=!waContext;});
 waHandoff.hidden=true;
 waHandoff.querySelector('a').removeAttribute('href');
}
waButtons[0].onclick=function(){
 if(!waContext)return;
 window.open(whatsappCustomerUrl(waContext.phone,whatsappQuoteText(waContext.quote)),'_blank','noopener,noreferrer');
};
waButtons[1].onclick=async function(){
 if(!waContext)return;
 var context=waContext;
 this.disabled=true;
 waHandoff.hidden=true;
 quoteStatus.textContent='Preparando imagen…';
 try{
  var file=await window.GC_EXPORT.quoteFile(context.quote,'png');
  if(waContext!==context||!root.isConnected||currentDialog!=='cart')return;
  window.GC_EXPORT.saveFile(file);
  waHandoff.querySelector('span').textContent='Adjuntá '+file.name+' desde Descargas en el chat de +'+context.phone+'.';
  var link=waHandoff.querySelector('a');
  link.href=whatsappCustomerUrl(context.phone,'Te comparto la cotización '+context.quote.reference+' de Gamer Comayagua.');
  waHandoff.hidden=false;
  link.focus({preventScroll:true});
  quoteStatus.textContent='';
 }catch(error){
  if(waContext===context)quoteStatus.textContent='No se pudo preparar la imagen. Volvé a intentarlo.';
 }finally{if(waContext===context)this.disabled=false;}
};
var storeWa=root.querySelector('#gcStoreWa'),copyText=root.querySelector('#gcCopyText');
var copyFeedback=root.querySelector('#gcCopyFeedback'),fallback=root.querySelector('#gcCopyFallback');
storeWa.onclick=function(){
 if(availableQuote)window.open(whatsappCustomerUrl(PHONE,'Hola, quisiera confirmar esta cotización.\n\n'+whatsappQuoteText(availableQuote)),'_blank','noopener,noreferrer');
};
copyText.onclick=async function(){
 if(!availableQuote)return;
 var text=whatsappQuoteText(availableQuote);
 try{await navigator.clipboard.writeText(text);copyFeedback.textContent='Cotización copiada.';}
 catch(error){fallback.hidden=false;fallback.value=text;fallback.focus();fallback.select();copyFeedback.textContent='Seleccioná Copiar en tu dispositivo.';}
};
function updateQuoteOutputs(result){
 var valid=catalogReady&&result.items.length&&result.q.shipping!==null&&result.discount!==null&&result.q.prices[payMode==='all'?'transfer':payMode]!==null;
 var reviewing=!root.querySelector('#gcQuoteSummary').hidden;
 var quote=reviewing&&valid?quoteDocument(result.items,result.q,cartView.draft.omit?{}:customerData(),cartView.draft):null;
 if(quote&&cartView.draft.omit&&shippingMode==='local')quote.details=[['Entrega','Entrega local']];
 availableQuote=quote;
 storeWa.disabled=copyText.disabled=!quote;
 fallback.hidden=true;copyFeedback.textContent='';
 var nextAdminCode=quote?adminQuoteTransfer(cartView.draft.reference,result.items,result.q,payMode):'';
 if(adminQuoteCode!==nextAdminCode){
  adminQuoteCode=nextAdminCode;
  adminCopyFallback.hidden=true;
  adminCopyStatus.textContent='';
 }
 adminCopyButton.disabled=!adminQuoteCode;
 setWhatsAppState(quote);
 exportButtons.forEach(function(button){button.disabled=exportBusy||!quote;});

 var layout=root.querySelector('#gcQuoteLayout')?.value||'normal';
 var key=quote&&previewDetails.open?JSON.stringify([quote,previewFormat.value,layout]):null;
 if(key===previewKey){
  if(!quote)previewStatus.textContent='Completá los datos válidos para ver tu cotización.';
  return;
 }
 previewKey=key;
 var version=++previewVersion;
 clearTimeout(previewTimer);
 previewPages.querySelectorAll('canvas').forEach(function(canvas){canvas.width=canvas.height=1;});
 previewPages.replaceChildren();
 root.querySelector('#gcZoom').disabled=true;
 if(!key){
  previewStatus.textContent=quote?'':'Completá los datos válidos para ver tu cotización.';
  return;
 }
 var format=previewFormat.value;
 previewStatus.textContent='Actualizando vista previa…';
 previewTimer=setTimeout(async function(){
  try{
   var canvases=await window.GC_EXPORT.quotePreview(quote,format,layout);
   if(version!==previewVersion||!root.isConnected||currentDialog!=='cart'){
    canvases.forEach(function(canvas){canvas.width=canvas.height=1;});return;
   }
   canvases.forEach(function(canvas,index){canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Cotización, página '+(index+1));previewPages.appendChild(canvas);});
   root.querySelector('#gcZoom').disabled=!canvases.length;
   previewStatus.textContent=canvases.length>1?canvases.length+' páginas · Se guardarán juntas en PDF.':'';
  }catch(error){
   if(version!==previewVersion)return;
   previewKey=null;
   previewStatus.textContent='No se pudo generar la vista previa. Volvé a abrirla o cambiá el formato.';
  }
 },250);
}
if(previousPreviewFormat)previewFormat.value=previousPreviewFormat;
previewDetails.ontoggle=previewFormat.onchange=totalsRender;
root.querySelector('#gcCustomerDetails').addEventListener('input',totalsRender);
root.querySelector('#gcCustomerDetails').addEventListener('change',totalsRender);
async function exportQuote(format,share){
 var quoteStatus=root.querySelector('#gcExportFeedback');
 var result=totalsRender(),q=result.q;
 if(!catalogReady){quoteStatus.textContent='Esperá a que se actualice el catálogo.';return;}
 if(!result.items.length){quoteStatus.textContent='Agregá un producto para preparar la cotización.';return;}
 if(q.shipping===null){localSelect.focus();return;}
 if(result.discount===null){root.querySelector('#gcQuoteDiscount').open=true;discountInput.focus();return;}
 if(!availableQuote||exportBusy)return;
 var quote=availableQuote;
 exportBusy=true;exportButtons.forEach(function(button){button.disabled=true;});
 quoteStatus.textContent='Preparando cotización…';
 try{
  var file=await window.GC_EXPORT.quoteFile(quote,format);
  if(!root.isConnected)return;
  if(share&&navigator.share&&navigator.canShare?.({files:[file]})){
   try{
    await navigator.share({files:[file]});
    quoteStatus.textContent='';
    return;
   }catch(error){
    if(error.name==='AbortError'){
     quoteStatus.textContent='También podés descargar el archivo y adjuntarlo en la app.';
     return;
    }
   }
  }
  window.GC_EXPORT.saveFile(file);
  quoteStatus.textContent=(file.type==='application/pdf'?(format==='png'?'Se descargó un PDF con todas las páginas.':'PDF descargado.'):'Imagen descargada.')+(share?' Adjuntalo en la app que prefieras.':'');
  setTimeout(function(){if(!exportBusy)quoteStatus.textContent='';},4500);
 }catch(error){quoteStatus.textContent='No se pudo generar el archivo. Probá de nuevo.';}
 finally{exportBusy=false;exportButtons.forEach(function(button){button.disabled=!availableQuote;});}
}
exportButtons[3].onclick=function(){exportQuote('png',true);};
exportButtons[0].onclick=function(){exportQuote('pdf',true);};
exportButtons[1].onclick=function(){exportQuote('pdf',false);};
exportButtons[2].onclick=function(){exportQuote('png',false);};
root.querySelector('#gcPaymentBanks').onclick=function(){showBankAccounts(root,root.querySelector('#customerPhone').value);};
itemRender();open(root,'cart');showCartTab(cartItems().length?previousTab:'gcItemsSection');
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
 totalsRender();
 if(focusedId&&$(focusedId)&&root.contains($(focusedId))){
  var restored=$(focusedId);
  if(activeField.tagName==='INPUT')restored.value=activeField.value;
  restored.focus({preventScroll:true});
  if(caret!=null&&restored.setSelectionRange)restored.setSelectionRange(caret,caret);
 }
}}
async function fetchStatic(){
 var early=await window.gcFirstCatalog;
 window.gcFirstCatalog=null;
 var meta=early?early.meta:await fetch('data/meta.json',{cache:'no-store'}).then(function(r){if(!r.ok)throw Error('Catálogo no disponible');return r.json();});
var chunks=await Promise.all(meta.parts.map(function(path,i){if(early?.chunks[i])return early.chunks[i];return fetch(path,{cache:"no-cache"}).then(function(r){if(!r.ok)throw Error('Archivo faltante: '+path);return r.json();});}));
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
function jsonp(url,params,timeout){return new Promise(function(resolve,reject){var callback='gcPublic_'+Math.random().toString(36).slice(2),tag=document.createElement('script'),timer=setTimeout(function(){finish(Error('Demasiado tiempo sin respuesta'));},timeout||18000);
function finish(err,data){clearTimeout(timer);tag.remove();try{delete window[callback];}catch(e){}if(err)reject(err);else resolve(data);}
window[callback]=function(data){finish(null,data);};tag.onerror=function(){finish(Error('No fue posible actualizar'));};tag.src=url+(url.includes('?')?'&':'?')+new URLSearchParams(Object.assign({},params,{callback:callback}));document.head.appendChild(tag);});}
function catalogUrl(endpoint){
 var url=String(endpoint||'').trim();
 return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)?url:'';
}
function updateStore(next){
 if(!next)return;
 var oldMark=JSON.stringify([store.watermark,store.logo]);
 var merged=Object.assign({},store,next),mark=merged.watermark;
 if(mark&&/^gamer$/i.test(String(mark.text||'').trim())){
  merged.watermark=Object.assign({},mark,{text:'Gamer Comayagua 3151-7755'});
 }
 // Migración del antiguo patrón fijo a tres firmas. Los diseños guardados tienen tamaños explícitos.
 if(mark&&!Array.isArray(mark.sizes)&&Number(mark.quantity)===6&&/^gamer/i.test(String(mark.text||''))&&!mark.image){
  merged.watermark=Object.assign({},merged.watermark,{quantity:3,sizes:[100,70,100]});
 }
 store=merged;
 applyLogo();
 try{localStorage.setItem('gc-mark-config',JSON.stringify({watermark:store.watermark,logo:store.logo}));}catch(error){}
 if(oldMark===JSON.stringify([store.watermark,store.logo]))return;
 document.querySelectorAll('.photo,.gc-detail-image,.gc-combo-photo').forEach(function(frame){
  var image=frame.querySelector('.gc-product-image');
  if(!image||image.dataset.gcWatermarkTarget!=='true')return;
  frame.querySelector('.gc-watermark')?.remove();
  frame.insertAdjacentHTML('beforeend',watermarkMarkup('photos'));
  alignMark(image);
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
function ownPhoto(product,mirrors,image){
 var mirror=mirrors[product.id];image=image||product.image;
 var path=mirror&&mirror.source===image?mirror.path:image;
 return /^assets\/(?:catalog|products)\/[\w.-]+\.(?:webp|jpg|jpeg|png)$/i.test(path)?new URL(path,oldSite).href:cleanUrl(path);
}
function ownProducts(rows,mirrors){
 var ids=new Set();
 return prepare(rows.flatMap(function(p){
  if(!p||p.active!==true||!p.name||!/^[a-zA-Z0-9_-]{1,43}$/.test(p.id||'')||ids.has(p.id))return [];
  ids.add(p.id);
  if(p.pricingCode)productCodes['propio-'+p.id]=String(p.pricingCode);
  var regular=wholePrice(p.price),offer=wholePrice(p.promoPrice),discounted=offer!==null&&offer<regular;
  var stampedImages=Array.from(new Set([p.image].concat(p.images||[]))).filter(function(url){return /^https:\/\/drive\.google\.com\/thumbnail\?.*&sz=w1200(?:&|$)/i.test(url);}).map(function(url){return ownPhoto(p,mirrors,url);});
  var images=Array.from(new Set([p.image].concat(Array.isArray(p.images)?p.images:[]).map(function(image){return ownPhoto(p,mirrors,image)}).filter(Boolean))).slice(0,7);
  return [{id:'propio-'+p.id,ref:p.code||p.id,stampedImages:stampedImages,own:true,code:p.code,name:p.name,category:p.category,
   price:discounted?offer:regular,regularPrice:discounted?regular:null,promotion:discounted||Boolean(p.promoText),
   photo:images[0]||ownPhoto(p,mirrors),images:images,photoFallback:mirrors[p.id]?.source===p.image?cleanUrl(p.image):'',stock:p.stock,description:p.description,cod:p.codAllowed===true,freeShipping:p.freeShipping===true}];
 }));
}
function catalogKey(p){return p.code?compact(p.code)+'|'+norm(p.name):'';}
async function init(){
 try{var local=JSON.parse(localStorage.getItem('gc-mark-config')||'null');if(local)store=Object.assign({},store,local);}catch(error){}
 applyLogo();
 var supplier=[],own=[],mirrors={},staticRows=[],pricingLoaded=false;
 // Solo datos públicos. Volver a calcular los precios a partir de las filas originales.
 var cacheKey='gc-preview-fixed-4';
 try{
  var cached=JSON.parse(localStorage.getItem(cacheKey)||'null');
  if(cached&&Date.now()-cached.time<900000&&Array.isArray(cached.rows)){
   supplierMarkup=cached.markup;
   fixedPrices=new Set(cached.excluded||[]);
   readConfirmedInventory(cached.supplierStock);
   readSupplierEdits(cached.supplierEdits);
   Object.assign(manualSupplierPrices,cached.manual);
   Object.assign(productCodes,cached.codes);
   supplier=prepare(cached.rows);
   own=ownProducts(cached.own||[],{});
  }
 }catch(error){}
 var ownRaw=[];
 // La vista previa no debe reactivar fichas propias si falla el conector.
 var ownReceived=false;
 function rememberFront(rows){
  if(!pricingLoaded||!rows.length)return;
  var ids=new Set(listed.slice(0,48).concat(cartItems().map(i=>i.p)).map(p=>p.id));
  var selected=rows.filter(p=>ids.has(String(p.id))).slice(0,148);
  var codes=Object.fromEntries(selected.map(p=>[p.id,productCodes[p.id]]));
  try{localStorage.setItem(cacheKey,JSON.stringify({time:Date.now(),rows:selected,own:ownRaw.slice(0,80),
   supplierStock:Array.from(stockById.values()),supplierEdits:Array.from(supplierEdits.values()),codes:codes,manual:manualSupplierPrices,excluded:Array.from(fixedPrices),markup:supplierMarkup}));}catch(error){}
 }
 function updateCatalog(refreshCart=true){
  if(!supplier.length&&!own.length&&!catalogReady)return;
  var ownKeys=new Set(own.map(catalogKey).filter(Boolean));
  const unique=new Set();
  all=own.concat(supplier.filter(p=>!withdrawn.has(p.id)&&!ownKeys.has(catalogKey(p)))).filter(p=>{
   if(!p.photo||unique.has(p.id))return false;
   unique.add(p.id);return true;
  });
  if(window.parent!==window&&incomingLink.get('respuestas')==='1'){
   parent.postMessage({gcCatalogChange:true},location.origin);return;
  }
  if(catalogReady && supplier.length && navigator.onLine && window.gcSnapshot)
   window.gcSnapshot({supplier,own,codes:productCodes,at:Date.now()});
  var retained=all.some(function(p){return p.own;});
  renderCounts();
  $('ownOnly').hidden=!retained;
  $('ownOnly').setAttribute('aria-pressed',String(onlyOwn));
  if(!retained&&catalogReady){onlyOwn=false;$('ownOnly').setAttribute('aria-pressed','false');}
  selectCategory();
  if(requestedCategory&&(!incomingLink.get('subcategoria')||catalogReady)&&all.some(function(product){return categoryMatches(product,requestedCategory);})){
   var choice=Array.from($('category').options).find(function(option){return categoryKey(option.value)===categoryKey(requestedCategory);});
   if(!choice){choice=new Option(requestedCategory,requestedCategory);$('category').add(choice);}
   $('category').value=choice.value;
   syncSubcategories(choice.value);
   $('subcategory').value=incomingLink.get('subcategoria')||'';
   for(const id of ['gcMin','gcMax','gcQtyMin','sort']){
    const val=incomingLink.get(id),el=$(id);
    if(val&&(el.options?[...el.options].some(o=>o.value===val):/^\d{1,9}$/.test(val)))el.value=val;
   }
   if(incomingLink.get('gratis')==='1')$('gcFree').checked=true;
   featureScope=choice.value+'|'+$('subcategory').value;
   chosenFeatures=[...new Set(incomingLink.getAll('tipo'))].filter(tag=>all.some(p=>categoryMatches(p,choice.value)&&subcategoryName(p)===$('subcategory').value&&features(p).includes(tag)));
   requestedCategory=null;
   $('catalogo').scrollIntoView({block:'start',behavior:'instant'});
  }
  filter(false);
  if(!frontOrder.size&&listed.length&&!$('search').value&&!requestedCategory&&!onlyPromos&&!onlyOwn&&!onlyNew&&!onlyCombos){
   listed.slice(0,24).forEach((p,i)=>frontOrder.set(p.id,i));
  }
  if(inventoryReady)renderCombos();
  if(catalogReady&&!stockRefreshPending)warmSearch(all);
  if(catalogReady&&requestedProduct){
   var linked=all.find(function(product){return product.id===requestedProduct;});
   if(!linked){
    var duplicate=supplier.find(function(product){return product.id===requestedProduct;});
    var key=duplicate&&catalogKey(duplicate);
    if(key)linked=own.find(function(product){return catalogKey(product)===key;});
   }
   if(linked){requestedProduct=null;pageProductId=linked.id;}
  }
  if(productPageMode&&!requestedProduct){
   var current=all.find(function(p){return p.id===pageProductId;});
   if(current)detail(current,true);
  }
  if(refreshCart&&currentDialog==='cart')cartView(true);
  if(currentDialog==='product'&&catalogReady&&detail.pendingId){
   var updated=all.find(p=>p.id===detail.pendingId);
   if(updated)detail(updated,false);
   else {close();toast('Este producto ya no está disponible.');}
  }
 }
 window.gcBasket=()=>cartItems().map(({p,qty})=>({id:p.id,name:p.name,price:p.price,qty}));
 if(!navigator.onLine && window.caches){
  try{
   const copy=await (await caches.open('gc-public-data')).match('./ultima');
   if(copy){
    window.addEventListener('online',()=>location.reload(),{once:true});
    const saved=await copy.json();
    stockRefreshPending=false;supplier=saved.supplier;own=saved.own;
    Object.assign(productCodes,saved.codes);
    inventoryReady=catalogReady=true;
    updateCatalog();
    $('syncStatus').textContent='Copia local · Confirmá precios y existencias al reconectar';
    return;
   }
  }catch(e){console.warn(e)}
 }
 if(supplier.length&&!requestedProduct&&!requestedCategory)updateCatalog();
 var url=catalogUrl(window.GC_LIVE_ENDPOINT),first=url?jsonp(url,{offset:'0',limit:'400'}):null;
 var savedWatermark;
 if(first)first.then(function(data){
  if(data.ok&&data.store)updateStore(savedWatermark?{...data.store,watermark:savedWatermark}:data.store);
 },function(){});
 var supplierLive=first?fetchLive(url,first).then(function(rows){return rows;},function(){return null;}):Promise.resolve(null);
 var policyEndpoint=catalogUrl(window.GC_OWN_LIVE_ENDPOINT);
 var pricingPolicy=policyEndpoint?jsonp(policyEndpoint,{action:'pricing'}).then(function(data){
  if(!data.ok||!Number.isFinite(data.effectiveMarkup)||data.effectiveMarkup<0||data.effectiveMarkup>200)return;
  readCodPolicy(data.codPolicy);
  freshItems=Array.isArray(data.additions)?data.additions.filter(p=>p&&p.photo&&p.price>0&&p.id):[];
  freshItems.forEach((p,i)=>{recentProductIds.add(String(p.id));recentProductOrder.set(String(p.id),i-freshItems.length)});
  readConfirmedInventory(data.supplierStock);
  readSupplierEdits(data.supplierEdits);
  window.gcSeason?.(data.festival);
  if(Array.isArray(data.classifications)){
   gcReadClasses(data.classifications);
   try{localStorage.setItem('gc-classes-1',JSON.stringify([...gcClasses.values()]))}catch(e){}
  }
  if(Array.isArray(data.rates)&&data.rates.length===2&&data.rates.every(x=>(typeof x==='number'&&x>=0&&x<=100||typeof x==='string'&&/^L [0-9]{1,7}$/.test(x)))){
   window.GC_RECARGOS={tigo:data.rates[0],cod:data.rates[1]};
   try{localStorage.setItem('gc-rates-v1',JSON.stringify(window.GC_RECARGOS))}catch(e){}
   if(parent!==window)parent.postMessage({gcRates:data.rates},location.origin);
  }
  pricingLoaded=true;
  manualSupplierPrices=Object.create(null);
  supplierMarkup=data.effectiveMarkup;
  fixedPrices=new Set(Array.isArray(data.excluded)?data.excluded:[]);
  (Array.isArray(data.manualPrices)?data.manualPrices:[]).forEach(function(item){
   if(item&&/^[\w-]{1,80}$/.test(item.id)&&wholePrice(item.price))manualSupplierPrices[item.id]=item;
  });
  
 }).catch(function(){}):Promise.resolve();
 var codesSnapshot=fetch('data/codigos-productos.json'+catalogRevision,{cache:'no-cache'}).then(function(response){
  if(!response.ok)throw Error('Códigos no disponibles');
  return response.json();
 }).then(function(data){// Usar la opción verificada junto con las existencias. Conservar las demás en el archivo de códigos.
  var selectedCodes={"540":"GC540C192V317","728":"GC728C343V520","1027":"GC1027C172V300","1133":"GC1133C37V55","1151":"GC1151C227V344.41","2571":"GC2571C80V120","2576":"GC2576C95V142","2607":"GC2607C28V42","2623":"GC2623C258V387","2868":"GC2868C33V47","2952":"GC2952C11V16","3122":"GC3122C48V150","3123":"GC3123C48V150","3395":"GC3395C772V1278","3418":"GC3418C123V185.47","3420":"GC3420C1377V2089","3452":"GC3452C148V222.86","3915":"GC3915C312V474","5384":"GC5384C1995V3059","5530":"GC5530C70V87","5704":"GC5704C295V442","5928":"GC5928C278V417","5982":"GC5982C48V72","5984":"GC5984C205V308","5987":"GC5987C346V518","6123":"GC6123C436V654","6411":"GC6411C115V172","6665":"GC6665C170V258","6671":"GC6671C1651V2531","6876":"GC6876C45V67","7198":"GC7198C149V226","7360":"GC7360C36V150","7427":"GC7427C42V62","7434":"GC7434C143V214","7472":"GC7472C74V111","8037":"GC8037C327V458","8075":"GC8075C434V639","8115":"GC8115C71V107","8116":"GC8116C76V114","8129":"GC8129C94V141","8291":"GC8291C148V222","8316":"GC8316C190V285","8851":"GC8851C46V150","8855":"GC8855C46V150","8857":"GC8857C46V150","8858":"GC8858C141V211","9064":"GC9064C39V58","9361":"GC9361C140V196","9494":"GC9494C115V181","10128":"GC10128C6248V9997","10292":"GC10292C47V150","10295":"GC10295C47V150","10506":"GC10506C308V456","11068":"GC11068C65V117","11181":"GC11181C934V1308"};
  Object.keys(selectedCodes).forEach(function(id){
   if(String(data[id]||'').split(' / ').includes(selectedCodes[id]))data[id]=selectedCodes[id];
  });
  Object.assign(productCodes,data);comboReference=prepare(window.GC_COMBO_REFERENCE||[]);}).catch(function(){});
 var ownSnapshot=fetch('data/productos-propios.json'+catalogRevision,{cache:'no-cache'}).then(function(response){
  if(!response.ok)throw Error('Copia de productos propios no disponible');
  return response.json();
 }).then(async function(data){
  mirrors=data.mirrors||{};
  var backup=data.activeBackup;
  try{
   var recent=JSON.parse(localStorage.getItem('gc-own-active-v2'));
   if(recent&&Date.parse(recent.at)>Date.parse(backup.at))backup=recent;
  }catch(e){}
  if(!pricingLoaded&&Array.isArray(data.fixedOwn)){
   data.fixedOwn.forEach(id=>fixedPrices.add('own:'+id));
  }
  if(backup&&Date.now()-Date.parse(backup.at)<86400000&&Array.isArray(backup.products)){
   ownRaw=backup.products.filter(p=>!withdrawn.has('propio-'+p.id)).map(p=>({...p,stock:null}));
   own=ownProducts(ownRaw,mirrors);
   updateCatalog();
  }
 }).catch(console.error);
 async function fetchAdminOwn(){
  var endpoint=catalogUrl(window.GC_OWN_LIVE_ENDPOINT);
  if(!endpoint)return null;
  var data=await jsonp(endpoint,{action:'products'},40000);
  if(!data.ok||data.catalogSchemaVersion!==3||!Array.isArray(data.products)||!Array.isArray(data.inactiveIds))throw Error('Catálogo del administrador inválido');
  return data;
 }
 var refreshOwn=(async function(){
  var fromAdmin=await fetchAdminOwn().catch(function(){return null;});
  if(fromAdmin?.watermark&&typeof fromAdmin.watermark.enabled==='boolean'){
   savedWatermark=fromAdmin.watermark;
   updateStore({watermark:savedWatermark});
  }
  await Promise.all([ownSnapshot,pricingPolicy,codesSnapshot]);
  if(!fromAdmin)return;
  acceptOwn(fromAdmin);
 })().catch(console.error);
 function acceptOwn(fromAdmin){
  ownCheckedAt=Date.now();
  if(Array.isArray(fromAdmin.retiredSupplierIds)){
   withdrawn=new Set(fromAdmin.retiredSupplierIds.map(String).concat(fromAdmin.inactiveIds.map(function(id){return 'propio-'+id;})));
   try{localStorage.setItem('gc-withdrawn-v1',JSON.stringify(Array.from(withdrawn)));}catch(error){}
  }
  var inactive=new Set(fromAdmin.inactiveIds.map(String));
  ownReceived=true;
  ownRaw=fromAdmin.products.filter(function(p){return p&&!inactive.has(String(p.id));});
  try{localStorage.setItem('gc-own-active-v2',JSON.stringify({at:new Date().toISOString(),products:ownRaw}));}catch(e){}
  own=ownProducts(ownRaw,mirrors);
 }

 var inventorySnapshot=fetch('data/stock-proveedor.json'+catalogRevision,{cache:'no-cache'}).then(function(response){
  if(!response.ok)throw Error('Inventario no disponible');
  return response.json();
 }).then(function(data){supplierStockSnapshot=data;}).catch(function(){});
 var supplierSnapshot=fetchStatic().then(async function(rows){
  if(!supplier.length&&rows.length&&!requestedProduct&&!requestedCategory){
   supplier=prepare(rows);updateCatalog();
  }
  await Promise.all([inventorySnapshot,codesSnapshot]);
  staticRows=rows;
  $('syncStatus').textContent='Catálogo Gamer Comayagua · existencias según última verificación';
 }).catch(function(e){console.error(e);if(!all.length)$('resultCount').textContent='Catálogo no disponible';});
 var ready=Promise.all([Promise.race([refreshOwn,new Promise(resolve=>setTimeout(resolve,9000))]),ownSnapshot,supplierSnapshot,pricingPolicy]).then(function(){
  ownOffline=!ownReceived;
  showSyncNotice();
  if(ownOffline)own=ownProducts(ownRaw,mirrors);
  if(!staticRows.length)supplier=[];
  inventoryReady=catalogReady=true;performance.mark('gc-catalog-ready');
  if(freshItems.length){
   const existing=new Set(staticRows.map(p=>String(p.id)));
   staticRows=freshItems.filter(p=>!existing.has(String(p.id))).concat(staticRows);
   currentSupplierAdditions=freshItems.filter(p=>!existing.has(String(p.id))).concat(currentSupplierAdditions);
  }
  if(staticRows.length)supplier=prepare(staticRows);
  updateCatalog();
  rememberFront(staticRows);
 });
 Promise.all([refreshOwn,ready]).then(function(){
  if(ownOffline&&ownReceived){
   ownOffline=false;showSyncNotice();
   if(currentDialog==='product'&&detail.lastId)detail.pendingId=detail.lastId;
   updateCatalog();rememberFront(staticRows);
  }
 });
 var refreshSupplier=Promise.all([supplierLive,ready]).then(function(results){
  stockRefreshPending=false;
  if(results[0]?.length){comboPrices='ready';var liveIds=new Set(results[0].map(function(p){return String(p.id);}));var priceOverrides=new Map(currentSupplierAdditions.filter(function(p){return p.storePriceOverride;}).map(function(p){return [String(p.id),p];}));
  var verifiedPhotos=new Map(freshItems.map(p=>[String(p.id),p.photo]));
  var liveProducts=results[0].map(function(p){
   if(!p.photo&&verifiedPhotos.has(String(p.id)))p={...p,photo:verifiedPhotos.get(String(p.id))};
   var override=priceOverrides.get(String(p.id));
   return override?{...p,price:override.price,regularPrice:null,discount:0,promotion:override.promotion===true,storePriceOverride:true}:p;
  });
  var completeRows=currentSupplierAdditions.filter(function(p){return !liveIds.has(String(p.id));}).concat(liveProducts);
  staticRows=completeRows; supplier=prepare(completeRows);updateCatalog();rememberFront(completeRows);$('syncStatus').textContent='✓ Precios de la tienda sincronizados';}
  else{comboPrices='unavailable';updateCatalog();}
 });
 await refreshSupplier;
 // Consultar las dos lecturas públicas del administrador solo con la pestaña visible.
 // Una consulta nueva no cambia la fecha de verificación de un producto del proveedor.
 let busy=false,lastRead=Date.now(),lastSheet=Date.now();
 function inventoryKey(p){
  return JSON.stringify([p.id,p.stock,p.stockVerifiedAt,p.stockObservation,p.soldOut,stockTone(p),cardStock(p)]);
 }
 function currentInventory(){
  const rows=own.concat(supplier.filter(p=>!withdrawn.has(p.id)));
  return new Map(rows.map(p=>[p.id,inventoryKey(p)]));
 }
 let lastState=currentInventory();
 function repaintInventory(){
  const state=currentInventory();
  const changed=id=>state.get(id)!==lastState.get(id);
  if(state.size===lastState.size&&![...state.keys()].some(changed))return;
  if(currentDialog==='product'&&detail.lastId&&changed(detail.lastId))detail.pendingId=detail.lastId;
  const refreshCart=Object.keys(cart).some(changed);
  if(refreshCart){
   const available=new Map(own.concat(supplier).map(p=>[p.id,p]));
   let reduced=false;
   for(const id of Object.keys(cart)){
    const item=available.get(id);
    if(!item||!changed(id)||!confirmedStock(item)||cart[id]<=maxQty(item))continue;
    if(maxQty(item))cart[id]=maxQty(item);else delete cart[id];
    reduced=true;
   }
   if(reduced){saveCart();toast('Tu cotización cambió por disponibilidad. Revisá las cantidades.');}
  }
  lastState=state;
  updateCatalog(refreshCart);
 }
 async function pollInventory(force=false){
  if(document.hidden||busy||!policyEndpoint||!navigator.onLine||(!force&&Date.now()-lastRead<15000))return;
  busy=true;lastRead=Date.now();
  try{
   // La hoja del proveedor está paginada. Solo aplicar conteos fechados más recientes.
   if(url&&Date.now()-lastSheet>=300000){
    lastSheet=Date.now();
    fetchLive(url,jsonp(url,{offset:'0',limit:'400'})).then(rows=>{
     const byId=new Map(rows.map(row=>[String(row.id),row]));
     let changed=false;
     staticRows=staticRows.map(p=>{
      const row=byId.get(String(p.id));
      if(!row||row.code&&p.code&&String(row.code)!==String(p.code))return p;
      const time=Date.parse(row.stockVerifiedAt);
      if(!Number.isFinite(time)||time>Date.now()+300000||time<=Date.parse(p.stockVerifiedAt)||
         !Number.isInteger(row.stock)||row.stock<0)return p;
      changed=true;
      return {...p,stock:row.stock,stockVerifiedAt:row.stockVerifiedAt,soldOut:row.soldOut===true,status:row.status};
     });
     if(changed){supplier=prepare(staticRows);repaintInventory();}
    }).catch(()=>{ /* conservar la última lectura fechada */ });
   }
   const reads=await Promise.allSettled([fetchAdminOwn(),jsonp(policyEndpoint,{action:'pricing'})]);
   const admin=reads[0].value,policy=reads[1].value;
   if(admin){acceptOwn(admin);ownOffline=false;}
   else if(Date.now()-ownCheckedAt>=180000)ownOffline=true;
   if(policy?.ok&&Array.isArray(policy.supplierStock)){
    if(readConfirmedInventory(policy.supplierStock)&&staticRows.length)supplier=prepare(staticRows);
   }
   showSyncNotice();
   repaintInventory();
  }finally{busy=false;}
 }
 setInterval(()=>pollInventory(),60000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){repaintInventory();pollInventory();}});
 window.addEventListener('offline',()=>{ownOffline=true;repaintInventory();});
 window.addEventListener('online',()=>pollInventory(true));

 if(requestedProduct){$('productPageBody').textContent='Este producto ya no aparece en el catálogo.';requestedProduct=null;}
}
function openCatalog(source,product){
 if(!window.GC_EXPORT)return;
 var category=$('category').value, query=$('search').value.trim();
 var choices=Array.from($('category').options).filter(function(o){return o.value;}).map(function(o){return o.value;});
 var selected=source==='product'?[product]:source==='selected'?all.filter(function(p){return selectedCatalog.has(p.id);}):null;
 window.GC_EXPORT.open({
  nationalQuote:function(p){return calc([{p:p,qty:1}],'national');},
  source:source,selected:selected,getSelected:function(){if(source==='product')return [all.find(function(p){return p.id===product.id;})||product];return all.filter(function(p){return selectedCatalog.has(p.id);});},categories:choices,category:category,subcategory:$('subcategory').value,query:query,
  categoryLabel:categoryName,allProducts:function(){return all;},results:function(){return listed;},
  publicLink:function(scope){
   var url=new URL('./',location.href);
   url.searchParams.set('disponibles','1');
   if(scope.startsWith('category:'))url.searchParams.set('categoria',scope.slice(9));
   if(scope==='result'){
    if(query)url.searchParams.set('q',query);
    if(category)url.searchParams.set('categoria',category);
    featureUrl(url);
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
$('gcSelectCatalog').onclick=function(){selectingCatalog=!selectingCatalog;updateCatalogControls();render();};
if($('gcPickExit'))$('gcPickExit').onclick=function(){if(selectingCatalog)$('gcSelectCatalog').click();};
function openCards(items,allPhotos=false){
 if(!catalogReady||!window.GC_EXPORT?.openCards){toast('Esperá a que se cargue el catálogo.');return}
 window.GC_EXPORT.openCards(items,{allPhotos,logo:logoUrl(),watermark:store.watermark,phone:PHONE,money:money,stockText:stockText,
  code:displayProductCode,nationalQuote:p=>calc([{p:p,qty:1}],'national')});
}
$('gcPickAll').onclick=function(){
 const remove=listed.every(p=>selectedCatalog.has(p.id));
 listed.forEach(p=>remove?selectedCatalog.delete(p.id):selectedCatalog.add(p.id));
 updateCatalogControls();render();
};
$('gcPickCards').onclick=function(){openCards(all.filter(p=>selectedCatalog.has(p.id)));};
if($('gcPickGo'))$('gcPickGo').onclick=function(){if(selectedCatalog.size)openCatalog('selected');};
$('gcCreateCatalog').onclick=function(){openCatalog('selected');};
$('gcCategoryCatalog').onclick=function(){openCatalog('category');};
$('gcShareCategory').onclick=function(){
 var category=$('category').value;
 if(category)shareStoreLink('categoria',category,category);
};
$('ownOnly').onclick=function(){onlyOwn=!onlyOwn;this.setAttribute('aria-pressed',String(onlyOwn));filter();};
function renderStoreView(){
 var params=new URLSearchParams(location.search);
 $('search').value=params.get('q')||'';
 var view=params.get('vista');
 if(!view && location.hash==='#combos')view='combos';
 if(view!=='combos'&&view!=='promociones'&&view!=='nuevo')view='todos';
 onlyPromos=view==='promociones';
 onlyNew=view==='nuevo';
 onlyCombos=view==='combos';
 $('productPage').hidden=!productPageMode;
 $('catalogo').hidden=productPageMode;
 $('combos').hidden=true;
 document.querySelectorAll('[data-store-view]').forEach(function(link){
  if(link.dataset.storeView===view)link.setAttribute('aria-current','page');
  else link.removeAttribute('aria-current');
 });
 $('resultsTitle').textContent=onlyCombos?'Combos':onlyNew?'Lo nuevo':onlyPromos?'Promociones':'Productos';
 filter();
}
document.querySelectorAll('[data-store-view]').forEach(function(link){
 link.onclick=function(event){
  if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  if(productPageMode)return;
  event.preventDefault();
  var filters=link.closest('details');if(filters)filters.open=false;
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
  const query=categoryKey(categoryLookup.value).replace(/^categoria\s+/, '');
  const container=$('categoryChoices');
  container.replaceChildren();
  function addChoice(category,label,sub){
   const button=document.createElement('button');
   button.type='button';
   button.textContent=label;
   if(sub){
    const parent=document.createElement('small');
    parent.textContent=category;
    parent.style.cssText='display:block;font-size:.8em;font-weight:500;margin-top:3px';
    button.appendChild(parent);
   }
   if(!sub){
    const note=document.createElement('small'),types=categoryGroups.get(category)||[];
    note.textContent=category?types.slice(0,3).join(' · ')+(types.length>3?' · +'+(types.length-3):''):'Ver todo';
    button.append(note);
   }
   if(!category)button.classList.add('gc-category-all');
   button.setAttribute('aria-pressed',String(category===categorySelect.value&&(!sub||sub===$('subcategory').value)));
   button.onclick=function(){
    categorySelect.value=category;
    $('subcategory').value='';
    if(sub){syncSubcategories(category);$('subcategory').value=sub;}
    filter();
    categoryPicker.close();
   };
   container.appendChild(button);
  }
  const needle=searchWords(query).join('');
  const match=label=>categoryKey(label).includes(query)||searchWords(label).join('').includes(needle);
  const choices=Array.from(categorySelect.options);
  choices.filter(option=>match(option.textContent)).forEach(option=>addChoice(option.value,option.textContent,''));
  if(query){
   const aliases={'Parlantes':'bocinas altavoces','Audífonos':'auriculares airpods headset orejeras bluetooth','Micrófonos':'microfono karaoke','Enfriadores para celular':'cooler memo','Kits Mobilador':'kit gamer','Controles remotos':'control remoto mando tv','Baterías externas':'power bank','Redes y Wi-Fi':'wifi internet','Mousepads':'mouse pad','Soportes':'holder','Carga y datos':'cables usb','Consolas y videojuegos':'consola juego'};
   for(const option of choices){
    const category=option.value;
    if(!category)continue;
    for(const sub of categoryGroups.get(category)||[]){
     if(sub!==category&&match(sub+' '+(aliases[sub]||'')))addChoice(category,sub,sub);
    }
   }
  }
  $('categoryEmpty').hidden=!!container.childElementCount;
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
let budgetTimer;
const caps=document.querySelectorAll('.budgetSteps button[data-cap]');
for(const b of caps)b.onclick=()=>{
 clearTimeout(budgetTimer);
 $('gcMax').value=b.dataset.cap;
 if(b.dataset.cap && +$('gcMin').value>+b.dataset.cap)$('gcMin').value='';
 filter();
};
for(const field of [$('gcMin'),$('gcMax')]){
 field.oninput=function(){clearTimeout(budgetTimer);budgetTimer=setTimeout(()=>filter(),180)};
 field.onkeydown=function(e){if(e.key==='Enter'){clearTimeout(budgetTimer);filter();if($('gcRangeError').hidden)field.closest('details').open=false}};
}
$('gcFree').onchange=()=>filter();
function resetFilters(){
 $('gcQtyMin').value='';photoOnly=onlySaved=false;
 $('gcMin').value=$('gcMax').value='';$('gcFree').checked=false;
 $('category').value='';
 $('subcategory').value='';
 $('sort').value='default';
 onlyOwn=false;
 $('ownOnly').setAttribute('aria-pressed','false');
 onlyAvailable=false;
 showSoldOut=false;
 $('showSoldOut').checked=false;
 $('inStockOnly').checked=false;
}
$('clearFilters').onclick=function(){
 resetFilters();
 filter();
 document.querySelector('.gc-search-filters summary').focus({preventScroll:true});
};
$('inStockOnly').checked=onlyAvailable;
$('inStockOnly').onchange=function(){onlyAvailable=this.checked;if(onlyAvailable){showSoldOut=false;$('showSoldOut').checked=false;}filter();};
$('showSoldOut').checked=showSoldOut;
$('gcQtyMin').onchange=function(){
 if(this.value){showSoldOut=false;$('showSoldOut').checked=false;}
 filter();
};
$('showSoldOut').onchange=function(){showSoldOut=this.checked;if(showSoldOut){$('gcQtyMin').value='';onlyAvailable=false;$('inStockOnly').checked=false;}filter();};
$('search').addEventListener('input',function(){
 $('clearSearch').hidden=!this.value;
 clearTimeout(searchTimer);
 searchTimer=setTimeout(applySearch,95);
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
if(window.parent!==window && incomingLink.get('respuestas')==='1'){
 window.gcRespuestas=()=>all.length?{preview:!catalogReady,all,ownOffline,stockText,confirmedStock,displayProductCode,categoryName,subcategoryName,features,codMode:codPolicy===null?'legacy':codPolicy?.mode,quoteOrder:(rows,mode,zone)=>calc(rows,mode,0,zone),quote:(p,qty,mode,zone)=>calc([{p,qty}],mode,0,zone)}:null;
}
document.addEventListener('keydown',event=>{
 if(event.key!=='/'||event.defaultPrevented||event.ctrlKey||event.altKey||event.metaKey||event.isComposing)return;
 if(currentDialog||productPageMode||document.querySelector('dialog[open]')||event.target.closest('textarea,input,select,[contenteditable]'))return;
 event.preventDefault();
 $('search').scrollIntoView({block:'center'});
 $('search').focus({preventScroll:true});
 $('search').select();
});
readCart();renderCounts();renderStoreView();renderCombos();init();
})();
