// Keep site form resets out and inherit the original Niwa card palette.
export const leadStyle=`
:host{display:block;flex:none;width:100%;font:500 13px/1.48 var(--niwa-font-family,system-ui);color:var(--niwa-product-text,#202138);overflow-wrap:anywhere}
*{box-sizing:border-box;min-width:0}
[hidden],[role=alert]:empty,:host([data-hold]) [formnovalidate]{display:none!important}
section{margin:8px 12px;padding:13px;background:var(--niwa-product-panel-bg,#fff);border:1px solid color-mix(in srgb,currentColor 12%,transparent);border-radius:16px}
.row{display:flex;gap:8px;align-items:center;justify-content:space-between}
button,input,textarea,select{font:inherit;line-height:1.4;appearance:none;margin:0;border:1px solid color-mix(in srgb,currentColor 22%,transparent);border-radius:10px;padding:8px 10px;background:var(--niwa-product-control-bg,#fff);color:inherit}
button,a{display:inline-flex;align-items:center;justify-content:center;font-weight:700;cursor:pointer}
button:disabled{opacity:.6;cursor:default}
.row button{position:relative;width:30px;height:30px;padding:0;font-size:0;border-radius:50%}
.row button::before,.row button::after{content:"";position:absolute;width:13px;height:1.5px;border-radius:1px;background:currentColor;transform:rotate(45deg)}
.row button::after{transform:rotate(-45deg)}
.primary,a{background:#5542bf;color:#fff;min-height:36px;border:0}
.primary:hover,a:hover{background:#4835ad}
form,fieldset,.booking{display:grid;gap:10px}
form{margin-top:10px}
fieldset,legend{border:0;padding:0;margin:0}
legend{font-weight:700;margin-bottom:8px}
input,textarea,select{width:100%}
textarea{min-height:72px;resize:vertical}
select{padding-right:28px;background-image:linear-gradient(45deg, transparent 50%,currentColor 50%),linear-gradient(135deg,currentColor 50%,transparent 50%);background-position:right 15px center,right 10px center;background-size:5px 5px;background-repeat:no-repeat}
:host(:dir(rtl)) *{unicode-bidi:plaintext}
select:dir(rtl){padding-right:10px;padding-left:28px;background-position:left 10px center,left 15px center}
label{display:flex;align-items:flex-start;gap:9px;cursor:pointer}
input:is([type=checkbox],[type=radio]){width:17px;height:17px;flex:none;padding:0;border-radius:4px;margin-top:1px;display:grid;place-items:center}
input[type=radio]{border-radius:50%}
input:checked{background:#5542bf;border-color:#5542bf}
input:checked::before{content:"";width:10px;height:6px;border:solid white;border-width:0 0 2px 2px;transform:translateY(-1px) rotate(-45deg)}
:focus-visible{outline:2px solid var(--niwa-product-selected-border,#7563da);outline-offset:2px}
[aria-invalid=true]{border-color:currentColor}
[role=alert]{font-weight:650}
.bubble,.you{margin-top:8px}
.you{text-align:end;color:var(--niwa-product-muted,currentColor)}
img,video{display:block;max-width:100%;height:auto;margin-top:10px}
.booking a{padding:9px;border-radius:10px}
`
