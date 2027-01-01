import {esc} from './session.mjs';

const glyphs={
  play:'<path fill="currentColor" stroke="none" d="M6 3.5 21 12 6 20.5Z"/>',
  pause:'<path stroke-width="4" d="M8 5v14M16 5v14"/>',
  next:'<path d="M5 5l10 7-10 7ZM19 5v14"/>',
  back:'<path d="M19 5 9 12l10 7ZM5 5v14"/>',
  skip:'<path d="M3 6l8 6-8 6ZM12 6l8 6-8 6ZM22 5v14"/>',
  reset:'<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>',
  roll:'<rect x="3" y="3" width="18" height="18" rx="4"/><path stroke-width="3" d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  close:'<path d="M6 6l12 12M18 6 6 18"/>',
  right:'<path d="M3 12h18m-7-7 7 7-7 7"/>',
  arrow:'<path d="M5 19 19 5M6 5h13v13"/>',
  share:'<path d="M13 6h7v7M10 14l10-8M8 5H4v15h15v-4"/>',
  save:'<path d="M12 3v12m5-5-5 5-5-5M4 15v5h16v-5"/>',
  copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V3H4v12h1"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2l-2 2v1M12 17h.01"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7h.01"/>',
  ticket:'<path d="M5 21V3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2Z M9 9h6M9 13h5"/>',
  bike:'<circle cx="5.5" cy="16.5" r="3.5"/><circle cx="18.5" cy="16.5" r="3.5"/><path d="M9 16.5h3l4-8h1M10 8l-2 4h6m0-8h3l2 8M3 8h6"/>',
  scan:'<path d="M8 3H3v5m13-5h5v5M8 21H3v-5m13 5h5v-5M3 12h18M8 7v2m4-2v2m3-2v2m-7 6v2m4-2v2m3-2v2"/>',
  hand:'<path d="M7 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7c0 4-3 7-7 7-3 0-4-1-6-4l-3-4c-1-2 1-3 2-2l2 2Z"/>',
  lead:'<path d="M4 17h16c-2-2-2-4-2-7a6 6 0 0 0-12 0c0 3 0 5-2 7ZM10 20q2 3 4 0M12 2v2"/>',
  box:'<path d="m3 7 9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10m-5-17 9 5"/>',
  list:'<path d="M9 6h12M9 12h12M9 18h12M3 6h.7M3 12h.7M3 18h.7"/>',
  split:'<path d="M6 20V9a4 4 0 0 1 4-4h9M15 2l4 3-4 3M6 12h14m-4-3 4 3-4 3"/>',
  cross:'<circle cx="12" cy="12" r="9"/><path d="M5.7 5.7 18.3 18.3"/>',
  code:'<path d="m7 6-6 6 6 6m10-12 6 6-6 6m-4-14-3 16"/>',
  ledger:'<path d="M5 4h15v16H5zm-2 4h4m-4 4h4m-4 4h4m4-8h6m-6 4h5"/>',
};
export function icon(name,size=18){
  return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true" focusable="false">'+(glyphs[name]||'')+'</svg>';
}
export const toolIcon=op=>({read_ticket:'ticket',check_dispatch:'bike',scan:'scan',page_lead:'lead',prepare:'box',commit:'ledger',wait:'pause',stop:'cross',done:'cross'}[op]||'list');
export function barcode(tag){
  // Decorative inventory strip. The actual interaction uses the text tag.
  const bars=[1,2,1,1,...Array.from(String(tag)).flatMap(ch=>{
    const n=ch.charCodeAt(0);return [1+n%3,1+n%2,1+(n>>2)%3,1+(n>>3)%2,1+(n>>1)%3,1];
  }),2,1,1,2,1];
  return '<i class="stripes" aria-hidden="true">'+bars.map((w,i)=>'<i style="flex:'+w+';background:'+(i%2?'transparent':'currentColor')+'"></i>').join('')+'</i>';
}
export function parcel(tag,slot,large=false){
  return '<span class="parcel'+(large?' jumbo':'')+'" aria-hidden="true">'+
    '<span class="side-fold"></span><span class="paper"><i class="paper-bend"></i><i class="fold"></i>'+
    '<i class="tape"></i><i class="sticker">'+(large?'<span class="seal-word">'+esc(slot)+'</span>':'')+
    barcode(tag)+'<span>'+esc(tag)+'</span></i><i class="brand-print"></i></span></span>';
}
