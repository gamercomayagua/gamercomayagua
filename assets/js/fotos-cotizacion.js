(function(){
 'use strict';

 let layout=window.matchMedia('(max-width: 680px)').matches?'mobile':'normal';
 let previewKind='pdf';

 function configureQuote(summary){
  if(summary.querySelector('#gcQuoteLayout'))return;
  const preview=summary.querySelector('#gcPreviewDetails');
  const format=summary.querySelector('#gcPreviewFormat');
  if(!preview||!format)return;

  const label=document.createElement('label');
  label.className='gc-quote-layout';
  label.textContent='Diseño del documento';
  const select=document.createElement('select');
  select.id='gcQuoteLayout';
  select.add(new Option('Normal · ancho Carta','normal'));
  select.add(new Option('Móvil · ancho compacto','mobile'));
  select.value=layout;
  label.append(select);
  preview.before(label);

  function configureFormat(){
   for(const option of format.options){
    const kind=option.text.toLowerCase();
    option.value=(layout==='mobile'?'mobile-':'')+kind;
   }
   format.value=(layout==='mobile'?'mobile-':'')+previewKind;
  }

  configureFormat();
  format.addEventListener('change',()=>{
   previewKind=format.value.replace('mobile-','');
  });
  select.addEventListener('change',()=>{
   layout=select.value;
   configureFormat();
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
