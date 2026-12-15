/* ===================== N&N Participations : nos investissements dans d'autres structures ===================== */
// On ne gère pas l'activité de la structure : seulement l'argent placé, les retours attendus et les retours reçus.
const PH_PLA=['Convention / contrat signé','Reçu de versement','Autre document'];
const PA_IN=['Bénéfice reçu','Capital récupéré'], PA_OUT=['Mise de fonds','Apport complémentaire','Frais'];
const PA_LBL={'Mise de fonds':'Mise de fonds (argent placé)','Apport complémentaire':'Apport complémentaire','Frais':'Frais liés au placement','Bénéfice reçu':'Bénéfice reçu','Capital récupéré':'Capital récupéré'};
const PA_RET={fixe:'Montant fixe connu',pct:'Pourcentage du montant placé',part:'Part des bénéfices (pas encore calculé)',inconnu:'À déterminer'};
const paById=id=>S.pa.placements.find(P=>P.id===id);
const paMv=P=>S.pa.mvts.filter(m=>m.placementId===P.id);
function paState(P,T){
  T=T||todayISO(); const M=paMv(P), by=t=>sum(M.filter(m=>m.type===t),'montant');
  const investi=by('Mise de fonds')+by('Apport complémentaire'), frais=by('Frais'), benef=by('Bénéfice reçu'), recup=by('Capital récupéré');
  const attendu=P.retour==='fixe'?+P.attendu||0:P.retour==='pct'?investi*(+P.attendu||0)/100:null;
  const resteCap=Math.max(0,investi-recup), resteBenef=attendu==null?null:Math.max(0,attendu-benef);
  const gain=benef+Math.max(0,recup-investi)-frais, net=benef+recup-investi-frais;
  const roi=investi?gain/investi*100:0;
  const clos=!!P.closLe, retard=!clos&&P.echeance&&P.echeance<T&&(resteCap>=1||(resteBenef!=null&&resteBenef>=1));
  const statut=clos?(P.perte>=1?'Clôturé (perte)':'Clôturé'):retard?'Retour en retard':benef>0||recup>0?'Rapporte':'En cours';
  const jours=P.echeance?daysBetween(T,P.echeance):null, pct=attendu!=null&&investi+attendu?Math.min(100,Math.round((recup+benef)/(investi+attendu)*100)):investi?Math.min(100,Math.round(recup/investi*100)):0;
  return {M,investi,frais,benef,recup,attendu,resteCap,resteBenef,gain,net,roi,clos,retard,statut,jours,pct,last:M.filter(m=>PA_IN.includes(m.type)).map(m=>m.date).sort().pop()||''};
}
Object.assign(ST_CLS,{'Rapporte':'ok','Retour en retard':'red','Clôturé (perte)':'red'});
function paStats(prefix){
  const M=S.pa.mvts.filter(m=>(m.date||'').startsWith(prefix)), by=t=>sum(M.filter(m=>m.type===t),'montant');
  return {place:by('Mise de fonds')+by('Apport complémentaire'),frais:by('Frais'),benef:by('Bénéfice reçu'),recup:by('Capital récupéré'),newP:S.pa.placements.filter(P=>(P.date||'').startsWith(prefix)).length};
}
function paFlux(prefix){
  const s=paStats(prefix);
  return {inc:s.benef+s.recup,exp:s.place+s.frais,parts:[{l:'Bénéfices reçus',v:s.benef,s:1},{l:'Capital récupéré',v:s.recup,s:1},{l:'Argent placé',v:s.place,s:-1},{l:'Frais liés aux placements',v:s.frais,s:-1}]};
}
function paAlerts(){
  const t=todayISO(), A=[];
  S.pa.placements.filter(P=>!P.closLe).forEach(P=>{ const st=paState(P);
    if(st.retard) A.push({red:1,t:P.structure+' — retour attendu depuis le '+fdate(P.echeance),s:`${money(st.resteCap)} de capital${st.resteBenef?` + ${money(st.resteBenef)} de bénéfice`:''} pas encore reçus`,act:'pa',arg:P.id});
    else if(P.echeance&&st.jours!=null&&st.jours<=7) A.push({t:P.structure+' — retour prévu le '+fdate(P.echeance),s:st.attendu!=null?money(st.resteCap+(st.resteBenef||0))+' attendus':'Montant du bénéfice à déterminer',act:'pa',arg:P.id});
    if(P.prochain&&P.prochain<=addD(t,3)) A.push({red:P.prochain<t,t:P.structure+' — point prévu le '+fdate(P.prochain),s:P.prochainNote||'Faire le point / récupérer le bénéfice',act:'pa',arg:P.id}); });
  return A;
}
function paItem(P,st){
  st=st||paState(P);
  return `<button class="card item" data-s="${esc((P.structure+' '+P.numero+' '+(P.secteur||'')+' '+(P.contact||'')).toLowerCase())}" data-act="pa" data-arg="${P.id}">
    <div class="ic">${svg('stake',20)}</div>
    <div class="tx"><div class="t">${esc(P.structure)}</div><div class="s">${esc(P.numero)} · placé ${money(st.investi)} · ${P.echeance?'retour '+fdate(P.echeance):'sans échéance'}</div>
      <div class="prog"><i style="width:${st.pct}%"></i></div>${badgeSt(st.statut)} ${st.attendu==null?'<span class="badge warn">Bénéfice à déterminer</span>':''}</div>
    <div class="r ${st.gain<0?'neg':'pos'}">${money(st.benef)}<div class="s">bénéfice reçu</div></div></button>`;
}
function paMvItem(m){
  const P=paById(m.placementId), out=PA_OUT.includes(m.type);
  return `<button class="card item" data-s="${esc(((P?.structure||'')+' '+m.type+' '+(m.recu||'')).toLowerCase())}" data-act="paMv" data-arg="${m.id}">
    <div class="ic">${svg(out?'hand':'coin',20)}</div>
    <div class="tx"><div class="t">${esc(PA_LBL[m.type]||m.type)} — ${esc(P?.structure||'—')}</div><div class="s">${fdate(m.date)} · ${esc(m.mode||'')}${m.note?' · '+esc(m.note):''}</div></div>
    <div class="r ${out?'neg':'pos'}">${out?'− ':'+ '}${money(m.montant)}</div></button>`;
}
function viewPaDash(){
  const ym=curYM(), L=S.pa.placements.map(P=>({P,st:paState(P)})), act=L.filter(x=>!x.P.closLe), ms=paStats(ym), all=paStats('');
  const inv=act.reduce((s,x)=>s+x.st.resteCap,0), att=act.reduce((s,x)=>s+(x.st.resteBenef||0),0), nbInconnu=act.filter(x=>x.st.attendu==null).length;
  const gainT=L.reduce((s,x)=>s+x.st.gain,0), invT=L.reduce((s,x)=>s+x.st.investi,0);
  const last=S.pa.mvts.slice().sort(byDate).reverse().slice(0,5);
  return `${backupBanner()}
  <div class="card actions" style="padding:8px">
    <button class="act" data-act="paNew"><span class="ic">${svg('plus')}</span>Placement</button>
    <button class="act" data-act="paRetNew"><span class="ic">${svg('coin')}</span>Retour reçu</button>
    <button class="act" data-act="newCharge" data-arg="nnpart"><span class="ic">${svg('fuel')}</span>Charge</button>
    <button class="act" data-go="nnpart|placements"><span class="ic">${svg('list')}</span>Placements</button></div>
  <h2 class="sec">Situation au ${fdate(todayISO())}</h2>
  ${kpiHTML([{l:'Placements en cours',v:act.length},{l:'Argent placé encore dehors',v:inv,f:'money'},{l:'Bénéfices attendus (connus)',v:att,f:'money'},{l:'Placements au bénéfice à déterminer',v:nbInconnu},
    {l:'Bénéfices reçus ce mois',v:ms.benef,f:'money'},{l:'Capital récupéré ce mois',v:ms.recup,f:'money'},{l:'Argent placé ce mois',v:ms.place,f:'money'},
    {l:'Retours en retard',v:act.filter(x=>x.st.retard).reduce((s,x)=>s+x.st.resteCap+(x.st.resteBenef||0),0),f:'money',red:1},
    {l:'Gain total réalisé',v:gainT,f:'money'},{l:'Rendement moyen (%)',v:invT?Math.round(gainT/invT*1000)/10:0}])}
  ${objHTML('nnpart')}
  ${alertsHTML(paAlerts())}
  ${sinceHTML(F_('nnpart'))}
  <h2 class="sec">Derniers mouvements</h2>
  <div class="list">${last.length?last.map(paMvItem).join(''):'<div class="card empty">Aucun mouvement. Appuyez sur « Placement » pour enregistrer un premier investissement.</div>'}</div>
  <h2 class="sec">Menus</h2>
  <div class="sub-grid">${[['placements','Placements','stake',S.pa.placements.length+' placement(s)'],['mouvements','Entrées et sorties','swap',S.pa.mvts.length+' mouvement(s)'],['charges','Charges','fuel','Déplacements, frais…'],['bilans','Bilans','chart','Mensuel et annuel']]
    .map(([id,l,ic,s])=>`<button class="card tile" data-go="nnpart|${id}"><div class="ic" style="background:${F_('nnpart').color}">${svg(ic)}</div><div><b>${l}</b><br><span>${s}</span></div></button>`).join('')}</div>`;
}
function viewPaPlacements(){
  cur.paf??='En cours';
  const L=S.pa.placements.map(P=>({P,st:paState(P)})).filter(x=>cur.paf==='Tous'||(cur.paf==='En cours'?!x.P.closLe:cur.paf==='En retard'?x.st.retard:!!x.P.closLe)).sort((a,b)=>(b.P.date||'').localeCompare(a.P.date||''));
  return `<input id="q" class="search" type="search" placeholder="Rechercher une structure, un n°…" oninput="NN.filter(this.value)">
  <div class="filters">${['En cours','En retard','Clôturés','Tous'].map(x=>`<button class="${cur.paf===x?'on':''}" data-act="paf" data-arg="${x}">${x}</button>`).join('')}</div>
  ${kpiHTML([{l:'Total placé',v:L.reduce((s,x)=>s+x.st.investi,0),f:'money'},{l:'Bénéfices reçus',v:L.reduce((s,x)=>s+x.st.benef,0),f:'money'}])}
  <div class="list" id="lst">${L.map(x=>paItem(x.P,x.st)).join('')}</div>
  <div class="card empty" id="emp" style="${L.length?'display:none':''}">Aucun placement${cur.paf!=='Tous'?' dans ce filtre':''}.<br>Appuyez sur <b>+</b> pour enregistrer l’argent placé dans une structure.</div>
  ${L.length?'<button class="btn ghost" data-act="xlsxPa">Exporter en Excel</button>':''}`;
}
function viewPaMvts(){
  cur.pam??=curYM();
  const L=S.pa.mvts.filter(m=>(m.date||'').startsWith(cur.pam)).sort(byDate).reverse();
  const inc=sum(L.filter(m=>PA_IN.includes(m.type)),'montant'), out=sum(L.filter(m=>PA_OUT.includes(m.type)),'montant');
  return `<div class="two"><div class="field" style="margin:0"><input type="month" aria-label="Mois" value="${cur.pam}" onchange="NN.setPam(this.value)"></div>
    <button class="btn ghost" style="margin:0" data-act="pamAll">${cur.pam?'Tous les mois':'Ce mois-ci'}</button></div>
  ${kpiHTML([{l:'Entrées (retours)',v:inc,f:'money'},{l:'Sorties (placé + frais)',v:out,f:'money'}])}
  <h2 class="sec">${L.length} mouvement(s)${cur.pam?' — '+fmtYM(cur.pam):''}</h2>
  <input id="q" class="search" type="search" placeholder="Rechercher…" oninput="NN.filter(this.value)">
  <div class="list" id="lst">${L.map(paMvItem).join('')}</div>
  <div class="card empty" id="emp" style="${L.length?'display:none':''}">Aucun mouvement.</div>`;
}
function paForm(P){
  const t=todayISO(), v=P?{...P}:{structure:'',secteur:'',contact:'',tel:'',date:t,montant:'',mode:'Espèces',site:defSite(),retour:'fixe',attendu:'',echeance:'',frequence:'À l’échéance',prochain:'',prochainNote:'',notes:''};
  const FL=[{k:'structure',l:'Structure où l’argent est placé'},{k:'secteur',l:'Activité de la structure (commerce, agriculture…)'},{k:'contact',l:'Personne à contacter'},{k:'tel',l:'Téléphone',t:'tel'},
    ...(P?[]:[{k:'date',l:'Date du placement',t:'date'},{k:'montant',l:'Montant placé',t:'money'},{k:'mode',l:'Payé par',t:'select',o:MODES_PAY}]),
    {k:'site',l:'Site',t:'select',o:SITES},{k:'retour',l:'Bénéfice attendu',t:'select',o:Object.entries(PA_RET)},{k:'attendu',l:'Montant du bénéfice attendu',t:'money'},
    {k:'echeance',l:'Date de retour prévue (facultatif)',t:'date',noDefault:1},{k:'frequence',l:'Les bénéfices arrivent',t:'select',o:['À l’échéance','Chaque mois','Chaque semaine','Irrégulièrement']},
    {k:'prochain',l:'Prochain point à faire (facultatif)',t:'date',noDefault:1},{k:'prochainNote',l:'Objet du prochain point'},{k:'notes',l:'Conditions de l’accord',t:'textarea'}];
  const bg=sheet(`<h3>${P?'Modifier le placement '+esc(P.numero):'Nouveau placement'}</h3>${FL.map(fl=>fieldHTML(fl,v[fl.k],'a_')).join('')}<div class="preview" id="aprev"></div>
    <button class="btn" id="ok">Enregistrer</button><button class="btn ghost" data-act="close">Annuler</button>`);
  const _g=P?edGuard(bg,'pa.placements~'+P.id,'ce placement'):null;
  const val=k=>bg.querySelector('#a_'+k)?.value, upd=()=>{ const r=val('retour'), f=bg.querySelector('#a_attendu').closest('.field');
    f.style.display=r==='fixe'||r==='pct'?'':'none'; f.querySelector('label').textContent=r==='pct'?'Pourcentage attendu (%)':'Montant du bénéfice attendu ('+S.settings.currency+')';
    const m=P?paState(P).investi:+val('montant')||0, a=+val('attendu')||0;
    bg.querySelector('#aprev').innerHTML=r==='fixe'&&m?`Retour total attendu : <b>${money(m+a)}</b> (rendement ${Math.round(a/m*1000)/10} %).`:r==='pct'&&m?`Bénéfice attendu : <b>${money(m*a/100)}</b> · retour total <b>${money(m+m*a/100)}</b>.`:r==='part'||r==='inconnu'?'Le bénéfice sera saisi quand il sera connu, au fur et à mesure des retours reçus.':''; };
  bg.addEventListener('input',upd); bg.addEventListener('change',upd); upd();
  bg.querySelector('#ok').onclick=()=>{ if(!edConfirm(_g)) return;
    const o={}; FL.forEach(fl=>o[fl.k]=readVal(fl,bg.querySelector('#a_'+fl.k)));
    if(!o.structure){ toast('Nom de la structure ?'); return; }
    if(!P&&!(o.montant>0)){ toast('Indiquez le montant placé'); return; }
    if(o.retour!=='fixe'&&o.retour!=='pct') o.attendu='';
    let id=P?.id;
    if(P) Object.assign(P,o);
    else { id=uid(); const {montant,mode,...rest}=o; S.pa.placements.push({id,numero:nextNum('PLA'),cree:t,...rest});
      S.pa.mvts.push({id:uid(),placementId:id,type:'Mise de fonds',date:o.date,montant,mode,recu:nextNum('PLA-S'),cree:t,by:meName()}); }
    save(); closeAll(); render(); toast(P?'Placement modifié':'Placement enregistré'); paFiche(id); };
}
function paMvForm(P,type,m){
  const st=paState(P);
  const def=type==='Bénéfice reçu'?(st.resteBenef||''):type==='Capital récupéré'?st.resteCap:'';
  const v=m?{...m}:{type:type||'Bénéfice reçu',date:todayISO(),montant:def,mode:'Espèces',note:''};
  const types=m?.type==='Mise de fonds'?['Mise de fonds']:['Bénéfice reçu','Capital récupéré','Apport complémentaire','Frais'];
  const FL=[{k:'type',l:'Type',t:'select',o:types.map(x=>[x,PA_LBL[x]])},{k:'date',l:'Date',t:'date'},{k:'montant',l:'Montant',t:'money'},{k:'mode',l:'Mode',t:'select',o:MODES_PAY},{k:'note',l:'Note (ex. : bénéfice de mars)'}];
  const bg=sheet(`<h3>${m?'Modifier le mouvement':'Mouvement — '+esc(P.structure)}</h3>
    <div class="preview">Placé : <b>${money(st.investi)}</b> · capital à récupérer : <b>${money(st.resteCap)}</b>${st.attendu!=null?` · bénéfice attendu restant : <b>${money(st.resteBenef)}</b>`:' · bénéfice à déterminer'}</div>
    ${FL.map(fl=>fieldHTML(fl,v[fl.k],'w_')).join('')}<button class="btn" id="ok">Enregistrer</button><button class="btn ghost" data-act="close">Annuler</button>`);
  bg.querySelector('#ok').onclick=()=>{ const o={}; FL.forEach(fl=>o[fl.k]=readVal(fl,bg.querySelector('#w_'+fl.k)));
    if(!(o.montant>0)){ toast('Indiquez le montant'); return; }
    if(m) Object.assign(S.pa.mvts.find(z=>z.id===m.id),o);
    else S.pa.mvts.push({id:uid(),placementId:P.id,recu:nextNum(PA_IN.includes(o.type)?'PLA-E':'PLA-S'),cree:todayISO(),by:meName(),...o});
    save(); closeAll(); render(); toast('Mouvement enregistré'); paFiche(P.id); };
}
function paFiche(id){
  const P=paById(id); if(!P) return; const st=paState(P);
  sheet(`<h3>${esc(P.structure)} — ${esc(P.numero)}</h3>
    <div class="card">${[['Statut',badgeSt(st.statut)],['Activité',esc(P.secteur||'—')],['Date du placement',fdate(P.date)],['Contact',esc([P.contact,P.tel].filter(Boolean).join(' · ')||'—')],
      ['Bénéfice attendu',st.attendu==null?esc(PA_RET[P.retour]):money(st.attendu)+(P.retour==='pct'?' ('+num(P.attendu,2)+' %)':'')],['Retour prévu',P.echeance?fdate(P.echeance)+(st.jours!=null&&!st.clos?(st.jours>=0?' (dans '+st.jours+' j)':' (dépassé de '+(-st.jours)+' j)'):''):'—'],
      ['Les bénéfices arrivent',esc(P.frequence||'')],['Prochain point',P.prochain?fdate(P.prochain)+(P.prochainNote?' — '+esc(P.prochainNote):''):'—']]
      .map(([l,v])=>`<div class="row"><span>${l}</span><b>${v}</b></div>`).join('')}</div>
    <h4>L’argent</h4><div class="card">
      <div class="row"><span>Argent placé</span><b class="neg">${money(st.investi)}</b></div>
      ${st.frais?`<div class="row"><span>Frais</span><b class="neg">${money(st.frais)}</b></div>`:''}
      <div class="row"><span>Capital récupéré</span><b class="pos">${money(st.recup)}</b></div>
      <div class="row"><span>Bénéfices reçus</span><b class="pos">${money(st.benef)}</b></div>
      <div class="row"><span>Capital encore dehors</span><b>${money(st.resteCap)}</b></div>
      ${st.attendu!=null?`<div class="row"><span>Bénéfice attendu restant</span><b>${money(st.resteBenef)}</b></div>`:''}
      <div class="row"><span><b style="color:var(--text)">Gain réalisé à ce jour</b></span><b class="${st.gain<0?'neg':'pos'}">${money(st.gain)} (${num(st.roi,1)} %)</b></div>
      <div class="prog"><i style="width:${st.pct}%"></i></div></div>
    ${P.closLe?`<div class="${P.perte>=1?'warnbox':'card'}" style="font-size:14px">Placement clôturé le ${fdate(P.closLe)}${P.perte>=1?' · perte de '+money(P.perte):''}${P.closNote?' · '+esc(P.closNote):''}</div>`:''}
    ${!P.closLe?`<div class="btn2"><button class="btn" data-act="paRet" data-arg="${P.id}|Bénéfice reçu">Bénéfice reçu</button><button class="btn" data-act="paRet" data-arg="${P.id}|Capital récupéré">Capital récupéré</button></div>
      <div class="btn2"><button class="btn ghost" data-act="paRet" data-arg="${P.id}|Apport complémentaire">Ajouter des fonds</button><button class="btn ghost" data-act="paRet" data-arg="${P.id}|Frais">Frais</button></div>`:''}
    ${P.tel&&!P.closLe&&(st.retard||P.prochain)?`<button class="btn wa" data-act="waPa" data-arg="${P.id}">${WA_ICON} Message WhatsApp à ${esc(P.contact||P.structure)}</button>`:''}
    ${P.tel?`<a class="btn ghost" href="tel:${esc(P.tel)}">Appeler ${esc(P.tel)}</a>`:''}
    <button class="btn ghost" data-act="paPdf" data-arg="${P.id}">Relevé du placement (PDF)</button>
    ${P.notes?`<h4>Conditions de l’accord</h4><div class="card" style="font-size:14px;white-space:pre-wrap">${esc(P.notes)}</div>`:''}
    <h4>Mouvements (${st.M.length})</h4><div class="list">${st.M.slice().sort(byDate).reverse().map(paMvItem).join('')}</div>
    ${photosHTML('pla:'+P.id,PH_PLA,P.structure+' — '+P.numero)}
    <div class="btn2"><button class="btn ghost" data-act="paEdit" data-arg="${P.id}">Modifier</button>${P.closLe?`<button class="btn ghost" data-act="paReopen" data-arg="${P.id}">Rouvrir</button>`:`<button class="btn ghost" data-act="paClose" data-arg="${P.id}">Clôturer</button>`}</div>
    <button class="btn danger" data-act="paDel" data-arg="${P.id}">Supprimer le placement</button>`);
}
function paPdfHTML(P){
  const st=paState(P); let solde=0;
  const rows=st.M.slice().sort(byDate).map(m=>{ const s=PA_IN.includes(m.type)?1:-1; solde+=s*(+m.montant||0); return [fdate(m.date),esc(PA_LBL[m.type]||m.type),esc(m.note||''),s<0?num(m.montant):'',s>0?num(m.montant):'',num(solde)]; });
  return `<div class="pd">${pdHead('N&N PARTICIPATIONS - filiale de N&N Groupe','Placement N° '+P.numero)}
    <div class="pd-bar"><span>RELEVÉ DU PLACEMENT — ${esc(P.structure.toUpperCase())}</span><span>Au ${fdate(todayISO())}</span></div>
    <div class="pd-g"><div class="pd-f"><span>Structure</span><b>${esc(P.structure)}</b></div><div class="pd-f"><span>Activité</span><b>${esc(P.secteur||'')}</b></div>
      <div class="pd-f"><span>Contact</span><b>${esc([P.contact,P.tel].filter(Boolean).join(' — '))}</b></div><div class="pd-f"><span>Date du placement</span><b>${fdate(P.date)}</b></div>
      <div class="pd-f"><span>Bénéfice attendu</span><b>${st.attendu==null?esc(PA_RET[P.retour]):money(st.attendu)}</b></div><div class="pd-f"><span>Retour prévu</span><b>${P.echeance?fdate(P.echeance):'—'}</b></div></div>
    <div class="pd-sec">Mouvements</div>${pdTable(['Date','Opération','Note','Sortie','Entrée','Solde'],rows,[3,4,5])}
    <div class="pd-tot"><span>Argent placé</span><b>${money(st.investi)}</b></div><div class="pd-tot"><span>Capital récupéré</span><b>${money(st.recup)}</b></div>
    <div class="pd-tot"><span>Bénéfices reçus</span><b>${money(st.benef)}</b></div><div class="pd-tot"><span>Gain réalisé</span><b>${money(st.gain)} (${num(st.roi,1)} %)</b></div>
    ${P.notes?`<p class="pd-note"><b>Conditions :</b> ${esc(P.notes)}</p>`:''}
    <div class="pd-sig"><div><b>Pour la structure</b></div><div><b>Pour N&amp;N Participations</b></div></div>${pdFoot()}</div>`;
}
Object.assign(ACTM,{
  pa:id=>{ closeAll(); paFiche(id); }, paNew:()=>paForm(), paEdit:id=>{ closeAll(); paForm(paById(id)); },
  paf:v=>{ cur.paf=v; keepNav(); render(); }, pamAll:()=>{ cur.pam=cur.pam?'':curYM(); keepNav(); render(); },
  paRet:a=>{ const [id,t]=a.split('|'); closeAll(); paMvForm(paById(id),t); },
  paRetNew:()=>{ const A=S.pa.placements.filter(P=>!P.closLe); if(!A.length){ toast('Aucun placement en cours'); return; }
    if(A.length===1) return paMvForm(A[0],'Bénéfice reçu');
    const bg=sheet(`<h3>Retour de quel placement ?</h3><div class="list">${A.map(P=>paItem(P)).join('')}</div>`);
    bg.querySelectorAll('[data-act="pa"]').forEach(b=>{ b.dataset.act='paRet'; b.dataset.arg+='|Bénéfice reçu'; }); },
  paMv:id=>{ const m=S.pa.mvts.find(z=>z.id===id); if(!m) return; const P=paById(m.placementId);
    sheet(`<h3>${esc(PA_LBL[m.type]||m.type)}</h3><div class="card">${[['Placement',P?P.structure+' ('+P.numero+')':'—'],['Date',fdate(m.date)],['Montant',money(m.montant)],['Mode',m.mode],['Note',m.note],['N°',m.recu],['Saisi par',m.by]]
      .filter(r=>r[1]).map(([l,v])=>`<div class="row"><span>${l}</span><b>${esc(v)}</b></div>`).join('')}</div>
      ${P?`<button class="btn ghost" data-act="pa" data-arg="${P.id}">Voir le placement</button>`:''}
      <div class="btn2"><button class="btn ghost" data-act="paMvEdit" data-arg="${m.id}">Modifier</button><button class="btn danger" data-act="paMvDel" data-arg="${m.id}">Supprimer</button></div>`); },
  paMvEdit:id=>{ const m=S.pa.mvts.find(z=>z.id===id); closeAll(); paMvForm(paById(m.placementId),m.type,m); },
  paMvDel:id=>{ const m=S.pa.mvts.find(z=>z.id===id);
    if(m.type==='Mise de fonds'&&S.pa.mvts.filter(z=>z.placementId===m.placementId&&z.type==='Mise de fonds').length===1){ toast('C’est la mise de départ : supprimez plutôt le placement'); return; }
    if(!confirm('Supprimer ce mouvement ?')) return; S.pa.mvts=S.pa.mvts.filter(z=>z.id!==id); save(); closeAll(); render(); toast('Mouvement supprimé'); },
  paDel:id=>{ const P=paById(id); if(!confirm('Supprimer le placement '+P.numero+' et tous ses mouvements ? (ils iront dans la corbeille)')) return;
    S.pa.mvts=S.pa.mvts.filter(m=>m.placementId!==id); S.pa.placements=S.pa.placements.filter(x=>x.id!==id); save(); closeAll(); render(); toast('Placement supprimé'); },
  paClose:id=>{ const P=paById(id), st=paState(P);
    const bg=sheet(`<h3>Clôturer ${esc(P.structure)}</h3><div class="preview">Capital encore dehors : <b>${money(st.resteCap)}</b>. S’il ne sera jamais récupéré, indiquez-le comme perte.</div>
      <div class="field"><label for="x_d">Date</label><input id="x_d" type="date" value="${todayISO()}"></div>
      <div class="field"><label for="x_p">Perte (capital non récupéré)</label><input id="x_p" type="number" inputmode="decimal" value="${Math.round(st.resteCap)}"></div>
      <div class="field"><label for="x_n">Observation</label><input id="x_n" type="text"></div>
      <button class="btn" id="ok">Clôturer le placement</button><button class="btn ghost" data-act="close">Annuler</button>`);
    bg.querySelector('#ok').onclick=()=>{ P.closLe=bg.querySelector('#x_d').value||todayISO(); P.perte=+bg.querySelector('#x_p').value||0; P.closNote=bg.querySelector('#x_n').value.trim();
      save(); closeAll(); render(); toast('Placement clôturé'); paFiche(id); }; },
  paReopen:id=>{ const P=paById(id); if(!confirm('Rouvrir ce placement ?')) return; P.closLe=''; P.perte=0; save(); closeAll(); render(); paFiche(id); },
  paPdf:id=>printDoc(paPdfHTML(paById(id)),'Placement '+paById(id).numero),
  waPa:id=>{ const P=paById(id), st=paState(P);
    const msg=fillTpl(S.cfg.wa.part,{nom:P.contact||P.structure,numero:P.numero,montant:money(st.investi),date:fdate(P.echeance||P.prochain||todayISO()),bien:P.structure});
    waSheet(P.tel,msg,()=>{ P.rappel=todayISO(); save(); render(); toast('Message noté'); },'WhatsApp — '+(P.contact||P.structure)); },
  xlsxPa:()=>exportXlsx('NN-Participations-'+todayISO(),shPa()),
});
Object.assign(NNM,{ setPam:v=>{ cur.pam=v; keepNav(); render(); } });
FABM.paplacements=()=>paForm(); FABM.pamvts=()=>ACTM.paRetNew();
function shPa(){
  return [{n:'Placements',rows:[['N°','Structure','Activité','Contact','Téléphone','Date','Placé','Bénéfice attendu','Retour prévu','Capital récupéré','Bénéfices reçus','Frais','Gain réalisé','Rendement %','Statut'],
    ...S.pa.placements.map(P=>{ const st=paState(P); return [P.numero,P.structure,P.secteur||'',P.contact||'',P.tel||'',fdate(P.date),Math.round(st.investi),st.attendu==null?PA_RET[P.retour]:Math.round(st.attendu),P.echeance?fdate(P.echeance):'',Math.round(st.recup),Math.round(st.benef),Math.round(st.frais),Math.round(st.gain),Math.round(st.roi*10)/10,st.statut]; })]},
    {n:'Placements - mouvements',rows:[['Date','N°','Structure','Opération','Note','Sortie','Entrée','Mode'],
    ...S.pa.mvts.slice().sort(byDate).map(m=>{ const P=paById(m.placementId), o=PA_OUT.includes(m.type); return [fdate(m.date),m.recu||'',P?.structure||'',PA_LBL[m.type]||m.type,m.note||'',o?Math.round(+m.montant||0):'',o?'':Math.round(+m.montant||0),m.mode||'']; })]}];
}
