(() => {
 const lang=window.Showcase.pathname().split('/')[1]||'en',fr=lang==='fr',ja=lang==='ja';
 function init(){
  if(location.hash==='#appointment')document.querySelector('#open-rv,#mini-rv')?.click();
  // Escape closes the site's original Bootstrap modals and glossary overlays.
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){window.jQuery?.('.modal.show').modal('hide');document.querySelectorAll('.filter-container').forEach(x=>x.remove());document.querySelectorAll('.blur-bground').forEach(x=>x.classList.remove('blur-bground'));}});
 }
 document.readyState==='loading'?document.addEventListener('DOMContentLoaded',init):init();
})();
