/* ===================== Depuis le début ===================== */
function firstDate(f){
  const d=[]; const add=v=>{ if(v&&/^\d{4}-\d\d-\d\d/.test(v)) d.push(v.slice(0,10)); };
  if(f.id==='nsinv'){ S.inv.pays.forEach(p=>add(p.date)); S.inv.loans.forEach(L=>add(L.debut)); S.inv.convs.forEach(c=>add(c.date)); S.inv.transfers.forEach(t=>add(t.date)); }
  else if(f.id==='nncap'){ S.cap.ops.forEach(o=>add(o.date)); S.cap.contrats.forEach(C=>add(C.debut)); S.data.nncap.transactions.forEach(x=>add(x.date)); }
  else if(f.bilan) [...f.bilan.inc,...f.bilan.exp].forEach(src=>S.data[f.id][src.c].forEach(x=>add(x[src.date||'date'])));
  d.sort(); return d[0]||'';
}
function sinceHead(first){
  const t=todayISO();
  return first?`Depuis le début <span style="text-transform:none;letter-spacing:0;font-weight:500">· ${fdate(first)}${first<t?' ('+ancTxt(daysBetween(first,t))+')':''}</span>`:'Depuis le début';
}
function partsHTML(parts){
  const blk=(s,titre,cls)=>{ const p=parts.filter(x=>x.s===s); const tot=p.reduce((a,x)=>a+x.v,0);
    return `<div style="font-weight:700;margin:4px 0 2px">${titre}</div>${p.map(x=>`<div class="row"><span>${esc(x.l)}</span><b>${money(x.v)}</b></div>`).join('')}
      <div class="row"><span><b>Total</b></span><b class="${cls}">${money(tot)}</b></div>`; };
  return `<div class="card" style="font-size:14px">${blk(1,'⬇️ Ce qui est rentré','pos')}<div style="height:10px"></div>${blk(-1,'⬆️ Ce qui est sorti','neg')}</div>`;
}
function sinceHTML(f){
  const fl=flux(f,''), first=firstDate(f), solde=fl.inc-fl.exp;
  const K=[{l:'Total rentré',v:fl.inc,f:'money'},{l:'Total sorti',v:fl.exp,f:'money'},{l:'Solde (rentré − sorti)',v:solde,f:'money',red:solde<0?1:0}];
  let extra='', note='';
  if(f.id==='nsinv'){
    const s=invStats(''), enc=encoursAt(todayISO());
    extra=kpiHTML([{l:'Prêts accordés',v:S.inv.loans.length},{l:'Clients servis',v:new Set(S.inv.loans.map(L=>L.clientId)).size},
      {l:'Capital prêté au total',v:s.newAmt,f:'money'},{l:'Capital déjà récupéré',v:s.cap,f:'money'},
      {l:'Intérêts encaissés',v:s.it,f:'money'},{l:'Frais et pénalités encaissés',v:s.frais+s.penal,f:'money'},
      {l:'Gain réalisé (intérêts + frais + pénalités)',v:s.it+s.frais+s.penal,f:'money'},{l:'Capital encore dehors (prêté, pas encore rendu)',v:enc.encours,f:'money'}]);
    note='Un solde négatif ne veut pas dire une perte : c’est surtout l’argent encore prêté aux clients, qui reviendra avec les remboursements.';
  } else if(f.id==='nncap'){
    const s=capStats('');
    extra=kpiHTML([{l:'Contrats signés',v:S.cap.contrats.length},{l:'Versements des agents',v:s.verse,f:'money'},
      {l:'Primes payées',v:s.primeM+s.primeF,f:'money'},{l:'Bénéfice net cumulé',v:s.benef,f:'money'}]);
    note='Le capital confié aux agents compte comme une sortie, et revient en entrée quand il est restitué.';
  }
  return `<h2 class="sec">${sinceHead(first)}</h2>${kpiHTML(K)}${extra}
  <details class="card" style="margin-top:2px"><summary style="font-weight:700">Détail des entrées et des sorties</summary><div style="margin-top:8px">${partsHTML(fl.parts)}</div>
  ${note?`<p style="font-size:12px;color:var(--muted);margin:8px 2px 0">${note}</p>`:''}</details>`;
}
function sinceGroupHTML(){
  const subs=FILIALES.filter(x=>x.id!=='groupe').map(x=>({x,fl:flux(x,''),first:firstDate(x)}));
  const firsts=subs.map(s=>s.first).filter(Boolean).sort(), inc=subs.reduce((a,s)=>a+s.fl.inc,0), exp=subs.reduce((a,s)=>a+s.fl.exp,0);
  return `<h2 class="sec">${sinceHead(firsts[0]||'')}</h2>
  ${kpiHTML([{l:'Total rentré (groupe)',v:inc,f:'money'},{l:'Total sorti (groupe)',v:exp,f:'money'}])}
  <div class="card" style="font-size:14px">${subs.map(s=>`<button class="row" style="width:100%;background:none;border:0;padding:8px 0;text-align:left;font:inherit;color:inherit" data-go="${s.x.id}">
    <span><b>${esc(s.x.name)}</b><br><span style="font-size:12px;color:var(--muted)">${s.first?'depuis le '+fdate(s.first):'aucune opération'}</span></span>
    <span style="text-align:right"><span class="pos">+ ${money(s.fl.inc)}</span><br><span class="neg">− ${money(s.fl.exp)}</span></span></button>`).join('')}</div>`;
}
