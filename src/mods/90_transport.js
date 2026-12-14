/* ===================== N&N Transport : taxi-motos ===================== */
const PH_CHAUF=['Pièce d’identité','Permis de conduire','Contrat signé','Garantie / caution'];
const tmById=id=>S.tm.contrats.find(C=>C.id===id);
const tmChauffeur=C=>S.data.nntrans.chauffeurs.find(c=>c.id===C.chauffeurId)||{nom:C.chauffeurNom||'—'};
const tmMoto=C=>S.data.nntrans.motos.find(m=>m.id===C.motoId)||{immat:C.motoImmat||'—'};
const tmActif=C=>!C.finLe;
// Jours de versement attendus entre a et b inclus (repos le dimanche si prévu)
function tmJours(C,a,b){ if(!a||!b||b<a) return 0; let n=0, d=a; while(d<=b){ if(!(C.repos==='Dimanche'&&isSun(d))) n++; d=addD(d,1); } return n; }
function tmState(C,T){
  T=T||todayISO(); const end=C.finLe&&C.finLe<T?C.finLe:T, j=+C.montant||0;
  const V=S.tm.vers.filter(v=>v.contratId===C.id), paid=sum(V,'montant'), paidToday=sum(V.filter(v=>v.date===T),'montant');
  const dueY=j*tmJours(C,C.debut,addD(end,-1)), dueT=j*tmJours(C,C.debut,end);
  const dueBefore=C.finLe&&C.finLe<T?dueT:dueY;
  const retard=Math.max(0,dueBefore-paid), joursRetard=j?Math.floor(retard/j+1e-9):0, avance=Math.max(0,paid-dueT);
  const lv=C.type==='Location-vente', prix=+C.prixTotal||0, soldeLV=lv&&prix?Math.max(0,prix-paid):0, pctLV=lv&&prix?Math.min(100,Math.round(paid/prix*100)):0;
  const attenduAujourdhui=tmActif(C)&&C.debut<=T&&!(C.repos==='Dimanche'&&isSun(T))?j:0;
  let last=V.map(v=>v.date).sort().pop()||'';
  const statut=C.finLe?(C.rupture?'Rompu':'Terminé'):lv&&prix&&paid>=prix?'Moto acquise':joursRetard>=1?'En retard':'À jour';
  return {paid,paidToday,due:dueT,retard,joursRetard,avance,lv,prix,soldeLV,pctLV,attenduAujourdhui,last,statut,V};
}
Object.assign(ST_CLS,{'À jour':'ok','Moto acquise':'ok','Terminé':'warn','Occupé':'ok','Libre':'warn','Impayé':'red','Payé':'ok','Partiel':'warn'});
function tmStats(prefix){
  const V=S.tm.vers.filter(v=>(v.date||'').startsWith(prefix));
  const cIn=S.tm.contrats.filter(C=>(C.debut||'').startsWith(prefix)), cOut=S.tm.contrats.filter(C=>C.cautionRendue&&(C.finLe||'').startsWith(prefix));
  const achats=S.data.nntrans.motos.filter(m=>(m.achat||'').startsWith(prefix));
  return {vers:sum(V,'montant'),nbVers:V.length,cautions:sum(cIn,'caution'),cautionsRendues:sum(cOut,'cautionRendue'),achats:sum(achats,'prix'),nbAchats:achats.length,newC:cIn.length};
}
function tmFlux(prefix){
  const s=tmStats(prefix);
  return {inc:s.vers+s.cautions,exp:s.achats+s.cautionsRendues,
    parts:[{l:'Versements des chauffeurs',v:s.vers,s:1},{l:'Cautions reçues',v:s.cautions,s:1},{l:'Achats de motos',v:s.achats,s:-1},{l:'Cautions rendues',v:s.cautionsRendues,s:-1}]};
}
function tmMotosActives(){ const ids=new Set(S.tm.contrats.filter(tmActif).map(C=>C.motoId)); return S.data.nntrans.motos.filter(m=>ids.has(m.id)||m.etat==='En service'); }
function tmAlerts(){
  const t=todayISO(), lim=addD(t,30), A=[];
  S.tm.contrats.filter(tmActif).forEach(C=>{ const st=tmState(C);
    if(st.joursRetard>=1) A.push({red:1,t:tmChauffeur(C).nom+' — '+st.joursRetard+' jour(s) de versement en retard',s:money(st.retard)+' à rattraper · moto '+esc(tmMoto(C).immat||''),act:'tm',arg:C.id});
    if(C.fin&&C.fin<=addD(t,7)) A.push({t:'Fin de contrat le '+fdate(C.fin)+' — '+tmChauffeur(C).nom,s:esc(C.numero),act:'tm',arg:C.id}); });
  S.data.nntrans.motos.filter(m=>!['Vendue','Volée'].includes(m.etat)).forEach(m=>[['assurance','Assurance'],['vignette','Vignette / carte grise']].forEach(([k,l])=>{ if(m[k]&&m[k]<=lim)
    A.push({red:m[k]<t,t:l+' — moto '+(m.immat||''),s:(m[k]<t?'Expirée depuis le ':'Expire le ')+fdate(m[k]),act:'detail',arg:'nntrans|motos|'+m.id}); }));
  S.data.nntrans.chauffeurs.forEach(c=>{ if(c.validite&&c.validite<=lim) A.push({red:c.validite<t,t:'Permis — '+c.nom,s:(c.validite<t?'Expiré depuis le ':'Expire le ')+fdate(c.validite),act:'detail',arg:'nntrans|chauffeurs|'+c.id}); });
  S.data.nntrans.motos.filter(m=>['En panne','Au garage'].includes(m.etat)).forEach(m=>A.push({t:'Moto '+(m.immat||'')+' : '+m.etat,s:'Elle ne rapporte rien tant qu’elle est immobilisée',act:'detail',arg:'nntrans|motos|'+m.id}));
  return A;
}
function tmItem(C,st){
  st=st||tmState(C); const ch=tmChauffeur(C), m=tmMoto(C);
  return `<button class="card item" data-s="${esc((ch.nom+' '+C.numero+' '+(m.immat||'')+' '+(ch.tel||'')).toLowerCase())}" data-act="tm" data-arg="${C.id}">
    <div class="ic">${svg('transport',20)}</div>
    <div class="tx"><div class="t">${esc(ch.nom)}</div><div class="s">${esc(C.numero)} · moto ${esc(m.immat||'—')} · ${money(C.montant)}/jour</div>
      ${st.lv?`<div class="prog"><i style="width:${st.pctLV}%"></i></div>`:''}${badgeSt(st.statut)}${st.joursRetard>=1&&tmActif(C)?` <span class="badge red">${st.joursRetard} j</span>`:''} <span class="badge">${esc(C.type)}</span></div>
    <div class="r">${money(st.paid)}<div class="s">versé</div></div></button>`;
}
function tmWaHTML(){
  const R=S.tm.contrats.filter(tmActif).map(C=>({C,st:tmState(C)})).filter(x=>x.st.joursRetard>=1).sort((a,b)=>b.st.retard-a.st.retard);
  if(!R.length) return '';
  return `<h2 class="sec">Rappels WhatsApp à envoyer (${R.length})</h2><div class="list">${R.slice(0,10).map(({C,st})=>{ const ch=tmChauffeur(C), done=C.rappel===todayISO();
    return `<div class="card item" style="cursor:default"><div class="tx"><div class="t">${esc(ch.nom)}</div><div class="s" style="white-space:normal"><b style="color:var(--red)">${money(st.retard)} en retard (${st.joursRetard} j)</b> · moto ${esc(tmMoto(C).immat||'')}</div>
      ${C.rappel?`<span class="badge ${done?'ok':''}">Rappel ${done?'envoyé aujourd’hui':'du '+fdate(C.rappel)}</span>`:''}</div>
      <button class="btn wa" style="width:auto;margin:0;padding:10px 12px" data-act="waTm" data-arg="${C.id}" aria-label="Rappel WhatsApp">${WA_ICON}</button></div>`; }).join('')}</div>`;
}
function viewTmDash(){
  const t=todayISO(), ym=curYM(), act=S.tm.contrats.filter(tmActif).map(C=>({C,st:tmState(C)})), ms=tmStats(ym);
  const att=act.reduce((s,x)=>s+x.st.attenduAujourdhui,0), recu=sum(S.tm.vers.filter(v=>v.date===t),'montant');
  const last=S.tm.vers.slice().sort(byDate).reverse().slice(0,5);
  return `${backupBanner()}
  <div class="card actions" style="padding:8px">
    <button class="act" data-act="tmVersNew"><span class="ic">${svg('coin')}</span>Versement</button>
    <button class="act" data-act="tmNew"><span class="ic">${svg('plus')}</span>Contrat</button>
    <button class="act" data-act="newCharge" data-arg="nntrans"><span class="ic">${svg('fuel')}</span>Charge</button>
    <button class="act" data-go="nntrans|suivi"><span class="ic">${svg('list')}</span>Suivi du jour</button></div>
  <h2 class="sec">Aujourd’hui, ${fdate(t)}</h2>
  ${kpiHTML([{l:'Versements attendus aujourd’hui',v:att,f:'money'},{l:'Versements reçus aujourd’hui',v:recu,f:'money'},
    {l:'Motos',v:S.data.nntrans.motos.filter(m=>!['Vendue','Volée'].includes(m.etat)).length},{l:'Motos au travail',v:act.length},
    {l:'Chauffeurs',v:S.data.nntrans.chauffeurs.length},{l:'Versements du mois',v:ms.vers,f:'money'},{l:'Charges du mois',v:sum(chargesOf('nntrans',ym),'montant'),f:'money'},
    {l:'Versements en retard',v:act.reduce((s,x)=>s+x.st.retard,0),f:'money',red:1},{l:'Cautions détenues',v:sum(act.map(x=>x.C),'caution'),f:'money'}])}
  ${objHTML('nntrans')}
  ${tmWaHTML()}
  ${alertsHTML(tmAlerts())}
  ${sinceHTML(F_('nntrans'))}
  <h2 class="sec">Derniers versements</h2>
  <div class="list">${last.length?last.map(tmVersItem).join(''):'<div class="card empty">Aucun versement. Commencez par ajouter une moto, un chauffeur puis un contrat.</div>'}</div>
  <h2 class="sec">Menus</h2>
  <div class="sub-grid">${[['suivi','Suivi du jour','list','Qui a versé ?'],['contrats','Contrats','receipt',S.tm.contrats.length+' contrat(s)'],['versements','Versements','coin',S.tm.vers.length+' versement(s)'],
    ['motos','Motos','transport',S.data.nntrans.motos.length+' moto(s)'],['chauffeurs','Chauffeurs','user',S.data.nntrans.chauffeurs.length+' chauffeur(s)'],['charges','Charges','fuel','Carburant, entretien…'],['bilans','Bilans','chart','Mensuel et annuel']]
    .map(([id,l,ic,s])=>`<button class="card tile" data-go="nntrans|${id}"><div class="ic" style="background:#D9601F">${svg(ic)}</div><div><b>${l}</b><br><span>${s}</span></div></button>`).join('')}</div>`;
}
function viewTmJour(){
  cur.td??=todayISO(); const d=cur.td;
  const rows=S.tm.contrats.filter(C=>C.debut<=d&&(!C.finLe||C.finLe>=d)).map(C=>{ const st=tmState(C,d), j=C.repos==='Dimanche'&&isSun(d)?0:+C.montant||0;
    return {C,st,att:j,recu:sum(S.tm.vers.filter(v=>v.contratId===C.id&&v.date===d),'montant')}; });
  const att=rows.reduce((s,r)=>s+r.att,0), recu=rows.reduce((s,r)=>s+r.recu,0);
  return `<div style="display:flex;gap:8px;align-items:center;margin-bottom:10px"><button class="btn ghost" style="width:auto;margin:0;padding:10px 14px" data-act="tday" data-arg="-1" aria-label="Jour précédent">‹</button>
    <input type="date" value="${d}" aria-label="Jour" onchange="NN.setTd(this.value)" style="flex:1"><button class="btn ghost" style="width:auto;margin:0;padding:10px 14px" data-act="tday" data-arg="1" aria-label="Jour suivant">›</button></div>
  ${isSun(d)?'<div class="card" style="font-size:14px;margin-bottom:8px">Dimanche : jour de repos pour les contrats qui le prévoient.</div>':''}
  ${kpiHTML([{l:'Attendu',v:att,f:'money'},{l:'Reçu',v:recu,f:'money'},{l:'Reste à encaisser',v:Math.max(0,att-recu),f:'money',red:1},{l:'Chauffeurs à jour',v:rows.filter(r=>r.recu>=r.att).length}])}
  <div class="list">${rows.length?rows.map(r=>{ const ch=tmChauffeur(r.C), ok=r.recu>=r.att;
    return `<div class="card item" style="cursor:default"><div class="ic" style="background:${ok?'var(--ok)':'var(--warn)'};color:#fff">${svg(ok?'receipt':'transport',18)}</div>
      <div class="tx" data-act="tm" data-arg="${r.C.id}" style="cursor:pointer"><div class="t">${esc(ch.nom)}</div><div class="s">moto ${esc(tmMoto(r.C).immat||'—')} · ${r.recu?money(r.recu)+' reçu':'rien reçu'} / ${money(r.att)}</div>
        ${r.st.joursRetard>=1?`<span class="badge red">${money(r.st.retard)} de retard cumulé</span>`:''}</div>
      ${ok?`<span class="badge ok">OK</span>`:`<button class="btn" style="width:auto;margin:0 0 0 6px;padding:10px 12px" data-act="tmPayDay" data-arg="${r.C.id}|${d}">Encaisser</button>`}
      ${!ok&&r.st.joursRetard>=1?`<button class="btn wa" style="width:auto;margin:0 0 0 6px;padding:10px 12px" data-act="waTm" data-arg="${r.C.id}" aria-label="Rappel WhatsApp">${WA_ICON}</button>`:''}</div>`; }).join('')
    :'<div class="card empty">Aucun contrat en cours ce jour-là</div>'}</div>`;
}
function viewTmContrats(){
  cur.tf??='Actifs';
  const L=S.tm.contrats.map(C=>({C,st:tmState(C)})).filter(x=>cur.tf==='Tous'||(cur.tf==='Actifs'?tmActif(x.C):cur.tf==='En retard'?tmActif(x.C)&&x.st.joursRetard>=1:!tmActif(x.C))).sort((a,b)=>(b.C.debut||'').localeCompare(a.C.debut||''));
  return `<input id="q" class="search" type="search" placeholder="Rechercher un chauffeur, une moto…" oninput="NN.filter(this.value)">
  <div class="filters">${['Actifs','En retard','Terminés','Tous'].map(x=>`<button class="${cur.tf===x?'on':''}" data-act="tf" data-arg="${x}">${x}</button>`).join('')}</div>
  <div class="list" id="lst">${L.map(x=>tmItem(x.C,x.st)).join('')}</div>
  <div class="card empty" id="emp" style="${L.length?'display:none':''}">Aucun contrat.<br>Appuyez sur <b>+</b> pour confier une moto à un chauffeur.</div>`;
}
function tmVersItem(v){
  const C=tmById(v.contratId);
  return `<button class="card item" data-s="${esc(((C?tmChauffeur(C).nom:'')+' '+(v.recu||'')+' '+(C?tmMoto(C).immat:'')).toLowerCase())}" data-act="tmVers" data-arg="${v.id}">
    <div class="ic">${svg('receipt',20)}</div>
    <div class="tx"><div class="t">${esc(C?tmChauffeur(C).nom:'—')}</div><div class="s">${fdate(v.date)} · moto ${esc(C?tmMoto(C).immat:'—')} · ${esc(v.mode||'')}</div></div>
    <div class="r pos">+ ${money(v.montant)}</div></button>`;
}
function viewTmVers(){
  cur.tvm??=curYM();
  const L=S.tm.vers.filter(v=>(v.date||'').startsWith(cur.tvm)).sort(byDate).reverse();
  return `<div class="field"><input type="month" value="${cur.tvm}" aria-label="Mois" onchange="NN.setTvm(this.value)"></div>
  ${kpiHTML([{l:'Versements de '+fmtYM(cur.tvm),v:sum(L,'montant'),f:'money'},{l:'Nombre',v:L.length}])}
  <input id="q" class="search" type="search" placeholder="Rechercher…" oninput="NN.filter(this.value)">
  <div class="list" id="lst">${L.map(tmVersItem).join('')}</div>
  <div class="card empty" id="emp" style="${L.length?'display:none':''}">Aucun versement ce mois-ci.</div>
  ${L.length?'<button class="btn ghost" data-act="xlsxTm">Exporter en Excel</button>':''}`;
}
function motoHTML(m){
  const Cs=S.tm.contrats.filter(C=>C.motoId===m.id), act=Cs.find(tmActif), ch=chargesOf('nntrans').filter(c=>c.objet===m.id);
  const rec=sum(S.tm.vers.filter(v=>Cs.some(C=>C.id===v.contratId)),'montant'), dep=sum(ch,'montant');
  return `<h4>Rentabilité de la moto</h4><div class="card">
    <div class="row"><span>Chauffeur actuel</span><b>${act?esc(tmChauffeur(act).nom):'Aucun'}</b></div>
    <div class="row"><span>Versements reçus (total)</span><b class="pos">${money(rec)}</b></div>
    <div class="row"><span>Charges (carburant, entretien…)</span><b class="neg">${money(dep)}</b></div>
    <div class="row"><span>Prix d’achat</span><b>${money(m.prix)}</b></div>
    <div class="row"><span>Reste à amortir</span><b>${money(Math.max(0,(+m.prix||0)-(rec-dep)))}</b></div></div>
    ${ch.length?`<h4>Dernières charges</h4><div class="list">${ch.slice(-5).reverse().map(chargeItem).join('')}</div>`:''}
    <button class="btn ghost" data-act="newChargeObj" data-arg="nntrans|${m.id}">+ Ajouter une charge pour cette moto</button>
    ${act?`<button class="btn ghost" data-act="tm" data-arg="${act.id}">Voir le contrat ${esc(act.numero)}</button>`:''}
    ${photosHTML('moto:'+m.id,PH_MOTO,'Moto '+(m.immat||''))}`;
}
function chauffeurHTML(c){
  const Cs=S.tm.contrats.filter(C=>C.chauffeurId===c.id);
  return `<h4>Contrats (${Cs.length})</h4><div class="list">${Cs.map(C=>tmItem(C)).join('')||'<div class="card empty">Aucun contrat</div>'}</div>
    <button class="btn ghost" data-act="tmNewFor" data-arg="${c.id}">+ Nouveau contrat pour ce chauffeur</button>
    ${photosHTML('chauf:'+c.id,PH_CHAUF,c.nom)}`;
}
function tmForm(C,preset={}){
  const t=todayISO(), CH=S.data.nntrans.chauffeurs, MO=S.data.nntrans.motos.filter(m=>!['Vendue','Volée'].includes(m.etat));
  if(!C&&(!CH.length||!MO.length)){ toast(!MO.length?'Ajoutez d’abord une moto':'Ajoutez d’abord un chauffeur'); go('nntrans',!MO.length?'motos':'chauffeurs'); return; }
  const v=C?{...C}:{type:'Location simple',chauffeurId:'',motoId:'',montant:5000,repos:'Dimanche',debut:t,fin:'',prixTotal:'',caution:'',modeCaution:'Espèces',site:defSite(),notes:'',...preset};
  const FL=[{k:'chauffeurId',l:'Chauffeur',t:'select',o:CH.map(c=>[c.id,c.nom]),free:1},{k:'motoId',l:'Moto',t:'select',o:MO.map(m=>[m.id,(m.immat||'?')+' — '+(m.marque||'')]),free:1},
    {k:'type',l:'Type de contrat',t:'select',o:['Location simple','Location-vente']},{k:'montant',l:'Versement par jour',t:'money'},{k:'repos',l:'Jour de repos',t:'select',o:[['Dimanche','Le dimanche (pas de versement)'],['Aucun','Aucun (7 jours sur 7)']]},
    {k:'debut',l:'Début',t:'date'},{k:'fin',l:'Fin prévue (facultatif)',t:'date',noDefault:1},{k:'prixTotal',l:'Location-vente : total à verser pour devenir propriétaire',t:'money'},
    {k:'caution',l:'Caution versée par le chauffeur',t:'money'},{k:'modeCaution',l:'Caution payée par',t:'select',o:MODES_PAY},{k:'site',l:'Site',t:'select',o:SITES},{k:'notes',l:'Notes',t:'textarea'}];
  const bg=sheet(`<h3>${C?'Modifier le contrat '+esc(C.numero):'Nouveau contrat de moto'}</h3>${FL.map(fl=>fieldHTML(fl,v[fl.k],'k_')).join('')}<div class="preview" id="tprev"></div>
    <button class="btn" id="ok">Enregistrer</button><button class="btn ghost" data-act="close">Annuler</button>`);
  const _g=C?edGuard(bg,'tm.contrats~'+C.id,'ce contrat'):null;
  const val=k=>bg.querySelector('#k_'+k).value, upd=()=>{ const lv=val('type')==='Location-vente';
    bg.querySelector('#k_prixTotal').closest('.field').style.display=lv?'':'none';
    const j=+val('montant')||0, n=lv&&+val('prixTotal')&&j?Math.ceil(+val('prixTotal')/j):0;
    bg.querySelector('#tprev').innerHTML=j?`Soit environ <b>${money(j*(val('repos')==='Dimanche'?26:30))}</b> par mois.${n?` La moto sera payée après <b>${n} jours</b> de versement (environ ${Math.ceil(n/(val('repos')==='Dimanche'?26:30))} mois).`:''}`:''; };
  bg.addEventListener('input',upd); bg.addEventListener('change',upd); upd();
  bg.querySelector('#ok').onclick=()=>{ if(!edConfirm(_g)) return;
    const o={}; FL.forEach(fl=>o[fl.k]=readVal(fl,bg.querySelector('#k_'+fl.k)));
    if(!o.chauffeurId||!o.motoId){ toast('Choisissez le chauffeur et la moto'); return; }
    if(!(o.montant>0)){ toast('Indiquez le versement par jour'); return; }
    const busy=S.tm.contrats.find(x=>x.motoId===o.motoId&&tmActif(x)&&x.id!==C?.id);
    if(busy&&!confirm('Cette moto est déjà confiée à '+tmChauffeur(busy).nom+'. Continuer quand même ?')) return;
    o.chauffeurNom=S.data.nntrans.chauffeurs.find(c=>c.id===o.chauffeurId)?.nom||''; o.motoImmat=S.data.nntrans.motos.find(m=>m.id===o.motoId)?.immat||'';
    let id=C?.id;
    if(C) Object.assign(C,o); else { id=uid(); S.tm.contrats.push({id,numero:nextNum('MOTO'),cree:t,...o});
      const m=S.data.nntrans.motos.find(x=>x.id===o.motoId); if(m&&m.etat!=='En service') m.etat='En service'; }
    save(); closeAll(); render(); toast(C?'Contrat modifié':'Contrat enregistré'); tmFiche(id); };
}
function tmFiche(id){
  const C=tmById(id); if(!C) return; const st=tmState(C), ch=tmChauffeur(C), m=tmMoto(C);
  sheet(`<h3>${esc(ch.nom)} — ${esc(C.numero)}</h3>
    <div class="card">${[['Statut',badgeSt(st.statut)],['Moto',esc((m.immat||'—')+(m.marque?' · '+m.marque:''))],['Type',esc(C.type)],['Versement',money(C.montant)+' / jour'+(C.repos==='Dimanche'?' (repos le dimanche)':'')],
      ['Début',fdate(C.debut)],['Fin prévue',C.fin?fdate(C.fin):'—'],['Caution',money(C.caution)],['Site',esc(C.site||'')],['Téléphone',esc(ch.tel||'—')]]
      .map(([l,v])=>`<div class="row"><span>${l}</span><b>${v}</b></div>`).join('')}</div>
    <h4>Versements</h4><div class="card">
      <div class="row"><span>Total versé</span><b class="pos">${money(st.paid)}</b></div>
      <div class="row"><span>Attendu à ce jour</span><b>${money(st.due)}</b></div>
      <div class="row"><span>Retard</span><b class="${st.retard>=1?'neg':''}">${money(st.retard)}${st.joursRetard?' ('+st.joursRetard+' j)':''}</b></div>
      ${st.avance?`<div class="row"><span>Avance</span><b class="pos">${money(st.avance)}</b></div>`:''}
      ${st.lv?`<div class="row"><span>Location-vente : reste pour devenir propriétaire</span><b>${money(st.soldeLV)} (${st.pctLV} %)</b></div><div class="prog"><i style="width:${st.pctLV}%"></i></div>`:''}
      <div class="row"><span>Dernier versement</span><b>${st.last?fdate(st.last):'—'}</b></div></div>
    ${C.finLe?`<div class="warnbox">Contrat ${C.rupture?'rompu':'terminé'} le ${fdate(C.finLe)}${C.cautionRendue?' · caution rendue : '+money(C.cautionRendue):''}${C.motifFin?' · '+esc(C.motifFin):''}</div>`:''}
    ${tmActif(C)?`<button class="btn" data-act="tmPayDay" data-arg="${C.id}|${todayISO()}">${svg('coin',18)} Encaisser un versement</button>`:''}
    ${st.joursRetard>=1&&tmActif(C)?`<button class="btn wa" data-act="waTm" data-arg="${C.id}">${WA_ICON} Rappel WhatsApp${C.rappel?' (dernier : '+fdate(C.rappel)+')':''}</button>`:''}
    ${ch.tel?`<a class="btn ghost" href="tel:${esc(ch.tel)}">Appeler ${esc(ch.tel)}</a>`:''}
    <button class="btn ghost" data-act="tmPdf" data-arg="${C.id}">Contrat de location (PDF)</button>
    <h4>Historique (${st.V.length})</h4><div class="list">${st.V.slice().sort(byDate).reverse().slice(0,30).map(tmVersItem).join('')||'<div class="card empty">Aucun versement</div>'}</div>
    ${photosHTML('tm:'+C.id,PH_CHAUF,ch.nom+' — '+C.numero)}
    <div class="btn2"><button class="btn ghost" data-act="tmEdit" data-arg="${C.id}">Modifier</button>${tmActif(C)?`<button class="btn ghost" data-act="tmEnd" data-arg="${C.id}">Terminer</button>`:`<button class="btn ghost" data-act="tmReopen" data-arg="${C.id}">Réactiver</button>`}</div>
    <button class="btn danger" data-act="tmDel" data-arg="${C.id}">Supprimer le contrat</button>`);
}
function tmVersForm(C,v,date){
  const st=tmState(C), j=+C.montant||0;
  const x=v?{...v}:{date:date||todayISO(),montant:st.retard>=1?Math.min(st.retard+j,j*2):j,mode:'Espèces',note:''};
  const FL=[{k:'date',l:'Date',t:'date'},{k:'montant',l:'Montant reçu',t:'money'},{k:'mode',l:'Mode',t:'select',o:MODES_PAY},{k:'note',l:'Note'}];
  const bg=sheet(`<h3>${v?'Modifier le versement':'Versement — '+esc(tmChauffeur(C).nom)}</h3>
    <div class="preview">Versement journalier : <b>${money(j)}</b>${st.retard>=1?` · retard cumulé : <b style="color:var(--red)">${money(st.retard)}</b>`:''}</div>
    ${FL.map(fl=>fieldHTML(fl,x[fl.k],'v_')).join('')}<button class="btn" id="ok">Enregistrer</button><button class="btn ghost" data-act="close">Annuler</button>`);
  bg.querySelector('#ok').onclick=()=>{ const o={}; FL.forEach(fl=>o[fl.k]=readVal(fl,bg.querySelector('#v_'+fl.k)));
    if(!(o.montant>0)){ toast('Indiquez le montant'); return; }
    let id=v?.id;
    if(v) Object.assign(S.tm.vers.find(z=>z.id===v.id),o); else { id=uid(); S.tm.vers.push({id,contratId:C.id,recu:nextNum('VRS-TRA'),cree:todayISO(),by:meName(),...o}); }
    save(); closeAll(); render(); toast('Versement enregistré'); tmVersOpen(id); };
}
function tmReceipt(v){ const C=tmById(v.contratId);
  return {num:v.recu,f:F_('nntrans'),title:'Reçu de versement',date:v.date,from:C?tmChauffeur(C).nom:'—',total:+v.montant||0,
    lines:[['Date du versement',fdate(v.date)],['Moto',C?tmMoto(C).immat:''],['Contrat',C?.numero],['Mode de paiement',v.mode],['Note',v.note]],sigs:['Signature du chauffeur','Cachet et signature']}; }
function tmVersOpen(id){
  const v=S.tm.vers.find(z=>z.id===id); if(!v) return;
  showReceipt(tmReceipt(v));
  const sh=[...document.querySelectorAll('.sheet')].pop();
  sh.insertAdjacentHTML('beforeend',`<div class="btn2"><button class="btn ghost" data-act="tmVersEdit" data-arg="${v.id}">Modifier</button><button class="btn danger" data-act="tmVersDel" data-arg="${v.id}">Supprimer</button></div>`);
}
function tmPdfHTML(C){
  const ch=tmChauffeur(C), m=tmMoto(C), co=S.contacts.nntrans||{};
  const art=(t,p)=>`<h5>${t}</h5><p>${p}</p>`;
  return `<div class="pd pd-c">${pdHead('N&N TRANSPORT - filiale de N&N Groupe','Contrat N° '+C.numero)}
    <div class="pd-bar"><span>CONTRAT DE ${C.type==='Location-vente'?'LOCATION-VENTE':'LOCATION'} DE MOTO (TAXI-MOTO)</span><span>${esc(C.site||'')}, le ${fdate(C.debut)}</span></div>
    <div class="pd-sec">Entre</div><p>N&amp;N Transport, filiale de N&amp;N Groupe, représentée par ${esc(co.responsable||'................................')}, ci-après « le propriétaire »,</p>
    <div class="pd-sec">Et</div>
    <div class="pd-g"><div class="pd-f"><span>Nom et prénoms</span><b>${esc(ch.nom)}</b></div><div class="pd-f"><span>Téléphone</span><b>${esc(ch.tel||'')}</b></div>
      <div class="pd-f"><span>Pièce d’identité n°</span><b>${esc(ch.pieceNum||'')}</b></div><div class="pd-f"><span>Permis n°</span><b>${esc(ch.permis||'')}</b></div>
      <div class="pd-f"><span>Adresse</span><b>${esc(ch.adresse||'')}</b></div><div class="pd-f"><span>Garant</span><b>${esc([ch.garant,ch.garantTel].filter(Boolean).join(' — '))}</b></div></div>
    <p>ci-après « le chauffeur ».</p>
    ${art('Article 1 — Objet','Le propriétaire confie au chauffeur la moto '+esc((m.marque||'')+' immatriculée '+(m.immat||'........'))+(m.chassis?', châssis n° '+esc(m.chassis):'')+', en bon état de marche, pour une activité de taxi-moto.')}
    ${art('Article 2 — Versement journalier','Le chauffeur verse chaque jour la somme de <b>'+money(C.montant)+'</b>'+(C.repos==='Dimanche'?', du lundi au samedi (repos le dimanche)':', sept jours sur sept')+'. Chaque versement donne lieu à un reçu. Tout retard est signalé et doit être rattrapé dans les plus brefs délais.')}
    ${C.type==='Location-vente'?art('Article 3 — Location-vente','Lorsque le total des versements atteint <b>'+money(C.prixTotal)+'</b>, la moto devient la propriété du chauffeur. En cas de rupture, les sommes versées restent acquises au propriétaire à titre de loyer.'):art('Article 3 — Durée',C.fin?'Le contrat court du '+fdate(C.debut)+' au '+fdate(C.fin)+'.':'Le contrat prend effet le '+fdate(C.debut)+' pour une durée indéterminée ; chaque partie peut y mettre fin avec un préavis de 7 jours.')}
    ${art('Article 4 — Caution','Le chauffeur remet une caution de <b>'+money(C.caution)+'</b>, restituée en fin de contrat après vérification de l’état de la moto et déduction des sommes dues.')}
    ${art('Article 5 — Obligations du chauffeur','Le chauffeur conduit prudemment, respecte le code de la route, porte le casque, assure l’entretien courant (huile, pneus, propreté) et signale immédiatement toute panne, accident ou vol. Les amendes liées à sa conduite sont à sa charge. Il ne peut confier la moto à une autre personne.')}
    ${art('Article 6 — Rupture','En cas de retard de versement de plus de 7 jours, de mauvaise utilisation ou de faute grave, le propriétaire peut reprendre la moto immédiatement.')}
    ${C.notes?art('Conditions particulières',esc(C.notes)):''}
    <div class="pd-sig"><div><b>Le chauffeur (lu et approuvé)</b></div><div><b>Pour N&amp;N Transport</b></div></div>${pdFoot()}</div>`;
}
Object.assign(ACTM,{
  tm:id=>{ closeAll(); tmFiche(id); },
  tmNew:()=>tmForm(), tmNewFor:id=>{ closeAll(); tmForm(null,{chauffeurId:id}); },
  tmEdit:id=>{ closeAll(); tmForm(tmById(id)); },
  tmPdf:id=>printDoc(tmPdfHTML(tmById(id)),'Contrat '+tmById(id).numero),
  tmDel:id=>{ const C=tmById(id); if(S.tm.vers.some(v=>v.contratId===id)&&!confirm('Ce contrat a des versements, qui seront aussi supprimés (ils iront dans la corbeille). Continuer ?')) return;
    if(!confirm('Supprimer le contrat '+C.numero+' ?')) return;
    S.tm.vers=S.tm.vers.filter(v=>v.contratId!==id); S.tm.contrats=S.tm.contrats.filter(x=>x.id!==id); save(); closeAll(); render(); toast('Contrat supprimé'); },
  tmEnd:id=>{ const C=tmById(id), st=tmState(C);
    const bg=sheet(`<h3>Fin du contrat ${esc(C.numero)}</h3>
      <div class="field"><label for="e_t">Motif</label><select id="e_t"><option value="">Fin normale</option><option value="1">Rupture (faute, retards…)</option></select></div>
      <div class="field"><label for="e_d">Date</label><input id="e_d" type="date" value="${todayISO()}"></div>
      <div class="field"><label for="e_c">Caution rendue au chauffeur (sur ${money(C.caution)}${st.retard>=1?', retard de '+money(st.retard):''})</label><input id="e_c" type="number" inputmode="decimal" value="${Math.max(0,(+C.caution||0)-st.retard)}"></div>
      <div class="field"><label for="e_m">Observation</label><input id="e_m" type="text"></div>
      <button class="btn" id="ok">Terminer le contrat</button><button class="btn ghost" data-act="close">Annuler</button>`);
    bg.querySelector('#ok').onclick=()=>{ C.finLe=bg.querySelector('#e_d').value||todayISO(); C.rupture=bg.querySelector('#e_t').value?C.finLe:''; C.cautionRendue=+bg.querySelector('#e_c').value||0; C.motifFin=bg.querySelector('#e_m').value.trim();
      const m=S.data.nntrans.motos.find(x=>x.id===C.motoId); if(m&&m.etat==='En service') m.etat=st.lv&&st.soldeLV<1?'Vendue':'Disponible';
      save(); closeAll(); render(); toast('Contrat terminé'); tmFiche(id); }; },
  tmReopen:id=>{ const C=tmById(id); if(!confirm('Réactiver ce contrat ?')) return; C.finLe=''; C.rupture=''; C.cautionRendue=0; save(); closeAll(); render(); tmFiche(id); },
  tmVersNew:()=>{ const A=S.tm.contrats.filter(tmActif); if(!A.length){ toast('Aucun contrat en cours'); return; }
    if(A.length===1) return tmVersForm(A[0]);
    const bg=sheet(`<h3>Versement de quel chauffeur ?</h3><div class="list">${A.map(C=>tmItem(C)).join('')}</div>`);
    bg.querySelectorAll('[data-act="tm"]').forEach(b=>{ b.dataset.act='tmPayDay'; b.dataset.arg+='|'+todayISO(); }); },
  tmPayDay:a=>{ const [id,d]=a.split('|'); closeAll(); tmVersForm(tmById(id),null,d); },
  tmVers:id=>tmVersOpen(id),
  tmVersEdit:id=>{ const v=S.tm.vers.find(z=>z.id===id); closeAll(); tmVersForm(tmById(v.contratId),v); },
  tmVersDel:id=>{ if(!confirm('Supprimer ce versement ?')) return; S.tm.vers=S.tm.vers.filter(z=>z.id!==id); save(); closeAll(); render(); toast('Versement supprimé'); },
  waTm:id=>{ const C=tmById(id), st=tmState(C), ch=tmChauffeur(C);
    waSheet(ch.tel,fillTpl(S.cfg.wa.moto,{nom:ch.nom,numero:tmMoto(C).immat||C.numero,montant:money(st.retard),jours:st.joursRetard}),()=>{ C.rappel=todayISO(); save(); render(); toast('Rappel noté'); },'Rappel WhatsApp — '+ch.nom); },
  tday:k=>{ cur.td=addD(cur.td||todayISO(),+k); keepNav(); render(); },
  tf:v=>{ cur.tf=v; keepNav(); render(); },
  newChargeObj:a=>{ const [fid,id]=a.split('|'); closeAll(); chargeForm(fid,null,{objet:id}); },
});
Object.assign(NNM,{ setTd:v=>{ if(v){ cur.td=v; keepNav(); render(); } }, setTvm:v=>{ if(v){ cur.tvm=v; keepNav(); render(); } } });
FABM.tmcontrats=()=>tmForm(); FABM.tmjour=()=>ACTM.tmVersNew(); FABM.tmvers=()=>ACTM.tmVersNew();

// Anciennes données (avant la refonte Transport / Immobilier) : appelé pendant le chargement
function oldTransImmo(s){
  const T=s.data.nntrans, I=s.data.nnimmo;
  T.motos??=[]; T.chauffeurs??=[];
  if(T.flotte?.length&&!T.motos.length) T.flotte.forEach(v=>T.motos.push({id:v.id,cree:v.cree,immat:v.immat||'',marque:[v.type,v.marque].filter(Boolean).join(' '),etat:v.etat==='En mission'?'En service':v.etat==='En maintenance'?'Au garage':v.etat||'Disponible',assurance:v.assurance||'',vignette:'',site:''}));
  I.biens??=[]; I.locataires??=[];
  I.biens.forEach(b=>{ if(b.prix&&!b.loyer&&b.offre!=='Vente') b.loyer=b.prix; b.site??=b.ville&&/brazza/i.test(b.ville)?'Brazzaville':''; b.adresse??=b.ville||''; });
  const ch=s.charges||(s.charges=[]);
  if(!s._oldDone){
    (T.depenses||[]).forEach(d=>ch.push({id:d.id,fil:'nntrans',date:d.date,categorie:d.categorie==='Entretien / Réparation'?'Entretien / réparation':d.categorie==='Taxes'?'Vignette / taxes / stationnement':d.categorie||'Autre',libelle:d.note||d.categorie||'',montant:d.montant,site:'',mode:'Espèces',objet:(T.motos.find(m=>m.immat&&m.immat===d.vehicule)||{}).id||'',cree:d.cree}));
    (I.depenses||[]).forEach(d=>ch.push({id:d.id,fil:'nnimmo',date:d.date,categorie:{Travaux:'Travaux',Entretien:'Entretien / réparations',Taxes:'Impôt foncier / taxes',Commission:'Commission d’agence'}[d.categorie]||'Autre',libelle:d.libelle||'',montant:d.montant,site:'',mode:'Espèces',objet:(I.biens.find(b=>b.titre===d.bien)||{}).id||'',cree:d.cree}));
    s.im??={}; s.im.baux??=[]; s.im.loyers??=[];
    (I.locataires||[]).forEach(l=>{ const b=I.biens.find(x=>x.titre===l.bien); if(!b||!+l.loyer) return;
      const B={id:'bail-'+l.id,numero:'BAIL-'+String(s.im.baux.length+1).padStart(3,'0'),bienId:b.id,locataireId:l.id,loyer:+l.loyer,jour:+l.jour||5,debut:l.debut||l.cree||todayISO(),caution:+l.caution||0,modeCaution:'Espèces',cree:l.cree||todayISO(),finLe:l.statut==='Parti'?todayISO():''};
      s.im.baux.push(B);
      (I.loyers||[]).filter(p=>p.locataire===l.nom).forEach(p=>s.im.loyers.push({id:p.id,bailId:B.id,mois:p.periode,montant:p.montant,date:p.date,mode:p.mode,recu:p.recu||'',cree:p.cree})); });
    s._oldDone=1;
  }
}
