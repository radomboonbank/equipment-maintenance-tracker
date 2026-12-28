import {installTableSearch} from './table-search.js?v=20261219-top5-no-search';
import './brand-icons.js?v=20261115-orange-favicon';
import './record-history.js?v=20261114-record-history';
const responsiveStylesUrl = new URL('./responsive.css?v=20261115-compact-records', import.meta.url).href;
const closeStyle = 'background:#087f83;color:#fff;border:1px solid #087f83;border-radius:10px;padding:10px 16px;font:inherit;font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap;cursor:pointer';
const actionSelector = '.dialog-actions,.work-action-buttons,.alarm-section-save,.actions,.work-draft-actions';

export function installPageActions(win = window, popup = false) {
 function install() {
  const doc = win.document;
  if (doc.documentElement.dataset.noPageActions !== undefined) return;
  installTableSearch(win);
  if (!doc.body || doc.body.classList.contains('board-window') || doc.documentElement.dataset.pageActions === 'ready') return;
  doc.documentElement.dataset.pageActions = 'ready';
  if (!doc.querySelector('link[data-responsive-layout],link[href*="responsive.css"]')) {
   const layout = doc.createElement('link');
   layout.rel = 'stylesheet';layout.href = responsiveStylesUrl;layout.dataset.responsiveLayout = 'true';
   doc.head.append(layout);
  }
  const style = doc.createElement('style');
  style.textContent = `
/* Compact record rows across dashboard tables and separate report tabs. */
@media screen {
 body table th,body table td{padding-top:6px!important;padding-bottom:6px!important;line-height:1.5!important;vertical-align:middle}
 body table tr{height:auto!important}
 body table td>p:first-child{margin-top:0}
 body table td>p:last-child{margin-bottom:0}
 body table td small,body table td time{margin-top:2px}
 body table td button:not([role="switch"]){padding-top:4px!important;padding-bottom:4px!important;min-height:32px!important;height:auto!important;line-height:1.4}
 body .board-row{padding-top:6px!important;padding-bottom:6px!important}
 body .board-row .board-topic{padding-top:3px;padding-bottom:3px}
 body .board-reply{padding-top:10px;padding-bottom:10px}
 body .board-reply .board-body{line-height:1.6;margin-top:4px;margin-bottom:4px}
 body .history-item{padding-top:5px;padding-bottom:5px;line-height:1.5}
 body .last-logins ol{row-gap:8px}
 @media(pointer:coarse){body table td button:not([role="switch"]){min-height:44px!important}}
}

   .edit-text-action{color:#0284c7!important;font-weight:700!important;width:auto!important;max-width:none!important;min-width:60px!important;height:auto!important;min-height:38px;padding:8px 12px!important;white-space:nowrap!important}
   .page-action-footer{display:flex!important;align-items:center;justify-content:flex-end;gap:12px;flex-wrap:wrap;width:100%;margin:18px 0 0!important;padding:16px!important;border:1px solid #cce5e5;border-radius:12px;background:#f4fafb;box-sizing:border-box}
   .page-action-footer>.danger,.page-action-footer>.delete-record,.page-action-footer>[data-delete],.page-action-footer>[id^="delete"]{margin-right:auto}
   .page-action-footer>[role="status"]:empty{display:none}
   .page-action-footer>[role="status"]:not(:empty){flex-basis:100%;margin:0}
   .page-action-footer button{min-height:42px}
   .work-draft-title{align-items:flex-start;gap:16px}
   .work-draft-title h2{margin-top:4px}
   .alarm-section-save{margin-top:14px}
   .alarm-section-reporter{gap:12px!important}
   .bess-trip-event{padding:16px!important}
   .bess-trip-event .thai-date-summary{display:none}
   .bess-trip-event .be-calendar,.bess-trip-event .time-picker-24,.bess-trip-event .thai-time-controls{margin-top:5px}
   @media(max-width:600px){.page-action-footer{gap:8px;padding:12px!important}.page-action-footer button{padding:9px 12px}}
  `;
  doc.head.append(style);
  let queued = false;
  function refresh() {
   queued = false;
   for(const button of doc.querySelectorAll('button')){
    const text=button.textContent.trim(),aria=button.getAttribute('aria-label')||'';
    if(/^แก้ไข/.test(text)||/^แก้ไข/.test(aria)||button.matches('.edit-action-button,.dispatch-edit-icon-button')){
     if(!button.classList.contains('edit-text-action'))button.classList.add('edit-text-action');
     if(button.querySelector('img,svg'))button.textContent='แก้ไข';
    }
   }
   const roots = popup ? [doc.body] : [...doc.querySelectorAll('dialog')];
   for (const root of roots) {
    // Only explicit close controls qualify. Keep save, cancel and delete behavior intact.
    const closers = [...root.querySelectorAll('button')].filter(button =>
     /^(?:ปิด(?:\s*[×✕✖])?|[×✕✖])$/.test(button.textContent.trim()) ||
     /^(?:ปิด|ปิดหน้าต่าง)$/.test(button.getAttribute('aria-label') || ''));
    for (const button of closers) {
     if (button.dataset.standardClose) continue;
     button.dataset.standardClose = 'true';
     button.textContent = 'ปิด ×';
     button.style.cssText += ';' + closeStyle;
    }
    for (const actions of root.querySelectorAll(actionSelector)) {
     if (actions.closest('header,.heading') || !actions.querySelector('button')) continue;
     if (!actions.querySelector('button[type="submit"],button.primary,[data-cancel],[data-close],[data-close-page],[data-save-section],[id*="close"],[id*="cancel"],[id*="save"],[id*="delete"]')) continue;
     actions.classList.add('page-action-footer');
    }
    // Read-only pages have a close action only.
    if (!popup || root.querySelector('.page-action-footer') || !closers.length) continue;
    const original = closers[0];
    const footer = doc.createElement('div');
    footer.className = 'page-action-footer';
    const close = doc.createElement('button');
    close.type = 'button';
    close.textContent = 'ปิด ×';
    close.style.cssText = closeStyle;
    close.dataset.standardClose = 'true';
    close.onclick = () => original.click();
    footer.append(close);
    (root.querySelector('main') || root).append(footer);
   }
  }
  const queue = () => {
   if (queued) return;
   queued = true;
   win.queueMicrotask(refresh);
  };
  const actionChanges = records => {
   const selector='button,dialog,'+actionSelector;
   for(const record of records){
    const element=record.target.nodeType===1?record.target:record.target.parentElement;
    if(element?.closest('button')){queue();return;}
    for(const node of record.addedNodes){
     if(node.nodeType===1&&(node.matches(selector)||node.querySelector(selector))){queue();return;}
    }
   }
  };
  new win.MutationObserver(actionChanges).observe(doc.body, { childList: true, subtree: true });
  refresh();
 }
 if (win.document.readyState === 'loading') win.document.addEventListener('DOMContentLoaded', install, {once:true});
 else install();
 if (win.__pageActionsInstalled) return;
 win.__pageActionsInstalled = true;
 const originalOpen = win.open;
 win.open = function(...args) {
  const child = originalOpen.apply(this,args);
  if (!child) return child;
  try {
   installPageActions(child,true);
   const closeDocument = child.document.close;
   child.document.close = function(...values) {
    const result = closeDocument.apply(this,values);
    installPageActions(child,true);
    return result;
   };
   child.addEventListener('load', () => installPageActions(child,true));
  } catch { /* Cross-origin tabs provide their own controls. */ }
  return child;
 };
}
installPageActions(window, !document.querySelector('#workspace'));
