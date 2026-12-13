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
  ctx.save();ctx.translate(x+parseFloat(style.left)*w/100,y+parseFloat(style.top)*h/100);
  ctx.rotate(parseFloat(style.getPropertyValue('--mark-turn'))*Math.PI/180);
  if(image)picture(ctx,image,-size/2,top,size,imageHeight);
  if(text.length&&font){ctx.font='700 '+font+'px '+(style.getPropertyValue('--mark-font')||'system-ui');ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.lineJoin='round';ctx.lineWidth=Math.max(1,font*.04);ctx.strokeStyle=root.style.getPropertyValue('--mark-outline').trim()||'rgba(255,255,255,.9)';ctx.shadowColor='rgba(10,18,34,.34)';ctx.shadowBlur=0;ctx.shadowOffsetY=0;
   const markColor=root.style.getPropertyValue('--mark-color').trim()||'#26384f';
   text.forEach((line,i)=>{const y=top+imageHeight+gap+font*leading*(i+.5);ctx.strokeText(line,0,y,size);ctx.fillStyle=markColor;ctx.fillText(line,0,y,size);});
  }
  ctx.restore();
 }
 ctx.restore();
}
function quotePair(rows){
 const products=rows.find(r=>r.name==='Productos'),delivery=rows.find(r=>r.name==='Envío');
 return products&&delivery?[products,delivery]:[];
}
function drawQuotePair(ctx,pair,x,y,width,height){
 if(!pair.length)return;
 ctx.save();
 const small=width<550;
 roundBox(ctx,x,y,width,height,8,'#f3f6fa','#dce4ee');
 ctx.fillStyle='#d1dbe6';ctx.fillRect(x+width/2,y+9,1,height-18);
 ctx.textAlign='center';ctx.textBaseline='middle';
 pair.forEach((row,i)=>{
  const center=x+width*(i?0.75:0.25);
  ctx.fillStyle='#50637a';ctx.font='bold '+(small?11:15)+'px Arial';
  ctx.fillText(i?'VALOR DEL ENVÍO':'PRODUCTOS',center,y+height*.29,width/2-18);
  ctx.fillStyle='#142941';ctx.font='bold '+(small?17:23)+'px Arial';
  ctx.fillText(Array.isArray(row.value)?row.value.join(' '):String(row.value),center,y+height*.69,width/2-18);
 });
 ctx.restore();
}
function drawPaymentTile(ctx,row,x,y,w,h){
 const tigo=row.name==='Tigo Money',cod=row.name==='Pagar al recibir';
 const [bg,ink,edge]=row.unavailable?['#f1f3f6','#48566a','#cbd2dc']:tigo?['#ffe59a','#062d66','#e7c46b']:cod?['#e6efff','#143d79','#b1ccf5']:['#9ce3c3','#053d32','#64c19b'];
 ctx.save();
 roundBox(ctx,x+4,y,w-8,h,10,bg,edge);
 ctx.textAlign='center';ctx.textBaseline='middle';
 function label(str,dy,size,weight,color=ink){
  ctx.fillStyle=color;ctx.font=weight+' '+size+'px Arial, sans-serif';
  ctx.fillText(String(str),x+w/2,y+dy,w-24);
 }
 label(row.name.toUpperCase(),20,14,700);
 label(Array.isArray(row.value)?row.value[0]:row.value,54,w<180?25:29,800);
 if(cod){
  const badge=Math.min(w-26,146);
  roundBox(ctx,x+(w-badge)/2,y+75,badge,23,11,row.unavailable?'#586477':'#165297');
  label(row.unavailable?'NO DISPONIBLE':'DISPONIBLE',87,12,700,'#fff');
 }
 if(row.note)label(row.note,cod?113:89,cod?12:15,600);
 else if(!tigo&&!cod)label('Sin recargo',89,15,600);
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
// Shared compact composition: title and price share one band, with product data below.
function drawProductCard(ctx,canvas,options,product,logo,photo,marks){
 const w=1080,h=canvas.height,vertical=h>1080,margin=26;
 const photoY=100,photoH=h-340,photoW=w-margin*2;
 ctx.fillStyle='#f6f2eb';ctx.fillRect(0,0,w,h);
 ctx.fillStyle='#a82739';ctx.fillRect(0,0,w,9);
 ctx.textBaseline='middle';ctx.textAlign='left';
 if(logo)picture(ctx,logo,margin,18,70,70);
 ctx.fillStyle='#24201f';ctx.font='800 34px system-ui';
 ctx.fillText('GAMER COMAYAGUA',logo?114:margin,53,900);
 roundBox(ctx,margin,photoY,photoW,photoH,24,'#eae4dc');
 ctx.save();ctx.clip();
 if(product.soldOut)ctx.filter='grayscale(100%)';
 const area=picture(ctx,photo,margin,photoY,photoW,photoH);
 ctx.filter='none';
  if(area&&!product.watermarked)markPhoto(ctx,marks,area);
 else{ctx.textAlign='center';ctx.fillStyle='#514944';ctx.font='600 36px system-ui';ctx.fillText('Foto por consultar',540,photoY+photoH/2,980);}
 ctx.restore();
 const y=photoY+photoH+16,showPrice=options.prices!==false&&!product.soldOut;
 const nameWidth=showPrice?690:1000;
 ctx.textBaseline='middle';ctx.textAlign='left';ctx.fillStyle='#24201f';
 ctx.font='800 '+(vertical?39:36)+'px system-ui';
 const name=lines(ctx,options.title||product.name,nameWidth,2);
 name.forEach((line,i)=>ctx.fillText(line,margin,y+21+i*41,nameWidth));
 if(showPrice){ctx.textAlign='right';ctx.fillStyle='#a82739';ctx.font='850 62px system-ui';ctx.fillText(options.money(product.price),w-margin,y+39,310);}
 const stock=stockLabel(product,options.stockText);
 const reference='REF. '+String(product.ref||product.id).toUpperCase();
 const code=options.productCode?String(options.productCode).toUpperCase():'';
 const palette=product.soldOut?['#f9dfe3','#8e2337']:product.stock!=null?['#dceee3','#155638']:['#eee4cc','#665017'];
 const badgeY=y+86;
 ctx.font='750 25px system-ui';ctx.textAlign='left';
 const left=Math.min(code?382:500,Math.ceil(ctx.measureText(stock).width)+32);
 const right=Math.min(code?280:480,Math.ceil(ctx.measureText(reference).width)+32);
 roundBox(ctx,margin,badgeY,left,43,10,palette[0]);
 roundBox(ctx,margin+left+10,badgeY,right,43,10,'#e8e1d8');
 ctx.fillStyle=palette[1];ctx.fillText(stock,margin+16,badgeY+22,left-32);
 ctx.fillStyle='#514944';ctx.fillText(reference,margin+left+26,badgeY+22,right-32);
 if(code){ctx.textAlign='right';ctx.font='700 23px ui-monospace,monospace';ctx.fillText(code,w-margin,badgeY+22,Math.max(100,w-2*margin-left-right-22));}
 const contactY=h-75;
 roundBox(ctx,margin,contactY,photoW,49,16,'#272321');
 ctx.textAlign='left';ctx.fillStyle='#fff';ctx.font='800 27px system-ui';
 ctx.fillText('WhatsApp  +'+options.phone.slice(0,3)+' '+options.phone.slice(3,7)+'-'+options.phone.slice(7),margin+18,contactY+25,630);
 ctx.textAlign='right';ctx.font='600 23px system-ui';
 ctx.fillText('Envíos a toda Honduras',w-margin-18,contactY+25,350);
}
async function drawVerticalProduct(options,product){
 const [logo,photo,marks]=await Promise.all([
  loadImage(options.logo),
  productImage(product.photo).then(img=>img||productImage(product.photoFallback)),
  (product.watermarked?null:markAssets(options.watermark,options.logo))
 ]);
 const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1440;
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
  canvas.width=canvas.height=1080;
 }
 const ctx=canvas.getContext('2d');
 if(photoOnly&&photo){
  markPhoto(ctx,marks,picture(ctx,photo,0,0,canvas.width,canvas.height));
  return {canvas,missing:0};
 }
 if(photoOnly){
  ctx.fillStyle='#f2f5f9';ctx.fillRect(0,0,canvas.width,canvas.height);
  roundBox(ctx,48,48,canvas.width-96,canvas.height-96,28,'#fff','#dce5ef');
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#52647a';
  ctx.font='800 44px system-ui';ctx.fillText('FOTO NO DISPONIBLE',canvas.width/2,canvas.height*.43,canvas.width-120);
  ctx.font='700 38px system-ui';label(ctx,product.name,canvas.width/2,canvas.height*.51,canvas.width-150,3,48);
  markPhoto(ctx,marks,{x:48,y:48,w:canvas.width-96,h:canvas.height-96});
  return {canvas,missing:1};
 }
 drawProductCard(ctx,canvas,{...options,prices:true},product,logo,photo,marks);
 return {canvas,missing:photo?0:1};
}
async function drawPage(options,items,index,total){
 const {title,prices,logo,watermark,phone,money,stockText}=options;
 const [brand,marks,photos]=await Promise.all([
  loadImage(logo),markAssets(watermark,logo),Promise.all(items.map(product=>productImage(product.photo).then(photo=>photo||productImage(product.photoFallback))))
 ]);
 const width=1200,margin=48,gap=24,top=228;
 const cols=items.length===1?1:items.length===3||items.length>6?3:2;
 const rows=Math.ceil(items.length/cols);
 const cardW=(width-2*margin-(cols-1)*gap)/cols;
 const photoInset=14,photoW=cardW-2*photoInset,photoH=Math.min(photoW,730);
 const pad=cols===1?32:cols===2?26:20;
 const nameSize=cols===1?40:cols===2?28:23;
 const leading=Math.ceil(nameSize*1.22),priceSize=cols===1?48:cols===2?36:30;
 const priceBlock=prices?priceSize+17:0;
 const nameOffset=photoInset+photoH+26;
 const dividerOffset=nameOffset+2*leading+13;
 const statusOffset=dividerOffset+18+priceBlock;
 const cardH=statusOffset+39+19+20+23;
 const gridH=rows*cardH+(rows-1)*gap;
 const height=top+gridH+94;
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d',{alpha:false});
 ctx.textBaseline='top';
 ctx.fillStyle='#f2f5f9';ctx.fillRect(0,0,width,height);
 ctx.fillStyle='#101e35';ctx.fillRect(0,0,width,132);
 ctx.fillStyle='#fa4b62';ctx.fillRect(margin,128,82,4);
 if(brand){
  roundBox(ctx,margin,26,80,80,15,'#fff');
  picture(ctx,brand,margin+7,33,66,66);
 }
 const brandX=brand?margin+102:margin;
 ctx.fillStyle='#fff';ctx.font='820 36px system-ui';ctx.fillText('GAMER COMAYAGUA',brandX,31,970);
 ctx.fillStyle='#d6e1ef';ctx.font='21px system-ui';
 ctx.fillText('WhatsApp  +'+phone.slice(0,3)+' '+phone.slice(3,7)+'-'+phone.slice(7),brandX,79);
 ctx.fillStyle='#14233b';ctx.font='800 40px system-ui';ctx.fillText(title,margin,156,width-2*margin);
 items.forEach((product,i)=>{
  const x=margin+(i%cols)*(cardW+gap),y=top+Math.floor(i/cols)*(cardH+gap);
  roundBox(ctx,x,y,cardW,cardH,22,'#fff','#dae2ec');
  const px=x+photoInset,py=y+photoInset;
  roundBox(ctx,px,py,photoW,photoH,13,'#f1f4f8');
  ctx.save();ctx.clip();
  if(product.soldOut)ctx.filter='grayscale(100%)';
  const area=picture(ctx,photos[i],px,py,photoW,photoH);
  ctx.filter='none';
   if(area&&!product.watermarked)markPhoto(ctx,marks,area);
  else{
   ctx.fillStyle='#566981';ctx.font='600 22px system-ui';
   ctx.textAlign='center';ctx.fillText('Foto por consultar',px+photoW/2,py+photoH/2-12,photoW-32);
  }
  ctx.restore();
  const textX=x+pad,textW=cardW-2*pad,dividerY=y+dividerOffset,statusY=y+statusOffset;
  ctx.fillStyle='#152640';ctx.font='790 '+nameSize+'px system-ui';
  label(ctx,product.name,textX,y+nameOffset,textW,2,leading);
  ctx.fillStyle='#e3eaf2';ctx.fillRect(textX,dividerY,textW,1);
  if(prices&&!product.soldOut){
   ctx.font='850 '+priceSize+'px system-ui';ctx.fillStyle='#ae1739';
   ctx.fillText(money(product.price),textX,dividerY+15,textW);
  }
  const available=product.stock!==null&&!product.soldOut;
  const status=stockLabel(product,stockText);
  const pillBg=product.soldOut?'#fbe9ed':available?'#e4f4ec':'#edf2f8';
  ctx.font='690 '+(cols===3?17:19)+'px system-ui';
  roundBox(ctx,textX,statusY,Math.min(textW,Math.ceil(ctx.measureText(status).width)+32),39,19,pillBg);
  ctx.fillStyle=product.soldOut?'#91243e':available?'#136345':'#40546d';
  ctx.textBaseline='middle';ctx.fillText(status,textX+16,statusY+20,textW-32);
  ctx.textBaseline='top';
  ctx.font='16px system-ui';ctx.fillStyle='#5b6d84';
  ctx.fillText('Ref. '+String(product.ref||product.id).toUpperCase(),textX,statusY+54,textW);
 });
 const footerY=top+gridH+45;
 ctx.fillStyle='#566980';ctx.font='18px system-ui';
 ctx.fillText('Precios y existencias sujetos a confirmación',margin,footerY,width-2*margin-96);
 ctx.textAlign='right';ctx.font='750 18px system-ui';
 ctx.fillText((index+1)+' / '+total,width-margin,footerY);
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
   if(area&&!product.watermarked)markPhoto(ctx,marks,area);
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
 <div class="gc-export-controls"><label id="gcExportGroup">Productos del catálogo<select id="gcExportSource"></select></label>
 <label>Título<input id="gcExportTitle" maxlength="90"></label>
 <label>Distribución<select id="gcExportSize"><option value="auto">Automática</option><option value="2">2 por página · fotos grandes</option><option value="4">4 por página</option><option value="6">6 por página</option><option value="9">9 por página</option></select></label>
 <label><input id="gcExportPrices" type="checkbox" checked> Mostrar precios</label>
 <label id="gcExportCoverField"><input id="gcExportCover" type="checkbox" checked> Portada en el PDF</label>
 <label><input id="gcExportMark" type="checkbox" checked> Marca de agua</label>
 <label>Páginas<select id="gcExportPage"></select></label><p id="gcExportStatus" role="status"></p>
 <div class="gc-export-buttons">
 <button id="gcExportCopy" class="btn outline" type="button" hidden>Copiar enlace del catálogo</button>
 <a id="gcExportPng" class="btn red" hidden>Descargar PNG</a>
 <button id="gcExportPdf" class="btn outline" type="button" disabled>Preparar PDF</button>
 <button id="gcExportFull" class="btn red" type="button" hidden disabled>Descargar catálogo completo</button>
 <button id="gcExportCancel" class="btn outline" type="button" hidden>Cancelar preparación</button>
 <button id="gcExportOriginal" class="btn outline" type="button" hidden>Imprimir con fotos originales</button>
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
 root.querySelector('h2').textContent=single?'Ficha para compartir':categoryMode?'Catálogo para compartir':'Catálogo de productos seleccionados';
 $('Group').hidden=!categoryMode;$('CoverField').hidden=single;$('Copy').hidden=!categoryMode;full.hidden=single;$('Whatsapp').hidden=!single;$('Facebook').hidden=!single;
 if(categoryMode){
  source.add(new Option('Catálogo completo','all'));
  source.add(new Option(options.query?'Resultados de «'+options.query+'»':'Resultados actuales','result'));
  options.categories.forEach(name=>source.add(new Option(name,'category:'+name)));
  source.value=options.query||options.subcategory?'result':options.category?'category:'+options.category:'all';
 }
 let pdfJob=null,version=0,requestTimer,urls=[],pngFile,pdfFile,plan=[],activeOptions,exportItems=[];
 const clearLinks=()=>{
  pdfJob=null;full.disabled=true;cancel.hidden=true;
  urls.forEach(url=>URL.revokeObjectURL(url));urls=[];
  png.hidden=pdfLink.hidden=share.hidden=view.hidden=original.hidden=true;stage.hidden=true;pdf.disabled=true;
  pngFile=pdfFile=null;
 };
 const titleFor=()=>categoryMode&&source.value==='all'?'Catálogo general':single?options.selected[0].name:options.source==='selected'?(options.query?'Selección · '+options.query:'Productos seleccionados'):source.value.startsWith('category:')?source.value.slice(9):options.query||options.category||'Catálogo de productos';
 const sourceProducts=()=>categoryMode?(source.value==='all'?options.allProducts():source.value.startsWith('category:')?options.byCategory(source.value.slice(9)):options.results()):options.getSelected?options.getSelected():options.selected;
 function filename(suffix){return 'Gamer-Comayagua-'+clean(title.value)+suffix;}
 function link(control,data,name){
  const url=URL.createObjectURL(data);urls.push(url);control.href=url;control.download=name;control.hidden=false;return url;
 }
 function setShare(file){
  try{share.hidden=!(file&&navigator.canShare?.({files:[file]}));}catch(error){share.hidden=true;}
 }
 async function refresh(reset=true){
  if(!root.isConnected)return;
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
   const name=filename('-'+(index+1)+'.png');
   pngFile=new File([data],name,{type:'image/png'});
   const url=link(png,data,name);stage.src=url;stage.hidden=false;view.href=url;view.hidden=false;
   pdf.disabled=!!pdfJob;
   pdf.textContent=plan.length>span?'Preparar PDF · páginas '+(Math.floor(index/span)*span+1)+'–'+Math.min(plan.length,Math.floor(index/span)*span+span):'Preparar PDF';
   setShare(pngFile);
   if(!pdfJob)status.textContent=items.length+(items.length===1?' producto':' productos')+' · '+plan.length+(plan.length===1?' página':' páginas')+(result.missing?' · '+result.missing+' fotos no disponibles para PNG. Usá Imprimir con fotos originales.':'');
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
   link(pdfLink,pdfFile,name);setShare(pdfFile);
   status.textContent='PDF listo · '+pages.length+' páginas'+(missing?' · '+missing+' fotos por consultar':'')+'.';
   pdfLink.focus({preventScroll:true});
  }catch(error){if(active())status.textContent=error.message;}
  finally{if(active()){pdfJob=null;full.disabled=pdf.disabled=false;cancel.hidden=true;}}
 }
 pdf.onclick=()=>preparePdf(false);
 full.onclick=()=>preparePdf(true);
 cancel.onclick=()=>{
  pdfJob=null;full.disabled=pdf.disabled=false;cancel.hidden=true;
  status.textContent='Preparación cancelada.';
  full.focus({preventScroll:true});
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
  function captionPrice(product){return 'L '+new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(product.price)||0)}
 function productDescription(product,name){
  const raw=product.description||product.descripcion||product.shortDescription||product.details||product.detalle||'';
  let value=String(raw).replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').replace(/\s+/g,' ').trim();
  const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const descriptionKey=normalize(value),nameKey=normalize(name);
  if(!descriptionKey||descriptionKey===nameKey)return '';
  if(nameKey&&descriptionKey.startsWith(nameKey+' ')) value=value.slice(String(name).length).replace(/^[-:|–—\s]+/,'').trim();
  return value.slice(0,220);
 }
 function socialCaption(product,facebook){
  const name=String(product.name||options.title||'Producto').replace(/\s+/g,' ').trim();
  const description=productDescription(product,name);
  const stock=product.stock!=null&&!product.soldOut?'📦 Disponible: '+product.stock+' unidades':'';
  const digits=String(options.phone||'').replace(/\D/g,'');
  const local=digits.startsWith('504')?digits.slice(3):digits;
  const formattedPhone=local.length===8?'+504 '+local.slice(0,4)+'-'+local.slice(4):digits?'+'+digits:'';
  const contact=formattedPhone?(facebook?'📲 Pedidos por WhatsApp: '+formattedPhone:'📲 Pedidos: '+formattedPhone):'';
  const parts=facebook
   ?['🛍️ '+name,description,'💰 Precio: '+captionPrice(product),stock,contact]
   :['🛍️ *'+name+'*',description,'💰 *Precio: '+captionPrice(product)+'*',stock,contact];
  return parts.filter(Boolean).join('\n\n');
 }
 async function copyCaption(product,facebook){
  const text=socialCaption(product,facebook);
  try{
   if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(text);
   else throw Error('clipboard unavailable');
   status.textContent=facebook?'Descripción lista; pégala en Facebook.':'Texto listo; pégalo en WhatsApp.';
  }catch(error){window.prompt(facebook?'Copiá esta descripción para Facebook':'Copiá este texto para WhatsApp',text);}
 }
 $('Whatsapp').onclick=()=>{const product=plan[Number(page.value)||0]?.[0];if(product)copyCaption(product,false)};
 $('Facebook').onclick=()=>{const product=plan[Number(page.value)||0]?.[0];if(product)copyCaption(product,true)};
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
  link.download=clean(product.name)+(options.format?'-'+options.format:'')+'.png';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
 }finally{canvas.width=canvas.height=1;}
}
function mobileQuotePages(quote,logo,photos){
 const width=540,maxHeight=960,margin=38,inner=width-margin*2,right=width-margin;
 const ink='#17243a',muted='#596a7f',line='#dce4ee',red='#a6203a';
 const measure=document.createElement('canvas').getContext('2d');
 function wrapped(value,font,max,limit){measure.font=font;return lines(measure,value,max,limit);}
 const itemCount=quote.items.length;
 const contact=Object.fromEntries(quote.details);
 const deliveryPlace=[...new Set([contact.Municipio,contact.Departamento].filter(Boolean))].join(', ');
 const phone=String(contact.Celular||'').replace(/^(\d{4})(\d{4})$/,'$1-$2');
 const info=[
  contact.Cliente?'Cliente: '+contact.Cliente:'',
  phone?'Teléfono: '+phone:'',
  contact.Entrega||'Envío: Por confirmar',
  deliveryPlace,
  contact.Dirección
 ].filter(Boolean);
 const deliveryHeight=36+Math.min(4,info.length)*15;
 const paymentColors={'Transferencia':['#e5f4eb','#17623e'],'Tigo Money':['#fff0b6','#735300'],'Pagar al recibir':['#fff4dc','#80620b']};
 const totals=quote.totals.map(([name,value,note,status])=>({name,value,note,payment:quote.paymentOptions&&paymentColors[name],unavailable:value==='NO DISPONIBLE'||status==='NO DISPONIBLE'}));
 const paymentRows=totals.filter(row=>row.payment),summaryRows=totals.filter(row=>!row.payment),pair=quotePair(summaryRows),regularTotals=summaryRows.filter(row=>!pair.includes(row));
 const totalsHeight=40+(pair.length?60:0)+regularTotals.length*22+(quote.paymentOptions?(paymentRows.length?136:0):42);
 const tableTop=119,tableHeader=30,rowsTop=tableTop+tableHeader,footerLimit=maxHeight-66;
 const availableRows=Math.max(36,footerLimit-18-(rowsTop+deliveryHeight+10+totalsHeight+12));
 const rowBudget=Math.min(68,availableRows/Math.max(1,itemCount));
 const fontSize=rowBudget<34?10:rowBudget<51?13:15;
 const maxLines=rowBudget<41?1:rowBudget<60?2:3;
 const rows=quote.items.map((item,index)=>{
  const [name,quantityAndPrice,amount]=item;
  const [quantity,unitPrice]=String(quantityAndPrice||'').split(' × ');
  const nameLines=wrapped(name,'600 '+fontSize+'px system-ui,Arial,sans-serif',173,maxLines);
  const height=Math.max(Math.min(itemCount>10?34:68,rowBudget),Math.min(rowBudget,nameLines.length*(fontSize+2)+20));
  return {nameLines,quantity,unitPrice,amount,photo:photos[index]||null,height};
 });
 const rowsHeight=rows.reduce((sum,row)=>sum+row.height,0);
 const summaryBottom=rowsTop+rowsHeight+8+deliveryHeight+8+totalsHeight;
 const footerY=summaryBottom+24;
 const height=Math.min(maxHeight,Math.max(340,footerY+42));
 const output=document.createElement('canvas');output.width=width*2;output.height=height*2;
 const ctx=output.getContext('2d');ctx.scale(2,2);
 function write(text,x,y,font,color=ink,align='left',max){ctx.font=font;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='alphabetic';ctx.fillText(String(text||''),x,y,max);}
 function rule(y){ctx.fillStyle=line;ctx.fillRect(margin,y,inner,1);}
 function pill(x,y,w,h,fill,r=7){roundBox(ctx,x,y,w,h,r,fill);}
 ctx.fillStyle='#f2f5f9';ctx.fillRect(0,0,width,height);
 roundBox(ctx,14,14,width-28,height-28,18,'#fff',line);
 ctx.fillStyle=red;ctx.fillRect(14,14,width-28,6);
 if(logo)picture(ctx,logo,margin,32,34,34);
 write('Gamer Comayagua',logo?margin+42:margin,55,'700 18px system-ui,Arial,sans-serif');
 write(quote.reference,right,36,'700 11px system-ui,Arial,sans-serif',ink,'right',240);
 write(quote.date,right,53,'11px system-ui,Arial,sans-serif',muted,'right',240);
 rule(76);
 if(logo){
  ctx.save();
  const markHeight=Math.min(210,Math.max(72,summaryBottom-tableTop-60));
  const markY=tableTop+42+Math.max(0,(summaryBottom-tableTop-60-markHeight)/2);
  ctx.globalAlpha=.025;ctx.filter='grayscale(1)';picture(ctx,logo,margin+(inner-250)/2,markY,250,markHeight);ctx.filter='none';ctx.restore();
 }
 write('Cotización',margin,105,'700 23px system-ui,Arial,sans-serif');
 write(itemCount+' '+(itemCount===1?'artículo':'artículos'),right,104,'600 13px system-ui,Arial,sans-serif',muted,'right');
 roundBox(ctx,margin,tableTop,inner,tableHeader,6,'#172d49');
 write('PRODUCTO',margin+8,tableTop+19,'700 11px system-ui,Arial,sans-serif','#ffffff','left',190);
 write('P. UNITARIO',margin+321,tableTop+19,'700 11px system-ui,Arial,sans-serif','#ffffff','right',75);
 write('CANT.',margin+357,tableTop+19,'700 11px system-ui,Arial,sans-serif','#ffffff','center',40);
 write('TOTAL',right-8,tableTop+19,'700 11px system-ui,Arial,sans-serif','#ffffff','right',76);
 let y=rowsTop;
 rows.forEach((row,index)=>{
  const size=Math.min(52,Math.max(1,row.height-8));
  if(index%2===1){ctx.fillStyle='#f3f7fb';ctx.fillRect(margin,y,inner,row.height);}
  roundBox(ctx,margin+7,y+(row.height-size)/2,size,size,5,'#f0f3f7');
  if(row.photo)picture(ctx,row.photo,margin+8,y+(row.height-size)/2+1,size-2,size-2);
  const textX=margin+65,baseline=y+Math.max(10,(row.height-(row.nameLines.length-1)*(fontSize+2))/2+4);
  row.nameLines.forEach((lineText,i)=>write(lineText,textX,baseline+i*(fontSize+2),'600 '+fontSize+'px system-ui,Arial,sans-serif',ink,'left',173));
  write(row.unitPrice||'',margin+321,y+row.height/2+5,'600 13px system-ui,Arial,sans-serif',muted,'right',75);
  write(row.quantity||'',margin+357,y+row.height/2+5,'700 14px system-ui,Arial,sans-serif',ink,'center',40);
  write(row.amount,right-8,y+row.height/2+5,'800 15px system-ui,Arial,sans-serif',red,'right',76);
  y+=row.height;rule(y);
 });
 y+=8;
 roundBox(ctx,margin,y,inner,deliveryHeight,8,'#f6f8fb',line);
 write('ENTREGA',margin+11,y+16,'700 11px system-ui,Arial,sans-serif',muted);
 let iy=y+35;
 info.slice(0,4).forEach(value=>{write(value,margin+11,iy,'600 13px system-ui,Arial,sans-serif',ink,'left',inner-22);iy+=15;});
 y+=deliveryHeight+8;
 roundBox(ctx,margin,y,inner,totalsHeight,8,'#fff',line);
 write('RESUMEN:',margin+11,y+16,'700 11px system-ui,Arial,sans-serif',muted);
 drawQuotePair(ctx,pair,margin+6,y+24,inner-12,51);
 let ty=y+37+(pair.length?60:0)-(pair.length&&!regularTotals.length?12:0);
 regularTotals.forEach(row=>{
  const values=Array.isArray(row.value)?row.value:[String(row.value)];
  write(row.name,margin+11,ty,'500 13px system-ui,Arial,sans-serif',muted,'left',inner/2);
  values.forEach((value,i)=>write(value,right-11,ty+i*13,'700 14px system-ui,Arial,sans-serif',ink,'right',inner/2-18));
  ty+=22;
 });
 if(quote.paymentOptions&&paymentRows.length){
  const colWidth=inner/paymentRows.length,gridY=ty+3,cardHeight=128;
  paymentRows.forEach((row,index)=>drawPaymentTile(ctx,row,margin+index*colWidth,gridY,colWidth,cardHeight));
  ty=gridY+cardHeight;
 }
 if(!quote.paymentOptions){
  const totalY=y+totalsHeight-34;
  roundBox(ctx,margin+8,totalY,inner-16,27,6,'#14243c');
  write('TOTAL',margin+18,totalY+18,'700 10px system-ui,Arial,sans-serif','#fff');
  write(quote.total,right-18,totalY+19,'700 14px system-ui,Arial,sans-serif','#fff','right',inner-100);
 }
 rule(footerY);
 write('WhatsApp +504 3151-7755',margin,footerY+18,'700 11px system-ui,Arial,sans-serif',muted);
 write('Precios sujetos a confirmación',right,footerY+18,'9px system-ui,Arial,sans-serif',muted,'right',230);
 return [output];
}
function quotePages(quote,paginated,logo,marks,mobile,photos){
 if(mobile)return mobileQuotePages(quote,logo,photos||[]);
 const width=mobile?540:816, maxPageHeight=mobile?960:1056, margin=mobile?38:58;
 const right=width-margin, inner=right-margin;
 const priceX=right-194,quantityX=right-107,amountX=right-10;
 const nameStart=margin+82,nameWidth=priceX-nameStart-102;
 const ink='#14243c', muted='#52647a', line='#dce5ef', accent='#a6203a';
 const contentTop=mobile?141:154, tableHeader=38;
 const footerGap=24, footerHeight=52;
 const contentEnd=maxPageHeight-footerGap-footerHeight;
 const measure=document.createElement('canvas').getContext('2d');
 function wrapText(text,font,max){
  measure.font=font;
  return lines(measure,text,max,Infinity);
 }
 const rows=quote.items.map(([name,quantityAndPrice,amount],index)=>{
  const [quantity,unitPrice]=quantityAndPrice.split(' × ');
  const nameLines=wrapText(name,'600 20px system-ui,Arial,sans-serif',nameWidth);
  return {nameLines,quantity,unitPrice,amount,photo:photos[index]||null,height:Math.max(82,nameLines.length*25+22)};
 });
 const sectionGap=12, sectionInset=14;
 const contact=Object.fromEntries(quote.details);
 const deliveryPlace=[...new Set([contact.Municipio,contact.Departamento].filter(Boolean))].join(', ');
 const phone=String(contact.Celular||'').replace(/^(\d{4})(\d{4})$/,'$1-$2');
 const detailRows=[];
 function detailText(value,font,color,leading,gap=0){
  if(!value)return;
  const text=wrapText(value,font,inner-2*sectionInset);
  detailRows.push({text,font,color,leading,gap});
 }
 detailText(contact.Cliente,'bold 21px Arial',ink,25);
 detailText(phone,'17px Arial',muted,21);
 const hasContact=detailRows.length>0;
 detailText(contact.Entrega||'Por confirmar','bold 19px Arial',ink,22,hasContact?8:0);
 detailText(deliveryPlace,'17px Arial',muted,21);
 detailText(contact.Dirección,'16px Arial',ink,20,contact.Dirección?5:0);
 const paymentColors={
  'Transferencia':['#e3f3e9','#14633e'],
  'Tigo Money':['#ffedac','#684700'],
  'Pagar al recibir':['#fff4dc','#80620b']
 };
 const totals=quote.totals.map(([name,value,note,status])=>{
  const unavailable=value==='NO DISPONIBLE'||status==='NO DISPONIBLE';
  const payment=quote.paymentOptions&&paymentColors[name];
  return {name,value:payment?[value==='NO DISPONIBLE'?'No disponible':value]:wrapText(value,'bold 19px Arial',inner/2-sectionInset),
   unavailable,note,payment:payment?(unavailable?['#f1f3f6','#758093']:payment):null};
 });
 const detailHeight=detailRows.reduce((sum,row)=>sum+row.gap+row.leading*row.text.length,0);
 const paymentRows=totals.filter(row=>row.payment),summaryRows=totals.filter(row=>!row.payment),pair=quotePair(summaryRows),regularTotals=summaryRows.filter(row=>!pair.includes(row));
 const totalHeight=(pair.length?81:0)+regularTotals.reduce((sum,row)=>sum+5+row.value.length*22,0)+(paymentRows.length?136:0);
 const deliveryHeight=43+detailHeight;
 const summaryHeight=43+totalHeight+(quote.paymentOptions?7:49);
 const panelsHeight=deliveryHeight+sectionGap+summaryHeight;
 const plan=[{rows:[],height:0}];
 for(const row of rows){
  let page=plan.at(-1);
  if(paginated&&page.rows.length&&contentTop+tableHeader+page.height+row.height>contentEnd){
   page={rows:[],height:0};plan.push(page);
  }
  page.rows.push(row);
  page.height+=row.height;
 }
 const lastTablePage=plan.at(-1);
 if(paginated&&contentTop+tableHeader+lastTablePage.height+sectionGap+panelsHeight>contentEnd){
  const summaryPage={rows:[],height:0};
  while(lastTablePage.rows.length>1){
   const row=lastTablePage.rows.at(-1);
   if(contentTop+tableHeader+summaryPage.height+row.height+sectionGap+panelsHeight>contentEnd)break;
   summaryPage.rows.unshift(lastTablePage.rows.pop());
   lastTablePage.height-=row.height;
   summaryPage.height+=row.height;
  }
  plan.push(summaryPage);
 }
 return plan.map((page,index)=>{
  const isLast=index===plan.length-1;
  const tableBottom=contentTop+(page.rows.length?tableHeader+page.height:0);
  const panelY=tableBottom+(page.rows.length?sectionGap:0);
  const contentBottom=isLast?panelY+panelsHeight:tableBottom;
  const footerY=contentBottom+footerGap;
  const height=mobile?maxPageHeight:footerY+footerHeight;
  const scale=Math.min(mobile?2:paginated?1.5:1.3,15360/height,Math.sqrt(12000000/(height*width)));
  const output=document.createElement('canvas');
  output.width=Math.round(width*scale);
  output.height=Math.round(height*scale);
  const ctx=output.getContext('2d');
  ctx.scale(scale,scale);
  function write(text,x,y,{font='18px Arial',color=ink,align='left',max}={}){
   ctx.font=font;ctx.fillStyle=color;ctx.textAlign=align;
   if(max)ctx.fillText(text,x,y,max);
   else ctx.fillText(text,x,y);
  }
  function rule(x,y,w){
   ctx.fillStyle=line;ctx.fillRect(x,y,w,1);
  }
  ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);
  ctx.fillStyle=accent;ctx.fillRect(margin,14,inner,5);
  if(logo)picture(ctx,logo,margin,36,42,42);
  write('Gamer Comayagua',logo?margin+50:margin,62,{font:'bold 24px Arial',max:mobile?204:350});
  write(quote.reference,right,50,{font:'bold 14px Arial',align:'right',max:mobile?208:300});
  write(quote.date,right,72,{font:'14px Arial',color:muted,align:'right'});
  rule(margin,94,inner);
  if(logo){
   ctx.save();
   ctx.globalAlpha=.024;
   ctx.filter='grayscale(1)';
   picture(ctx,logo,margin+inner*.18,contentTop+12,inner*.64,Math.min(250,Math.max(72,contentBottom-contentTop-18)));
   ctx.filter='none';
   ctx.restore();
  }
  write('Cotización',margin,128,{font:'bold 28px Arial'});
  write(plan.length>1?'Página '+(index+1)+' / '+plan.length:quote.items.length+(quote.items.length===1?' artículo':' artículos'),right,126,{font:'bold 16px Arial',color:muted,align:'right'});
  if(page.rows.length){
   roundBox(ctx,margin,contentTop,inner,tableHeader,7,'#172d49');
   write('PRODUCTO',margin+10,contentTop+25,{font:'bold 14px system-ui,Arial,sans-serif',color:'#fff',max:nameWidth});
   write('PRECIO UNIT.',priceX,contentTop+25,{font:'bold 14px system-ui,Arial,sans-serif',color:'#fff',align:'right',max:90});
   write('CANT.',quantityX,contentTop+25,{font:'bold 14px system-ui,Arial,sans-serif',color:'#fff',align:'center',max:72});
   write('TOTAL',amountX,contentTop+25,{font:'bold 14px system-ui,Arial,sans-serif',color:'#fff',align:'right',max:100});
   let y=contentTop+tableHeader;
   page.rows.forEach((row,index)=>{
    if(index%2===1){ctx.fillStyle='#f3f7fb';ctx.fillRect(margin,y,inner,row.height);}
    const thumb=64,thumbY=y+(row.height-thumb)/2;
    roundBox(ctx,margin+7,thumbY,thumb,thumb,6,'#f0f3f7');
    if(row.photo)picture(ctx,row.photo,margin+8,thumbY+1,thumb-2,thumb-2);
    row.nameLines.forEach((text,k)=>write(text,nameStart,y+row.height/2+6+(k-(row.nameLines.length-1)/2)*24,{font:'600 20px system-ui,Arial,sans-serif',max:nameWidth}));
    write(row.unitPrice,priceX,y+row.height/2+5,{font:'600 18px system-ui,Arial,sans-serif',align:'right',max:90});
    write(row.quantity,quantityX,y+row.height/2+5,{font:'600 18px system-ui,Arial,sans-serif',align:'center',max:72});
    write(row.amount,amountX,y+row.height/2+5,{font:'bold 19px system-ui,Arial,sans-serif',align:'right',max:100});
    y+=row.height;
    rule(margin,y,inner);
   });
  }
  if(isLast){
   const textX=margin+sectionInset;
   const summaryY=panelY+deliveryHeight+sectionGap;
   roundBox(ctx,margin,panelY,inner,deliveryHeight,8,'#f6f8fb',line);
   write(hasContact?'CLIENTE Y ENTREGA':'ENTREGA',textX,panelY+22,{font:'bold 14px Arial',color:muted});
   let y=panelY+41;
   detailRows.forEach(row=>{
    y+=row.gap;
    row.text.forEach(text=>{
     write(text,textX,y,{font:row.font,color:row.color,max:inner-2*sectionInset});
     y+=row.leading;
    });
   });
   rule(margin,summaryY,inner);
   write('RESUMEN:',textX,summaryY+21,{font:'bold 14px Arial',color:muted});
   drawQuotePair(ctx,pair,margin+4,summaryY+31,inner-8,66);
   y=summaryY+42+(pair.length?81:0)-(pair.length&&!regularTotals.length?13:0);
   regularTotals.forEach(row=>{
    write(row.name,textX,y,{font:'18px Arial',color:muted,max:inner/2-sectionInset});
    row.value.forEach((value,i)=>write(value,right-sectionInset,y+i*22,
     {font:'bold 19px Arial',align:'right',max:inner/2-sectionInset}));
    y+=5+row.value.length*22;
   });
   if(quote.paymentOptions&&paymentRows.length){
    const colWidth=inner/paymentRows.length,gridY=y+5,cardHeight=128;
    rule(margin+sectionInset,gridY-7,inner-2*sectionInset);
    paymentRows.forEach((row,index)=>drawPaymentTile(ctx,row,margin+index*colWidth,gridY,colWidth,cardHeight));
    y=gridY+cardHeight;
   }
   if(!quote.paymentOptions){
    const totalY=summaryY+summaryHeight-46;
    roundBox(ctx,margin,totalY,inner,42,7,'#14243c');
    write('TOTAL',textX,totalY+27,{font:'bold 16px Arial',color:'#fff'});
    write(quote.total,right-sectionInset,totalY+28,{font:'bold 23px Arial',color:'#fff',align:'right',max:inner-110});
   }
  }
  rule(margin,footerY,inner);
  write('WhatsApp +504 3151-7755',margin,footerY+22,{font:'bold 14px Arial',color:muted});
  if(isLast)write('Precios y existencias sujetos a confirmación',right,footerY+22,{font:'14px Arial',color:muted,align:'right',max:inner-175});
  return output;
 });
}
async function quoteCanvases(quote,paginated,layout){
 const logoPath=quote.branding?.logo||new URL('assets/logo-gamer-comayagua.webp',location.href).href;
 const logo=await loadImage(logoPath);
 const mobile=layout==='mobile';
 const photos=await Promise.all(quote.items.map(item=>productImage(item[3])));
 return quotePages(quote,paginated||mobile,logo,null,mobile,photos);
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
window.GC_EXPORT={open,downloadProduct,downloadProductImages,exportPhotoUrl,quoteFile,quotePreview,saveFile};
})();
