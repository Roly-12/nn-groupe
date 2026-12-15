/* ===================== N&N Immobilier : nos biens en location ===================== */
const PH_LOC=['Pièce d’identité','Bail signé','Garantie / caution'];
const imById=id=>S.im.baux.find(B=>B.id===id);
const imBien=B=>S.data.nnimmo.biens.find(b=>b.id===B.bienId)||{titre:B.bienTitre||'—'};
const imLocataire=B=>S.data.nnimmo.locataires.find(l=>l.id===B.locataireId)||{nom:B.locataireNom||'—'};
const imSite=B=>imBien(B).site||defSite();
const imActif=B=>!B.finLe;
const imBienOcc=b=>S.im.baux.some(B=>B.bienId===b.id&&imActif(B));
const ymAdd=(ym,k)=>{ const [y,m]=ym.split('-').map(Number), d=new Date(y,m-1+k,1); return d.getFullYear()+'-'+pad(d.getMonth()+1); };
const ymDue=(B,ym)=>{ const [y,m]=ym.split('-').map(Number), dim=new Date(y,m,0).getDate(); return ym+'-'+pad(Math.min(dim,+B.jour||5)); };
// Mois facturés : du mois de début jusqu'au mois courant (ou jusqu'à la fin du bail)
function imMois(B,T){
  T=T||todayISO(); if(!B.debut) return [];
  const last=B.finLe&&B.finLe<T?B.finLe.slice(0,7):T.slice(0,7), out=[]; let ym=B.debut.slice(0,7);
  while(ym<=last&&out.length<600){ out.push(ym); ym=ymAdd(ym,1); } return out;
}
function imState(B,T){
  T=T||todayISO(); const P=S.im.loyers.filter(p=>p.bailId===B.id), loy=+B.loyer||0;
  const rows=imMois(B,T).map(ym=>{ const paid=sum(P.filter(p=>p.mois===ym),'montant'), due=ymDue(B,ym), reste=Math.max(0,loy-paid);
    return {ym,due,paid,reste,st:reste<1?'Payé':due<T?'Impayé':paid?'Partiel':'À venir'}; });
  const late=rows.filter(r=>r.st==='Impayé'), impaye=late.reduce((s,r)=>s+r.reste,0);
  const statut=B.finLe?'Terminé':late.length?'Impayé':'À jour';
  return {rows,late,impaye,moisRetard:late.length,paid:sum(P,'montant'),P,statut,cur:rows.find(r=>r.ym===T.slice(0,7))};
}
function imStats(prefix){
  const P=S.im.loyers.filter(p=>(p.date||'').startsWith(prefix));
  const bIn=S.im.baux.filter(B=>(B.debut||'').startsWith(prefix)), bOut=S.im.baux.filter(B=>B.cautionRendue&&(B.finLe||'').startsWith(prefix));
  return {loyers:sum(P,'montant'),nb:P.length,cautions:sum(bIn,'caution'),cautionsRendues:sum(bOut,'cautionRendue'),newB:bIn.length};
}
function imFlux(prefix){
  const s=imStats(prefix);
  return {inc:s.loyers+s.cautions,exp:s.cautionsRendues,parts:[{l:'Loyers encaissés',v:s.loyers,s:1},{l:'Cautions reçues',v:s.cautions,s:1},{l:'Cautions rendues',v:s.cautionsRendues,s:-1}]};
}
function imOccupation(){ const b=S.data.nnimmo.biens.length, o=S.data.nnimmo.biens.filter(imBienOcc).length; return {biens:b,occ:o,libres:b-o,taux:b?Math.round(o/b*100):0}; }
function imAlerts(){
  const t=todayISO(), A=[];
  S.im.baux.filter(imActif).forEach(B=>{ const st=imState(B), l=imLocataire(B);
    if(st.late.length) A.push({red:1,t:'Loyer impayé — '+l.nom,s:`${money(st.impaye)} · ${st.late.map(r=>fmtYM(r.ym)).join(', ')} · ${esc(imBien(B).titre)}`,act:'imBail',arg:B.id});
    else if(st.cur&&st.cur.st!=='Payé'&&st.cur.due<=addD(t,+S.cfg.rappelJours||3)) A.push({t:'Loyer à encaisser le '+fdate(st.cur.due)+' — '+l.nom,s:money(st.cur.reste)+' · '+esc(imBien(B).titre),act:'imBail',arg:B.id});
    if(B.fin&&B.fin>=t&&B.fin<=addD(t,30)) A.push({t:'Fin de bail le '+fdate(B.fin)+' — '+l.nom,s:esc(imBien(B).titre),act:'imBail',arg:B.id}); });
  S.data.nnimmo.biens.filter(b=>!imBienOcc(b)).forEach(b=>A.push({t:'Bien libre — '+b.titre,s:'Loyer de référence '+money(b.loyer)+' : à louer',act:'detail',arg:'nnimmo|biens|'+b.id}));
  return A;
}
function imItem(B,st){
  st=st||imState(B); const l=imLocataire(B), b=imBien(B);
  return `<button class="card item" data-s="${esc((l.nom+' '+b.titre+' '+B.numero+' '+(l.tel||'')).toLowerCase())}" data-act="imBail" data-arg="${B.id}">
    <div class="ic">${svg('immo',20)}</div>
    <div class="tx"><div class="t">${esc(l.nom)}</div><div class="s">${esc(b.titre)} · ${money(B.loyer)}/mois · le ${+B.jour||5}</div>
      ${badgeSt(st.statut)}${st.moisRetard?` <span class="badge red">${st.moisRetard} mois</span>`:''}</div>
    <div class="r ${st.impaye>=1?'neg':''}">${st.impaye>=1?money(st.impaye):'À jour'}<div class="s">${st.impaye>=1?'impayé':''}</div></div></button>`;
}
function imWaMsg(B){
  const st=imState(B), l=imLocataire(B), b=imBien(B);
  const r=st.late[0]||st.cur||st.rows[st.rows.length-1]; if(!r) return '';
  const etat=st.late.length?`est impayé depuis le ${fdate(r.due)}${st.late.length>1?` (${st.late.length} mois impayés, total ${money(st.impaye)})`:''}`:`est attendu le ${fdate(r.due)}`;
  return fillTpl(S.cfg.wa.loyer,{nom:l.nom,mois:fmtYM(r.ym),montant:money(st.late.length?st.impaye:r.reste),bien:b.titre,etat,date:fdate(r.due),numero:B.numero});
}
function imWaHTML(){
  const R=S.im.baux.filter(imActif).map(B=>({B,st:imState(B)})).filter(x=>x.st.late.length||(x.st.cur&&x.st.cur.st!=='Payé'&&x.st.cur.due<=addD(todayISO(),+S.cfg.rappelJours||3)));
  if(!R.length) return '';
  return `<h2 class="sec">Rappels WhatsApp à envoyer (${R.length})</h2><div class="list">${R.slice(0,10).map(({B,st})=>{ const l=imLocataire(B), done=B.rappel===todayISO();
    return `<div class="card item" style="cursor:default"><div class="tx"><div class="t">${esc(l.nom)}</div><div class="s" style="white-space:normal">${st.late.length?`<b style="color:var(--red)">${money(st.impaye)} impayé (${st.late.length} mois)</b>`:`${money(st.cur.reste)} attendu le ${fdate(st.cur.due)}`} · ${esc(imBien(B).titre)}</div>
      ${B.rappel?`<span class="badge ${done?'ok':''}">Rappel ${done?'envoyé aujourd’hui':'du '+fdate(B.rappel)}</span>`:''}</div>
      <button class="btn wa" style="width:auto;margin:0;padding:10px 12px" data-act="waIm" data-arg="${B.id}" aria-label="Rappel WhatsApp">${WA_ICON}</button></div>`; }).join('')}</div>`;
}
function viewImDash(){
  const ym=curYM(), oc=imOccupation(), act=S.im.baux.filter(imActif).map(B=>({B,st:imState(B)}));
  const att=act.reduce((s,x)=>s+(x.st.cur?+x.B.loyer||0:0),0), recuM=act.reduce((s,x)=>s+(x.st.cur?x.st.cur.paid:0),0);
  const last=S.im.loyers.slice().sort(byDate).reverse().slice(0,5);
  return `${backupBanner()}
  <div class="card actions" style="padding:8px">
    <button class="act" data-act="imPayNew"><span class="ic">${svg('coin')}</span>Loyer</button>
    <button class="act" data-act="imNew"><span class="ic">${svg('plus')}</span>Bail</button>
    <button class="act" data-act="newCharge" data-arg="nnimmo"><span class="ic">${svg('fuel')}</span>Charge</button>
    <button class="act" data-go="nnimmo|loyers"><span class="ic">${svg('list')}</span>Loyers du mois</button></div>
  <h2 class="sec">Situation de ${fmtYM(ym)}</h2>
  ${kpiHTML([{l:'Biens',v:oc.biens},{l:'Biens occupés',v:oc.occ},{l:'Taux d’occupation (%)',v:oc.taux},{l:'Biens libres',v:oc.libres,red:1},
    {l:'Loyers attendus ce mois',v:att,f:'money'},{l:'Loyers du mois encaissés',v:recuM,f:'money'},{l:'Loyers impayés (total)',v:act.reduce((s,x)=>s+x.st.impaye,0),f:'money',red:1},
    {l:'Cautions détenues',v:sum(act.map(x=>x.B),'caution'),f:'money'},{l:'Charges du mois',v:sum(chargesOf('nnimmo',ym),'montant'),f:'money'}])}
  ${objHTML('nnimmo')}
  ${imWaHTML()}
  ${alertsHTML(imAlerts())}
  ${sinceHTML(F_('nnimmo'))}
  <h2 class="sec">Derniers loyers encaissés</h2>
  <div class="list">${last.length?last.map(imPayItem).join(''):'<div class="card empty">Aucun loyer. Commencez par ajouter un bien, un locataire puis le bail.</div>'}</div>
  <h2 class="sec">Menus</h2>
  <div class="sub-grid">${[['loyers','Loyers du mois','coin','Qui a payé ?'],['baux','Baux','receipt',S.im.baux.length+' bail(aux)'],['biens','Biens','immo',oc.biens+' bien(s)'],
    ['locataires','Locataires','user',S.data.nnimmo.locataires.length+' locataire(s)'],['charges','Charges','fuel','Travaux, entretien…'],['bilans','Bilans','chart','Mensuel et annuel']]
    .map(([id,l,ic,s])=>`<button class="card tile" data-go="nnimmo|${id}"><div class="ic" style="background:#7A3FB0">${svg(ic)}</div><div><b>${l}</b><br><span>${s}</span></div></button>`).join('')}</div>`;
}
function viewImLoyers(){
  cur.ilm??=curYM(); const ym=cur.ilm, t=todayISO();
  const rows=S.im.baux.filter(B=>B.debut&&B.debut.slice(0,7)<=ym&&(!B.finLe||B.finLe.slice(0,7)>=ym)).map(B=>{ const paid=sum(S.im.loyers.filter(p=>p.bailId===B.id&&p.mois===ym),'montant'), due=ymDue(B,ym), reste=Math.max(0,(+B.loyer||0)-paid);
    return {B,paid,due,reste,st:reste<1?'Payé':due<t?'Impayé':paid?'Partiel':'À venir'}; });
  const att=sum(rows.map(r=>r.B),'loyer'), recu=rows.reduce((s,r)=>s+r.paid,0);
  return `<div class="field"><input type="month" value="${ym}" aria-label="Mois" onchange="NN.setIlm(this.value)"></div>
  ${kpiHTML([{l:'Attendu',v:att,f:'money'},{l:'Encaissé',v:recu,f:'money'},{l:'Reste à encaisser',v:Math.max(0,att-recu),f:'money',red:1},{l:'Taux de recouvrement (%)',v:att?Math.round(recu/att*100):0}])}
  <div class="list">${rows.length?rows.map(r=>{ const l=imLocataire(r.B), ok=r.st==='Payé';
    return `<div class="card item" style="cursor:default"><div class="ic" style="background:${ok?'var(--ok)':r.st==='Impayé'?'var(--red)':'var(--warn)'};color:#fff">${svg(ok?'receipt':'immo',18)}</div>
      <div class="tx" data-act="imBail" data-arg="${r.B.id}" style="cursor:pointer"><div class="t">${esc(l.nom)}</div><div class="s">${esc(imBien(r.B).titre)} · ${money(r.paid)} / ${money(r.B.loyer)} · éch. ${fdate(r.due)}</div>${badgeSt(r.st)}</div>
      ${ok?'':`<button class="btn" style="width:auto;margin:0 0 0 6px;padding:10px 12px" data-act="imPayMonth" data-arg="${r.B.id}|${ym}">Encaisser</button>`}
      ${!ok&&r.st!=='À venir'?`<button class="btn wa" style="width:auto;margin:0 0 0 6px;padding:10px 12px" data-act="waIm" data-arg="${r.B.id}" aria-label="Rappel WhatsApp">${WA_ICON}</button>`:''}</div>`; }).join('')
    :'<div class="card empty">Aucun bail en cours ce mois-là</div>'}</div>
  ${rows.length?'<button class="btn ghost" data-act="xlsxIm">Exporter les loyers en Excel</button>':''}`;
}
function viewImBaux(){
  cur.ibf??='En cours';
  const L=S.im.baux.map(B=>({B,st:imState(B)})).filter(x=>cur.ibf==='Tous'||(cur.ibf==='En cours'?imActif(x.B):cur.ibf==='Impayés'?imActif(x.B)&&x.st.late.length:!imActif(x.B))).sort((a,b)=>(b.B.debut||'').localeCompare(a.B.debut||''));
  return `<input id="q" class="search" type="search" placeholder="Rechercher un locataire, un bien…" oninput="NN.filter(this.value)">
  <div class="filters">${['En cours','Impayés','Terminés','Tous'].map(x=>`<button class="${cur.ibf===x?'on':''}" data-act="ibf" data-arg="${x}">${x}</button>`).join('')}</div>
  <div class="list" id="lst">${L.map(x=>imItem(x.B,x.st)).join('')}</div>
  <div class="card empty" id="emp" style="${L.length?'display:none':''}">Aucun bail.<br>Appuyez sur <b>+</b> pour louer un bien.</div>`;
}
function imPayItem(p){
  const B=imById(p.bailId);
  return `<button class="card item" data-s="${esc(((B?imLocataire(B).nom:'')+' '+(p.recu||'')).toLowerCase())}" data-act="imPayOpen" data-arg="${p.id}">
    <div class="ic">${svg('receipt',20)}</div>
    <div class="tx"><div class="t">${esc(B?imLocataire(B).nom:'—')} — ${fmtYM(p.mois)}</div><div class="s">${fdate(p.date)} · ${esc(B?imBien(B).titre:'')} · ${esc(p.mode||'')}</div></div>
    <div class="r pos">+ ${money(p.montant)}</div></button>`;
}
function bienHTML(b){
  const Bs=S.im.baux.filter(B=>B.bienId===b.id), act=Bs.find(imActif), ch=chargesOf('nnimmo').filter(c=>c.objet===b.id);
  const rec=sum(S.im.loyers.filter(p=>Bs.some(B=>B.id===p.bailId)),'montant'), dep=sum(ch,'montant');
  return `<h4>Occupation et revenus</h4><div class="card">
    <div class="row"><span>Statut</span><b>${act?badgeSt('Occupé')+' '+esc(imLocataire(act).nom):badgeSt('Libre')}</b></div>
    <div class="row"><span>Loyers encaissés (total)</span><b class="pos">${money(rec)}</b></div>
    <div class="row"><span>Charges (travaux, entretien…)</span><b class="neg">${money(dep)}</b></div>
    <div class="row"><span>Net</span><b>${money(rec-dep)}</b></div></div>
    ${act?`<button class="btn ghost" data-act="imBail" data-arg="${act.id}">Voir le bail ${esc(act.numero)}</button>`:`<button class="btn" data-act="imNewFor" data-arg="bien|${b.id}">Louer ce bien</button>`}
    ${ch.length?`<h4>Dernières charges</h4><div class="list">${ch.slice(-5).reverse().map(chargeItem).join('')}</div>`:''}
    <button class="btn ghost" data-act="newChargeObj" data-arg="nnimmo|${b.id}">+ Ajouter une charge pour ce bien</button>
    ${photosHTML('bien:'+b.id,PH_BIEN,b.titre)}`;
}
function locataireHTML(l){
  const Bs=S.im.baux.filter(B=>B.locataireId===l.id);
  return `<h4>Baux (${Bs.length})</h4><div class="list">${Bs.map(B=>imItem(B)).join('')||'<div class="card empty">Aucun bail</div>'}</div>
    <button class="btn ghost" data-act="imNewFor" data-arg="loc|${l.id}">+ Nouveau bail pour ce locataire</button>
    ${photosHTML('loc:'+l.id,PH_LOC,l.nom)}`;
}
function imForm(B,preset={}){
  const t=todayISO(), BI=S.data.nnimmo.biens, LO=S.data.nnimmo.locataires;
  if(!B&&!BI.length){ toast('Ajoutez d’abord un bien'); go('nnimmo','biens'); return; }
  const v=B?{...B}:{bienId:'',locataireId:LO.length?'':'__new',loyer:'',jour:5,debut:t,fin:'',caution:'',modeCaution:'Espèces',notes:'',...preset};
  if(!B&&v.bienId&&!v.loyer) v.loyer=BI.find(b=>b.id===v.bienId)?.loyer||'';
  const FL=[{k:'bienId',l:'Bien loué',t:'select',o:BI.map(b=>[b.id,b.titre+(imBienOcc(b)&&b.id!==B?.bienId?' (occupé)':'')]),free:1},{k:'loyer',l:'Loyer mensuel',t:'money'},{k:'jour',l:'Jour du paiement chaque mois (1 à 28)',t:'number'},
    {k:'debut',l:'Début du bail',t:'date'},{k:'fin',l:'Fin prévue (facultatif)',t:'date',noDefault:1},{k:'caution',l:'Caution versée',t:'money'},{k:'modeCaution',l:'Caution payée par',t:'select',o:MODES_PAY},{k:'notes',l:'Conditions particulières',t:'textarea'}];
  const bg=sheet(`<h3>${B?'Modifier le bail '+esc(B.numero):'Nouveau bail'}</h3>
    <div class="field"><label for="b_loc">Locataire</label><select id="b_loc"><option value="">— Choisir —</option><option value="__new" ${v.locataireId==='__new'?'selected':''}>+ Nouveau locataire</option>
      ${LO.map(l=>`<option value="${l.id}" ${l.id===v.locataireId?'selected':''}>${esc(l.nom)}</option>`).join('')}</select></div>
    <div id="b_new" style="display:${v.locataireId==='__new'?'block':'none'}"><div class="field"><label for="b_nom">Nom et prénoms</label><input id="b_nom" type="text"></div>
      <div class="two"><div class="field"><label for="b_tel">Téléphone</label><input id="b_tel" type="tel"></div><div class="field"><label for="b_pce">Pièce d’identité N°</label><input id="b_pce" type="text"></div></div></div>
    ${FL.map(fl=>fieldHTML(fl,v[fl.k],'b_')).join('')}
    <button class="btn" id="ok">Enregistrer</button><button class="btn ghost" data-act="close">Annuler</button>`);
  const _g=B?edGuard(bg,'im.baux~'+B.id,'ce bail'):null;
  bg.querySelector('#b_loc').onchange=e=>{ bg.querySelector('#b_new').style.display=e.target.value==='__new'?'block':'none'; };
  bg.querySelector('#b_bienId').onchange=e=>{ const b=BI.find(x=>x.id===e.target.value), L=bg.querySelector('#b_loyer'); if(b&&b.loyer&&!L.value) L.value=b.loyer; };
  bg.querySelector('#ok').onclick=()=>{ if(!edConfirm(_g)) return;
    const o={}; FL.forEach(fl=>o[fl.k]=readVal(fl,bg.querySelector('#b_'+fl.k)));
    let lid=bg.querySelector('#b_loc').value;
    if(!o.bienId){ toast('Choisissez le bien'); return; }
    if(!(o.loyer>0)){ toast('Indiquez le loyer'); return; }
    o.jour=Math.min(28,Math.max(1,Math.round(+o.jour||5)));
    if(lid==='__new'){ const nom=bg.querySelector('#b_nom').value.trim(); if(!nom){ toast('Nom du locataire ?'); return; }
      lid=uid(); S.data.nnimmo.locataires.push({id:lid,cree:t,nom,tel:bg.querySelector('#b_tel').value.trim(),pieceNum:bg.querySelector('#b_pce').value.trim(),profession:'',garant:'',garantTel:''}); }
    if(!lid){ toast('Choisissez le locataire'); return; }
    const busy=S.im.baux.find(x=>x.bienId===o.bienId&&imActif(x)&&x.id!==B?.id);
    if(busy&&!confirm('Ce bien est déjà loué à '+imLocataire(busy).nom+'. Continuer quand même ?')) return;
    o.locataireId=lid; o.locataireNom=S.data.nnimmo.locataires.find(l=>l.id===lid)?.nom||''; o.bienTitre=BI.find(b=>b.id===o.bienId)?.titre||'';
    let id=B?.id;
    if(B) Object.assign(B,o); else { id=uid(); S.im.baux.push({id,numero:nextNum('BAIL'),cree:t,...o}); }
    save(); closeAll(); render(); toast(B?'Bail modifié':'Bail enregistré'); imFiche(id); };
}
function imFiche(id){
  const B=imById(id); if(!B) return; const st=imState(B), l=imLocataire(B), b=imBien(B);
  sheet(`<h3>${esc(l.nom)} — ${esc(B.numero)}</h3>
    <div class="card">${[['Statut',badgeSt(st.statut)],['Bien',esc(b.titre)],['Loyer',money(B.loyer)+' / mois, le '+(+B.jour||5)],['Début',fdate(B.debut)],['Fin prévue',B.fin?fdate(B.fin):'—'],
      ['Caution',money(B.caution)],['Téléphone',esc(l.tel||'—')],['Total encaissé',money(st.paid)],['Impayé',`<span class="${st.impaye>=1?'neg':''}">${money(st.impaye)}</span>`]]
      .map(([k,v])=>`<div class="row"><span>${k}</span><b>${v}</b></div>`).join('')}</div>
    ${B.finLe?`<div class="warnbox">Bail terminé le ${fdate(B.finLe)}${B.cautionRendue?' · caution rendue : '+money(B.cautionRendue):''}${B.motifFin?' · '+esc(B.motifFin):''}</div>`:''}
    ${imActif(B)?`<button class="btn" data-act="imPayMonth" data-arg="${B.id}|${(st.late[0]||st.cur||{}).ym||curYM()}">${svg('coin',18)} Encaisser un loyer</button>`:''}
    ${imActif(B)&&(st.late.length||st.cur?.st!=='Payé')?`<button class="btn wa" data-act="waIm" data-arg="${B.id}">${WA_ICON} Rappel WhatsApp${B.rappel?' (dernier : '+fdate(B.rappel)+')':''}</button>`:''}
    ${l.tel?`<a class="btn ghost" href="tel:${esc(l.tel)}">Appeler ${esc(l.tel)}</a>`:''}
    <button class="btn ghost" data-act="imPdf" data-arg="${B.id}">Contrat de bail (PDF)</button>
    <h4>Mois par mois</h4><div class="card scroll" style="padding:8px 10px"><table class="tbl"><thead><tr><th>Mois</th><th>Échéance</th><th>Payé</th><th>Reste</th><th>État</th></tr></thead><tbody>
      ${st.rows.slice().reverse().slice(0,24).map(r=>`<tr ${r.st!=='Payé'&&imActif(B)?`data-act="imPayMonth" data-arg="${B.id}|${r.ym}" style="cursor:pointer"`:''}><td>${fmtYM(r.ym)}</td><td>${fdate(r.due)}</td><td>${num(r.paid)}</td><td class="${r.reste>=1&&r.st==='Impayé'?'neg':''}">${num(r.reste)}</td><td>${badgeSt(r.st)}</td></tr>`).join('')}</tbody></table></div>
    <h4>Paiements (${st.P.length})</h4><div class="list">${st.P.slice().sort(byDate).reverse().slice(0,24).map(imPayItem).join('')||'<div class="card empty">Aucun paiement</div>'}</div>
    ${photosHTML('bail:'+B.id,PH_BAIL,l.nom+' — '+B.numero)}
    <div class="btn2"><button class="btn ghost" data-act="imEdit" data-arg="${B.id}">Modifier</button>${imActif(B)?`<button class="btn ghost" data-act="imEnd" data-arg="${B.id}">Terminer</button>`:`<button class="btn ghost" data-act="imReopen" data-arg="${B.id}">Réactiver</button>`}</div>
    <button class="btn danger" data-act="imDel" data-arg="${B.id}">Supprimer le bail</button>`);
}
function imPayForm(B,ym,p){
  const st=imState(B), r=st.rows.find(x=>x.ym===ym), loy=+B.loyer||0;
  const v=p?{...p}:{mois:ym||curYM(),montant:r?r.reste||loy:loy,date:todayISO(),mode:'Espèces'};
  const months=[...new Set([...st.rows.map(x=>x.ym),ymAdd(curYM(),1),ymAdd(curYM(),2),v.mois])].sort();
  const FL=[{k:'mois',l:'Mois payé',t:'select',o:months.map(m=>{ const x=st.rows.find(z=>z.ym===m); return [m,fmtYM(m)+(x?' — '+(x.reste<1?'payé':'reste '+money(x.reste)):' (d’avance)')]; })},
    {k:'montant',l:'Montant reçu',t:'money'},{k:'date',l:'Date du paiement',t:'date'},{k:'mode',l:'Mode',t:'select',o:MODES_PAY}];
  const bg=sheet(`<h3>${p?'Modifier le paiement':'Loyer — '+esc(imLocataire(B).nom)}</h3>
    <div class="preview">Loyer : <b>${money(loy)}</b>${st.impaye>=1?` · impayé total : <b style="color:var(--red)">${money(st.impaye)}</b>`:''}${p?'':'<br>Si le montant couvre plusieurs mois, il est réparti automatiquement sur les mois suivants.'}</div>
    ${FL.map(fl=>fieldHTML(fl,v[fl.k],'y_')).join('')}<button class="btn" id="ok">Enregistrer</button><button class="btn ghost" data-act="close">Annuler</button>`);
  bg.querySelector('#ok').onclick=()=>{ const o={}; FL.forEach(fl=>o[fl.k]=readVal(fl,bg.querySelector('#y_'+fl.k)));
    if(!(o.montant>0)){ toast('Indiquez le montant'); return; }
    if(p){ Object.assign(S.im.loyers.find(z=>z.id===p.id),o); save(); closeAll(); render(); toast('Paiement modifié'); imPayOpen(p.id); return; }
    let rest=o.montant, m=o.mois, first=null, n=0;
    while(rest>=1&&n<36){ const paid=sum(S.im.loyers.filter(x=>x.bailId===B.id&&x.mois===m),'montant'), part=n===0?Math.min(rest,Math.max(loy-paid,0)||rest):Math.min(rest,Math.max(0,loy-paid));
      if(part>=1){ const id=uid(); S.im.loyers.push({id,bailId:B.id,mois:m,montant:part,date:o.date,mode:o.mode,recu:nextNum('QUIT'),cree:todayISO(),by:meName()}); first??=id; rest-=part; }
      m=ymAdd(m,1); n++; if(loy<1) break; }
    save(); closeAll(); render(); toast(n>1&&first?'Paiement réparti sur '+n+' mois':'Loyer enregistré'); if(first) imPayOpen(first); };
}
function imReceipt(p){ const B=imById(p.bailId), b=B?imBien(B):{};
  return {num:p.recu,f:F_('nnimmo'),title:'Quittance de loyer',date:p.date,from:B?imLocataire(B).nom:'—',total:+p.montant||0,
    lines:[['Bien loué',b.titre],['Adresse',b.adresse],['Période',fmtYM(p.mois)],['Loyer mensuel',B?money(B.loyer):''],['Payé le',fdate(p.date)],['Mode de paiement',p.mode]],
    note:B&&+p.montant<+B.loyer?'Paiement partiel : reste '+money(Math.max(0,(+B.loyer||0)-sum(S.im.loyers.filter(x=>x.bailId===B.id&&x.mois===p.mois),'montant')))+' pour ce mois.':'',
    sigs:['Signature du locataire','Pour N&N Immobilier']}; }
function imPayOpen(id){
  const p=S.im.loyers.find(z=>z.id===id); if(!p) return;
  showReceipt(imReceipt(p));
  [...document.querySelectorAll('.sheet')].pop().insertAdjacentHTML('beforeend',`<div class="btn2"><button class="btn ghost" data-act="imPayEdit" data-arg="${p.id}">Modifier</button><button class="btn danger" data-act="imPayDel" data-arg="${p.id}">Supprimer</button></div>`);
}
function imPdfHTML(B){
  const l=imLocataire(B), b=imBien(B), co=S.contacts.nnimmo||{}, art=(t,p)=>`<h5>${t}</h5><p>${p}</p>`;
  return `<div class="pd pd-c">${pdHead('N&N IMMOBILIER - filiale de N&N Groupe','Bail N° '+B.numero)}
    <div class="pd-bar"><span>CONTRAT DE BAIL À USAGE D’HABITATION</span><span>${esc(b.site||'')}, le ${fdate(B.debut)}</span></div>
    <div class="pd-sec">Entre</div><p>N&amp;N Immobilier, filiale de N&amp;N Groupe, représentée par ${esc(co.responsable||'................................')}, ci-après « le bailleur »,</p>
    <div class="pd-sec">Et</div>
    <div class="pd-g"><div class="pd-f"><span>Nom et prénoms</span><b>${esc(l.nom)}</b></div><div class="pd-f"><span>Téléphone</span><b>${esc(l.tel||'')}</b></div>
      <div class="pd-f"><span>Pièce d’identité n°</span><b>${esc(l.pieceNum||'')}</b></div><div class="pd-f"><span>Profession</span><b>${esc(l.profession||'')}</b></div>
      <div class="pd-f"><span>Garant</span><b>${esc([l.garant,l.garantTel].filter(Boolean).join(' — '))}</b></div></div>
    <p>ci-après « le locataire ».</p>
    ${art('Article 1 — Désignation','Le bailleur loue au locataire : '+esc(b.titre||'')+(b.categorie?' ('+esc(b.categorie)+(b.pieces?', '+b.pieces+' pièce(s)':'')+')':'')+(b.adresse?', situé '+esc(b.adresse):'')+(b.site?' à '+esc(b.site):'')+'.')}
    ${art('Article 2 — Durée',B.fin?'Le bail prend effet le '+fdate(B.debut)+' et prend fin le '+fdate(B.fin)+', renouvelable d’accord parties.':'Le bail prend effet le '+fdate(B.debut)+' pour une durée indéterminée. Chaque partie peut y mettre fin avec un préavis d’un mois.')}
    ${art('Article 3 — Loyer','Le loyer mensuel est fixé à <b>'+money(B.loyer)+'</b>, payable d’avance au plus tard le '+(+B.jour||5)+' de chaque mois. Chaque paiement donne lieu à une quittance.')}
    ${art('Article 4 — Caution','Le locataire verse une caution de <b>'+money(B.caution)+'</b>, restituée à son départ après état des lieux, déduction faite des loyers impayés et des réparations locatives.')}
    ${art('Article 5 — Obligations du locataire','Le locataire paie le loyer et ses consommations (eau, électricité) à temps, entretient les lieux, n’effectue aucune transformation sans accord écrit et ne sous-loue pas.')}
    ${art('Article 6 — Résiliation','À défaut de paiement de deux mois de loyer, ou en cas de manquement grave, le bail peut être résilié après mise en demeure restée sans effet.')}
    ${B.notes?art('Conditions particulières',esc(B.notes)):''}
    <div class="pd-sig"><div><b>Le locataire (lu et approuvé)</b></div><div><b>Pour N&amp;N Immobilier</b></div></div>${pdFoot()}</div>`;
}
Object.assign(ACTM,{
  imBail:id=>{ closeAll(); imFiche(id); },
  imNew:()=>imForm(),
  imNewFor:a=>{ const [k,id]=a.split('|'); closeAll(); imForm(null,k==='bien'?{bienId:id}:{locataireId:id}); },
  imEdit:id=>{ closeAll(); imForm(imById(id)); },
  imPdf:id=>printDoc(imPdfHTML(imById(id)),'Bail '+imById(id).numero),
  imDel:id=>{ const B=imById(id); if(S.im.loyers.some(p=>p.bailId===id)&&!confirm('Ce bail a des loyers enregistrés, qui seront aussi supprimés (ils iront dans la corbeille). Continuer ?')) return;
    if(!confirm('Supprimer le bail '+B.numero+' ?')) return;
    S.im.loyers=S.im.loyers.filter(p=>p.bailId!==id); S.im.baux=S.im.baux.filter(x=>x.id!==id); save(); closeAll(); render(); toast('Bail supprimé'); },
  imEnd:id=>{ const B=imById(id), st=imState(B);
    const bg=sheet(`<h3>Fin du bail ${esc(B.numero)}</h3>
      <div class="field"><label for="e_d">Date de départ</label><input id="e_d" type="date" value="${todayISO()}"></div>
      <div class="field"><label for="e_c">Caution rendue (sur ${money(B.caution)}${st.impaye>=1?', impayés : '+money(st.impaye):''})</label><input id="e_c" type="number" inputmode="decimal" value="${Math.max(0,(+B.caution||0)-st.impaye)}"></div>
      <div class="field"><label for="e_m">Observation (état des lieux…)</label><input id="e_m" type="text"></div>
      <button class="btn" id="ok">Terminer le bail</button><button class="btn ghost" data-act="close">Annuler</button>`);
    bg.querySelector('#ok').onclick=()=>{ B.finLe=bg.querySelector('#e_d').value||todayISO(); B.cautionRendue=+bg.querySelector('#e_c').value||0; B.motifFin=bg.querySelector('#e_m').value.trim();
      save(); closeAll(); render(); toast('Bail terminé : le bien est de nouveau libre'); imFiche(id); }; },
  imReopen:id=>{ const B=imById(id); if(!confirm('Réactiver ce bail ?')) return; B.finLe=''; B.cautionRendue=0; save(); closeAll(); render(); imFiche(id); },
  imPayNew:()=>{ const A=S.im.baux.filter(imActif); if(!A.length){ toast('Aucun bail en cours'); return; }
    if(A.length===1){ const st=imState(A[0]); return imPayForm(A[0],(st.late[0]||st.cur||{}).ym); }
    const bg=sheet(`<h3>Loyer de quel locataire ?</h3><div class="list">${A.map(B=>imItem(B)).join('')}</div>`);
    bg.querySelectorAll('[data-act="imBail"]').forEach(b=>{ const B=imById(b.dataset.arg), st=imState(B); b.dataset.act='imPayMonth'; b.dataset.arg+='|'+((st.late[0]||st.cur||{}).ym||curYM()); }); },
  imPayMonth:a=>{ const [id,ym]=a.split('|'); closeAll(); imPayForm(imById(id),ym); },
  imPayOpen:id=>imPayOpen(id),
  imPayEdit:id=>{ const p=S.im.loyers.find(z=>z.id===id); closeAll(); imPayForm(imById(p.bailId),p.mois,p); },
  imPayDel:id=>{ if(!confirm('Supprimer ce paiement de loyer ?')) return; S.im.loyers=S.im.loyers.filter(z=>z.id!==id); save(); closeAll(); render(); toast('Paiement supprimé'); },
  waIm:id=>{ const B=imById(id), l=imLocataire(B);
    waSheet(l.tel,imWaMsg(B),()=>{ B.rappel=todayISO(); save(); render(); toast('Rappel noté'); },'Rappel WhatsApp — '+l.nom); },
  ibf:v=>{ cur.ibf=v; keepNav(); render(); },
});
Object.assign(NNM,{ setIlm:v=>{ if(v){ cur.ilm=v; keepNav(); render(); } } });
FABM.imbaux=()=>imForm(); FABM.imloyers=()=>ACTM.imPayNew();
// Photos : rouvrir la bonne fiche après un ajout
function reopenOwnerX(k,id){
  if(k==='moto') return openDetail('nntrans','motos',id);
  if(k==='chauf') return openDetail('nntrans','chauffeurs',id);
  if(k==='tm') return tmFiche(id);
  if(k==='bien') return openDetail('nnimmo','biens',id);
  if(k==='loc') return openDetail('nnimmo','locataires',id);
  if(k==='bail') return imFiche(id);
  if(k==='charge') return chargeFiche(id);
  if(k==='pla') return paFiche(id);
}
