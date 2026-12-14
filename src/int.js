/* ===================== Intérêts ===================== */
function loanInt(L){
  const st=loanState(L), al=allocPays(L), recu=al.reduce((s,a)=>s+a.it,0), total=st.R.interets;
  return {L,st,al,total,recu,reste:st.statut==='Soldé'?0:Math.max(0,total-recu)};
}
// Intérêt restant sur les échéances dues jusqu’à la date D (incluse)
const intDueBy=(x,D)=>x.st.statut==='Soldé'?0:x.st.R.rows.filter(r=>r.due<=D).reduce((s,r)=>s+(r.ech?r.it*(1-Math.min(r.paid,r.ech)/r.ech):0),0);
function intStats(site='Tous'){
  const rows=S.inv.loans.filter(L=>site==='Tous'||siteOf(L)===site).map(loanInt);
  const recuP=p=>rows.reduce((s,x)=>s+x.al.filter(a=>(a.p.date||'').startsWith(p)).reduce((y,a)=>y+a.it,0),0);
  const act=rows.filter(x=>x.st.statut!=='Soldé'), late=act.filter(x=>['En retard','En litige'].includes(x.st.statut));
  return {rows,act,recuP,recuTout:rows.reduce((s,x)=>s+x.recu,0),aVenir:act.reduce((s,x)=>s+x.reste,0),retard:late.reduce((s,x)=>s+x.reste,0)};
}
function viewInterets(){
  const t=todayISO(), ym=curYM(), y=ym.slice(0,4), I=intStats(cur.site);
  const finMois=act=>act.reduce((s,x)=>s+intDueBy(x,endOfMonth(ym)),0);
  const F3=['En cours','Soldés','Tous'];
  const list=I.rows.filter(x=>cur.if==='Tous'||(cur.if==='Soldés'?x.st.statut==='Soldé':x.st.statut!=='Soldé'))
    .sort((a,b)=>cur.if==='Soldés'?(b.st.stDate||'').localeCompare(a.st.stDate||''):loanEch(a.L).localeCompare(loanEch(b.L)));
  const ms=invStats(ym,cur.site);
  return `${siteChips()}
  <h2 class="sec">Intérêts déjà encaissés</h2>
  ${kpiHTML([{l:'Ce mois-ci ('+fmtYM(ym)+')',v:I.recuP(ym),f:'money'},{l:'Cette année ('+y+')',v:I.recuP(y),f:'money'}])}
  <div class="card kpi" style="margin-top:10px"><div class="l">Depuis le début</div><div class="v" style="color:var(--ok)">${money(I.recuTout)}</div></div>
  <h2 class="sec">Intérêts à recevoir (prêts en cours)</h2>
  ${kpiHTML([{l:'Total à recevoir',v:I.aVenir,f:'money'},{l:'D’ici la fin du mois',v:finMois(I.act),f:'money'},{l:'dont prêts en retard ou en litige',v:I.retard,f:'money',red:1},{l:'Prêts en cours',v:I.act.length}])}
  <div class="card" style="margin-top:10px">
    <div class="row"><span>Intérêts attendus au total (encaissés + à recevoir)</span><b>${money(I.recuTout+I.aVenir)}</b></div>
    <div class="row"><span>Autres gains ce mois : frais de dossier</span><b class="pos">${money(ms.frais)}</b></div>
    <div class="row"><span>Autres gains ce mois : pénalités</span><b class="pos">${money(ms.penal)}</b></div></div>
  <h2 class="sec">Mois par mois — ${y}</h2>
  ${(()=>{ const yr=cur.by; cur.by=y; const h=yearTable(m=>{ const enc=I.recuP(m), prev=I.rows.reduce((s,x)=>s+x.st.R.rows.filter(r=>(r.due||'').startsWith(m)).reduce((a,r)=>a+r.it,0),0); return {enc,prev}; },
      [{k:'enc',l:'Encaissés'},{k:'prev',l:'Prévus (échéances)'}]); cur.by=yr; return h; })()}
  <h2 class="sec">Par prêt</h2>
  <div class="filters">${F3.map(x=>`<button class="${cur.if===x?'on':''}" data-act="ifil" data-arg="${x}">${x}</button>`).join('')}</div>
  <div class="list">${list.map(x=>{ const c=clientOf(x.L);
    return `<button class="card item" data-act="loan" data-arg="${x.L.id}"><div class="ic">${svg('coin',20)}</div>
      <div class="tx"><div class="t">${esc(c.nom)}</div><div class="s">${esc(x.L.numero)} · ${money(x.L.montant)} à ${esc(tauxLbl(x.L))} · éch. ${fdate(loanEch(x.L))}</div>
        <div class="s">Intérêt ${money(x.total)} · reçu <b style="color:var(--ok)">${money(x.recu)}</b></div>${badgeSt(x.st.statut)}</div>
      <div class="r">${money(x.reste)}<div class="s">à recevoir</div></div></button>`; }).join('')||'<div class="card empty">Aucun prêt</div>'}</div>
  <p style="font-size:12px;color:var(--muted);margin:8px 4px">Chaque paiement est réparti entre capital et intérêt au prorata de l’échéance. Un prêt soldé n’a plus d’intérêt à recevoir.</p>`;
}

/* ===================== Suivi des clients ===================== */
const SEG_INFO={'Fidèle':'3 prêts ou plus, jamais en litige et pas en retard actuellement','Très actif':'3 prêts ou plus sur les 12 derniers mois','Nouveau':'premier prêt il y a moins de 60 jours',
  'Ancien':'client depuis plus de 6 mois','Inactif':'aucun prêt en cours et pas de nouveau prêt depuis 90 jours','À risque':'en retard ou en litige, ou au moins 2 prêts remboursés en retard'};
const SEG_CLS={'Fidèle':'ok','Très actif':'ok','Nouveau':'','Ancien':'','Inactif':'warn','À risque':'red'};
function clientStats(c){
  const t=todayISO(), loans=S.inv.loans.filter(L=>L.clientId===c.id).map(loanInt);
  const deb=loans.map(x=>x.L.debut).filter(Boolean).sort(), first=deb[0]||'', last=deb[deb.length-1]||'';
  const n=loans.length, n12=loans.filter(x=>x.L.debut&&daysBetween(x.L.debut,t)<=365).length;
  const enCours=loans.filter(x=>x.st.statut!=='Soldé'), lateNow=enCours.filter(x=>['En retard','En litige'].includes(x.st.statut)).length;
  const soldes=loans.filter(x=>x.st.statut==='Soldé'), payesEnRetard=soldes.filter(x=>x.st.stDate&&x.st.stDate>loanEch(x.L)).length;
  const litigeEver=loans.some(x=>x.L.litige);
  const since=first||c.cree||t, anc=daysBetween(since,t);
  const tags=[];
  if(n>=3&&!litigeEver&&!lateNow) tags.push('Fidèle');
  if(n12>=3) tags.push('Très actif');
  if(anc<=60) tags.push('Nouveau');
  if(anc>180&&n>0) tags.push('Ancien');
  if(n&&!enCours.length&&last&&daysBetween(last,t)>90) tags.push('Inactif');
  if(lateNow||payesEnRetard>=2) tags.push('À risque');
  return {c,n,n12,first,last,anc,since,total:sum(loans.map(x=>x.L),'montant'),interets:loans.reduce((s,x)=>s+x.recu,0),enCours:enCours.length,
    reste:enCours.reduce((s,x)=>s+x.st.reste,0),aTemps:soldes.length-payesEnRetard,payesEnRetard,lateNow,tags};
}
const ancTxt=d=>d<31?d+' jour'+(d>1?'s':''):d<365?Math.round(d/30.4)+' mois':(Math.round(d/36.5)/10).toString().replace('.',',')+' an'+(d>=730?'s':'');
function viewClientStats(){
  const all=S.data.nsinv.clients.map(clientStats).filter(x=>cur.site==='Tous'||S.inv.loans.some(L=>L.clientId===x.c.id&&siteOf(L)===cur.site));
  const SEGS=['Tous','Fidèle','Très actif','Nouveau','Ancien','Inactif','À risque'];
  const seg=cur.seg||'Tous', list=all.filter(x=>seg==='Tous'||x.tags.includes(seg));
  const by={n:(a,b)=>b.n-a.n||b.total-a.total,n12:(a,b)=>b.n12-a.n12||b.total-a.total,total:(a,b)=>b.total-a.total,int:(a,b)=>b.interets-a.interets,anc:(a,b)=>b.anc-a.anc,recent:(a,b)=>a.anc-b.anc}[cur.cs||'n'];
  list.sort(by);
  const ym=curYM();
  return `${siteChips()}
  ${kpiHTML([{l:'Clients',v:all.length},{l:'Avec un prêt en cours',v:all.filter(x=>x.enCours).length},{l:'Nouveaux ce mois',v:all.filter(x=>(x.first||x.c.cree||'').startsWith(ym)).length},{l:'Fidèles',v:all.filter(x=>x.tags.includes('Fidèle')).length}])}
  <div class="filters" style="margin-top:12px">${SEGS.map(s=>`<button class="${seg===s?'on':''}" data-act="seg" data-arg="${s}">${s==='Tous'?'Tous':s==='Très actif'?'Plus actifs':s==='Fidèle'?'Fidèles':s==='Nouveau'?'Nouveaux':s==='Ancien'?'Anciens':s==='Inactif'?'Inactifs':s} (${s==='Tous'?all.length:all.filter(x=>x.tags.includes(s)).length})</button>`).join('')}</div>
  ${seg!=='Tous'?`<div class="card" style="font-size:13px;color:var(--muted);margin-bottom:10px">${esc(cap1(SEG_INFO[seg]))}.</div>`:''}
  <div class="field"><select aria-label="Trier" onchange="NN.setPeriod('cs',this.value)">${[['n','Trier : nombre de prêts'],['n12','Trier : prêts sur 12 mois'],['total','Trier : montant emprunté'],['int','Trier : intérêts rapportés'],['anc','Trier : les plus anciens'],['recent','Trier : les plus récents']]
    .map(([k,l])=>`<option value="${k}" ${(cur.cs||'n')===k?'selected':''}>${l}</option>`).join('')}</select></div>
  <div class="list">${list.map((x,i)=>`<button class="card item" data-act="detail" data-arg="nsinv|clients|${x.c.id}"><div class="ic" style="font-weight:800">${i+1}</div>
    <div class="tx"><div class="t">${esc(x.c.nom)}</div><div class="s">${x.n} prêt${x.n>1?'s':''} · ${money(x.total)} emprunté${x.n?' · client depuis '+ancTxt(x.anc):''}</div>
      <div>${x.tags.map(t=>`<span class="badge ${SEG_CLS[t]}">${esc(t)}</span>`).join(' ')}</div></div>
    <div class="r pos">${money(x.interets)}<div class="s">intérêts</div></div></button>`).join('')||'<div class="card empty">Aucun client dans cette catégorie</div>'}</div>
  <details class="card" style="margin-top:10px;font-size:13px"><summary>Comment les catégories sont calculées</summary>${Object.entries(SEG_INFO).map(([k,v])=>`<div style="margin-top:6px"><b>${k}</b> : ${esc(v)}.</div>`).join('')}</details>`;
}
function clientStatsHTML(c){
  const x=clientStats(c);
  return `<h4>Profil du client</h4><div style="margin-bottom:8px">${x.tags.map(t=>`<span class="badge ${SEG_CLS[t]}">${esc(t)}</span>`).join(' ')||'<span class="badge">Sans catégorie</span>'}</div>
  <div class="card">${[['Client depuis',x.first?fdate(x.first)+' ('+ancTxt(x.anc)+')':'—'],['Nombre de prêts',x.n+(x.n12!==x.n?' (dont '+x.n12+' sur 12 mois)':'')],['Total emprunté',money(x.total)],['Intérêts rapportés',money(x.interets)],
    ['Prêts en cours',x.enCours?x.enCours+' · reste '+money(x.reste):'Aucun'],['Prêts remboursés à temps',x.aTemps],['Prêts remboursés en retard',x.payesEnRetard],['Dernier prêt',x.last?fdate(x.last):'—']]
    .map(([l,v])=>`<div class="row"><span>${l}</span><b>${esc(v)}</b></div>`).join('')}</div>`;
}
