window.__ModuleLoader__.load({id:"@adarkmaker/dsh-plugin-ide-image-preview",factory:(require)=>{
var module={exports:{}};var exports=module.exports;
var{defineProperty:E,getOwnPropertyNames:O,getOwnPropertyDescriptor:U}=Object,D=Object.prototype.hasOwnProperty;function z(e){return this[e]}var G=(e)=>{var r=(k??=new WeakMap).get(e),i;if(r)return r;if(r=E({},"__esModule",{value:!0}),e&&typeof e==="object"||typeof e==="function"){for(var a of O(e))if(!D.call(r,a))E(r,a,{get:z.bind(e,a),enumerable:!(i=U(e,a))||i.enumerable})}return k.set(e,r),r},k;var F=(e)=>e;function W(e,r){this[e]=F.bind(null,r)}var Y=(e,r)=>{for(var i in r)E(e,i,{get:r[i],enumerable:!0,configurable:!0,set:W.bind(r,i)})};var j={};Y(j,{inject:()=>Q,apply:()=>Z});module.exports=G(j);function K(){let e=globalThis;if(e.__DSH_IDE_IMAGE_PREVIEWS_V1__===void 0)e.__DSH_IDE_IMAGE_PREVIEWS_V1__={contributions:new Map,listeners:new Set,snapshot:[]};return e.__DSH_IDE_IMAGE_PREVIEWS_V1__}function S(e){e.snapshot=[...e.contributions.values()];for(let r of[...e.listeners])r()}function A(e){let r=K();return r.contributions.set(e.id,e),S(r),()=>{if(r.contributions.get(e.id)!==e)return;r.contributions.delete(e.id),S(r)}}var p=require("react");var w=`.dsh-image-viewer {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  background: var(--dsw-alias-bg-base, #18191c);
  color: var(--dsw-alias-label-primary, #e6e8eb);
  font-family: var(--dsw-font-family, system-ui, -apple-system, 'Segoe UI', sans-serif);
  font-size: 12px;
  line-height: 1.5;
}

.dsh-image-viewer *,
.dsh-image-viewer *::before,
.dsh-image-viewer *::after {
  box-sizing: border-box;
}

.dsh-image-viewer-toolbar {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  padding: 4px 10px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgb(127 127 127 / 22%));
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1, #232426) 84%, transparent);
}

.dsh-image-viewer-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.dsh-image-viewer-meta {
  flex: 0 0 auto;
  color: var(--dsw-alias-label-tertiary, #9298a3);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.dsh-image-viewer-controls {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--dsw-alias-border-l1, rgb(127 127 127 / 22%));
  border-radius: 7px;
  background: color-mix(in srgb, var(--dsw-alias-bg-base, #18191c) 72%, transparent);
}

.dsh-image-viewer-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 22px;
  padding: 0 7px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #aeb5bf);
  font: inherit;
  font-size: 11px;
  line-height: 0;
  white-space: nowrap;
  cursor: pointer;
}

.dsh-image-viewer-button:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgb(127 127 127 / 18%));
  color: var(--dsw-alias-label-primary, #e6e8eb);
}

.dsh-image-viewer-button:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, #4b7ddd);
  outline-offset: -1px;
}

.dsh-image-viewer-button[aria-pressed='true'] {
  background: var(--dsw-alias-interactive-bg-hover-solid, var(--dsw-alias-bg-layer-2, #303237));
  color: var(--dsw-alias-label-primary, #e6e8eb);
}

.dsh-image-viewer-stage {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  justify-content: center;
  min-width: 0;
  min-height: 0;
  padding: 16px;
  overflow: auto;
  background-color: var(--dsw-alias-bg-base, #18191c);
  background-image:
    linear-gradient(45deg, color-mix(in srgb, var(--dsw-alias-label-tertiary, #9298a3) 11%, transparent) 25%, transparent 25%, transparent 75%, color-mix(in srgb, var(--dsw-alias-label-tertiary, #9298a3) 11%, transparent) 75%),
    linear-gradient(45deg, color-mix(in srgb, var(--dsw-alias-label-tertiary, #9298a3) 11%, transparent) 25%, transparent 25%, transparent 75%, color-mix(in srgb, var(--dsw-alias-label-tertiary, #9298a3) 11%, transparent) 75%);
  background-position: 0 0, 8px 8px;
  background-size: 16px 16px;
}

.dsh-image-viewer.is-actual .dsh-image-viewer-stage {
  display: block;
}

.dsh-image-viewer-image {
  display: block;
  width: auto;
  height: auto;
  max-width: 100%;
  max-height: 100%;
  margin: 0 auto;
  object-fit: contain;
}

.dsh-image-viewer.is-actual .dsh-image-viewer-image {
  max-width: none;
  max-height: none;
}

.dsh-image-viewer-message {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 0;
  padding: 24px;
  color: var(--dsw-alias-label-tertiary, #9298a3);
  text-align: center;
}

.dsh-image-viewer-message.is-error {
  color: var(--dsw-alias-state-error-primary, #e26d6d);
}

.dsh-image-viewer-retry {
  height: 24px;
  padding: 0 9px;
  border: 1px solid var(--dsw-alias-border-l2, rgb(127 127 127 / 34%));
  border-radius: 5px;
  background: transparent;
  color: var(--dsw-alias-label-primary, #e6e8eb);
  font: inherit;
  cursor: pointer;
}

.dsh-image-viewer-retry:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgb(127 127 127 / 18%));
}
`;var t=require("react/jsx-runtime");function H(e){if(e<1024)return`${e} B`;if(e<1048576)return`${(e/1024).toFixed(e<10240?1:0)} KB`;return`${(e/1024/1024).toFixed(1)} MB`}function v({name:e,bytes:r,mime:i,labels:a}){let[n,d]=p.useState(null),[g,c]=p.useState(null),[l,o]=p.useState(!1),[u,b]=p.useState(!1);return p.useEffect(()=>{c(null),b(!1),o(!1);let m=null;try{m=URL.createObjectURL(new Blob([r],{type:i})),d(m)}catch{d(null),b(!0);return}return()=>{if(m!==null)URL.revokeObjectURL(m)}},[r,i]),t.jsxs("div",{className:`dsh-image-viewer${l?" is-actual":""}`,"data-dsh-image-viewer":!0,children:[t.jsx("style",{children:w}),t.jsxs("div",{className:"dsh-image-viewer-toolbar",children:[t.jsx("span",{className:"dsh-image-viewer-name",title:e,children:e}),g!==null&&t.jsxs("span",{className:"dsh-image-viewer-meta",children:[g.width," × ",g.height]}),t.jsx("span",{className:"dsh-image-viewer-meta",children:H(r.byteLength)}),t.jsxs("div",{className:"dsh-image-viewer-controls",role:"group","aria-label":a.controls,children:[t.jsx("button",{type:"button",className:"dsh-image-viewer-button","aria-pressed":!l,title:a.fit,onClick:()=>{o(!1)},children:a.fit}),t.jsx("button",{type:"button",className:"dsh-image-viewer-button","aria-pressed":l,title:a.actual,onClick:()=>{o(!0)},children:a.actual})]})]}),u||n===null?t.jsx("div",{className:"dsh-image-viewer-message is-error",role:"alert",children:a.failed}):t.jsx("div",{className:"dsh-image-viewer-stage",children:t.jsx("img",{className:"dsh-image-viewer-image",src:n,alt:e,draggable:!1,onLoad:(m)=>{b(!1),c({width:m.currentTarget.naturalWidth,height:m.currentTarget.naturalHeight})},onError:()=>{b(!0)}})})]})}var y="@adarkmaker/dsh-plugin-ide-image-preview/image",P=["png","jpg","jpeg","gif","webp","bmp","ico","svg","avif"],N=["png","jpg","jpeg","gif","webp","bmp","ico","avif"],X={png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",gif:"image/gif",webp:"image/webp",bmp:"image/bmp",ico:"image/x-icon",svg:"image/svg+xml",avif:"image/avif"};function q(e){let r=e.lastIndexOf(".");return r<0?"":e.slice(r+1).toLowerCase()}function R(e){return e.slice(e.lastIndexOf("/")+1)}function _(e){try{let r=new URL(e).pathname;return decodeURIComponent(r.slice(r.lastIndexOf("/")+1))}catch{let r=e.split(/[?#]/u)[0]?.split("/").pop()??"";try{return decodeURIComponent(r)}catch{return r}}}function h(e){return X[q(e)]??"application/octet-stream"}var I="ideImagePreview",C={renderer:"图片预览",fit:"适合窗口",actual:"原始尺寸",loading:"正在加载图片…",failed:"无法显示这张图片",retry:"重试",controls:"图片缩放"},L={renderer:"Image Preview",fit:"Fit",actual:"Actual size",loading:"Loading image…",failed:"This image could not be displayed.",retry:"Retry",controls:"Image zoom"};function x(e){return{fit:e("fit"),actual:e("actual"),loading:e("loading"),failed:e("failed"),retry:e("retry"),controls:e("controls")}}var M=require("react/jsx-runtime");function V({resourceAddress:e,content:r,t:i}){if(r.kind!=="bytes"||r.data===void 0)return null;let a=_(e);return M.jsx(v,{name:a,bytes:r.data,mime:h(a),labels:x(i)})}var f=require("react");var s=require("react/jsx-runtime");function J(e){let r=atob(e),i=new Uint8Array(r.length);for(let a=0;a<r.length;a+=1)i[a]=r.charCodeAt(a);return i}function T({context:e,t:r}){let[i,a]=f.useState(0),[n,d]=f.useState({kind:"loading"}),g=x(r),c=R(e.path);if(f.useEffect(()=>{let l=new AbortController;return d({kind:"loading"}),e.loadAsset(l.signal).then((o)=>{if(l.signal.aborted)return;if(!o.ok){d({kind:"error",message:o.error.message});return}try{d({kind:"ready",bytes:J(o.value.base64),mime:o.value.mime})}catch(u){d({kind:"error",message:u instanceof Error?u.message:String(u)})}}).catch((o)=>{if(!l.signal.aborted)d({kind:"error",message:o instanceof Error?o.message:String(o)})}),()=>l.abort()},[i,e.path,e.sessionId]),n.kind==="ready")return s.jsx(v,{name:c,bytes:n.bytes,mime:n.mime===""?h(c):n.mime,labels:g});return s.jsxs("div",{className:"dsh-image-viewer",children:[s.jsx("style",{children:w}),s.jsx("div",{className:`dsh-image-viewer-message${n.kind==="error"?" is-error":""}`,role:n.kind==="error"?"alert":"status",children:n.kind==="loading"?g.loading:s.jsxs(s.Fragment,{children:[s.jsxs("span",{children:[g.failed,n.message===""?"":`: ${n.message}`]}),s.jsx("button",{type:"button",className:"dsh-image-viewer-retry",onClick:()=>{a((l)=>l+1)},children:g.retry})]})})]})}var B=require("react/jsx-runtime"),Q=["slots","locale","documentPreviews"];function Z(e){let r=e.locale.bind(I);e.effect(()=>e.locale.register(I,{zh:C,en:L}),"ide-image-preview: dictionaries"),e.effect(()=>e.documentPreviews.register({id:y,extensions:P,binaryExtensions:N,priority:"extension",title:()=>r("renderer"),loading:"bytes-complete",wrap:!1}),"ide-image-preview: document renderer"),e.effect(()=>e.slots.inject("sidebar.right.tab.document",()=>e.slots.register({name:"sidebar.right.tab.document",key:y,locale:I},V)),"ide-image-preview: document body"),e.effect(()=>A({id:y,extensions:P,render:(i)=>B.jsx(T,{context:i,t:r},i.path)}),"ide-image-preview: IDE preview")}

return module.exports;
}});
