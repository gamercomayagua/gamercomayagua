// Cotizaciones y fichas. El admin usa una copia de versión fija con verificación de integridad.
/* Fichas y catálogos para compartir. */
(function(){
'use strict';
const clean=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w]+/g,'-').replace(/^-|-$/g,'').slice(0,50)||'Productos';
const imageCache=new Map();
function loadImage(src,maxWait=7000){
 return new Promise(resolve=>{
  if(!src){resolve(null);return;}
  const img=new Image();
  const timeout=setTimeout(()=>finish(null),maxWait);
  function finish(value){clearTimeout(timeout);img.onload=img.onerror=null;resolve(value);}
  try{if(new URL(src,location.href).origin!==location.origin)img.crossOrigin='anonymous';}catch(error){}
  img.onload=()=>finish(img);img.onerror=()=>finish(null);img.src=src;
 });
}
function exportPhotoUrl(src){
 try{
  const url=new URL(src,location.href);
  if(!/^https?:$/.test(url.protocol)||url.origin===location.origin||/^(?:wsrv\.nl|images\.weserv\.nl)$/i.test(url.hostname))return '';
  return 'https://wsrv.nl/?'+new URLSearchParams({url:url.href,w:'1600',h:'1600',fit:'inside',output:'webp'});
 }catch(error){}
 return '';
}
function productImageProxies(src){
 const primary=exportPhotoUrl(src);
 if(!primary)return [];
 const query=primary.slice(primary.indexOf('?')+1);
 return [primary,'https://images.weserv.nl/?'+query];
}
async function productImage(src){
 if(!src)return null;
 if(window.gcLocalImage){
  try{
   const blob=await window.gcLocalImage(src);
   if(blob){
    const local=URL.createObjectURL(blob);
    try{const image=await loadImage(local);if(image)return image}
    finally{URL.revokeObjectURL(local)}
   }
  }catch{}
 }
 if(!imageCache.has(src)){
  if(imageCache.size>=18)imageCache.delete(imageCache.keys().next().value);
  const candidates=productImageProxies(src).concat(src);
  const work=(async()=>{
   for(const candidate of candidates){
    const photo=await loadImage(candidate,candidate===src?7000:5000);
    if(photo)return photo;
   }
   return null;
  })().catch(()=>null);
  imageCache.set(src,work);
 }
 const result=await imageCache.get(src);
 if(!result)imageCache.delete(src);
 return result;
}
function picture(ctx,img,x,y,w,h){
 if(!img)return;
 const scale=Math.min(w/img.naturalWidth,h/img.naturalHeight);
 const iw=img.naturalWidth*scale,ih=img.naturalHeight*scale;
 ctx.drawImage(img,x+(w-iw)/2,y+(h-ih)/2,iw,ih);
 return {x:x+(w-iw)/2,y:y+(h-ih)/2,w:iw,h:ih};
}
function lines(ctx,value,width,limit){
 const out=[];let line='';
 for(const word of String(value).split(/\s+/)){
  const candidate=line?line+' '+word:word;
  if(line&&ctx.measureText(candidate).width>width){out.push(line);line=word;}
  else line=candidate;
 }
 if(line)out.push(line);
 if(out.length>limit){
  out.length=limit;
  while(ctx.measureText(out[limit-1]+'…').width>width&&out[limit-1].length>1)out[limit-1]=out[limit-1].slice(0,-1);
  out[limit-1]+='…';
 }
 return out;
}
function label(ctx,value,x,y,width,limit,leading){
 const text=lines(ctx,value,width,limit);
 text.forEach((line,i)=>ctx.fillText(line,x,y+i*leading,width));
}
async function markAssets(settings,logo){
 if(!settings?.enabled||!window.GC_MARKS)return null;
 const template=document.createElement('template');
 template.innerHTML=window.GC_MARKS.markup(settings,logo);
 const root=template.content.firstElementChild;
 if(!root)return null;
 const image=await productImage(root.querySelector('img')?.src);
 return {root,image};
}
// Muestrear la foto detrás de cada firma en coordenadas reales del lienzo.
function signatureInk(ctx,cx,cy,width,height){
 const m=ctx.getTransform(),sampleW=Math.max(1,Math.round(width*m.a)),sampleH=Math.max(1,Math.round(height*m.d));
 const x=Math.max(0,Math.round(cx*m.a+m.e-sampleW/2)), y=Math.max(0,Math.round(cy*m.d+m.f-sampleH/2));
 try{
  const pixels=ctx.getImageData(x,y,Math.min(sampleW,ctx.canvas.width-x),Math.min(sampleH,ctx.canvas.height-y)).data;
  let sum=0,n=0;
  for(let i=0;i<pixels.length;i+=16){
   if(pixels[i+3]<128)continue;
   sum+=pixels[i]*.2126+pixels[i+1]*.7152+pixels[i+2]*.0722;n++;
  }
  return n&&sum/n>135?'#0b1829':'#fff';
 }catch(_){return '#fff'}
}
function markPhoto(ctx,marks,area){
 if(!marks||!area)return;
 const {root,image}=marks,{x,y,w,h}=area;
 const minimum=Math.min(w,h);
 ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
 ctx.globalAlpha=Number(root.style.opacity);ctx.fillStyle=root.style.color;
 for(const mark of root.children){
  const style=mark.style;
  const size=parseFloat(style.width)*minimum/100;
  const text=[...mark.querySelectorAll('.gc-mark-line')].map(l=>l.textContent);
  const fontMatch=style.fontSize.match(/([\d.]+)cqmin/);
  const fontCapMatch=style.fontSize.match(/,\s*([\d.]+)px\s*\)/);
  const font=Math.min(80,(Number(fontMatch?.[1])||0)*minimum/100,fontCapMatch?Number(fontCapMatch[1]):80);
  const leading=Number(mark.querySelector('.gc-mark-text')?.style.getPropertyValue('--mark-leading'))||1.15;
  const textHeight=font*leading*text.length;
  const imageHeight=image?(text.length?size*.52:size):0;
  const gap=imageHeight&&textHeight?font*.15:0;
  const top=-(imageHeight+gap+textHeight)/2;
  const cx=x+parseFloat(style.left)*w/100,cy=y+parseFloat(style.top)*h/100;
  const ink=root.classList.contains('gc-label')?signatureInk(ctx,cx,cy,font*8.2,font*1.9):null;
  ctx.save();ctx.translate(cx,cy);
  ctx.rotate(parseFloat(style.getPropertyValue('--mark-turn'))*Math.PI/180);
  if(image)picture(ctx,image,-size/2,top,size,imageHeight);
  if(text.length&&font){ctx.font='700 '+font+'px '+(style.getPropertyValue('--mark-font')||'system-ui');ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.lineJoin='round';ctx.lineWidth=Math.max(1,font*.04);ctx.strokeStyle=root.style.getPropertyValue('--mark-outline').trim()||'rgba(255,255,255,.9)';ctx.shadowColor='rgba(10,18,34,.34)';ctx.shadowBlur=0;ctx.shadowOffsetY=0;
   const markColor=root.style.getPropertyValue('--mark-color').trim()||'#26384f';
   if(root.classList.contains('gc-label')){
    ctx.shadowColor='transparent';ctx.fillStyle=ink;
    if('textRendering' in ctx)ctx.textRendering='geometricPrecision';
    text.forEach((line,i)=>{
     ctx.font='700 '+font*(i ? .86:1)+'px '+(style.getPropertyValue('--mark-font')||'system-ui');
     if('letterSpacing' in ctx)ctx.letterSpacing=(i ? .07:0)*font+'px';
     const baseline=top+font*leading*(i+.5)+i*font*.06;
     ctx.fillText(line,0,baseline,size);
    });
   }else text.forEach((line,i)=>{const y=top+imageHeight+gap+font*leading*(i+.5);ctx.strokeText(line,0,y,size);ctx.fillStyle=markColor;ctx.fillText(line,0,y,size);});
  }
  ctx.restore();
 }
 ctx.restore();
}
function pagePlan(items,size){
 const pages=[];
 for(let i=0;i<items.length;i+=size)pages.push(items.slice(i,i+size));
 return pages;
}
function roundBox(ctx,x,y,w,h,r,fill,stroke){
 ctx.beginPath();ctx.roundRect(x,y,w,h,r);
 ctx.fillStyle=fill;ctx.fill();
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke();}
}
function stockLabel(product,stockText){
 return product.soldOut?'Agotado':stockText(product);
}
function drawProductCard(ctx,canvas,options,product,logo,photo,marks){
 const w=1080;
 const scale=canvas.width/w,h=canvas.height/scale,navy='#102541',white='#fff',muted='#c9d9ed';
 ctx.scale(scale,scale);ctx.imageSmoothingQuality='high';
 function print(value,x,y,size,weight,color,max,align='left'){
  ctx.textBaseline='middle';ctx.textAlign=align;ctx.font=weight+' '+size+'px system-ui';ctx.fillStyle=color;
  ctx.fillText(value,x,y,max);
 }
 const priced=options.prices!==false&&!product.soldOut&&product.price>0;
 const quote=priced&&options.shipping?options.nationalQuote(product):null;
 const methods=quote?[['Transferencia / Depósito',quote.prices.transfer,'#a6f3dc'],['Tigo Money',quote.prices.tigo,'#ffe296']]:[];
 if(quote?.codAllowed)methods.push(['Pagar al recibir',quote.prices.cod,white]);
 // Square and portrait cards share a full-width payment strip.
 {
  const square=h===w,ink='#142940',red='#b41640',gray='#445b73';
  const footer=h-74,base=footer-(quote?194:0);
  ctx.fillStyle=white;ctx.fillRect(0,0,w,footer);
  if(logo)picture(ctx,logo,28,10,68,68);
  print('Gamer Comayagua',logo?110:32,44,34,800,ink,490);
  print(product.freeShipping?'ENVÍO GRATIS':'Envíos a toda Honduras',w-32,44,28,700,product.freeShipping?'#007356':gray,420,'right');
  ctx.fillStyle='#e3eaf1';ctx.fillRect(28,87,w-56,2);
  const raw=String(options.title||product.name).replace(/\s+/g,' ').trim();
  const split=raw.match(/^(.{3,65}?)\s+\(([^()]+)\)$/);
  const heading=split?split[1]:raw;
  const kit=heading.match(/^(Kit Gamer)\s+(Mobilador)\s+(V\d+)$/i);
  const textW=square?366:(priced?714:1012);
  const titleSize=square?44:46;
  ctx.font='800 '+titleSize+'px system-ui';
  const title=square&&kit?kit.slice(1):lines(ctx,heading,textW,square?5:3);
  const features=split&&square&&/\s\+\s/.test(split[2])&&split[2].split(/\s+\+\s+/).length<=6?split[2].split(/\s+\+\s+/).filter(Boolean):[];
  ctx.font='500 30px system-ui';
  const desc=features.length?features.map(f=>lines(ctx,f,textW-38,3)):
   split?[lines(ctx,split[2],textW,square?6:3)]:[];
  const rows=desc.reduce((n,group)=>n+group.length,0);
  const titleH=square&&kit?153:title.length*(titleSize+7);
  const detailH=rows?18+rows*38+Math.max(0,desc.length-1)*12:0;
  const contentH=titleH+detailH+(square&&priced?146:0);
  const ratio=Math.min(1,(base-170)/contentH);
  const photoEnd=square?base-12:base-Math.max(116,contentH)-44;
  const photoW=square?618:1040;
  if(product.soldOut)ctx.filter='grayscale(100%)';
  const area=picture(ctx,photo,16,102,photoW,photoEnd-102);
  ctx.filter='none';
  if(area){if(!product.watermarked)markPhoto(ctx,marks,area)}
  else print('Foto por consultar',16+photoW/2,(102+photoEnd)/2,30,600,gray,photoW,'center');
  const x=square?682:34;
  if(square)roundBox(ctx,650,114,410,base-140,28,'#f1f5fa');
  ctx.save();
  ctx.translate(x,square?(base+88-contentH*ratio)/2:photoEnd+20);
  ctx.scale(1,ratio);
  let y=0;
  if(square&&kit){
   print(title[0].toUpperCase(),0,30,30,800,gray,225);
   roundBox(ctx,244,0,108,60,14,ink);
   print(title[2],298,30,34,800,white,92,'center');
   print(title[1],-2,111,64,900,ink,textW-10);
   y=titleH;
  }else{
   title.forEach(line=>{print(line,0,y+titleSize/2,titleSize,800,ink,textW);y+=titleSize+7});
  }
  if(rows)y+=18;
  desc.forEach(group=>{
   if(features.length){
    ctx.beginPath();ctx.moveTo(1,y+19);ctx.lineTo(9,y+27);ctx.lineTo(24,y+10);
    ctx.strokeStyle='#008264';ctx.lineWidth=5;ctx.lineJoin='round';ctx.stroke();
   }
   group.forEach(line=>{print(line,features.length?38:0,y+18,30,500,gray,textW-(features.length?38:0));y+=38});
   y+=12;
  });
  if(priced){
   if(square){
    ctx.fillStyle='#cedae6';ctx.fillRect(0,contentH-120,textW-14,2);
    print('Precio',0,contentH-84,28,700,gray,textW);
    print(options.money(product.price),-2,contentH-32,74,900,red,textW-8);
   }else print(options.money(product.price),1012,Math.max(116,contentH)/2,66,900,red,274,'right');
  }
  ctx.restore();
  if(quote){
   ctx.fillStyle=navy;ctx.fillRect(0,base,w,194);
   print(quote.free?'Totales con envío gratis':'Totales con envío nacional',32,base+39,31,800,white,620);
   if(!quote.free)print('Envío incluido  '+options.money(quote.shipping),w-32,base+39,27,600,muted,375,'right');
   const col=(w-48)/methods.length;
   methods.forEach(([label,value,color],i)=>{
    const left=24+i*col;
    if(i){ctx.fillStyle='#415975';ctx.fillRect(left,base+76,2,94)}
    print(label,left+col/2,base+94,30,600,white,col-26,'center');
    print(options.money(value),left+col/2,base+146,53,800,color,col-26,'center');
   });
  }
  const digits=String(options.phone||'').replace(/\D/g,'');
  const contact=digits.length===11?'+'+digits.slice(0,3)+' '+digits.slice(3,7)+'-'+digits.slice(7):digits;
  ctx.fillStyle='#edf3f8';ctx.fillRect(0,footer,w,74);
  print(stockLabel(product,options.stockText),32,footer+37,28,700,ink,426);
  print('WhatsApp  '+contact,w-32,footer+37,32,800,'#00694f',570,'right');
 }
}
async function drawVerticalProduct(options,product){
 const [logo,photo,marks]=await Promise.all([
  loadImage(options.logo),
  productImage(product.photo).then(img=>img||productImage(product.photoFallback)),
  (product.watermarked?null:markAssets(options.watermark,options.logo))
 ]);
 const canvas=document.createElement('canvas');canvas.width=2160;
 canvas.height=options.format==='Cuadrada'?2160:2880;
 drawProductCard(canvas.getContext('2d',{alpha:false}),canvas,options,product,logo,photo,marks);
 return {canvas,missing:!photo&&product.photo?1:0};
}
async function drawMarketplaceProduct(options,product,photoOnly){
 const [photo,marks,logo]=await Promise.all([
  productImage(product.photo).then(img=>img||productImage(product.photoFallback)),
  (product.watermarked?null:markAssets({...options.watermark,enabled:true},options.logo)),
  photoOnly?null:loadImage(options.logo)
 ]);
 const canvas=document.createElement('canvas');
 if(photoOnly){
  if(photo){
   const scale=Math.min(1,1600/Math.max(photo.naturalWidth,photo.naturalHeight));
   canvas.width=Math.max(1,Math.round(photo.naturalWidth*scale));
   canvas.height=Math.max(1,Math.round(photo.naturalHeight*scale));
  }else canvas.width=canvas.height=1080;
 }else{
  canvas.width=canvas.height=2160;
 }
 const ctx=canvas.getContext('2d');
 if(photoOnly){
  if(!photo)throw Error('No se pudo cargar la foto del producto.');
  if(!product.watermarked&&(!marks?.root.childElementCount||(!marks.image&&!marks.root.querySelector('.gc-mark-line')?.textContent.trim())))throw Error('No se pudo cargar la marca de agua.');
  markPhoto(ctx,marks,picture(ctx,photo,0,0,canvas.width,canvas.height));
  return {canvas,missing:0};
 }
 drawProductCard(ctx,canvas,{...options,prices:true},product,logo,photo,marks);
 return {canvas,missing:photo?0:1};
}
async function drawPage(options,items,index,total){
 const {title,prices,logo,watermark,phone,money,stockText}=options;
 const [brand,marks,photos]=await Promise.all([
  loadImage(logo),markAssets(watermark,logo),Promise.all(items.map(product=>productImage(product.photo).then(photo=>photo||productImage(product.photoFallback))))
 ]);
 const width=1200,margin=44,gap=28,top=182;
 const cols=items.length===1?1:items.length===3||items.length>6?3:2;
 const rows=Math.ceil(items.length/cols),cardW=(width-2*margin-(cols-1)*gap)/cols;
 const photoH=Math.min(cardW,790),pad=4,textW=cardW-2*pad;
 const nameSize=cols===3?23:cols===2?30:38,leading=Math.ceil(nameSize*1.2);
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
 const nameFont='700 '+nameSize+'px system-ui';
 ctx.font=nameFont;
 const names=items.map(p=>lines(ctx,p.name,textW,2));
 const heights=Array.from({length:rows},(_,r)=>photoH+22+Math.max(...names.slice(r*cols,r*cols+cols).map(n=>n.length))*leading+(prices?82:54));
 const height=top+heights.reduce((a,b)=>a+b,0)+(rows-1)*40+82;
 const scale=total<=8?1.5:1;
 canvas.width=width*scale;canvas.height=Math.ceil(height*scale);
 ctx.scale(scale,scale);ctx.imageSmoothingQuality='high';
 ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height+1);
 const ink='#10233e',muted='#49607a',accent='#ac1739';
 function type(value,x,y,font,color,max,align='left'){
  ctx.textBaseline='middle';ctx.textAlign=align;ctx.fillStyle=color;ctx.font=font;
  ctx.fillText(value,x,y,max);
 }
 ctx.fillStyle=accent;ctx.fillRect(margin,0,112,8);
 if(brand)picture(ctx,brand,margin,36,104,104);
 const tx=brand?margin+125:margin;
 type('GAMER COMAYAGUA',tx,57,'800 23px system-ui',accent,600);
 ctx.font='800 48px system-ui';
 const headline=lines(ctx,title,665,2);
 headline.forEach((line,i)=>type(line,tx,headline.length===1?108:93+i*37,headline.length===1?'800 48px system-ui':'800 34px system-ui',ink,665));
 type('Pedidos por WhatsApp',width-margin,64,'600 21px system-ui',muted,300,'right');
 type('+'+phone.slice(0,3)+' '+phone.slice(3,7)+'-'+phone.slice(7),width-margin,105,'700 31px system-ui',ink,300,'right');
 ctx.fillStyle='#dde4ed';ctx.fillRect(margin,155,width-2*margin,2);
 let y=top;
 items.forEach((product,i)=>{
  const row=Math.floor(i/cols),col=i%cols;
  if(row&&col===0){
   y+=heights[row-1]+40;
   ctx.fillStyle='#e1e7ee';ctx.fillRect(margin,y-21,width-margin*2,2);
  }
  const n=Math.min(cols,items.length-row*cols);
  const x=margin+col*(cardW+gap)+(cols-n)*(cardW+gap)/2;
  roundBox(ctx,x,y,cardW,photoH,22,'#f3f5f8');
  ctx.save();ctx.clip();
  if(product.soldOut)ctx.filter='grayscale(100%)';
  const area=picture(ctx,photos[i],x,y,cardW,photoH);
  ctx.filter='none';
  if(area){if(!product.watermarked)markPhoto(ctx,marks,area);}
  else type('Foto por consultar',x+cardW/2,y+photoH/2,'600 22px system-ui',muted,textW,'center');
  ctx.restore();
  const left=x+pad,right=x+cardW-pad,base=y+heights[row]-30;
  names[i].forEach((line,j)=>type(line,left,y+photoH+20+leading*(j+.5),nameFont,ink,textW));
  const detailSize=cols===3?17:21;
  if(prices&&!product.soldOut)type(money(product.price),left,base,'800 '+(cols===3?36:48)+'px system-ui',accent,textW*.47);
  type(stockLabel(product,stockText),right,base-(prices?13:0),'700 '+detailSize+'px system-ui',product.soldOut?accent:ink,textW*.5,'right');
  type('Ref. '+String(product.ref||product.id).toUpperCase(),prices?right:left,base+(prices?15:0),'500 '+(detailSize-2)+'px system-ui',muted,textW*.5,prices?'right':'left');
 });
 ctx.fillStyle=ink;ctx.fillRect(0,height-60,width,61);
 type('Precios y existencias sujetos a confirmación',margin,height-30,'500 20px system-ui','#eef3fa',930);
 type((index+1)+' / '+total,width-margin,height-30,'700 20px system-ui','#fff',150,'right');
 return {canvas,missing:photos.filter((image,i)=>!image&&items[i].photo).length};
}
async function drawCover(options, products, pageRange){
 const canvas=document.createElement('canvas');
 canvas.width=1200;canvas.height=1500;
 const ctx=canvas.getContext('2d',{alpha:false});
 const featured=products.filter(p=>p.photo).slice(0,3);
 const [logo,photos,marks]=await Promise.all([loadImage(options.logo),Promise.all(featured.map(p=>productImage(p.photo).then(img=>img||productImage(p.photoFallback)))),markAssets(options.watermark,options.logo)]);
 const gradient=ctx.createLinearGradient(0,0,1200,1500);
 gradient.addColorStop(0,'#101e35');gradient.addColorStop(1,'#213d63');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,1200,1500);
 ctx.fillStyle='#f34a63';ctx.fillRect(56,236,100,8);
 if(logo)picture(ctx,logo,56,52,112,112);
 ctx.textBaseline='top';ctx.fillStyle='#fff';ctx.font='800 32px system-ui';
 ctx.fillText('GAMER COMAYAGUA',logo?192:56,92);
 ctx.font='850 77px system-ui';
 lines(ctx,options.title,1088,2).forEach((line,i)=>ctx.fillText(line,56,280+i*90,1088));
 ctx.fillStyle='#dce7f5';ctx.font='600 30px system-ui';
 ctx.fillText(products.length+' productos disponibles · Envíos a toda Honduras',56,488,1088);
  const visible=featured.map((product,index)=>({product,photo:photos[index]})).filter(item=>item.photo);
  const cardWidth=(1088-Math.max(0,visible.length-1)*18)/Math.max(1,visible.length);
  visible.forEach(({product,photo},i)=>{
   const x=56+i*(cardWidth+18);
   roundBox(ctx,x,590,cardWidth,560,24,'#f4f7fc');
   const area=picture(ctx,photo,x+14,604,cardWidth-28,532);
   if(area){if(!product.watermarked)markPhoto(ctx,marks,area);}
  });
 ctx.fillStyle='#fff';ctx.font='750 34px system-ui';
 ctx.fillText('WhatsApp  +'+options.phone.slice(0,3)+' '+options.phone.slice(3,7)+'-'+options.phone.slice(7),56,1242);
 ctx.fillStyle='#dce7f5';ctx.font='24px system-ui';
 ctx.fillText(pageRange,56,1300);
 ctx.fillText('Precios y existencias sujetos a confirmación',56,1370);
 return canvas;
}
const blob=(canvas,type,quality=.9)=>new Promise((resolve,reject)=>canvas.toBlob(data=>data?resolve(data):reject(Error('El navegador no pudo crear el archivo.')),type,quality));
function makePdf(pages){
 const chunks=[],offsets=[0],encoder=new TextEncoder();let length=0;
 const push=input=>{const bytes=typeof input==='string'?encoder.encode(input):input;chunks.push(bytes);length+=bytes.byteLength;};
 const object=(number,contents)=>{offsets[number]=length;push(number+' 0 obj\n');contents.forEach(push);push('\nendobj\n');};
 push('%PDF-1.4\n');
 object(1,['<< /Type /Catalog /Pages 2 0 R >>']);
 object(2,['<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>']);
 pages.forEach(({jpeg,width,height},i)=>{
  const page=3+i*3, image=page+1, stream=page+2, h=612*height/width;
  const commands='q 612 0 0 '+h.toFixed(3)+' 0 0 cm /Foto Do Q';
  object(page,['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 '+h.toFixed(3)+'] /Resources << /XObject << /Foto '+image+' 0 R >> >> /Contents '+stream+' 0 R >>']);
  object(image,['<< /Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.byteLength+' >>\nstream\n',jpeg,'\nendstream']);
  object(stream,['<< /Length '+commands.length+' >>\nstream\n'+commands+'\nendstream']);
 });
 const xref=length;
 push('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 offsets.slice(1).forEach(offset=>push(String(offset).padStart(10,'0')+' 00000 n \n'));
 push('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF');
 return new Blob(chunks,{type:'application/pdf'});
}
function printOriginal(options,pages,start,end){
 const win=window.open('','_blank');
 if(!win)return false;
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 const logo=options.logo?new URL(options.logo,location.href).href:'';
 const marks=options.watermark&&window.GC_MARKS?window.GC_MARKS.markup(options.watermark,logo):'';
 const styles=window.GC_MARKS?.styles||'';
 const body=pages.slice(start,end).map((items,i)=>{
  const columns=items.length===1?1:items.length===3||items.length>6?3:2;
  return '<article><header>'+(logo?'<img src="'+escape(logo)+'" alt="">':'')+'<div><strong>GAMER COMAYAGUA</strong><small>WhatsApp +'+escape(options.phone)+'</small></div></header>'+
   '<h1>'+escape(options.title)+'</h1><div class="grid" style="--columns:'+columns+'">'+items.map(product=>
    '<section><div class="photo">'+(product.photo?'<img class="product-photo'+(product.soldOut?' sold':'')+'" src="'+escape(product.photo)+'" alt="">'+(product.watermarked?'':marks):'<span>Foto por consultar</span>')+
    '</div><div class="copy"><strong>'+escape(product.name)+'</strong><div class="product-meta">'+
    ((options.prices&&!product.soldOut)?'<b>'+escape(options.money(product.price))+'</b>':'')+
    '<span class="stock'+(product.soldOut?' out':product.stock!==null?' in':'')+'">'+escape(stockLabel(product,options.stockText))+'</span>'+
    '<small>Ref. '+escape(product.ref||product.id)+'</small></div></div></section>'
   ).join('')+'</div><footer>Precios y disponibilidad sujetos a confirmación <span>'+String(start+i+1)+' / '+pages.length+'</span></footer></article>';
 }).join('');
 win.document.open();
 win.document.write('<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(options.title)+' | Gamer Comayagua</title><style>'+styles+
  '*{box-sizing:border-box}body{margin:0;background:#edf2f8;font:14px system-ui,sans-serif;color:#172844}.tools{text-align:center;padding:12px}.tools button{font:inherit;font-weight:800;background:#a91b36;color:white;padding:11px 16px;border:0;border-radius:8px}article{margin:0 auto 18px;padding:22px;background:#f2f5f9;border-top:4px solid #a91b36;width:min(97%,850px);break-after:page}article:last-child{break-after:auto}header{display:flex;align-items:center;gap:10px;background:#101e35;color:white;border-radius:8px;padding:10px}header small{color:#d6e1ef}header img{width:46px;height:46px;object-fit:contain}header strong{font-size:19px}small{display:block;color:#52647c}.grid{display:grid;grid-template-columns:repeat(var(--columns),minmax(0,1fr));gap:9px}section{padding:7px;background:white;min-width:0;border:1px solid #dae2ec;border-radius:10px;break-inside:avoid;display:flex;flex-direction:column}.copy{padding:10px 6px 7px;flex:1;display:flex;flex-direction:column}.copy strong{display:block;line-height:1.28;flex:1;margin-bottom:8px}.product-meta{border-top:1px solid #e3eaf2;padding-top:8px;display:grid;justify-items:start;gap:6px}.copy b{color:#ae1739;font-size:17px}.stock{background:#edf2f8;color:#40546d;font-size:10px;font-weight:700;border-radius:20px;padding:3px 8px}.stock.in{background:#e4f4ec;color:#136345}.stock.out{background:#fbe9ed;color:#91243e}.copy small{font-size:10px;overflow-wrap:anywhere}.photo{position:relative;display:grid;place-items:center;overflow:hidden;background:#f1f4f8;aspect-ratio:1;border-radius:7px}.photo>.product-photo{width:100%;height:100%;object-fit:contain}.photo .sold{filter:grayscale(1)}h1{font-size:21px;margin:13px 0}footer{font-size:10px;margin-top:15px;padding:0 2px 3px;color:#52647c}footer span{float:right}@page{size:letter;margin:10mm}@media print{body{background:white}.tools{display:none}article{width:auto;margin:0;padding:0}.photo{max-height:46mm}.grid:has(section:nth-child(7)) .photo{max-height:41mm}.grid:has(section:only-child) .photo{max-height:145mm}article,section{print-color-adjust:exact;-webkit-print-color-adjust:exact}}@media screen and (max-width:550px){article{padding:10px}section{font-size:12px}section b{font-size:14px}}</style></head><body><div class="tools"><button onclick="window.print()">Imprimir / Guardar PDF</button></div>'+body+'</body></html>');
 win.document.close();
 return true;
}
function open(options){
 const root=document.createElement('div');root.className='gc-export';
 root.innerHTML=`<h2></h2><div class="gc-export-grid">
 <div class="gc-export-controls"><label id="gcExportGroup">Contenido<select id="gcExportSource"></select></label>
 <label>Título${options.source==='product'?'<textarea id="gcExportTitle" maxlength="180" rows="2"></textarea>':'<input id="gcExportTitle" maxlength="90">'}</label>
 <label>Productos por página<select id="gcExportSize"><option value="auto">Automático</option><option value="2">2 · Fotos grandes</option><option value="4">4 por página</option><option value="6">6 por página</option><option value="9">9 por página</option></select></label>
 <div class="gc-switches"><label><input id="gcExportPrices" type="checkbox" checked> Mostrar precios</label>
 <label id="gcExportCoverField"><input id="gcExportCover" type="checkbox" checked> Portada en el PDF</label>
 <label><input id="gcExportMark" type="checkbox" checked> Marca de agua</label></div>
 <label id="gcExportPager">Vista previa<select id="gcExportPage"></select></label><p id="gcExportStatus" role="status"></p>
 <div class="gc-export-buttons">
 <button id="gcExportCopy" class="btn outline" type="button" hidden>Copiar enlace</button>
 <a id="gcExportPng" class="btn red" hidden>Descargar PNG</a>
 <button id="gcExportPdf" class="btn outline" type="button" disabled>Preparar PDF</button>
 <button id="gcExportFull" class="btn red" type="button" hidden disabled>PDF completo</button>
 <button id="gcExportCancel" class="btn outline" type="button" hidden>Cancelar preparación</button>
 <button id="gcExportOriginal" class="btn outline" type="button" hidden>Imprimir originales</button>
 <button id="gcExportWhatsapp" class="btn outline" type="button" hidden>Copiar texto para WhatsApp</button>
 <button id="gcExportFacebook" class="btn outline" type="button" hidden>Copiar descripción de Facebook</button>
 <a id="gcExportPdfLink" class="btn red" hidden>Descargar PDF</a>
 <button id="gcExportShare" class="btn outline" type="button" hidden>Compartir archivo</button>
 <a id="gcExportView" class="btn outline" target="_blank" rel="noopener" hidden>Abrir PNG</a>
 </div></div><div class="gc-export-stage" id="gcExportStage"><img id="gcExportPreview" alt="Vista previa del catálogo" hidden></div></div>`;
 const $=id=>root.querySelector('#gcExport'+id);
 const source=$('Source'),page=$('Page'),title=$('Title'),stage=$('Preview'),status=$('Status');
 const original=$('Original'),full=$('Full'),cancel=$('Cancel');
 const png=$('Png'),pdf=$('Pdf'),pdfLink=$('PdfLink'),share=$('Share'),view=$('View');
 const categoryMode=options.source==='category',single=options.source==='product';
 root.querySelector('h2').textContent=single?'Compartir producto':categoryMode?'Catálogo para compartir':'Crear catálogo';
 $('Group').hidden=!categoryMode;$('CoverField').hidden=single;$('Copy').hidden=!categoryMode;full.hidden=single;$('Whatsapp').hidden=!single;$('Facebook').hidden=!single;
 if(categoryMode){
  source.add(new Option('Catálogo completo','all'));
  source.add(new Option(options.query?'Resultados de «'+options.query+'»':'Resultados actuales','result'));
  options.categories.forEach(name=>source.add(new Option(name,'category:'+name)));
  source.value=options.query||options.subcategory?'result':options.category?'category:'+options.category:'all';
 }
 let pdfJob=null,version=0,requestTimer,urls=[],pngFile,pdfFile,plan=[],activeOptions,exportItems=[];
 const clearLinks=()=>{
  pdfJob=null;pdf.hidden=false;full.disabled=true;cancel.hidden=true;
  urls.forEach(url=>URL.revokeObjectURL(url));urls=[];
  png.hidden=pdfLink.hidden=share.hidden=view.hidden=original.hidden=true;stage.hidden=true;pdf.disabled=true;
  pngFile=pdfFile=null;
 };
 const titleFor=()=>categoryMode&&source.value==='all'?'Catálogo general':single?options.selected[0].name:options.source==='selected'?(options.query?options.query.charAt(0).toUpperCase()+options.query.slice(1):'Productos destacados'):source.value.startsWith('category:')?source.value.slice(9):options.query||options.category||'Catálogo de productos';
 const sourceProducts=()=>categoryMode?(source.value==='all'?options.allProducts():source.value.startsWith('category:')?options.byCategory(source.value.slice(9)):options.results()):options.getSelected?options.getSelected():options.selected;
 function filename(suffix){return 'GC-'+clean(title.value)+suffix;}
 function link(control,data,name){
  const url=URL.createObjectURL(data);urls.push(url);control.href=url;control.download=name;control.hidden=false;return url;
 }
 function setShare(file){
  share.textContent=file===pdfFile?'Compartir PDF':'Compartir PNG';
  try{share.hidden=!(file&&navigator.canShare?.({files:[file]}));}catch(error){share.hidden=true;}
 }
 async function refresh(reset=true){
  if(!root.isConnected)return;
  clearTimeout(requestTimer);
  const ticket=++version;clearLinks();
  if(!options.canExport()){
   status.textContent='Actualizando precios y existencias…';
   requestTimer=setTimeout(()=>refresh(reset),950);
   return;
  }
  const items=sourceProducts().filter(p=>single||(!p.soldOut&&p.stock!==null&&p.price!==null));
  if(categoryMode&&source.value==='all')items.sort((a,b)=>options.categoryLabel(a).localeCompare(options.categoryLabel(b),'es'));
  exportItems=items;
  const size=$('Size').value==='auto'?Math.min(6,Math.max(1,items.length)):Number($('Size').value);
  plan=pagePlan(items,size);
  $('Pager').hidden=plan.length<=1;
  full.hidden=single||plan.length<=24;
  if(reset){
   page.replaceChildren(...plan.map((_,i)=>new Option('Página '+(i+1)+' de '+plan.length,String(i))));
  }
  if(!plan.length){status.textContent='No hay productos con existencias confirmadas para esta selección.';return;}
  const index=Number(page.value)||0;
  const span=plan.length<=24?24:8;
  activeOptions={...options,title:title.value.trim()||titleFor(),prices:$('Prices').checked,watermark:$('Mark').checked?{...options.getWatermark(),enabled:true}:null};
  original.hidden=false;
  full.disabled=false;
  status.textContent='Preparando fotos de la página '+(index+1)+'…';
  try{
   const result=single?await drawVerticalProduct(activeOptions,plan[index][0]):await drawPage(activeOptions,plan[index],index,plan.length);
   const data=await blob(result.canvas,'image/png');
   result.canvas.width=result.canvas.height=1;
   if(ticket!==version||!root.isConnected)return;
   const name=filename((plan.length>1?'-'+(index+1):'')+'.png');
   pngFile=new File([data],name,{type:'image/png'});
   const url=link(png,data,name);stage.src=url;stage.hidden=false;view.href=url;view.hidden=false;
   pdf.disabled=!!pdfJob;pdf.hidden=false;
   pdf.textContent=plan.length>span?'Preparar PDF · páginas '+(Math.floor(index/span)*span+1)+'–'+Math.min(plan.length,Math.floor(index/span)*span+span):'Preparar PDF';
   setShare(pngFile);
   if(!pdfJob)status.textContent=single&&!result.missing?'':items.length+(items.length===1?' producto':' productos')+' · '+plan.length+(plan.length===1?' página':' páginas')+(result.missing?' · '+result.missing+' fotos no disponibles para PNG. Usá Imprimir con fotos originales.':'');
  }catch(error){if(ticket===version)status.textContent=error.message;}
 }
 original.onclick=()=>{
  const index=Number(page.value)||0,start=Math.floor(index/8)*8,end=Math.min(start+8,plan.length);
  if(!printOriginal(activeOptions,plan,start,end))status.textContent='Permití ventanas emergentes para abrir la versión para imprimir.';
 };
 async function preparePdf(complete){
  if(pdfJob||!plan.length||!activeOptions)return;
  const job={};
  pdfJob=job;
  const documentPlan=plan, settings=activeOptions;
  const span=documentPlan.length<=24?24:8, index=Number(page.value)||0;
  const start=complete?0:Math.floor(index/span)*span;
  const end=complete?documentPlan.length:Math.min(start+span,documentPlan.length);
  const pages=[];
  const active=()=>pdfJob===job&&root.isConnected;
  const quality=complete&&documentPlan.length>24?.72:.9;
  let missing=0;
  async function encode(canvas){
   try{
    const data=await blob(canvas,'image/jpeg',quality);
    return {jpeg:new Uint8Array(await data.arrayBuffer()),width:canvas.width,height:canvas.height};
   }finally{canvas.width=canvas.height=1;}
  }
  full.disabled=pdf.disabled=true;pdfLink.hidden=true;cancel.hidden=false;
  pdfFile=null;setShare(pngFile);
  try{
   if(!single&&$('Cover').checked){
    status.textContent='Preparando portada…';
    pages.push(await encode(await drawCover(settings,exportItems,'Páginas de productos '+(start+1)+' a '+end+' de '+documentPlan.length)));
   }
   const parallel=complete?3:1;
   for(let i=start;i<end;i+=parallel){
    if(!active())return;
    const count=Math.min(parallel,end-i);
    status.textContent='Preparando PDF · '+(i-start)+' de '+(end-start)+' páginas…';
    const rendered=await Promise.all(Array.from({length:count},async(_,offset)=>{
     const j=i+offset;
     const result=single?await drawVerticalProduct(settings,documentPlan[j][0]):await drawPage(settings,documentPlan[j],j,documentPlan.length);
     missing+=result.missing;
     return encode(result.canvas);
    }));
    pages.push(...rendered);
   }
   if(!active())return;
   const data=makePdf(pages);
   const suffix=complete?'-completo.pdf':documentPlan.length>span?'-'+(start+1)+'-'+end+'.pdf':'.pdf';
   const name=filename(suffix);
   pdfFile=new File([data],name,{type:'application/pdf'});
   pdfLink.textContent=complete?'Guardar PDF completo':'Descargar PDF';
   link(pdfLink,pdfFile,name);pdf.hidden=true;setShare(pdfFile);
   status.textContent='PDF listo · '+pages.length+(pages.length===1?' página':' páginas')+(missing?' · '+missing+' fotos por consultar':'')+'.';
   pdfLink.focus({preventScroll:true});
  }catch(error){if(active())status.textContent=error.message;}
  finally{if(active()){pdfJob=null;full.disabled=pdf.disabled=false;cancel.hidden=true;}}
 }
 pdf.onclick=()=>preparePdf(false);
 full.onclick=()=>preparePdf(true);
 cancel.onclick=()=>{
  pdfJob=null;full.disabled=pdf.disabled=false;cancel.hidden=true;
  status.textContent='Preparación cancelada.';
  (full.hidden?pdf:full).focus({preventScroll:true});
 };
 share.onclick=async()=>{
  const file=pdfFile||pngFile;
  if(!file)return;
  try{await navigator.share({files:[file],title:title.value});}
  catch(error){if(error.name!=='AbortError')status.textContent='Descargá el archivo para adjuntarlo en WhatsApp.';}
 };
 $('Copy').onclick=async()=>{
  const url=options.publicLink(source.value);
  try{await navigator.clipboard.writeText(url);status.textContent='Enlace copiado';}
  catch(error){window.prompt('Copiá el enlace del catálogo',url);}
 };
 source.onchange=()=>{title.value=titleFor();refresh();};
 page.onchange=()=>refresh(false);
 ['Size','Prices','Cover','Mark'].forEach(id=>$(id).onchange=()=>refresh());
 title.oninput=()=>{clearTimeout(requestTimer);++version;clearLinks();requestTimer=setTimeout(()=>refresh(false),280);};
 function socialCaption(product,facebook){
  const name=(title.value.trim()||product.name||'Producto').replace(/\s+/g,' ').replace(/\/\s+|\s+\//g,' · ').replace(/\s*·\s*/g,' · ');
  const digits=String(options.phone||'').replace(/\D/g,'');
  const local=digits.length===11&&digits.startsWith('504')?digits.slice(3):digits;
  const phone=local.length===8?'+504 '+local.slice(0,4)+'-'+local.slice(4):digits?'+'+digits:'';
  const link=local.length===8?'https://wa.me/504'+local:phone;
  const units=Number(product.stock);
  const soldOut=product.soldOut||product.stock===0;
  const confirmed=!soldOut&&units>0&&/^Disponible:\s*\d+$/.test(stockLabel(product,options.stockText));
  const stock=confirmed?(units===1?'1 unidad disponible':units+' unidades disponibles'):'Consultá disponibilidad';
  const bold=value=>facebook?value:'*'+value.replace(/\*/g,'')+'*';
  const amount=value=>'L '+Math.ceil(value).toLocaleString('en-US');
  const info=[];
  if($('Prices').checked&&!soldOut){
   info.push('💰 '+bold(product.price>0?'Precio: '+amount(product.price):'Consultá el precio'));
   if(!product.freeShipping&&product.price>0){
    const q=options.nationalQuote(product);
    info.push('', '🚚 '+bold('Totales con envío nacional'),
     '🏦 Transferencia/Depósito: '+bold(amount(q.prices.transfer)),
     '📲 Tigo Money: '+bold(amount(q.prices.tigo)), '');
   }
  }
  if(product.freeShipping)info.push('🚚 '+bold('ENVÍO GRATIS'));
  info.push('📦 '+stock);
  if(!product.freeShipping&&(!$('Prices').checked||!(product.price>0)))info.push('🚚 Envíos a toda Honduras');
  const details=soldOut?'🚫 '+bold('Agotado'):info.join('\n');
  const action=confirmed?'Pedilo por WhatsApp':soldOut?'Preguntá por reposición':'Escribinos por WhatsApp';
  return [
   '🛍️ '+bold(name),
   facebook?$('Description').value.trim():'',
   details,
   phone?'📲 '+action+'\n'+(facebook?phone:link):''
  ].filter(Boolean).join('\n\n');
 }
 async function copyCaption(product,facebook){
  const text=socialCaption(product,facebook);
  try{
   if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(text);
   else throw Error('clipboard unavailable');
   const button=$(facebook?'Facebook':'Whatsapp');
   const label=facebook?'Facebook':'WhatsApp';
   button.textContent='¡Copiado!';button.classList.add('gc-copied');
   clearTimeout(button.resetLabel);
   button.resetLabel=setTimeout(()=>{button.textContent=label;button.classList.remove('gc-copied')},1800);
  }catch(error){window.prompt(facebook?'Copiá esta descripción para Facebook':'Copiá este texto para WhatsApp',text);}
 }
 $('Whatsapp').onclick=()=>{const product=sourceProducts()[0];if(product)copyCaption(product,false)};
 $('Facebook').onclick=()=>{const product=sourceProducts()[0];if(product)copyCaption(product,true)};
 const buttons=root.querySelector('.gc-export-buttons');
 const more=document.createElement('details');more.className='gc-export-more';
 more.innerHTML='<summary>Ver e imprimir</summary><div></div>';
 more.lastElementChild.append(view,original);
 if(single){
  root.classList.add('gc-single-export');
  const sw=root.querySelector('.gc-switches');
  sw.querySelector('label').lastChild.textContent=' Precio';
  const downloads=document.createElement('strong');
  downloads.className='gc-file-label';downloads.textContent='Guardar ficha';
  buttons.before(downloads);
  const social=document.createElement('section');
  social.className='gc-social';
  social.innerHTML='<strong>Copiar mensaje</strong><details><summary>Descripción de Facebook <span>(opcional)</span></summary><textarea id="gcExportDescription" aria-label="Descripción para Facebook" rows="2" placeholder="Escribí solo lo que querés publicar"></textarea></details><div></div>';
  for(const [id,label] of [['Whatsapp','WhatsApp'],['Facebook','Facebook']]){
   const button=$(id);
   button.setAttribute('aria-label','Copiar mensaje para '+label);
   button.textContent=label;
   social.lastElementChild.append(button);
  }
  status.before(social);
  social.append(social.querySelector('details'));
  status.setAttribute('aria-live','polite');
 }
 buttons.after(more);
 buttons.append(png,pdf,pdfLink,full,share,$('Copy'),cancel);
 if(single){
  const photo=document.createElement('button');
  photo.type='button';photo.className='btn gc-photo-save';
  photo.textContent='Descargar foto con marca de agua';
  share.before(photo);
  photo.onclick=async()=>{
   if(!options.canExport()){status.textContent='Esperá a que se cargue el catálogo.';return}
   photo.disabled=true;
   status.textContent='Preparando foto…';
   try{
    await downloadProduct(sourceProducts()[0],{format:'foto',logo:options.logo,watermark:options.getWatermark(),productCode:options.productCode});
    status.textContent='Foto con marca de agua lista.';
   }catch(e){status.textContent=e.message||'No se pudo descargar la foto.'}
   finally{photo.disabled=false}
  };
 }
 $('Size').parentElement.hidden=single;
 if(!single&&sourceProducts().length<=6)$('Cover').checked=false;
 title.value=titleFor();options.show(root);refresh();
 const observer=new MutationObserver(()=>{
  if(!root.isConnected||!root.closest('.dialog')?.classList.contains('open')){
   clearTimeout(requestTimer);version++;clearLinks();observer.disconnect();
  }
 });
 const shell=root.closest('.dialog');
 if(shell)observer.observe(shell,{attributes:true,attributeFilter:['class'],childList:true,subtree:false});
 const parent=root.parentElement?.parentElement;
 if(parent)observer.observe(parent,{childList:true,subtree:true});
}

function zipCrc32(bytes){
 let crc=0xffffffff;
 for(let i=0;i<bytes.length;i++){crc^=bytes[i];for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 return (crc^0xffffffff)>>>0;
}
function zipStored(entries){
 const encoder=new TextEncoder(),local=[],central=[];let offset=0,centralSize=0;
 for(const entry of entries){
  const name=encoder.encode(entry.name),data=entry.data,crc=zipCrc32(data);
  const file=new Uint8Array(30+name.length),f=new DataView(file.buffer);
  f.setUint32(0,0x04034b50,true);f.setUint16(4,20,true);f.setUint16(6,0x0800,true);f.setUint16(8,0,true);f.setUint16(10,0,true);f.setUint16(12,0x0021,true);
  f.setUint32(14,crc,true);f.setUint32(18,data.length,true);f.setUint32(22,data.length,true);f.setUint16(26,name.length,true);f.setUint16(28,0,true);file.set(name,30);
  local.push(file,data);
  const directory=new Uint8Array(46+name.length),d=new DataView(directory.buffer);
  d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x0800,true);d.setUint16(10,0,true);d.setUint16(12,0,true);d.setUint16(14,0x0021,true);
  d.setUint32(16,crc,true);d.setUint32(20,data.length,true);d.setUint32(24,data.length,true);d.setUint16(28,name.length,true);d.setUint16(30,0,true);d.setUint16(32,0,true);d.setUint16(34,0,true);d.setUint16(36,0,true);d.setUint32(38,0,true);d.setUint32(42,offset,true);directory.set(name,46);
  central.push(directory);centralSize+=directory.length;offset+=file.length+data.length;
 }
 const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(4,0,true);e.setUint16(6,0,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);e.setUint16(20,0,true);
 return new Blob([...local,...central,end],{type:'application/zip'});
}
async function downloadProductImages(product,options){
 const sources=Array.from(new Set([product.photo].concat(Array.isArray(product.images)?product.images:[]).filter(Boolean))).slice(0,7);
 if(!sources.length)throw Error('Este producto no tiene imágenes para descargar.');
 const stamped=new Set(product.stampedImages||(product.watermarked?[product.photo]:[]));
 const marks=sources.some(url=>!stamped.has(url))?await markAssets(options.watermark,options.logo):null;
 const rows=await Promise.all(sources.map(async(source,index)=>{
  const photo=await productImage(source);if(!photo)return null;
  const scale=Math.min(1,1600/Math.max(photo.naturalWidth,photo.naturalHeight));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(photo.naturalWidth*scale));canvas.height=Math.max(1,Math.round(photo.naturalHeight*scale));
  const ctx=canvas.getContext('2d');picture(ctx,photo,0,0,canvas.width,canvas.height);if(marks&&!stamped.has(source))markPhoto(ctx,marks,{x:0,y:0,w:canvas.width,h:canvas.height});
  const image=await blob(canvas,'image/png'),data=new Uint8Array(await image.arrayBuffer());canvas.width=canvas.height=1;
  return {name:String(index+1).padStart(2,'0')+'-'+clean(product.name)+'-'+String(index+1).padStart(2,'0')+'.png',data:data};
 }));
 const files=rows.filter(Boolean);
 if(!files.length)throw Error('No se pudieron abrir las fotos para la descarga.');
 saveFile(new File([zipStored(files)],clean(product.name)+'-todas-las-imagenes.zip',{type:'application/zip'}));
 return {count:files.length,total:sources.length};
}

async function downloadProduct(product,options){
 const {canvas,missing}=options.format?await drawMarketplaceProduct(options,product,options.format==='foto'):await drawVerticalProduct({...options,title:product.name,prices:true},product);
 try{
  // La ficha se descarga aunque no exista foto; en ese caso incluye un marcador claro.
  const url=URL.createObjectURL(await blob(canvas,'image/png'));
  const link=document.createElement('a');
  link.href=url;
  const tag=options.format==='marketplace'?'Cuadrada':options.format==='foto'?'Foto':'Vertical';
  link.download='GC-'+clean(options.productCode||product.ref||product.name)+'-'+tag+'.png';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
 }finally{canvas.width=canvas.height=1;}
}
// Composición común para la vista previa, WhatsApp, la imagen y el PDF.
function quotePages(quote,pdf,logo,mobile,photos){
 const W=mobile?1080:1224,M=mobile?52:68,R=W-M,B=R-M;
 const ink='#10233f',muted='#51657b',rule='#dce4ed',red='#b21641',white='#fff';
 const font=(size,bold=false)=>(bold?'bold ':'')+size+'px Arial,sans-serif';
 const measure=document.createElement('canvas').getContext('2d');
 function wrap(value,size,bold,width){
  measure.font=font(size,bold);
  let line='',out=[];
  for(let word of String(value||'').trim().split(/\s+/)){
   const joined=line?line+' '+word:word;
   if(measure.measureText(joined).width<=width){line=joined;continue}
   if(line)out.push(line);
   line='';
   for(const ch of word){
    if(line&&measure.measureText(line+ch).width>width){out.push(line);line=''}
    line+=ch;
   }
  }
  if(line)out.push(line);
  return out;
 }
 const contact=Object.fromEntries(quote.details);
 const methods=['Depósito / Transferencia','Transferencia','Tigo Money','Pagar al recibir'];
 const options=quote.totals.filter(r=>quote.paymentOptions&&methods.includes(r[0]));
 const summary=quote.totals.filter(r=>!options.includes(r)&&r[0]!=='Forma de pago');
 const method=quote.totals.find(r=>r[0]==='Forma de pago')?.[1]||'';
 const units=quote.items.reduce((s,r)=>s+(parseInt(r[1],10)||0),0);
 const info=[contact.Entrega||'Entrega por confirmar',
  [contact.Cliente,contact.Celular].filter(Boolean).join('  ·  '),
  [...new Set([contact.Municipio,contact.Departamento,contact.Dirección].filter(Boolean))].join(', ')].filter(Boolean);
 const delivery=info.flatMap((value,i)=>wrap(value,i?mobile?30:24:mobile?34:28,!i,B-136).map(s=>({s,main:!i})));
 const line=mobile?42:34,deliveryH=delivery.length*line+(mobile?60:46);
 const many=quote.items.length>4,thumb=mobile?(many?154:214):(many?108:156);
 const nameSize=mobile?(many?36:40):29;
 const nameX=M+thumb+(mobile?30:24),priceX=R-346,countX=R-229,amountX=R-14;
 const bodyTop=mobile?292:268,foot=mobile?148:122;
 const rows=quote.items.map(([name,mult,total],index)=>{
  const [qty,unit]=String(mult).split(/\s*[×x]\s*/);
  const label=wrap(name,nameSize,true,mobile?R-nameX-10:priceX-157-nameX);
  const height=Math.max(thumb,label.length*(nameSize+8)+(mobile?86:0))+(mobile?44:34);
  return {label,mult,total,qty,unit,index,height};
 });
 const sumLine=mobile?54:42;
 const summaryH=summary.length*sumLine+(mobile?48:38);
 const methodsToShow=options.map(([name,value,note,status])=>{
  const kind=name==='Tigo Money'?1:name==='Pagar al recibir'?2:0;
  const off=/no disponible/i.test(value)||status==='NO DISPONIBLE';
  const hint=String(note||(!kind?'Sin recargo':'')).replace(/^Recargo:\s*/i,'Recargo de ');
  return {kind,value,hint,off,title:kind?name:'Depósito o transferencia'};
 });
 const compact=methodsToShow.length===3&&(mobile||methodsToShow[2].off);
 const cardCount=methodsToShow.length-Number(compact);
 const cardH=mobile?246:cardCount===3?176:178,headH=mobile?86:66;
 const payH=options.length?headH+cardH+(compact?(mobile?114:82):0):(mobile?164:139);
 const tail=deliveryH+summaryH+payH+(mobile?54:44);
 const fixed=pdf&&!mobile,limit=fixed?1584:mobile?4950:5200;
 const room=limit-bodyTop-foot;
 // Reservar primero el resumen. Así el último artículo viaja con sus totales.
 const plans=[];
 let page={rows:[],height:tail,last:true};
 for(let i=rows.length-1;i>=0;i--){
  const row=rows[i];
  if(page.height+row.height>room&&page.height){
   plans.unshift(page);page={rows:[],height:0,last:false};
  }
  page.rows.unshift(row);page.height+=row.height;
 }
 plans.unshift(page);
 return plans.map((page,index)=>{
  const H=fixed?limit:Math.ceil(bodyTop+page.height+foot),scale=mobile?1:4/3;
  const canvas=document.createElement('canvas');
  canvas.width=Math.round(W*scale);canvas.height=Math.round(H*scale);
  const c=canvas.getContext('2d');c.scale(scale,scale);c.imageSmoothingQuality='high';
  const box=(x,y,w,h,r,color,border)=>roundBox(c,x,y,w,h,r,color,border);
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
  const text=(s,x,y,size,bold=false,color=ink,max=B,align='left')=>{
   c.font=font(size,bold);c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;
   const natural=c.measureText(String(s)).width;
   if(natural>max)c.font=font(Math.max(size*.76,size*max/natural),bold);
   c.fillText(String(s),x,y,max);
  };
  const right=(s,x,y,size,bold=true,color=ink,max=B)=>text(s,x,y,size,bold,color,max,'right');
  const center=(s,x,y,size,bold,color,max)=>text(s,x,y,size,bold,color,max,'center');
  function icon(d,x,y,size,color){
   c.save();c.translate(x-size/2,y-size/2);c.scale(size/24,size/24);
   c.strokeStyle=color;c.lineWidth=1.8;c.lineCap='round';c.lineJoin='round';c.stroke(new Path2D(d));c.restore();
  }
  const truck='M2 5h12v12H8m-5 0H2V5m12 4h4l4 5v3h-1m-5 0h-2M8 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm13 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z';
  const icons=['M3 9h18L12 3 3 9Zm2 3v5m5-5v5m4-5v5m5-5v5M3 21h18','M7 2h10v20H7zM10 5h4m-3 14h2',truck];
  rect(0,0,W,H,white);
  rect(0,0,W,12,ink);rect(0,0,W*.31,12,red);
  c.save();c.transform(1,0,-.48,1,W*.31,0);
  for(let i=0;i<3;i++)rect(12+21*i,0,12,12,red);c.restore();
  const logoSize=mobile?108:106;
  if(logo)picture(c,logo,M,42,logoSize,logoSize);
  const brandX=M+(logo?logoSize+18:0);
  text('Gamer Comayagua',brandX,76,mobile?40:42,true,ink,W*.56-brandX);
  text(quote.date,brandX,124,mobile?27:25,false,muted,W*.56-brandX);
  right('Cotización',R,74,mobile?45:48,true,ink,W*.37);
  right(quote.reference,R,124,mobile?25:24,true,red,W*.38);
  const bandY=mobile?184:179,bh=mobile?82:67;
  box(M,bandY,B,bh,16,ink);
  const by=bandY+bh/2+1;
  if(mobile){
   text('Productos',M+30,by,34,true,white);
   right(units+(units===1?' unidad':' unidades'),R-28,by,30,true,'#dbe9fc',360);
  }else{
   text('PRODUCTO',M+20,by,22,true,white);
   right('PRECIO UNIT.',priceX,by,21,true,white,156);
   center('CANT.',countX,by,21,true,white,90);
   right('TOTAL',amountX,by,22,true,white);
  }
  let y=bodyTop;
  if(fixed&&logo){c.save();c.globalAlpha=.034;picture(c,logo,W/2-242,H/2-240,484,480);c.restore()}
  for(const row of page.rows){
   const mid=y+row.height/2,x=M+2,top=mid-thumb/2;
   box(x,top,thumb,thumb,18,'#f2f5f8');
   const photo=photos[row.index];
   if(photo){c.save();c.beginPath();c.roundRect(x,top,thumb,thumb,18);c.clip();picture(c,photo,x,top,thumb,thumb);c.restore()}
   else icon('M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10',x+thumb/2,mid,thumb*.42,'#8092a9');
   const step=nameSize+8,first=mid-(row.label.length-1)*step/2-(mobile?38:0);
   row.label.forEach((part,i)=>text(part,nameX,first+i*step,nameSize,true,ink,mobile?R-nameX-10:priceX-157-nameX));
   if(mobile){
    const base=first+row.label.length*step+17;
    text(row.mult,nameX,base,34,false,muted,340);right(row.total,R-6,base,47,true,red,R-nameX-370);
   }else{
    right(row.unit||row.mult,priceX,mid,28,false,ink,145);
    box(countX-36,mid-26,72,52,13,'#eef3f9');center(row.qty,countX,mid,26,true,ink,64);
    right(row.total,amountX,mid,32,true,ink,158);
   }
   y+=row.height;rect(M,y-1,B,2,rule);
  }
  if(page.last){
   y+=mobile?32:24;
   box(M,y,B,deliveryH,18,'#eff4fa');
   icon(truck,M+54,y+deliveryH/2,mobile?52:44,'#284c79');
   delivery.forEach(({s,main},i)=>text(s,M+106,y+deliveryH/2+(i-(delivery.length-1)/2)*line,main?(mobile?34:28):(mobile?30:24),main,main?ink:muted,B-136));
   y+=deliveryH;
   const mid=y+summaryH/2;
   summary.forEach(([k,v],i)=>{
    const at=mid+(i-(summary.length-1)/2)*sumLine,disc=k==='Descuento';
    text(k,M+8,at,mobile?32:26,false,disc?'#067452':muted,B*.62);
    right(v,R-8,at,mobile?36:29,true,disc?'#067452':ink,B*.36);
   });
   y+=summaryH;
   rect(M,y,B,2,rule);y+=mobile?22:20;
   // Los importes ya vienen calculados por el pedido. El diseño solo los presenta.
   const themes=[
    ['#006b5b','#00463e','#8ef5cb'],
    ['#194886','#0b2352','#ffda6b'],
    ['#64418a','#382459','#ead2ff'],
    ['#203e65','#10233f','#dbeafe']
   ];
   function paymentCard(x,top,w,h,kind){
    const [from,to,accent]=themes[kind],g=c.createLinearGradient(x,top,x+w,top+h);
    g.addColorStop(0,from);g.addColorStop(1,to);
    const radius=mobile?27:20;
    box(x,top,w,h,radius,g);
    c.save();c.beginPath();c.roundRect(x,top,w,h,radius);c.clip();
    c.lineWidth=h*.18;c.strokeStyle='rgba(255,255,255,.055)';
    for(const r of [.60,.91]){
     c.beginPath();c.arc(x+w+h*.12,top+h*1.09,h*r,0,Math.PI*2);c.stroke();
    }
    c.restore();
    return accent;
   }
   if(options.length){
    text('Opciones de pago',M+2,y+(mobile?33:25),mobile?38:31,true);
    const gap=mobile?20:16,col=(B-gap*(cardCount-1))/cardCount,top=y+headH;
    methodsToShow.forEach(({kind,title,value,hint,off},i)=>{
     if(i===cardCount){
      const t=top+cardH+(mobile?18:14),h=mobile?96:68,cy=t+h/2;
      box(M,t,B,h,mobile?22:15,off?'#f1f4f8':'#f2edfb');
      const color=off?'#52647b':'#4c3073';
      icon(truck,M+(mobile?55:42),cy,mobile?48:35,color);
      text(title,M+(mobile?100:78),cy,mobile?32:25,true,color,B*.34);
      if(!off&&hint)center(hint,M+B*.54,cy,mobile?26:21,false,color,B*.29);
      right(off?'No disponible':value,R-28,cy,off?(mobile?30:24):(mobile?43:31),true,color,B*(off ? .49 : .26));
      return;
     }
     const x=M+i*(col+gap),pad=mobile?29:22,topLine=top+(mobile?52:39),iconW=mobile?46:34;
     const accent=paymentCard(x,top,col,cardH,kind);
     icon(icons[kind],x+pad+iconW/2,topLine,iconW,accent);
     text(title,x+pad+iconW+12,topLine,mobile?31:24,true,white,col-pad*2-iconW-12);
     const amountY=top+(mobile?129:94);
     text(off?'No disponible':value,x+pad,amountY,mobile?65:48,true,white,col-pad*2);
     if(!off&&hint){
      const noteY=top+cardH-(mobile?45:32);
      if(!kind)icon('M5 12l4 4 10-10',x+pad+13,noteY,mobile?33:26,accent);
      text(hint,x+pad+(kind?0:33),noteY,mobile?30:23,true,accent,col-pad*2-33);
     }
    });
   }else{
    const kind=method==='Tigo Money'?1:method==='Pagar al recibir'?2:method?0:3;
    const accent=paymentCard(M,y,B,payH,kind),offset=kind===3?32:(mobile?110:86);
    if(kind!==3)icon(icons[kind],M+offset/2,y+payH/2,mobile?54:44,accent);
    text(method?'Total a pagar':'Total',M+offset,y+payH*(method ? .35 : .5),mobile?37:31,true,white,B*.45);
    if(method)text(method,M+offset,y+payH*.70,mobile?30:25,true,accent,B*.45);
    right(quote.total,R-33,y+payH/2,mobile?62:54,true,white,B*.39);
   }
  }else text('Continúa en la siguiente página',M,y+30,24,false,muted);
  const bottom=H-(mobile?67:54);
  rect(M,bottom-52,B,2,rule);
  icon('M4 17a9.5 9.5 0 1 1 4 4l-6 2 2-6ZM8 7l2 3-1 1a9 9 0 0 0 4 4l2-1 2 2c-1 4-10-1-10-7l1-2Z',M+22,bottom,38,'#027658');
  text('+504 3151-7755',M+57,bottom,mobile?32:26,true,ink,293);
  right(plans.length>1?'Página '+(index+1)+' de '+plans.length:'Precios y existencias sujetos a confirmación',R,bottom,mobile?25:22,false,muted,B-373);
  return canvas;
 });
}
async function quoteCanvases(quote,paginated,layout){
 const logoPath=quote.branding?.logo||new URL('assets/logo-gamer-comayagua.webp',location.href).href;
 const logo=await loadImage(logoPath);
 const mobile=layout==='mobile';
 const photos=await Promise.all(quote.items.map(item=>productImage(item[3])));
 return quotePages(quote,paginated,logo,mobile,photos);
}
async function quotePreview(quote,format,layout){
 const mobile=format.startsWith('mobile-');
 return quoteCanvases(quote,format.endsWith('pdf'),mobile?'mobile':layout);
}
async function quoteFile(quote,format,layout=document.getElementById('gcQuoteLayout')?.value){
 const pdf=format==='pdf';
 const canvases=await quoteCanvases(quote,pdf,layout);
 try{
  const usePdf=pdf||canvases.length>1;
  const data=usePdf?makePdf(canvases.map(canvas=>{
   const url=canvas.toDataURL('image/jpeg',.92);
   const jpeg=Uint8Array.from(atob(url.slice(url.indexOf(',')+1)),char=>char.charCodeAt(0));
   return {jpeg,width:canvas.width,height:canvas.height};
  })):await blob(canvases[0],'image/png');
  return new File([data],'Gamer-Comayagua-'+quote.reference+(layout==='mobile'?'-movil':'')+'.'+(usePdf?'pdf':format),{type:data.type});
 }finally{canvases.forEach(canvas=>{canvas.width=canvas.height=1;});}
}
function saveFile(file){
 const url=URL.createObjectURL(file),link=document.createElement('a');
 link.href=url;
 link.download=file.name;
 document.body.append(link);
 link.click();
 link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function openCards(products,options){
 if(!products.length)return;
 const dialog=document.createElement('dialog'),batch=products.length>1;
 dialog.className='gc-cards';dialog.setAttribute('aria-labelledby','gcCardsTitle');
 dialog.innerHTML='<header><h2 id="gcCardsTitle">Descargar fichas</h2><button aria-label="Cerrar fichas">×</button></header>'+
  '<div class="gc-cards-body"><div class="gc-sample"></div><section><strong></strong>'+
  '<label>Formato<select><option>Vertical</option><option>Cuadrada</option></select></label>'+
  '<p>Totales por producto con envío nacional</p><ul></ul>'+
  '<button class="gc-with">Descargar con envío</button><button class="gc-base">Descargar solo precio</button><button class="gc-photo-save">Descargar foto con marca de agua</button>'+
  '<small role="status"></small></section></div>';
 const find=s=>dialog.querySelector(s),status=find('small'),select=find('select'),withShip=find('.gc-with'),base=find('.gc-base');
 const photoButton=find('.gc-photo-save');
 if(batch)photoButton.textContent='Descargar fotos con marca de agua';
 const controls=[withShip,base,select,photoButton];
 find('strong').textContent=batch?products.length+' productos · ZIP con un PNG por producto':'1 producto · PNG';
 const payable=p=>!p.soldOut&&p.price>0;
 const eligible=products.filter(payable);
 const labels=['Transferencia / Depósito','Tigo Money'];
 if(eligible.some(p=>options.nationalQuote(p).codAllowed))labels.push('Pagar al recibir'+(batch?' donde esté disponible':''));
 for(const label of labels){const li=document.createElement('li');li.textContent=label;find('ul').append(li)}
 if(!eligible.length){withShip.hidden=true;find('ul').hidden=true;find('p').textContent='Sin precios disponibles';base.textContent='Descargar ficha'}
 else if(eligible.length<products.length)find('p').textContent='Solo se muestran totales en productos disponibles con precio.';
 document.body.append(dialog);dialog.showModal();
 dialog.onkeydown=e=>e.stopPropagation();
 find('header button').onclick=()=>dialog.close();
 dialog.onclose=()=>dialog.remove();
 const renderCard=(product,shipping)=>drawVerticalProduct({...options,format:select.value,title:product.name,prices:true,shipping},product);
 let revision=0;
 async function preview(){
  const token=++revision,sample=find('.gc-sample');
  sample.textContent='Preparando vista previa…';
  try{
   const {canvas}=await renderCard(eligible[0]||products[0],true);
   if(token!==revision||!dialog.open)return;
   canvas.setAttribute('aria-label','Vista previa de '+(eligible[0]||products[0]).name);
   sample.replaceChildren(canvas);
  }catch(e){sample.textContent='Vista previa no disponible'}
 }
 select.onchange=()=>{status.textContent='';preview()};preview();
 async function download(shipping,photoOnly=false){
  controls.forEach(el=>el.disabled=true);
  const files=[],failed=[],tag=photoOnly?'Foto-con-marca':select.value+(shipping?'-con-envio':'');
  try{
   for(const [index,p] of products.entries()){
    if(!dialog.open)return;
    status.textContent='Preparando '+(index+1)+' de '+products.length+'…';
    let canvas;
    try{
     const result=photoOnly?await drawMarketplaceProduct(options,p,true):await renderCard(p,shipping);
     canvas=result.canvas;
     if(result.missing)throw Error('Foto no disponible');
     const image=await blob(canvas,'image/png');
     const name='GC-'+clean(options.code(p)||p.name)+'-'+tag+'.png';
     if(!dialog.open)return;
     if(batch)files.push({name:String(index+1).padStart(3,'0')+'-'+name,data:new Uint8Array(await image.arrayBuffer())});
     else saveFile(new File([image],name,{type:'image/png'}));
    }catch(e){failed.push(options.code(p)||p.name)}
    finally{if(canvas)canvas.width=canvas.height=1}
   }
   if(!dialog.open)return;
   if(batch&&files.length)saveFile(new File([zipStored(files)],(photoOnly?'GC-Fotos-con-marca':'GC-Fichas-'+tag)+'.zip',{type:'application/zip'}));
   const noun=photoOnly?'fotos':'fichas';
   status.textContent=failed.length?'No se pudieron generar '+failed.length+' '+noun+' ('+failed.slice(0,4).join(', ')+').':batch?'ZIP listo · '+files.length+' '+noun:photoOnly?'Foto con marca de agua lista.':'Ficha lista';
  }catch(e){status.textContent='No se pudo crear el ZIP. Probá con menos productos.'}
  finally{controls.forEach(el=>el.disabled=false)}
 }
 photoButton.onclick=()=>download(false,true);
 withShip.onclick=()=>download(true);base.onclick=()=>download(false);
}
window.GC_EXPORT={openCards,markPhoto,open,downloadProduct,downloadProductImages,exportPhotoUrl,quoteFile,quotePreview,saveFile};
})();
