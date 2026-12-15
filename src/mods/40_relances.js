/* ===================== Pénalités de retard, plafonds de prêt, rappels WhatsApp ===================== */
// Pénalité : pour chaque échéance, (montant encore impayé) × (taux par jour) × (jours de retard après le délai de grâce),
// plafonnée à un pourcentage de l'échéance. Les paiements sont imputés aux échéances les plus anciennes d'abord.
function penInfo(L,asOf){
  const P=S.cfg.penal, t=asOf||todayISO(), st=loanState(L);
  const paye=sum(S.inv.pays.filter(p=>p.loanId===L.id&&p.type==='Pénalité'),'montant'), remise=+L.penRemise||0;
  if(!P.actif) return {total:0,paye,remise,du:0,st};
  const rate=(+P.taux||0)/100, grace=+P.grace||0;
  const rows=st.R.rows.map(r=>({due:r.due,ech:r.ech,out:r.ech,ev:[]}));
  let ri=0;
  st.pays.forEach(p=>{ let m=+p.montant||0; while(m>0.5&&ri<rows.length){ const r=rows[ri], a=Math.min(m,r.out); r.ev.push([p.date,a]); r.out-=a; m-=a; if(r.out<=0.5) ri++; } });
  let total=0;
  rows.forEach(r=>{ let out=r.ech, t0=addD(r.due,grace), pen=0;
    r.ev.forEach(([d,a])=>{ if(d>t0){ pen+=out*rate*daysBetween(t0,d); t0=d; } out-=a; });
    if(out>0.5&&t>t0) pen+=out*rate*daysBetween(t0,t);
    total+=Math.min(pen,r.ech*(+P.plafond||0)/100); });
  total=Math.round(total);
  return {total,paye,remise,du:Math.max(0,total-paye-remise),st};
}
function penHTML(L){
  const x=penInfo(L); if(!x.total&&!x.paye) return '';
  const P=S.cfg.penal;
  return `<div class="card" style="margin-top:10px;font-size:14px">
    <div class="row"><span>Pénalités de retard calculées<br><small>${num(P.taux,2)} % par jour après ${P.grace} j de grâce, max ${P.plafond} %</small></span><b>${money(x.total)}</b></div>
    ${x.paye?`<div class="row"><span>Déjà payées</span><b class="pos">${money(x.paye)}</b></div>`:''}
    ${x.remise?`<div class="row"><span>Remises accordées${L.penMotif?'<br><small>'+esc(L.penMotif)+'</small>':''}</span><b>${money(x.remise)}</b></div>`:''}
    <div class="row"><span><b style="color:var(--text)">Pénalités à payer</b></span><b class="${x.du?'neg':''}">${money(x.du)}</b></div>
    ${x.du?`<div class="btn2"><button class="btn" data-act="penPay" data-arg="${L.id}">Encaisser</button><button class="btn ghost" data-act="penRemit" data-arg="${L.id}">Accorder une remise</button></div>`:''}</div>`;
}
// Plafond conseillé selon l'historique du client
function plafondInfo(cid){
  const P=S.cfg.plafond, c=S.data.nsinv.clients.find(z=>z.id===cid); if(!P.actif||!c) return null;
  const x=clientStats(c), loans=S.inv.loans.filter(L=>L.clientId===cid).map(L=>({L,st:loanState(L)}));
  const r5=v=>Math.round(v/5000)*5000;
  if(x.lateNow) return {max:0,why:'Prêt en retard ou en litige en cours : ne pas prêter avant régularisation',cls:'red'};
  const onTime=loans.filter(z=>z.st.statut==='Soldé'&&!(z.st.stDate&&z.st.stDate>loanEch(z.L)));
  const big=Math.max(0,...onTime.map(z=>+z.L.montant||0));
  let base=Math.max(+P.nouveau||0,big), mult=1, why;
  if(!loans.length){ base=+P.nouveau||0; why='Nouveau client : plafond de départ'; }
  else if(x.tags.includes('À risque')){ base=Math.min(base,+P.nouveau||0); mult=+P.risque||0.5; why=`Client à risque (${x.payesEnRetard} prêt(s) remboursé(s) en retard)`; }
  else if(x.tags.includes('Fidèle')){ mult=+P.fidele||1; why=`Client fidèle : ${onTime.length} prêt(s) remboursé(s) à temps, le plus gros de ${money(big)}`; }
  else if(onTime.length){ mult=+P.bon||1; why=`${onTime.length} prêt(s) remboursé(s) à temps, le plus gros de ${money(big)}`; }
  else why='Pas encore de prêt remboursé : plafond de départ';
  const max=Math.min(+P.max||Infinity,r5(base*mult));
  return {max,why,cls:x.tags.includes('Fidèle')?'ok':x.tags.includes('À risque')?'warn':''};
}
function plafondHTML(cid){ const p=plafondInfo(cid); if(!p) return '';
  return `<div class="preview" style="margin-bottom:12px">Plafond conseillé : <b style="color:${p.cls==='red'?'var(--red)':p.cls==='warn'?'var(--warn)':'var(--accent)'}">${money(p.max)}</b><br><small>${esc(p.why)}</small></div>`; }

// WhatsApp
function waNum(t){ let d=String(t||'').replace(/\D/g,''); if(!d) return ''; if(d.startsWith('00')) d=d.slice(2);
  if(d.startsWith('242')) return d; if(d.length===9&&d[0]==='0') return '242'+d; return d; }
const fillTpl=(t,v)=>t.replace(/\{(\w+)\}/g,(m,k)=>v[k]??m);
const WA_ICON='<svg width="20" height="20" viewBox="0 0 32 32"><path fill="#fff" d="M16 3C9 3 3.3 8.6 3.3 15.6c0 2.3.6 4.5 1.8 6.4L3 29l7.2-1.9c1.8 1 3.8 1.5 5.8 1.5 7 0 12.7-5.6 12.7-12.6S23 3 16 3zm7.1 16.2c-.3.9-1.9 1.8-2.6 1.9-.7.1-1.4.4-4.6-.9-3.8-1.6-6.3-5.5-6.5-5.7-.1-.2-1.5-2-1.5-3.8s1-2.7 1.3-3.1c.4-.4.8-.5 1-.5h.7c.3 0 .6 0 .9.6l1.2 2.8c.1.2.1.4 0 .7-.1.3-.2.5-.4.7l-.6.7c-.2.2-.4.4-.2.8.2.4 1 1.7 2.1 2.7 1.5 1.3 2.7 1.7 3.1 1.9.4.2.6.1.8-.1.2-.3.9-1.1 1.2-1.5.3-.4.5-.3.9-.2.4.1 2.3 1.1 2.6 1.2.4.2.7.3.8.4.1.2.1 1-.2 1.9z"/></svg>';
// Fenêtre d'envoi : le message peut être retouché avant l'envoi
function waSheet(tel,msg,onSent,titre){
  const n=waNum(tel);
  const bg=sheet(`<h3>${esc(titre||'Rappel WhatsApp')}</h3>
    ${n?`<div class="preview">Envoyé au <b>+${esc(n)}</b>. Vous pouvez modifier le message avant l’envoi.</div>`:`<div class="warnbox">Aucun numéro de téléphone enregistré : ajoutez-le dans la fiche, ou choisissez le contact dans WhatsApp.</div>`}
    <div class="field"><textarea id="wa_t" style="min-height:190px">${esc(msg)}</textarea></div>
    <a class="btn wa" id="wa_go" target="_blank" rel="noopener">${WA_ICON} Ouvrir WhatsApp</a>
    <button class="btn ghost" data-act="close">Annuler</button>`);
  const a=bg.querySelector('#wa_go'), upd=()=>{ a.href=(n?'https://wa.me/'+n:'https://wa.me/')+'?text='+encodeURIComponent(bg.querySelector('#wa_t').value); };
  bg.querySelector('#wa_t').addEventListener('input',upd); upd();
  a.addEventListener('click',()=>{ setTimeout(()=>{ closeSheet(); if(onSent) onSent(); },300); });
}
function loanWaMsg(L){
  const st=loanState(L), c=clientOf(L), pen=penInfo(L), T=S.cfg.wa;
  const v={nom:c.nom,numero:L.numero};
  if(st.retard>=1){ const late=st.R.rows.find(r=>r.st==='En retard'); return fillTpl(T.retard,{...v,montant:money(st.retard),date:fdate(late?.due),jours:st.jours,penalite:money(pen.du)}); }
  const nx=st.next; if(!nx) return '';
  return fillTpl(nx.due===todayISO()?T.jour:T.avant,{...v,montant:money(nx.ech-nx.paid),date:fdate(nx.due)});
}
function loanWa(id){ const L=loanById(id), c=clientOf(L);
  waSheet(c.tel,loanWaMsg(L),()=>{ L.rappel=todayISO(); L.rappels=(L.rappels||0)+1; save(); render(); toast('Rappel noté'); },'Rappel WhatsApp — '+c.nom); }
// Prêts à relancer : en retard, ou échéance dans les prochains jours
function rappelsInv(site='Tous'){
  const t=todayISO(), lim=addD(t,+S.cfg.rappelJours||3);
  return S.inv.loans.filter(L=>site==='Tous'||siteOf(L)===site).map(L=>({L,st:loanState(L)}))
    .filter(x=>x.st.statut!=='Soldé'&&(x.st.retard>=1||(x.st.next&&x.st.next.due<=lim)))
    .sort((a,b)=>(b.st.jours-a.st.jours)||(a.st.next?.due||'').localeCompare(b.st.next?.due||''));
}
function rappelItem(L,st,sub,act,arg){
  const c=clientOf(L), done=L.rappel===todayISO();
  return `<div class="card item" style="cursor:default"><div class="tx"><div class="t">${esc(c.nom)}</div><div class="s" style="white-space:normal">${sub}</div>
    ${L.rappel?`<span class="badge ${done?'ok':''}">Rappel ${done?'envoyé aujourd’hui':'du '+fdate(L.rappel)}</span>`:''}</div>
    <button class="btn wa" style="width:auto;margin:0;padding:10px 12px" data-act="${act}" data-arg="${arg}" aria-label="Envoyer un rappel WhatsApp">${WA_ICON}</button></div>`;
}
function rappelsInvHTML(){
  const R=rappelsInv(); if(!R.length) return '';
  return `<h2 class="sec">Rappels WhatsApp à envoyer (${R.length})</h2><div class="list">${R.slice(0,10).map(({L,st})=>rappelItem(L,st,
    st.retard>=1?`<b style="color:var(--red)">${money(st.retard)} en retard (${st.jours} j)</b>${penInfo(L).du?' · pénalités '+money(penInfo(L).du):''} · ${esc(L.numero)}`
      :`${money(st.next.ech-st.next.paid)} à payer le ${fdate(st.next.due)} · ${esc(L.numero)}`,'waLoan',L.id)).join('')}</div>`;
}
// Réglages partagés
function cfgSheet(titre,fields,obj,intro){
  const bg=sheet(`<h3>${esc(titre)}</h3>${intro?`<div class="preview">${intro}</div>`:''}${fields.map(f=>f.t==='check'
      ?`<label style="display:flex;gap:10px;align-items:center;margin:4px 2px 14px;font-weight:600"><input type="checkbox" id="c_${f.k}" ${obj[f.k]?'checked':''} style="width:24px;height:24px;appearance:auto;-webkit-appearance:checkbox;accent-color:var(--accent)"> ${esc(f.l)}</label>`
      :f.t==='textarea'?`<div class="field"><label for="c_${f.k}">${esc(f.l)}</label><textarea id="c_${f.k}" style="min-height:120px">${esc(obj[f.k])}</textarea></div>`
      :`<div class="field"><label for="c_${f.k}">${esc(f.l)}</label><input id="c_${f.k}" type="number" inputmode="decimal" step="any" value="${esc(obj[f.k])}"></div>`).join('')}
    <button class="btn" id="ok">Enregistrer</button><button class="btn ghost" data-act="close">Annuler</button>`);
  bg.querySelector('#ok').onclick=()=>{ fields.forEach(f=>{ const el=bg.querySelector('#c_'+f.k); obj[f.k]=f.t==='check'?el.checked:f.t==='textarea'?el.value:(el.value===''?0:+el.value); });
    save(); closeSheet(); render(); toast('Réglage enregistré pour tout le groupe'); };
}
function gestionSettingsHTML(){
  const P=S.cfg.penal, Q=S.cfg.plafond;
  return `<div class="card">${[['Pénalités de retard',P.actif?`${num(P.taux,2)} %/jour après ${P.grace} j, max ${P.plafond} %`:'Désactivées','cfgPenal'],
    ['Plafonds de prêt',Q.actif?`Départ ${money(Q.nouveau)}, max ${money(Q.max)}`:'Désactivés','cfgPlaf'],['Messages WhatsApp','Textes des rappels','cfgWa'],['Objectifs mensuels','Par filiale','cfgObj']]
    .map(([l,v,a])=>`<button class="row" style="width:100%;background:none;border:0;padding:12px 0;font:inherit;color:inherit;text-align:left" data-act="${a}"><span>${l}</span><b>${esc(v)} ›</b></button>`).join('')}</div>
    <p style="font-size:12px;color:var(--muted);margin:6px 4px">Ces réglages sont partagés entre tous les téléphones connectés.</p>`;
}
Object.assign(ACTM,{
  waLoan:id=>loanWa(id),
  penPay:id=>{ closeAll(); payForm(id,null,{type:'Pénalité',montant:penInfo(loanById(id)).du}); },
  penRemit:id=>{ const L=loanById(id), x=penInfo(L);
    const bg=sheet(`<h3>Remise de pénalités</h3><div class="preview">Pénalités à payer : <b>${money(x.du)}</b></div>
      <div class="field"><label for="r_m">Montant remis (${esc(S.settings.currency)})</label><input id="r_m" type="number" inputmode="decimal" value="${x.du}"></div>
      <div class="field"><label for="r_w">Motif (obligatoire)</label><input id="r_w" type="text" placeholder="Ex. : client fidèle, retard justifié…"></div>
      <button class="btn" id="ok">Accorder la remise</button><button class="btn ghost" data-act="close">Annuler</button>`);
    bg.querySelector('#ok').onclick=()=>{ const m=+bg.querySelector('#r_m').value, w=bg.querySelector('#r_w').value.trim();
      if(!(m>0)||m>x.du+1){ toast('Montant invalide'); return; } if(!w){ toast('Indiquez le motif'); return; }
      L.penRemise=(+L.penRemise||0)+m; L.penMotif=[L.penMotif,fdate(todayISO())+' : '+w+' ('+money(m)+')'].filter(Boolean).join(' · ');
      save(); closeAll(); render(); toast('Remise accordée'); loanFiche(id); }; },
  cfgPenal:()=>cfgSheet('Pénalités de retard',[{k:'actif',l:'Calculer les pénalités automatiquement',t:'check'},{k:'grace',l:'Délai de grâce (jours sans pénalité après l’échéance)'},
    {k:'taux',l:'Pénalité par jour de retard (% du montant impayé)'},{k:'plafond',l:'Plafond (% maximum du montant de l’échéance)'}],S.cfg.penal,
    'La pénalité court sur le montant <b>impayé</b> seulement, à partir de la fin du délai de grâce, et ne peut pas dépasser le plafond. Ces conditions doivent figurer dans le contrat signé par le client.'),
  cfgPlaf:()=>cfgSheet('Plafonds de prêt',[{k:'actif',l:'Conseiller un plafond pour chaque client',t:'check'},{k:'nouveau',l:'Plafond d’un nouveau client'},{k:'max',l:'Plafond maximum absolu'},
    {k:'fidele',l:'Client fidèle : × le plus gros prêt remboursé à temps'},{k:'bon',l:'Client sans incident : ×'},{k:'risque',l:'Client à risque : × le plafond de départ'}],S.cfg.plafond,
    'Le plafond est conseillé à la saisie du prêt. Le dépasser reste possible, mais demande une confirmation et est noté dans le journal. Un client avec un prêt en retard ou en litige a un plafond de 0.'),
  cfgWa:()=>cfgSheet('Messages WhatsApp',[{k:'avant',l:'Avant l’échéance',t:'textarea'},{k:'jour',l:'Le jour de l’échéance',t:'textarea'},{k:'retard',l:'Prêt en retard',t:'textarea'},
    {k:'cap',l:'N&N Capital : versements en retard',t:'textarea'},{k:'moto',l:'N&N Transport : versements en retard',t:'textarea'},{k:'loyer',l:'N&N Immobilier : loyer',t:'textarea'},{k:'part',l:'N&N Participations : faire le point',t:'textarea'}],S.cfg.wa,
    'Mots remplacés automatiquement : {nom} {montant} {numero} {date} {jours} {penalite} {mois} {bien} {etat}.'),
});
// N&N Capital : agents en retard de versement
function rappelsCapHTML(){
  const R=S.cap.contrats.map(C=>({C,st:capState(C)})).filter(x=>!x.C.cloture&&!x.C.rupture&&x.st.retard>=1&&x.st.joursRetard>=1);
  if(!R.length) return '';
  return `<h2 class="sec">Rappels WhatsApp à envoyer (${R.length})</h2><div class="list">${R.slice(0,10).map(({C,st})=>{ const a=agentOf(C), done=C.rappel===todayISO();
    return `<div class="card item" style="cursor:default"><div class="tx"><div class="t">${esc(a.nom)}</div><div class="s" style="white-space:normal"><b style="color:var(--red)">${money(st.retard)} en retard (${st.joursRetard} j)</b> · ${esc(C.numero)}</div>
      ${C.rappel?`<span class="badge ${done?'ok':''}">Rappel ${done?'envoyé aujourd’hui':'du '+fdate(C.rappel)}</span>`:''}</div>
      <button class="btn wa" style="width:auto;margin:0;padding:10px 12px" data-act="waCap" data-arg="${C.id}" aria-label="Rappel WhatsApp">${WA_ICON}</button></div>`; }).join('')}</div>`;
}
Object.assign(ACTM,{
  waCap:id=>{ const C=capById(id), st=capState(C), a=agentOf(C);
    waSheet(a.tel,fillTpl(S.cfg.wa.cap,{nom:a.nom,numero:C.numero,montant:money(st.retard),jours:st.joursRetard}),()=>{ C.rappel=todayISO(); save(); render(); toast('Rappel noté'); },'Rappel WhatsApp — '+a.nom); },
});
