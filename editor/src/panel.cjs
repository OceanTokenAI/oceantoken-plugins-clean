const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function panelHtml(t, models, nonce) {
  const words = JSON.stringify({
    ...t,
    back: { codex: t.back(t.plan.codex), "claude-code": t.back(t.plan["claude-code"]) },
  }).replace(/</g, "\\u003c");
  const options = models.map((m) => `<option value="${esc(m)}">${esc(m || t.auto)}</option>`).join("");
  const agent = (id, extra) => `
<section class="agent" data-agent="${id}">
  <div class="top"><h2>${esc(t.name[id])}</h2><span class="now"></span></div>
  ${extra}
  <button class="go"></button>
</section>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'">
<style nonce="${nonce}">
body{padding:12px 14px;font:var(--vscode-font-size)/1.5 var(--vscode-font-family);color:var(--vscode-foreground)}
h2{font-size:1.08em;font-weight:600;margin:0}
.bal{display:flex;align-items:baseline;gap:8px;padding-bottom:12px}
.bal b{font-size:1.7em;font-weight:600;font-variant-numeric:tabular-nums}
.bal .r{margin-left:auto}
.dim{color:var(--vscode-descriptionForeground)}
.agent{border-top:1px solid var(--vscode-widget-border,var(--vscode-panel-border));padding:14px 0}
.top{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:8px;flex-wrap:wrap}
.now{color:var(--vscode-descriptionForeground)}
.on .now{color:var(--vscode-charts-green,var(--vscode-foreground));font-weight:600}
button{font:inherit;cursor:pointer;border:1px solid transparent;border-radius:4px}
.go{width:100%;padding:7px 10px;color:var(--vscode-button-foreground);background:var(--vscode-button-background)}
.go:hover{background:var(--vscode-button-hoverBackground)}
.on .go{color:var(--vscode-button-secondaryForeground);background:var(--vscode-button-secondaryBackground)}
.on .go:hover{background:var(--vscode-button-secondaryHoverBackground)}
button:disabled{opacity:.55;cursor:default}
button:focus-visible,select:focus-visible{outline:1px solid var(--vscode-focusBorder);outline-offset:2px}
.link{padding:0;background:none;color:var(--vscode-textLink-foreground)}
label{display:block;margin-bottom:10px}
select{display:block;width:100%;margin-top:4px;padding:5px;font:inherit;color:var(--vscode-dropdown-foreground);background:var(--vscode-dropdown-background);border:1px solid var(--vscode-dropdown-border);border-radius:4px}
.on label{display:none}
p{margin:0 0 10px}
.box{margin-bottom:12px;padding:10px;border-radius:4px;background:var(--vscode-textBlockQuote-background)}
.err{border:1px solid var(--vscode-inputValidation-errorBorder);background:var(--vscode-inputValidation-errorBackground)}
[hidden]{display:none!important}
</style></head><body>
<div class="bal"><span class="dim">${esc(t.balance)}</span><b id="bal">–</b><button class="link r" data-link="topUp">${esc(t.topUp)}</button></div>
<div class="box" id="reload" hidden><p>${esc(t.reloadBar)}</p><button class="link" id="doReload">${esc(t.reload)}</button></div>
<div class="box err" id="err" role="alert" hidden></div>
${agent("codex", `<label class="dim">${esc(t.model)}<select id="model">${options}</select></label>`)}
${agent("claude-code", `<p class="dim">${esc(t.tiers)}</p>`)}
<section class="agent dim"><p>${esc(t.billed)}<span id="nokey"> ${esc(t.noKey)}</span></p>
<button class="link" data-link="keys">${esc(t.keys)}</button> &nbsp; <button class="link" id="refresh">${esc(t.refresh)}</button></section>
<script nonce="${nonce}">
const api=acquireVsCodeApi(),t=${words},$=(s)=>document.querySelector(s);let agents=[];
document.querySelectorAll('.agent[data-agent]').forEach((el)=>{const id=el.dataset.agent;
  el.querySelector('.go').disabled=true;
  el.querySelector('.go').onclick=()=>{const a=agents.find((x)=>x.agent===id);if(a)api.postMessage({type:'switch',agent:id,on:!a.oceantoken,model:id==='codex'?$('#model').value:''})}});
document.querySelectorAll('[data-link]').forEach((b)=>b.onclick=()=>api.postMessage({type:'link',to:b.dataset.link}));
$('#refresh').onclick=()=>api.postMessage({type:'refresh'});$('#doReload').onclick=()=>api.postMessage({type:'reload'});
addEventListener('message',({data:s})=>{agents=s.agents;
  $('#bal').textContent=s.balance===null?'–':'$'+s.balance.toFixed(2);
  $('#nokey').hidden=s.hasKey;$('#reload').hidden=!s.reload;$('#err').hidden=!s.error;$('#err').textContent=s.error||'';
  for(const a of agents){const el=$('[data-agent="'+a.agent+'"]');if(!el)continue;el.classList.toggle('on',a.oceantoken);
    el.querySelector('.now').textContent=t.onNow+' '+(a.oceantoken?'OceanToken':a.other?t.other:t.plan[a.agent]);
    const b=el.querySelector('.go');b.disabled=!!s.busy;b.textContent=s.busy===a.agent?t.working:a.oceantoken?t.back[a.agent]:t.toOT}});
api.postMessage({type:'ready'});
</script></body></html>`;
}
module.exports = { panelHtml };
