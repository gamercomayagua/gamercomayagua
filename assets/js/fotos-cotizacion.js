(function(){
 'use strict';

 let layout=window.matchMedia('(max-width: 680px)').matches?'mobile':'normal';
 try{
  const saved=localStorage.getItem('gc-quote-design');
  if(['normal','mobile'].includes(saved))layout=saved;
 }catch{}
 let previewKind=layout==='mobile'?'png':'pdf';
 function enlarge(summary){
  const pages=summary.querySelectorAll('#gcPreviewPages canvas');
  if(!pages.length)return;
  const dialog=document.createElement('dialog');
  dialog.className='gc-proof';
  dialog.setAttribute('aria-label','Cotización ampliada');
  dialog.innerHTML='<header><b>Vista previa</b><button type="button">Acercar</button><button type="button">Cerrar ✕</button></header><section></section>';
  const box=dialog.querySelector('section');
  pages.forEach(page=>{
   const copy=page.cloneNode(false);
   copy.getContext('2d').drawImage(page,0,0);
   box.append(copy);
  });
  const [zoom,close]=dialog.querySelectorAll('button');
  zoom.onclick=()=>{zoom.textContent=box.classList.toggle('zoom')?'Ajustar':'Acercar';};
  box.onclick=e=>{if(e.target.tagName==='CANVAS')zoom.click();};
  close.onclick=()=>dialog.close();
  dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
  dialog.onkeydown=e=>e.stopPropagation();
  dialog.onclose=()=>{box.querySelectorAll('canvas').forEach(c=>{c.width=c.height=1;});dialog.remove();};
  document.body.append(dialog);
  dialog.showModal();
 }

 function configureQuote(summary){
  if(summary.querySelector('#gcQuoteLayout'))return;
  const preview=summary.querySelector('#gcPreviewDetails');
  const format=summary.querySelector('#gcPreviewFormat');
  if(!preview||!format)return;

  const label=document.createElement('fieldset');
  label.className='gc-design';
  label.innerHTML='<legend>Elegí el diseño</legend><button type="button" data-shape="mobile"><i aria-hidden="true"></i><b>WhatsApp</b><small>Vertical adaptable</small></button><button type="button" data-shape="normal"><i aria-hidden="true"></i><b>Carta</b><small>Para imprimir</small></button>';
  const zoom=summary.querySelector('#gcZoom');
  if(zoom){
   zoom.onclick=()=>enlarge(summary);
   summary.querySelector('#gcPreviewPages').onclick=e=>{if(e.target.tagName==='CANVAS')zoom.click();};
  }
  const select=document.createElement('input');
  select.type='hidden';
  select.id='gcQuoteLayout';
  label.append(select);
  preview.before(label);
  function update(){
   select.value=layout;
   for(const button of label.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.shape===layout));
   preview.dataset.shape=layout;
   format.value=previewKind;
  }
  update();
  format.addEventListener('change',()=>{previewKind=format.value;});
  label.querySelectorAll('button').forEach(button=>button.onclick=()=>{
   layout=button.dataset.shape;
   previewKind=layout==='mobile'?'png':'pdf';
   try{localStorage.setItem('gc-quote-design',layout);}catch{}
   update();
   preview.open=true;
   format.dispatchEvent(new Event('change'));
  });
 }

 const v2Reference='Dedales-006';
 const originalPhoto=new URL('assets/vistas-previas/93702193-9b23-44dd-a94f-598685a3b349.jpg',location.href).href;
 const newPhoto=new URL('assets/products/dedales-v2-principal.webp',location.href).href;

 function configureGallery(detail){
  if(detail.querySelector('.gc-detail-gallery'))return;
  const fields=detail.querySelector('.gc-detail-identifiers');
  const frame=detail.querySelector('.gc-detail-image');
  const photo=frame?.querySelector('img');
  if(!photo||!Array.from(fields?.querySelectorAll('dd')||[]).some(field=>field.textContent===v2Reference))return;

  const group=document.createElement('div');
  group.className='gc-detail-gallery';
  group.setAttribute('role','group');
  group.setAttribute('aria-label','Fotos del producto');
  [newPhoto,originalPhoto].forEach((src,index)=>{
   const button=document.createElement('button');
   button.type='button';
   button.setAttribute('aria-label','Foto '+(index+1)+' de 2');
   button.setAttribute('aria-pressed',String(index===0));
   const preview=document.createElement('img');
   preview.alt='';
   preview.loading='lazy';
   preview.src=src;
   button.append(preview);
   button.addEventListener('click',()=>{
    group.querySelector('[aria-pressed="true"]').setAttribute('aria-pressed','false');
    button.setAttribute('aria-pressed','true');
    photo.src=src;
   });
   group.append(button);
  });
  frame.after(group);
 }

 function updateControls(root){
  root.querySelectorAll('#gcQuoteSummary').forEach(configureQuote);
  root.querySelectorAll('.gc-detail-compact').forEach(configureGallery);
 }

 for(const selector of ['#dialogBody','#productPageBody']){
  const root=document.querySelector(selector);
  if(!root)continue;
  new MutationObserver(()=>updateControls(root)).observe(root,{childList:true,subtree:true});
  updateControls(root);
 }
})();
