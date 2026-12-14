/* ===================== N&N Capital : agents de micro-crédit ===================== */
const CAP_HEAD='N&N CAPITAL - filiale de N&N Groupe';
const CAP_IN=['Versement','Capital restitué'];
const CAP_OUT=['Capital confié','Prime mensuelle','Prime de fin de contrat'];
const CAP_LBL={'Versement':'Versement de l’agent','Capital confié':'Capital confié à l’agent','Capital restitué':'Capital restitué','Prime mensuelle':'Prime mensuelle payée','Prime de fin de contrat':'Prime de fin de contrat payée'};
const CAP_SORT=['Restitué à la fin du contrat','Autre arrangement'];
const CAP_GAR=['Aucune garantie','Garantie de l’Agent'];
const isSun=iso=>new Date(iso+'T00:00').getDay()===0;
function workdays(a,b){ if(!a||!b||b<a) return 0; let n=0, d=new Date(a+'T00:00'); const e=new Date(b+'T00:00');
  while(d<=e){ if(d.getDay()!==0) n++; d.setDate(d.getDate()+1); } return n; }
const capFin=(debut,mois)=>debut?addD(addM(debut,+mois||6),-1):'';
const capById=id=>S.cap.contrats.find(C=>C.id===id);
const agentOf=C=>S.data.nncap.agents.find(a=>a.id===C.agentId)||{nom:C.agentNom||'—'};
const capOps=C=>S.cap.ops.filter(o=>o.contratId===C.id).sort(byDate);
function capMoney(C){ const c=+C.capital||0;
  return {daily:Math.round(c*(+C.pctJour||0)/100),primeM:Math.round(c*(+C.pctPrimeM||0)/100),primeF:Math.round(c*(+C.pctPrimeF||0)/100),jm:+C.joursMois||26,mois:+C.mois||6}; }
function capState(C,T){
  T=T||todayISO(); const m=capMoney(C), ops=capOps(C);
  const stop=[C.fin,C.rupture,C.cloture].filter(Boolean).sort()[0];
  const last=T<stop?T:stop;
  const jTotal=workdays(C.debut,C.fin), jEcoules=T<C.debut?0:workdays(C.debut,last);
  const by=t=>sum(ops.filter(o=>o.type===t&&(o.date||'')<=T),'montant');
  const hier0=addD(T,-1), jHier=T<=C.debut?0:workdays(C.debut,hier0<stop?hier0:stop);
  const verse=by('Versement'), attendu=jEcoules*m.daily, retard=Math.max(0,jHier*m.daily-verse);
  const joursPayes=m.daily?Math.min(jTotal,Math.floor(verse/m.daily+1e-9)):0;
  const joursRetard=m.daily?Math.ceil(retard/m.daily-1e-9):0;
  const vs=ops.filter(o=>o.type==='Versement'&&(o.date||'')<=T);
  const lastV=vs.length?vs[vs.length-1].date:'';
  const hier=addD(T,-1), from=lastV?addD(lastV,1):C.debut;
  const sans=(T>C.debut&&!C.rupture&&!C.cloture)?workdays(from,hier<C.fin?hier:C.fin):0;
  const moisFin=[...Array(m.mois)].map((_,k)=>addD(addM(C.debut,k+1),-1));
  const nbDues=moisFin.filter(d=>d<=T&&(!C.rupture||d<=C.rupture)).length;
  const primeMV=by('Prime mensuelle'), primeFV=by('Prime de fin de contrat');
  const primeMReste=Math.max(0,nbDues*m.primeM-primeMV);
  const primeFDue=T>=C.fin&&!C.rupture, primeFReste=primeFDue?Math.max(0,m.primeF-primeFV):0;
  const confie=by('Capital confié'), restitue=by('Capital restitué');
  const capDu=C.capitalSort===CAP_SORT[0]&&(T>=C.fin||C.rupture)?Math.max(0,(+C.capital||0)-restitue):0;
  const nextPrime=moisFin.findIndex(d=>d>T);
  let statut=C.rupture?'Rompu':C.cloture?'Clôturé':T<C.debut?'À venir':T>C.fin?'Terminé':'En cours';
  if(statut==='En cours'&&retard>=m.daily&&m.daily){ statut=sans>=(+C.joursDemeure||3)?'À mettre en demeure':'En retard'; }
  const theo=jTotal*m.daily;
  return {...m,ops,jTotal,jEcoules,verse,attendu,retard,joursPayes,joursRetard,lastV,sans,moisFin,nbDues,primeMV,primeFV,primeMReste,primeFDue,primeFReste,
    confie,restitue,capDu,statut,theo,benef:verse-primeMV-primeFV,pct:theo?Math.min(100,Math.round(verse/theo*100)):0,
    nextPrime:nextPrime<0?null:{k:nextPrime+1,date:moisFin[nextPrime]},mois:m.mois};
}
const capActive=st=>['En cours','En retard','À mettre en demeure'].includes(st.statut);
Object.assign(ST_CLS,{'À mettre en demeure':'red','Rompu':'red','Terminé':'warn','Clôturé':'ok','À venir':'','Payé':'ok'});
function capStats(prefix,site='Tous'){
  const cs=S.cap.contrats.filter(C=>site==='Tous'||siteOf(C)===site), ids=new Set(cs.map(C=>C.id));
  const O=S.cap.ops.filter(o=>ids.has(o.contratId)&&(o.date||'').startsWith(prefix));
  const by=t=>sum(O.filter(o=>o.type===t),'montant');
  const r={verse:by('Versement'),nbVers:O.filter(o=>o.type==='Versement').length,primeM:by('Prime mensuelle'),primeF:by('Prime de fin de contrat'),
    confie:by('Capital confié'),restitue:by('Capital restitué'),newC:cs.filter(C=>(C.debut||'').startsWith(prefix)).length};
  r.benef=r.verse-r.primeM-r.primeF; return r;
}
function capFlux(prefix){
  const s=capStats(prefix), t=S.data.nncap.transactions.filter(x=>(x.date||'').startsWith(prefix));
  const ti=sum(t.filter(x=>x.sens==='Entrée'),'montant'), te=sum(t.filter(x=>x.sens==='Sortie'),'montant');
  return {inc:s.verse+s.restitue+ti,exp:s.confie+s.primeM+s.primeF+te,
    parts:[{l:'Versements des agents',v:s.verse,s:1},{l:'Capital restitué',v:s.restitue,s:1},{l:'Autres entrées',v:ti,s:1},
      {l:'Capital confié aux agents',v:s.confie,s:-1},{l:'Primes mensuelles',v:s.primeM,s:-1},{l:'Primes de fin de contrat',v:s.primeF,s:-1},{l:'Autres sorties',v:te,s:-1}]};
}

/* ----- Vues ----- */
function capItem(C,st){
  st=st||capState(C); const a=agentOf(C);
  return `<button class="card item" data-s="${esc((a.nom+' '+C.numero+' '+(a.tel||'')).toLowerCase())}" data-act="cap" data-arg="${C.id}">
    <div class="ic">${svg('user',20)}</div>
    <div class="tx"><div class="t">${esc(a.nom)}</div><div class="s">${esc(C.numero)} · ${money(C.capital)} · ${money(st.daily)}/jour · fin ${fdate(C.fin)}</div>
      <div class="prog"><i style="width:${st.pct}%"></i></div>${badgeSt(st.statut)}${st.joursRetard>=1&&capActive(st)?` <span class="badge red">${st.joursRetard} j de retard</span>`:''} <span class="badge">${esc(siteOf(C))}</span></div>
    <div class="r">${money(st.verse)}<div class="s">versé</div></div></button>`;
}
function capOpItem(o){
  const C=capById(o.contratId), a=C?agentOf(C):{nom:'—'}, out=CAP_OUT.includes(o.type);
  return `<button class="card item" data-s="${esc((a.nom+' '+o.type+' '+(o.recu||'')+' '+(C?.numero||'')).toLowerCase())}" data-act="capRc" data-arg="${o.id}">
    <div class="ic">${svg(out?'hand':'receipt',20)}</div>
    <div class="tx"><div class="t">${esc(CAP_LBL[o.type]||o.type)}${o.type==='Prime mensuelle'&&o.mois?' (mois '+o.mois+')':''} — ${esc(a.nom)}</div><div class="s">${fdate(o.date)} · ${esc(C?.numero||'')} · ${esc(o.mode||'')}</div></div>
    <div class="r ${out?'neg':'pos'}">${out?'− ':'+ '}${money(o.montant)}</div></button>`;
}
function capAlerts(){
  const t=todayISO(), lim=addD(t,7), A=[];
  S.cap.contrats.forEach(C=>{ const st=capState(C), a=agentOf(C);
    if(st.statut==='À mettre en demeure') A.push({red:1,t:a.nom+' — aucun versement depuis '+st.sans+' jour(s)',s:`${money(st.retard)} en retard · mise en demeure prévue après ${C.joursDemeure||3} jours (article 6)`,act:'cap',arg:C.id});
    else if(st.statut==='En retard') A.push({red:1,t:a.nom+' — '+st.joursRetard+' jour(s) de versement en retard',s:money(st.retard)+' à rattraper',act:'cap',arg:C.id});
    if(st.primeMReste>=1) A.push({t:'Prime mensuelle à payer — '+a.nom,s:money(st.primeMReste)+' (fin du mois '+st.nbDues+' du contrat)',act:'cap',arg:C.id});
    if(st.primeFReste>=1&&!C.cloture) A.push({t:'Prime de fin de contrat à payer — '+a.nom,s:money(st.primeFReste),act:'cap',arg:C.id});
    if(st.capDu>=1&&!C.cloture) A.push({red:1,t:'Capital à récupérer — '+a.nom,s:money(st.capDu)+' (article 4)',act:'cap',arg:C.id});
    if(capActive(st)&&C.fin<=lim) A.push({t:'Fin de contrat le '+fdate(C.fin)+' — '+a.nom,s:esc(C.numero),act:'cap',arg:C.id}); });
  return A;
}
function viewCapDash(){
  const t=todayISO(), ym=curYM(), states=S.cap.contrats.map(C=>({C,st:capState(C)})), act=states.filter(x=>capActive(x.st));
  const ms=capStats(ym), ds=capStats(t), all=capStats('');
  const attJour=isSun(t)?0:act.filter(x=>x.C.debut<=t).reduce((s,x)=>s+x.st.daily,0);
  const last=S.cap.ops.slice().sort(byDate).reverse().slice(0,5);
  return `${backupBanner()}
  <div class="card actions" style="padding:8px">
    <button class="act" data-act="newCap"><span class="ic">${svg('plus')}</span>Contrat</button>
    <button class="act" data-go="nncap|suivi"><span class="ic">${svg('cal')}</span>Suivi du jour</button>
    <button class="act" data-act="newCapVers"><span class="ic">${svg('coin')}</span>Versement</button>
    <button class="act" data-act="newCapPrime"><span class="ic">${svg('hand')}</span>Prime</button></div>
  <h2 class="sec">Aujourd’hui, ${fdate(t)}</h2>
  ${isSun(t)?'<div class="card" style="font-size:14px;margin-bottom:10px">Dimanche : pas de versement des agents.</div>':''}
  ${kpiHTML([{l:'Attendu aujourd’hui',v:attJour,f:'money'},{l:'Encaissé aujourd’hui',v:ds.verse,f:'money'}])}
  <h2 class="sec">Situation</h2>
  ${kpiHTML([{l:'Agents actifs',v:act.length},{l:'Capital confié en cours',v:sum(act.map(x=>x.C),'capital'),f:'money'},
    {l:'Versements ce mois',v:ms.verse,f:'money'},{l:'Primes payées ce mois',v:ms.primeM+ms.primeF,f:'money'},
    {l:'Versements en retard',v:act.reduce((s,x)=>s+x.st.retard,0),f:'money',red:1},{l:'Primes à payer',v:states.reduce((s,x)=>s+x.st.primeMReste+(x.C.cloture?0:x.st.primeFReste),0),f:'money'},
    {l:'Bénéfice net du mois',v:ms.benef,f:'money'},{l:'Bénéfice net cumulé',v:all.benef,f:'money'}])}
  ${alertsHTML(capAlerts())}
  ${sinceHTML(F_('nncap'))}
  <h2 class="sec">Dernières opérations</h2>
  <div class="list">${last.length?last.map(capOpItem).join(''):'<div class="card empty">Aucune opération</div>'}</div>
  <h2 class="sec">Menus</h2>
  <div class="sub-grid">${[['contrats','Contrats d’agent','doc',S.cap.contrats.length+' contrat(s)'],['suivi','Suivi du jour','cal','Versements quotidiens'],['agents','Agents','user',S.data.nncap.agents.length+' agent(s)'],
    ['operations','Opérations','receipt',S.cap.ops.length+' opération(s)'],['bilans','Bilans','chart','Mensuel et annuel'],['modele','Modèle','calc','Calcul par agent']]
    .map(([id,l,ic,s])=>`<button class="card tile" data-go="nncap|${id}"><div class="ic" style="background:#1F4FD1">${svg(ic)}</div><div><b>${l}</b><br><span>${s}</span></div></button>`).join('')}</div>
  <p style="font-size:12px;color:var(--muted);margin:12px 4px">N&amp;N Capital est indépendante de N&amp;N Investissements : fonds, registres et taux séparés.</p>`;
}
function viewCapContracts(){
  const FI=['En cours','En retard','Terminés','Tous'];
  const all=S.cap.contrats.filter(siteOk).map(C=>({C,st:capState(C)}));
  const list=all.filter(x=>cur.kf==='Tous'||(cur.kf==='En cours'?capActive(x.st)||x.st.statut==='À venir':cur.kf==='En retard'?['En retard','À mettre en demeure'].includes(x.st.statut):['Terminé','Clôturé','Rompu'].includes(x.st.statut)))
    .sort((a,b)=>(b.C.debut||'').localeCompare(a.C.debut||''));
  const act=all.filter(x=>capActive(x.st));
  return `${siteChips()}
  ${kpiHTML([{l:'Capital confié en cours',v:sum(act.map(x=>x.C),'capital'),f:'money'},{l:'Attendu par jour',v:act.reduce((s,x)=>s+x.st.daily,0),f:'money'}])}
  <div class="filters" style="margin-top:12px">${FI.map(x=>`<button class="${cur.kf===x?'on':''}" data-act="kf" data-arg="${x}">${x}</button>`).join('')}</div>
  <input id="q" class="search" type="search" placeholder="Rechercher un agent, un n° de contrat…" oninput="NN.filter(this.value)">
  <div class="list" id="lst">${list.map(x=>capItem(x.C,x.st)).join('')}</div>
  <div class="card empty" id="emp" style="${list.length?'display:none':''}">Aucun contrat ici.<br>Appuyez sur <b>+</b> pour confier un capital à un agent.</div>
  <button class="btn ghost" data-act="capRegPrint">Imprimer le registre des agents (PDF)</button>
  <button class="btn ghost" data-act="capBlank">Contrat vierge à imprimer</button>`;
}
function viewCapJour(){
  const D=cur.kd||todayISO();
  const rows=S.cap.contrats.filter(siteOk).filter(C=>C.debut<=D&&D<=C.fin&&!C.rupture&&!C.cloture).map(C=>{ const st=capState(C,D);
    const paid=sum(st.ops.filter(o=>o.type==='Versement'&&o.date===D),'montant'); return {C,st,paid}; });
  const att=isSun(D)?0:sum(rows.map(r=>r.st),'daily'), enc=rows.reduce((s,r)=>s+r.paid,0);
  return `${siteChips()}
  <div class="two"><div class="field" style="margin:0"><input type="date" aria-label="Jour" value="${D}" onchange="NN.setPeriod('kd',this.value)"></div>
    <button class="btn ghost" style="margin:0" data-act="kdToday">Aujourd’hui</button></div>
  ${isSun(D)?'<div class="card" style="margin-top:10px;font-size:14px">Dimanche : pas de versement prévu (article 2).</div>':''}
  <div style="margin-top:10px">${kpiHTML([{l:'Attendu ce jour',v:att,f:'money'},{l:'Encaissé ce jour',v:enc,f:'money'}])}</div>
  <h2 class="sec">Carnet du ${fdate(D)} — ${rows.filter(r=>r.paid>=r.st.daily).length}/${rows.length} agent(s) à jour</h2>
  <div class="list">${rows.map(r=>{ const a=agentOf(r.C), ok=r.paid>=r.st.daily&&r.st.daily>0;
    return `<div class="card item" style="cursor:default"><div class="ic" style="${ok?'background:#DCFCE7;color:#15803D':''}">${svg(ok?'receipt':'user',20)}</div>
      <div class="tx"><div class="t">${esc(a.nom)}</div><div class="s">${esc(r.C.numero)} · ${money(r.st.daily)}/jour${r.st.retard>=1?` · <b style="color:var(--red)">retard ${money(r.st.retard)}</b>`:''}</div>
        ${r.paid?`<span class="badge ok">Versé ${money(r.paid)}</span>`:''}</div>
      <div class="r" style="display:flex;flex-direction:column;gap:6px">
        ${ok?'':`<button class="btn" style="margin:0;padding:8px 10px;font-size:13px;width:auto" data-act="capQuick" data-arg="${r.C.id}|${D}">+ ${num(r.st.daily)}</button>`}
        <button class="btn ghost" style="margin:0;padding:6px 10px;font-size:12px;width:auto" data-act="capVersFor" data-arg="${r.C.id}|${D}">Autre</button></div></div>`; }).join('')}</div>
  <div class="card empty" style="${rows.length?'display:none':''}">Aucun contrat en cours ce jour-là.</div>
  <p style="font-size:12px;color:var(--muted);margin:10px 4px">« + montant » enregistre le versement du jour en espèces. Touchez « Autre » pour un autre montant, un rattrapage ou le Mobile Money. Chaque versement a son reçu dans « Opérations ».</p>`;
}
function viewCapOps(){
  const T=['Tous','Versement','Prime mensuelle','Prime de fin de contrat','Capital confié','Capital restitué'];
  const list=S.cap.ops.filter(o=>{const C=capById(o.contratId); return (!C||siteOk(C))&&(cur.kp==='Tous'||o.type===cur.kp)&&(!cur.km||(o.date||'').startsWith(cur.km));}).sort(byDate).reverse();
  return `${siteChips()}<div class="two"><div class="field" style="margin:0"><input type="month" aria-label="Mois" value="${cur.km}" onchange="NN.setPeriod('km',this.value)"></div>
    <button class="btn ghost" style="margin:0" data-act="kmAll">${cur.km?'Tous les mois':'Ce mois-ci'}</button></div>
  <div class="filters" style="margin-top:10px">${T.map(x=>`<button class="${cur.kp===x?'on':''}" data-act="kp" data-arg="${x}">${{Tous:'Tous',Versement:'Versements','Prime mensuelle':'Primes mensuelles','Prime de fin de contrat':'Primes de fin','Capital confié':'Capital confié','Capital restitué':'Capital restitué'}[x]}</button>`).join('')}</div>
  ${kpiHTML([{l:'Entrées',v:sum(list.filter(o=>CAP_IN.includes(o.type)),'montant'),f:'money'},{l:'Sorties',v:sum(list.filter(o=>CAP_OUT.includes(o.type)),'montant'),f:'money'}])}
  <h2 class="sec">${list.length} opération(s)${cur.km?' — '+fmtYM(cur.km):''}</h2>
  <input id="q" class="search" type="search" placeholder="Rechercher un agent, un n° de reçu…" oninput="NN.filter(this.value)">
  <div class="list" id="lst">${list.map(capOpItem).join('')}</div>
  <div class="card empty" id="emp" style="${list.length?'display:none':''}">Aucune opération.</div>`;
}
function viewCapBilan(){
  const p=prefixNow(), s=capStats(p,cur.site);
  const rows=S.cap.contrats.filter(siteOk).map(C=>{ const O=S.cap.ops.filter(o=>o.contratId===C.id&&(o.date||'').startsWith(p)); const by=t=>sum(O.filter(o=>o.type===t),'montant');
    return {C,v:by('Versement'),pr:by('Prime mensuelle')+by('Prime de fin de contrat')}; }).filter(r=>r.v||r.pr);
  const states=S.cap.contrats.filter(siteOk).map(capState), act=states.filter(capActive);
  return `${siteChips()}${periodPicker()}
  ${kpiHTML([{l:'Versements reçus',v:s.verse,f:'money'},{l:'Primes payées',v:s.primeM+s.primeF,f:'money'}])}
  <div class="card kpi" style="margin-top:10px"><div class="l">Bénéfice net de ${periodLabel()} (versements − primes)</div><div class="v" style="color:${s.benef<0?'var(--red)':'var(--ok)'}">${money(s.benef)}</div></div>
  <h2 class="sec">Détail — ${periodLabel()}</h2>
  <div class="card">
    <div class="row"><span>Nouveaux contrats d’agent</span><b>${s.newC}</b></div>
    <div class="row"><span>Versements des agents</span><b class="pos">${s.nbVers} · ${money(s.verse)}</b></div>
    <div class="row"><span>Primes mensuelles payées</span><b class="neg">${money(s.primeM)}</b></div>
    <div class="row"><span>Primes de fin de contrat payées</span><b class="neg">${money(s.primeF)}</b></div>
    <div class="row"><span>Capital confié aux agents</span><b>${money(s.confie)}</b></div>
    <div class="row"><span>Capital restitué par les agents</span><b>${money(s.restitue)}</b></div></div>
  <h2 class="sec">Par agent</h2>
  <div class="card scroll" style="padding:8px 10px"><table class="tbl"><thead><tr><th>Agent</th><th>Contrat</th><th>Versé</th><th>Primes</th><th>Net</th></tr></thead>
    <tbody>${rows.map(r=>`<tr data-act="cap" data-arg="${r.C.id}" style="cursor:pointer"><td style="text-align:left">${esc(agentOf(r.C).nom)}</td><td>${esc(r.C.numero)}</td><td>${num(r.v)}</td><td>${num(r.pr)}</td><td class="${r.v-r.pr<0?'neg':'pos'}">${num(r.v-r.pr)}</td></tr>`).join('')||'<tr><td colspan="5">Aucune opération sur la période</td></tr>'}</tbody></table></div>
  <h2 class="sec">Aujourd’hui</h2>
  <div class="card">
    <div class="row"><span>Agents actifs</span><b>${act.length}</b></div>
    <div class="row"><span>Capital confié en cours</span><b>${money(S.cap.contrats.filter(siteOk).filter(C=>capActive(capState(C))).reduce((a,C)=>a+(+C.capital||0),0))}</b></div>
    <div class="row"><span>Versements en retard</span><b class="${act.some(x=>x.retard>=1)?'neg':''}">${money(act.reduce((a,x)=>a+x.retard,0))}</b></div>
    <div class="row"><span>Primes restant à payer</span><b>${money(states.reduce((a,x)=>a+x.primeMReste+x.primeFReste,0))}</b></div>
    <div class="row"><span>Capital à récupérer</span><b>${money(states.reduce((a,x)=>a+x.capDu,0))}</b></div></div>
  ${cur.bt==='an'?`<h2 class="sec">Mois par mois</h2>${yearTable(ym=>{const x=capStats(ym,cur.site);return {v:x.verse,p:x.primeM+x.primeF,n:x.benef,c:x.newC}},
    [{k:'v',l:'Versé'},{k:'p',l:'Primes'},{k:'n',l:'Net',cls:v=>v<0?'neg':''},{k:'c',l:'Contrats',cnt:1}])}`:''}
  <button class="btn ghost" data-act="printBilan" data-arg="nncap">Imprimer / PDF</button>`;
}

/* ----- Modèle d'investissement par agent ----- */
const CSIMF=[{k:'capital',l:'Capital confié par agent',min:10000,max:1000000,step:10000,money:1},{k:'agents',l:'Nombre d’agents',min:1,max:20,step:1},
  {k:'pctJour',l:'Versement par jour (% du capital)',min:1,max:15,step:0.5},{k:'pctPrimeM',l:'Prime mensuelle (% du capital)',min:0,max:100,step:5},
  {k:'pctPrimeF',l:'Prime de fin de contrat (% du capital)',min:0,max:200,step:5},{k:'mois',l:'Durée (mois)',min:1,max:12,step:1},
  {k:'joursMois',l:'Jours de versement par mois',min:1,max:31,step:1},{k:'pctJours',l:'Part des jours réellement payés (%)',min:0,max:100,step:5}];
function capModel(p,pctJours){
  const c=+p.capital||0, n=+p.agents||1, jm=+p.joursMois||26, mo=+p.mois||6, pj=(pctJours??(+p.pctJours||100))/100;
  const daily=c*(+p.pctJour||0)/100, vm=daily*jm, pm=c*(+p.pctPrimeM||0)/100, pf=c*(+p.pctPrimeF||0)/100;
  const revM=vm*pj-pm, rev=revM*mo, agent=pm*mo+pf, net=rev-pf;
  const seuil=vm?Math.min(100,(pm*mo+pf)/(vm*mo)*100):0;
  return {c,n,jm,mo,daily,vm,pm,pf,revM,rev,agent,net,rend:c?net/c*100:0,seuil};
}
function viewCapModel(){
  const p=S.capsim;
  return `<div class="card sim-res" id="capres"></div>
  <h2 class="sec">Paramètres</h2>
  <div class="card">${CSIMF.map(x=>`<div class="field"><label for="cs_${x.k}">${x.l}${x.money?' ('+esc(S.settings.currency)+')':''}</label>
      <input id="cs_${x.k}" type="number" inputmode="decimal" step="any" value="${p[x.k]}" oninput="NN.capSet('${x.k}',this.value,1)">
      <input id="cr_${x.k}" type="range" aria-label="${x.l}" min="${x.min}" max="${x.max}" step="${x.step}" value="${p[x.k]}" oninput="NN.capSet('${x.k}',this.value,0)"></div>`).join('')}
    <div class="field" style="margin:0"><label>Modèles</label><div class="seg" style="flex-wrap:wrap">
      <button data-act="capPreset" data-arg="50|50">Primes 50 % / 50 %</button><button data-act="capPreset" data-arg="50|100">50 % / 100 %</button><button data-act="capPreset" data-arg="30|30">30 % / 30 %</button></div></div></div>
  <button class="btn" data-act="capSimToContract">Créer un contrat avec ces conditions</button>
  <div class="btn2"><button class="btn ghost" data-act="capModelPrint">Imprimer le modèle (PDF)</button><button class="btn ghost" data-act="capSimShare">Partager</button></div>
  <div id="captables"></div>
  <p style="font-size:12px;color:var(--muted);text-align:center;margin-top:18px">Document de calcul interne, non contractuel. Le capital confié n’est pas compté dans le bénéfice.</p>`;
}
function capOptions(p){
  const base=[[+p.pctPrimeM,+p.pctPrimeF],[50,50],[50,100],[40,40],[30,30],[25,50],[20,40]], seen=new Set();
  return base.filter(([a,b])=>{const k=a+'/'+b; if(seen.has(k)) return false; seen.add(k); return true;})
    .map(([a,b],i)=>({a,b,cur:i===0,M:capModel({...p,pctPrimeM:a,pctPrimeF:b,agents:1},100)}));
}
function capSimUpdate(){
  const el=$('#capres'); if(!el) return;
  const p=S.capsim, M=capModel(p), n=M.n, MM=money;
  el.innerHTML=`<div class="l">Bénéfice net de N&amp;N Capital après ${M.mo} mois${n>1?' ('+n+' agents)':''}</div>
    <div class="big" style="${M.net<0?'color:#FECACA':''}">${MM(M.net*n)}</div>
    <div class="l">soit ${num(M.rend,0)} % du capital confié (${MM(M.c*n)})${+p.pctJours<100?' — avec '+num(p.pctJours)+' % des jours payés':''}</div>
    <div class="g"><div><span class="l">Revenu sur ${M.mo} mois</span><b>${MM(M.rev*n)}</b></div><div><span class="l">Gain des agents</span><b>${MM(M.agent*n)}</b></div><div><span class="l">Seuil de rentabilité</span><b>${num(M.seuil,0)} % des jours</b></div></div>`;
  const F=capModel({...p,pctJours:100});
  const opt=capOptions(p), sens=[100,90,80,70,60,55,50];
  $('#captables').innerHTML=`<h2 class="sec">Un agent à ${MM(F.c)}</h2>
    <div class="card">${[['Versement de l’agent par jour (sauf dimanches)',MM(F.daily)],['Jours de versement par mois',F.jm],['Versement de l’agent par mois',MM(F.vm)],['Prime mensuelle payée à l’agent',MM(F.pm)],
      ['Revenu mensuel de N&N Capital',MM(F.revM)],['Revenu de N&N Capital sur '+F.mo+' mois',MM(F.rev)],['Prime de fin de contrat',MM(F.pf)],['Total gagné par l’agent',MM(F.agent)],
      ['<b style="color:var(--text)">Bénéfice net de N&N Capital</b>','<b class="'+(F.net<0?'neg':'pos')+'">'+MM(F.net)+'</b>'],['Rendement sur le capital',num(F.rend,0)+' %']]
      .map(([l,v])=>`<div class="row"><span>${l.startsWith('<')?l:esc(l)}</span><b>${String(v).startsWith('<')?v:esc(v)}</b></div>`).join('')}</div>
    <h2 class="sec">Revenu cumulé mois par mois</h2>
    <div class="card scroll" style="padding:8px 10px"><table class="tbl"><thead><tr><th>Mois</th><th>1 agent</th>${n>1?`<th>${n} agents</th>`:''}</tr></thead>
      <tbody>${[...Array(F.mo)].map((_,i)=>`<tr><td>Mois ${i+1}</td><td>${num(F.revM*(i+1))}</td>${n>1?`<td>${num(F.revM*(i+1)*n)}</td>`:''}</tr>`).join('')}
      <tr class="tot"><td>Net (après prime de fin)</td><td>${num(F.net)}</td>${n>1?`<td>${num(F.net*n)}</td>`:''}</tr></tbody></table></div>
    <h2 class="sec">Choix des primes (1 agent)</h2>
    <div class="card scroll" style="padding:8px 10px"><table class="tbl"><thead><tr><th>Primes (mois / fin)</th><th>Gain agent</th><th>Gain N&amp;N</th><th>N&amp;N gagne</th></tr></thead>
      <tbody>${opt.map(o=>`<tr style="${o.cur?'background:#EAF1FF;font-weight:700':''}"><td style="text-align:left">${o.cur?'Retenu : ':''}${num(o.a)} % / ${num(o.b)} %</td><td>${num(o.M.agent)}</td><td class="${o.M.net<0?'neg':''}">${num(o.M.net)}</td><td>${o.M.agent?num(o.M.net/o.M.agent,1)+' fois':'—'}</td></tr>`).join('')}</tbody></table></div>
    <h2 class="sec">Si l’agent ne verse pas tous les jours</h2>
    <div class="card scroll" style="padding:8px 10px"><table class="tbl"><thead><tr><th>Jours payés</th><th>Par mois</th><th>Net 1 agent</th>${n>1?`<th>Net ${n} agents</th>`:''}</tr></thead>
      <tbody>${sens.map(s=>{const x=capModel(p,s); return `<tr><td>${s} %</td><td>${num(F.jm*s/100,1)} j</td><td class="${x.net<0?'neg':''}">${num(x.net)}</td>${n>1?`<td class="${x.net<0?'neg':''}">${num(x.net*n)}</td>`:''}</tr>`}).join('')}</tbody></table></div>
    <div class="card" style="font-size:13px;color:var(--muted);margin-top:10px">Le modèle devient déficitaire sous environ <b style="color:var(--red)">${num(F.seuil,0)} %</b> des jours payés : les primes restent dues même si l’agent verse moins. Gardez une réserve et suivez chaque agent chaque jour.</div>`;
}
function capSet(k,v,fromNum){ S.capsim[k]=v===''?'':+v; save(); const o=$('#'+(fromNum?'cr_':'cs_')+k); if(o) o.value=v; capSimUpdate(); }
function capSimText(){ const p=S.capsim, M=capModel({...p,pctJours:100});
  return `Modèle d’investissement par agent — N&N Capital\nCapital par agent : ${money(M.c)} (${M.n} agent(s))\nVersement : ${money(M.daily)}/jour sauf dimanche, ${money(M.vm)}/mois\nPrime mensuelle : ${money(M.pm)} · Prime de fin : ${money(M.pf)}\n`+
    `Revenu N&N sur ${M.mo} mois : ${money(M.rev*M.n)}\nGain des agents : ${money(M.agent*M.n)}\nBénéfice net N&N : ${money(M.net*M.n)} (${num(M.rend,0)} %)\n(Calcul indicatif, 100 % des jours payés)`; }

/* ----- Formulaires ----- */
function capForm(C,preset={}){
  const t=todayISO();
  const v=C?{...C}:{site:defSite(),capital:100000,debut:t,mois:6,pctJour:5,joursMois:26,pctPrimeM:50,pctPrimeF:50,capitalSort:CAP_SORT[0],capitalAutre:'',garantie:CAP_GAR[0],garantieDesc:'',garantieVal:'',
    joursDemeure:3,joursRupture:7,representant:'',qualite:'Co-fondateur',lieu:defSite(),modeRemise:'Espèces',notes:'',...preset};
  const agents=S.data.nncap.agents.map(a=>[a.id,a.nom]);
  const aid=v.agentId||'__new';
  const F=(k,l,t,o)=>fieldHTML({k,l,t,o},v[k],'k_');
  const bg=sheet(`<h3>${C?'Modifier le contrat '+esc(C.numero):'Nouveau contrat d’agent'}</h3>
    ${C?'':`<div class="field"><label>Modèle de contrat</label><div class="seg"><button data-cap="50000">50 000 F</button><button data-cap="100000">100 000 F</button><button data-cap="">Autre (vierge)</button></div></div>`}
    <div class="preview" id="kprev"></div>
    <h4>L’Agent</h4>
    <div class="field"><label for="k_agent">Agent</label><select id="k_agent"><option value="__new" ${aid==='__new'?'selected':''}>+ Nouvel agent</option>${agents.map(([id,n])=>`<option value="${id}" ${id===aid?'selected':''}>${esc(n)}</option>`).join('')}</select></div>
    <div id="newag" style="${aid==='__new'?'':'display:none'}">
      ${fieldHTML({k:'a_nom',l:'Nom et prénoms'},'','k_')}<div class="two">${fieldHTML({k:'a_tel',l:'Téléphone',t:'tel'},'','k_')}${fieldHTML({k:'a_profession',l:'Profession'},'','k_')}</div>
      <div class="two">${fieldHTML({k:'a_naissance',l:'Né(e) le',t:'date'},'','k_')}${fieldHTML({k:'a_lieuNaissance',l:'à'},'','k_')}</div>
      <div class="two">${fieldHTML({k:'a_adresse',l:'Demeurant à'},'','k_')}${fieldHTML({k:'a_pieceNum',l:'Pièce d’identité n°'},'','k_')}</div></div>
    <h4>Conditions</h4>
    ${F('site','Site','select',SITES)}
    <div class="two">${F('capital','Capital confié','money')}${F('mois','Durée (mois)','number')}</div>
    <div class="two">${F('debut','Date de début','date')}<div class="field"><label for="k_fin">Date de fin</label><input id="k_fin" type="date" value="${v.fin||capFin(v.debut,v.mois)}"></div></div>
    <div class="two">${F('pctJour','Versement par jour (% du capital)','percent')}${F('joursMois','Jours de versement / mois','number')}</div>
    <div class="two">${F('pctPrimeM','Prime mensuelle (% du capital)','percent')}${F('pctPrimeF','Prime de fin (% du capital)','percent')}</div>
    ${F('capitalSort','Article 4 — Capital confié','select',CAP_SORT)}<div id="kautre">${F('capitalAutre','Autre arrangement (précisez)')}</div>
    ${F('garantie','Article 7 — Garantie','select',CAP_GAR)}<div id="kgar" class="two">${F('garantieDesc','Garantie de l’Agent')}${F('garantieVal','Valeur de la garantie','money')}</div>
    <div class="two">${F('joursDemeure','Art. 6 : mise en demeure après (jours sans versement)','number')}${F('joursRupture','Art. 6 : rupture si rien payé sous (jours)','number')}</div>
    <h4>Signature</h4>
    <div class="two">${F('representant','Représentant de N&N Capital')}${F('qualite','Qualité')}</div>
    <div class="two">${F('lieu','Fait à')}${F('modeRemise','Remise du capital','select',MODES_PAY)}</div>
    ${F('notes','Observations','textarea')}
    <button class="btn" id="ok">${C?'Enregistrer':'Enregistrer et faire le reçu de remise'}</button><button class="btn ghost" data-act="close">Annuler</button>`);
  const q=id=>bg.querySelector('#'+id);
  const NUMS=['capital','mois','pctJour','joursMois','pctPrimeM','pctPrimeF','garantieVal','joursDemeure','joursRupture'];
  const read=()=>{ const o={}; ['site','capital','mois','debut','pctJour','joursMois','pctPrimeM','pctPrimeF','capitalSort','capitalAutre','garantie','garantieDesc','garantieVal','joursDemeure','joursRupture','representant','qualite','lieu','modeRemise','notes']
    .forEach(k=>{ let x=q('k_'+k).value.trim(); if(NUMS.includes(k)&&x!=='') x=+x; o[k]=x; }); o.fin=q('k_fin').value; return o; };
  const prev=()=>{ const o=read(), m=capMoney(o), M=capModel({capital:o.capital,agents:1,pctJour:o.pctJour,joursMois:o.joursMois,mois:o.mois,pctPrimeM:o.pctPrimeM,pctPrimeF:o.pctPrimeF},100);
    q('kprev').innerHTML=`Versement : <b>${money(m.daily)}</b>/jour (sauf dimanches), soit <b>${money(m.daily*m.jm)}</b>/mois<br>Primes : <b>${money(m.primeM)}</b>/mois + <b>${money(m.primeF)}</b> en fin de contrat<br>Bénéfice net théorique : <b>${money(M.net)}</b> (${num(M.rend,0)} %)`;
    q('kautre').style.display=o.capitalSort===CAP_SORT[1]?'':'none'; q('kgar').style.display=o.garantie===CAP_GAR[1]?'':'none'; };
  const updFin=()=>{ q('k_fin').value=capFin(q('k_debut').value,q('k_mois').value); prev(); };
  q('k_debut').addEventListener('change',updFin); q('k_mois').addEventListener('input',updFin);
  q('k_agent').onchange=e=>{ q('newag').style.display=e.target.value==='__new'?'':'none'; };
  bg.querySelectorAll('[data-cap]').forEach(b=>b.onclick=()=>{ q('k_capital').value=b.dataset.cap; if(b.dataset.cap===''){ q('k_capital').focus(); } prev(); });
  bg.querySelector('.sheet').addEventListener('input',prev); bg.querySelector('.sheet').addEventListener('change',prev); prev();
  q('ok').onclick=()=>{
    const o=read(); let agentId=q('k_agent').value;
    if(!(o.capital>0)){ toast('Saisissez le capital confié'); return; }
    if(agentId==='__new'){ const nom=q('k_a_nom').value.trim(); if(!nom){ toast('Saisissez le nom de l’agent'); return; }
      const a={id:uid(),cree:todayISO(),nom,site:o.site}; ['tel','profession','naissance','lieuNaissance','adresse','pieceNum'].forEach(k=>a[k]=q('k_a_'+k).value.trim());
      S.data.nncap.agents.push(a); agentId=a.id; }
    if(!o.debut) o.debut=todayISO(); if(!o.fin) o.fin=capFin(o.debut,o.mois); o.mois=o.mois||6;
    o.agentId=agentId; o.agentNom=S.data.nncap.agents.find(a=>a.id===agentId)?.nom||'';
    let target=C;
    if(C){ Object.assign(C,o); const op=S.cap.ops.find(x=>x.contratId===C.id&&x.auto); if(op){ op.montant=C.capital; op.date=C.debut; op.mode=C.modeRemise; } }
    else { target={id:uid(),numero:nextNum('CAG'),cree:todayISO(),rupture:'',cloture:'',...o}; S.cap.contrats.push(target);
      S.cap.ops.push({id:uid(),contratId:target.id,type:'Capital confié',date:o.debut,montant:o.capital,mode:o.modeRemise,auto:1,recu:nextNum('REM-CAP'),cree:todayISO()}); }
    save(); closeAll(); render(); toast(C?'Contrat modifié':'Contrat enregistré');
    if(!C) showReceipt(capReceipt(S.cap.ops.find(x=>x.contratId===target.id&&x.auto))); else capFiche(target.id);
  };
}
function capOpForm(kind,cid,date,o){
  const isV=kind==='Versement';
  const cs=S.cap.contrats.map(C=>({C,st:capState(C)})).filter(x=>!x.C.cloture&&(isV?capActive(x.st)||x.st.statut==='Terminé':true)||x.C.id===cid||x.C.id===o?.contratId);
  if(!cs.length){ toast('Aucun contrat en cours. Enregistrez d’abord un contrat d’agent.'); return; }
  const id0=o?.contratId||cid||'';
  const types=isV?['Versement']:['Prime mensuelle','Prime de fin de contrat','Capital restitué'];
  const sugg=(id,t)=>{ const x=cs.find(z=>z.C.id===id); if(!x) return ''; const s=x.st;
    if(t==='Versement') return s.daily; if(t==='Prime mensuelle') return s.primeMReste||s.primeM; if(t==='Prime de fin de contrat') return s.primeFReste||s.primeF; return s.capDu||(+x.C.capital||0)-s.restitue; };
  const t0=o?.type||(isV?'Versement':'Prime mensuelle');
  const bg=sheet(`<h3>${o?'Modifier l’opération':isV?'Versement de l’agent':'Prime ou capital'}</h3>
    <div class="field"><label for="o_c">Contrat d’agent</label><select id="o_c"><option value="">— Choisir —</option>${cs.map(x=>`<option value="${x.C.id}" ${x.C.id===id0?'selected':''}>${esc(agentOf(x.C).nom)} — ${esc(x.C.numero)}</option>`).join('')}</select></div>
    <div class="preview" id="oinfo"></div>
    ${types.length>1?`<div class="field"><label for="o_t">Opération</label><select id="o_t">${types.map(x=>`<option value="${x}" ${x===t0?'selected':''}>${esc(CAP_LBL[x])}</option>`).join('')}</select></div>`:`<input type="hidden" id="o_t" value="Versement">`}
    <div class="field" id="omoisf"><label for="o_mois">Mois du contrat</label><select id="o_mois"></select></div>
    <div class="two"><div class="field"><label for="o_m">Montant (${esc(S.settings.currency)})</label><input id="o_m" type="number" inputmode="decimal" step="any" value="${o?o.montant:sugg(id0,t0)}"></div>
    <div class="field"><label for="o_d">Date</label><input id="o_d" type="date" value="${o?.date||date||todayISO()}"></div></div>
    <div class="two"><div class="field"><label for="o_mode">Mode</label><select id="o_mode">${MODES_PAY.map(x=>`<option ${x===(o?.mode||'Espèces')?'selected':''}>${x}</option>`).join('')}</select></div>
    <div class="field"><label for="o_ref">Référence</label><input id="o_ref" type="text" value="${esc(o?.ref||'')}"></div></div>
    <button class="btn" id="ok">${o?'Enregistrer':'Enregistrer et faire le reçu'}</button><button class="btn ghost" data-act="close">Annuler</button>`);
  const q=s=>bg.querySelector('#'+s);
  const info=()=>{ const x=cs.find(z=>z.C.id===q('o_c').value), t=q('o_t').value; q('omoisf').style.display=t==='Prime mensuelle'&&x?'':'none';
    if(!x){ q('oinfo').innerHTML='Choisissez le contrat.'; return; } const s=x.st;
    if(t==='Prime mensuelle'){ const paid=s.ops.filter(z=>z.type==='Prime mensuelle').map(z=>+z.mois); q('o_mois').innerHTML=[...Array(s.mois)].map((_,k)=>`<option value="${k+1}" ${(+o?.mois||paid.length+1)===k+1?'selected':''}>Mois ${k+1} — fin le ${fdate(s.moisFin[k])}${paid.includes(k+1)?' (déjà payée)':''}</option>`).join(''); }
    q('oinfo').innerHTML=t==='Versement'?`Versement prévu : <b>${money(s.daily)}</b>/jour · Versé : <b>${money(s.verse)}</b>${s.retard>=1?` · En retard : <b style="color:var(--red)">${money(s.retard)}</b> (${s.joursRetard} j)`:''}`
      :t==='Capital restitué'?`Capital confié : <b>${money(x.C.capital)}</b> · Déjà restitué : <b>${money(s.restitue)}</b>`
      :`Primes mensuelles dues : <b>${s.nbDues} × ${money(s.primeM)}</b> · Payées : <b>${money(s.primeMV)}</b><br>Prime de fin : <b>${money(s.primeF)}</b>${s.primeFDue?'':' (due à la fin du contrat le '+fdate(x.C.fin)+')'}`; };
  const re=()=>{ info(); if(!o) q('o_m').value=sugg(q('o_c').value,q('o_t').value); };
  q('o_c').onchange=re; if(types.length>1) q('o_t').onchange=re; info();
  q('ok').onclick=()=>{ const c=q('o_c').value, m=+q('o_m').value, t=q('o_t').value;
    if(!c){ toast('Choisissez le contrat'); return; } if(!(m>0)){ toast('Saisissez le montant'); return; }
    const x=o||{id:uid(),cree:todayISO(),recu:nextNum(t==='Versement'?'VRS-CAP':t==='Capital restitué'?'RST-CAP':'PRM-CAP')};
    Object.assign(x,{contratId:c,type:t,montant:m,date:q('o_d').value||todayISO(),mode:q('o_mode').value,ref:q('o_ref').value.trim(),mois:t==='Prime mensuelle'?+q('o_mois').value:''});
    if(!o) S.cap.ops.push(x); save(); closeAll(); render(); toast(o?'Opération modifiée':'Opération enregistrée'); showReceipt(capReceipt(x),{capOp:x.id}); };
}
function capReceipt(o){
  const C=capById(o.contratId), a=C?agentOf(C):{nom:'—'}, f=F_('nncap'), st=C?capState(C,o.date):null;
  const base={num:o.recu||'—',f,date:o.date,from:a.nom,total:o.montant,head:CAP_HEAD,checks:[{l:'Mode',o:['Espèces','Mobile Money','Virement'],v:o.mode}]};
  if(o.type==='Versement'){ const i=st.ops.findIndex(z=>z.id===o.id), cum=st.ops.slice(0,i+1).filter(z=>z.type==='Versement').reduce((s,z)=>s+(+z.montant||0),0);
    return {...base,title:'Reçu de versement de l’agent',ref:'Contrat d’agent - Article 2 | Reçu de versement (2 exemplaires)',fromLabel:'Reçu de l’Agent M. / Mme',
      lines:[['Contrat N°',C.numero],['Date du versement',fdate(o.date)],['Versement prévu par jour',money(st.daily)],['Nombre de jours couverts',num(o.montant/(st.daily||1),1)],['Total versé à ce jour',money(cum)],
        ['Retard à ce jour',st.retard>=1?money(st.retard):'Aucun'],['Référence',o.ref]],sigs:['L’Agent','Pour N&N Capital (nom et signature)'],copies:['EXEMPLAIRE AGENT','EXEMPLAIRE N&N CAPITAL']}; }
  if(o.type==='Capital confié') return {...base,title:'Reçu de remise du capital',ref:'Contrat d’agent - Article 1 | Remise du capital (2 exemplaires)',fromLabel:'Remis à l’Agent M. / Mme',
    lines:[['Contrat N°',C?.numero],['Date de remise',fdate(o.date)],['Durée du contrat',C?.mois+' mois, du '+fdate(C?.debut)+' au '+fdate(C?.fin)],['Versement par jour (sauf dimanches)',st?money(st.daily):''],['Sort du capital',C?.capitalSort===CAP_SORT[1]?'Autre : '+(C.capitalAutre||''):C?.capitalSort]],
    sigs:['L’Agent (reçu le capital)','Pour N&N Capital (nom et signature)'],copies:['EXEMPLAIRE AGENT','EXEMPLAIRE N&N CAPITAL'],
    note:`Je soussigné(e) ${a.nom} reconnais avoir reçu de N&N Capital la somme ci-dessus au titre du contrat d’agent ${C?.numero||''}. Ce capital reste la propriété de N&N Capital et sert uniquement au micro-crédit.`};
  if(o.type==='Capital restitué') return {...base,title:'Reçu de restitution du capital',ref:'Contrat d’agent - Article 4 | Restitution du capital (2 exemplaires)',fromLabel:'Reçu de l’Agent M. / Mme',
    lines:[['Contrat N°',C?.numero],['Date',fdate(o.date)],['Capital confié',money(C?.capital)],['Reste à restituer',money(Math.max(0,(+C?.capital||0)-st.restitue))],['Référence',o.ref]],
    sigs:['L’Agent','Pour N&N Capital (nom et signature)'],copies:['EXEMPLAIRE AGENT','EXEMPLAIRE N&N CAPITAL']};
  return {...base,title:o.type==='Prime mensuelle'?'Reçu de prime mensuelle':'Reçu de prime de fin de contrat',ref:'Contrat d’agent - Article 3 | Paiement de prime (2 exemplaires)',fromLabel:'Payé à l’Agent M. / Mme',
    lines:[['Contrat N°',C?.numero],['Prime',o.type==='Prime mensuelle'?'Mois '+(o.mois||'')+' du contrat'+(o.mois&&st?' (fin le '+fdate(st.moisFin[o.mois-1])+')':''):'Fin de contrat ('+fdate(C?.fin)+')'],['Date du paiement',fdate(o.date)],['Référence',o.ref]],
    sigs:['Reçu par l’Agent','Pour N&N Capital (nom et signature)'],copies:['EXEMPLAIRE AGENT','EXEMPLAIRE N&N CAPITAL']};
}
function capFiche(id){
  const C=capById(id); if(!C) return; const st=capState(C), a=agentOf(C), open=!C.cloture&&!C.rupture;
  sheet(`<h3>${esc(a.nom)}</h3>
    <div style="margin:-8px 0 12px">${esc(C.numero)} · Agent micro-crédit · ${esc(siteOf(C))}<br>${badgeSt(st.statut)}${C.rupture?` <span style="font-size:13px;color:var(--muted)">le ${fdate(C.rupture)}</span>`:''}${C.cloture?` <span style="font-size:13px;color:var(--muted)">le ${fdate(C.cloture)}</span>`:''}</div>
    <div class="card"><div style="display:flex;justify-content:space-between;font-size:14px;gap:8px"><span>${st.joursPayes} / ${st.jTotal} jours versés</span><b>${money(st.verse)} / ${money(st.theo)}</b></div>
      <div class="prog" style="height:10px"><i style="width:${st.pct}%"></i></div></div>
    <div class="kpis" style="margin-top:10px">
      <div class="card kpi ${st.retard>=1&&open?'red':''}"><div class="l">En retard${st.joursRetard&&open?' ('+st.joursRetard+' j)':''}</div><div class="v">${money(open?st.retard:0)}</div></div>
      <div class="card kpi"><div class="l">Bénéfice net à ce jour</div><div class="v">${money(st.benef)}</div></div>
      <div class="card kpi"><div class="l">Primes à payer</div><div class="v">${money(st.primeMReste+st.primeFReste)}</div></div>
      <div class="card kpi ${st.capDu>=1?'red':''}"><div class="l">Capital à récupérer</div><div class="v">${money(st.capDu)}</div></div></div>
    ${st.sans>=1&&open?`<div class="card" style="margin-top:10px;font-size:14px">Dernier versement : <b>${st.lastV?fdate(st.lastV):'aucun'}</b> · <b style="color:var(--red)">${st.sans} jour(s)</b> sans versement${st.sans>=(+C.joursDemeure||3)?' — mise en demeure à envoyer (article 6)':''}</div>`:''}
    ${st.nextPrime&&open?`<div class="card" style="margin-top:10px;font-size:14px">Prochaine prime mensuelle : <b>${money(st.primeM)}</b> le <b>${fdate(st.nextPrime.date)}</b> (mois ${st.nextPrime.k})</div>`:''}
    ${open?`<button class="btn" data-act="capVersFor" data-arg="${C.id}|">${svg('coin',18)} Encaisser un versement</button>
      <button class="btn ghost" data-act="capPrimeFor" data-arg="${C.id}">Payer une prime / capital restitué</button>`:''}
    <div class="btn2"><button class="btn ghost" data-act="capPrint" data-arg="${C.id}">Contrat (PDF)</button><button class="btn ghost" data-act="capCarnet" data-arg="${C.id}">Carnet de versements</button></div>
    <div class="btn2"><button class="btn ghost" data-act="capRemRc" data-arg="${C.id}">Reçu de remise</button>${st.sans>=1&&open||st.retard>=1&&open?`<button class="btn ghost" data-act="capDemeure" data-arg="${C.id}">Mise en demeure</button>`:`<button class="btn ghost" data-act="capReleve" data-arg="${C.id}">Relevé (PDF)</button>`}</div>
    <h4>L’Agent</h4>
    <div class="card">${[['Nom et prénoms',a.nom],['Téléphone',a.tel],['Né(e) le',[fdate(a.naissance)==='—'?'':fdate(a.naissance),a.lieuNaissance&&'à '+a.lieuNaissance].filter(Boolean).join(' ')],['Profession',a.profession],['Demeurant à',a.adresse],['Pièce d’identité n°',a.pieceNum]]
      .map(([l,v])=>`<div class="row"><span>${l}</span><b>${esc(v||'—')}</b></div>`).join('')}</div>
    ${a.tel?`<a class="btn ghost" href="tel:${esc(a.tel)}">Appeler ${esc(a.tel)}</a>`:''}
    <h4>Conditions du contrat</h4>
    <div class="card">${[['Capital confié',money(C.capital)],['Durée',C.mois+' mois'],['Date de début',fdate(C.debut)],['Date de fin',fdate(C.fin)],['Versement par jour (sauf dimanches)',money(st.daily)+' ('+num(C.pctJour,2)+' %)'],
      ['Versement par mois ('+st.jm+' jours)',money(st.daily*st.jm)],['Prime mensuelle de l’Agent',money(st.primeM)+' ('+num(C.pctPrimeM,2)+' %)'],['Prime de fin de contrat',money(st.primeF)+' ('+num(C.pctPrimeF,2)+' %)'],
      ['Art. 4 — Capital',C.capitalSort===CAP_SORT[1]?'Autre : '+(C.capitalAutre||'—'):C.capitalSort],['Art. 6 — Mise en demeure / rupture',(C.joursDemeure||'—')+' j / '+(C.joursRupture||'—')+' j'],
      ['Art. 7 — Garantie',C.garantie===CAP_GAR[1]?(C.garantieDesc||'')+(C.garantieVal?' ('+money(C.garantieVal)+')':''):C.garantie],['Représentant N&N Capital',[C.representant,C.qualite].filter(Boolean).join(', ')],['Observations',C.notes]]
      .map(([l,v])=>`<div class="row"><span>${esc(l)}</span><b>${esc(v||'—')}</b></div>`).join('')}</div>
    <h4>Primes mensuelles</h4>
    <div class="card" style="padding:8px 10px"><div class="tblwrap"><table class="tbl"><thead><tr><th>Mois</th><th>Fin le</th><th>Prime</th><th>Payé</th><th>État</th></tr></thead>
      <tbody>${st.moisFin.map((d,k)=>{ const p=sum(st.ops.filter(o=>o.type==='Prime mensuelle'&&+o.mois===k+1),'montant'); const due=d<=todayISO()&&(!C.rupture||d<=C.rupture);
        return `<tr><td>${k+1}</td><td>${fdate(d)}</td><td>${num(st.primeM)}</td><td>${num(p)}</td><td class="st ${p>=st.primeM?'pos':due?'neg':''}">${p>=st.primeM?'Payée':due?'À payer':'À venir'}</td></tr>`; }).join('')}
      <tr><td colspan="2">Fin de contrat</td><td>${num(st.primeF)}</td><td>${num(st.primeFV)}</td><td class="st ${st.primeFV>=st.primeF?'pos':st.primeFDue?'neg':''}">${C.rupture?'Non due':st.primeFV>=st.primeF?'Payée':st.primeFDue?'À payer':'À venir'}</td></tr></tbody></table></div></div>
    <h4>Mouvements (${st.ops.length})</h4>
    <div class="list">${st.ops.slice().reverse().map(capOpItem).join('')}</div>
    ${open?`<div class="btn2" style="margin-top:8px">${C.fin<=todayISO()?`<button class="btn ghost" data-act="capClose" data-arg="${C.id}">Clôturer le contrat</button>`:''}<button class="btn ghost" data-act="capRupture" data-arg="${C.id}">Rompre (article 6)</button></div>`
      :`<button class="btn ghost" data-act="capReopen" data-arg="${C.id}">Rouvrir le contrat</button>`}
    <div class="btn2"><button class="btn ghost" data-act="editCap" data-arg="${C.id}">Modifier</button><button class="btn danger" data-act="delCap" data-arg="${C.id}">Supprimer</button></div>`);
}
function agentContratsHTML(a){
  const cs=S.cap.contrats.filter(C=>C.agentId===a.id);
  return `<h4>Contrats de l’agent (${cs.length})</h4><div class="list">${cs.map(C=>capItem(C)).join('')||'<div class="card empty" style="padding:12px">Aucun contrat</div>'}</div>
    <button class="btn" data-act="newCapFor" data-arg="${a.id}">Nouveau contrat pour cet agent</button>`;
}

/* ----- Documents imprimables N&N Capital ----- */
const CAP_MARK=`<div class="pd-cap"><svg width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="none" stroke="#1E8A4C" stroke-width="4"/><path d="M10 26l7-7 4 4 9-9" fill="none" stroke="#12284C" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 14h6v6" fill="none" stroke="#12284C" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg><div><b>N&amp;N</b><span>CAPITAL</span></div></div>`;
const pdHeadCap=()=>`<div class="pd-h"><div class="pd-logo"><img src="${LOGO}" alt=""><b>N&amp;N GROUPE</b></div>${CAP_MARK}</div>`;
const capFoot=right=>`<div class="pd-foot"><span>N&amp;N Capital, filiale de N&amp;N Groupe | ${esc(S.settings.company.adresse||'Pointe-Noire - Brazzaville, République du Congo')}</span><span>${esc(right)}</span></div>`;
const blank_=(v,w)=>v?`<b class="pd-u">${esc(v)}</b>`:`<span class="pd-u" style="min-width:${w||120}px">&nbsp;</span>`;
function capContratPrintHTML(C){
  const vierge=!C; C=C||{}; const a=vierge?{}:agentOf(C), m=vierge?null:capMoney(C);
  const d=s=>s?fdate(s):'';
  const V=(x)=>vierge?'':x;
  const nb=fdate(a.naissance)==='—'?'':fdate(a.naissance);
  const chk=(on,t)=>`${on?'☒':'☐'} ${t}`;
  return `<div class="pd pd-c">${pdHeadCap()}
    <div class="pd-cbar"><b>CONTRAT D’AGENT - MICRO-CRÉDIT</b><span>${vierge?'Modèle vierge à remplir':'Capital confié : '+num(C.capital)+' FCFA'} - Contrat N° ${vierge?'________':esc(C.numero)}</span></div>
    <p><b>ENTRE :</b> <b>N&amp;N Capital</b>, filiale de N&amp;N Groupe, active à Pointe-Noire et à Brazzaville (République du Congo), représentée par ${blank_(C.representant,180)}, qualité : ${esc(C.qualite||'co-fondateur')}, ci-après « <b>N&amp;N Capital</b> »,</p>
    <p><b>ET : M. / Mme</b> ${blank_(a.nom,220)}, né(e) le ${blank_(nb,80)} à ${blank_(a.lieuNaissance,100)}, profession ${blank_(a.profession,130)}, demeurant à ${blank_(a.adresse,170)}, pièce d’identité n° ${blank_(a.pieceNum,110)}, téléphone ${blank_(a.tel,90)}, ci-après « <b>l’Agent</b> ».</p>
    <table class="pd-k"><tr><td>Capital confié</td><td><b>${V(num(C.capital)+' FCFA')}</b></td><td>Durée du contrat</td><td><b>${V(C.mois+' mois')}</b></td></tr>
      <tr><td>Date de début</td><td><b>${V(d(C.debut))}</b></td><td>Date de fin</td><td><b>${V(d(C.fin))}</b></td></tr>
      <tr><td>Versement par jour (sauf dimanches)</td><td><b>${V(m&&num(m.daily)+' FCFA')}</b></td><td>Versement par mois (${vierge?26:m.jm} jours)</td><td><b>${V(m&&num(m.daily*m.jm)+' FCFA')}</b></td></tr>
      <tr><td>Prime mensuelle de l’Agent</td><td><b>${V(m&&num(m.primeM)+' FCFA')}</b></td><td>Prime de fin de contrat</td><td><b>${V(m&&num(m.primeF)+' FCFA')}</b></td></tr></table>
    <h5>Article 1 - Objet</h5><p>N&amp;N Capital confie à l’Agent le capital indiqué ci-dessus pour son activité de micro-crédit. Ce capital reste la propriété de N&amp;N Capital.</p>
    <h5>Article 2 - Versements de l’Agent</h5><p>L’Agent verse à N&amp;N Capital, chaque jour sauf le dimanche, le montant journalier indiqué, pendant toute la durée du contrat. Chaque versement est noté dans un carnet signé par les deux parties.</p>
    <h5>Article 3 - Primes</h5><p>N&amp;N Capital paie à l’Agent la prime mensuelle à la fin de chaque mois, et la prime de fin de contrat à la fin du contrat, si celui-ci est mené à son terme sans faute de l’Agent.</p>
    <h5>Article 4 - Capital confié</h5><p>${chk(C.capitalSort===CAP_SORT[0],'Le capital est restitué à N&amp;N Capital à la fin du contrat.')} &nbsp; ${chk(C.capitalSort===CAP_SORT[1],'Autre arrangement :')} ${blank_(C.capitalSort===CAP_SORT[1]?C.capitalAutre:'',220)}.</p>
    <h5>Article 5 - Obligations de l’Agent</h5><p>L’Agent utilise le capital uniquement pour le micro-crédit, jamais à des fins personnelles. Il tient un cahier de ses clients et de ses encaissements, le présente à N&amp;N Capital sur simple demande, informe N&amp;N Capital de tout impayé ou problème, et ne cède pas le contrat.</p>
    <h5>Article 6 - Retard et rupture</h5><p>Si l’Agent ne verse pas pendant ${blank_(C.joursDemeure,40)} jours consécutifs, N&amp;N Capital lui adresse une mise en demeure écrite. Sans paiement dans ${blank_(C.joursRupture,40)} jours, N&amp;N Capital peut mettre fin au contrat et exiger la restitution du capital et des versements dus ; la prime de fin de contrat n’est alors pas due. N&amp;N Capital peut agir en justice pour récupérer ses sommes.</p>
    <h5>Article 7 - Garantie</h5><p>${chk(C.garantie===CAP_GAR[0],'Aucune garantie.')} &nbsp; ${chk(C.garantie===CAP_GAR[1],'Garantie de l’Agent :')} ${blank_(C.garantie===CAP_GAR[1]?C.garantieDesc:'',200)} (valeur : ${blank_(C.garantie===CAP_GAR[1]&&C.garantieVal?num(C.garantieVal):'',80)} FCFA).</p>
    <h5>Article 8 - Droit applicable</h5><p>Le contrat est soumis au droit en vigueur en République du Congo. Les parties cherchent d’abord une solution à l’amiable ; à défaut, les tribunaux du lieu de signature sont compétents.</p>
    <p>Fait à ${blank_(C.lieu,110)}, le ${blank_(vierge?'':fdate(C.debut),90)}, en deux exemplaires originaux, dont un remis à l’Agent. L’Agent recopie à la main : « <b>Lu et approuvé, bon pour accord</b> ».</p>
    ${pdSig('L’Agent (mention manuscrite et signature)','Pour N&N Capital (nom, qualité, cachet, signature)')}
    ${capFoot('Contrat d’agent - micro-crédit')}</div>`;
}
function capCarnetPrintHTML(C){
  const st=capState(C), a=agentOf(C), vs=st.ops.filter(o=>o.type==='Versement');
  let h='';
  for(let k=0;k<st.mois;k++){
    const s=k===0?C.debut:addM(C.debut,k), e=st.moisFin[k]; const rows=[]; let d=s;
    while(d<=e){ if(!isSun(d)){ const p=sum(vs.filter(o=>o.date===d),'montant'); rows.push([fdate(d),cap1(new Date(d+'T00:00').toLocaleDateString('fr-FR',{weekday:'long'})),num(st.daily),p?num(p):'','','']); } d=addD(d,1); }
    const tot=sum(vs.filter(o=>o.date>=s&&o.date<=e),'montant');
    h+=`<div class="pd" style="${k?'break-before:page':''}">${pdHeadCap()}
      <div class="pd-cbar"><b>CARNET DE VERSEMENTS DE L’AGENT</b><span>Contrat N° ${esc(C.numero)} - Mois ${k+1} / ${st.mois} (du ${fdate(s)} au ${fdate(e)})</span></div>
      <div class="pd-g">${pdF('Agent',a.nom)}${pdF('Téléphone',a.tel)}${pdF('Capital confié',num(C.capital)+' FCFA')}${pdF('Versement par jour',num(st.daily)+' FCFA')}</div>
      ${pdTable(['Date','Jour','Prévu (FCFA)','Versé (FCFA)','Signature Agent','Signature N&N'],[...rows,{cls:'tot',c:['<b>TOTAL DU MOIS</b>','',num(st.daily*rows.length),num(tot),'','']}],[2,3])}
      <div class="pd-g">${pdF('Prime mensuelle due ('+fdate(e)+')',num(st.primeM)+' FCFA')}${pdF('Prime payée le / montant','')}</div>
      ${capFoot('Carnet de versements - Article 2 du contrat')}</div>`;
  }
  return h;
}
function capRelevePrintHTML(C){
  const st=capState(C), a=agentOf(C); let solde=0;
  const mv=st.ops.map(o=>{ const sg=CAP_IN.includes(o.type)?1:-1; solde+=sg*(+o.montant||0); return [fdate(o.date),esc(CAP_LBL[o.type]+(o.mois?' (mois '+o.mois+')':'')),esc(o.recu||''),(sg<0?'− ':'')+num(o.montant)]; });
  return `<div class="pd">${pdHeadCap()}<div class="pd-cbar"><b>RELEVÉ DE L’AGENT</b><span>Contrat N° ${esc(C.numero)} - au ${fdate(todayISO())}</span></div>
    <div class="pd-g">${pdF('Agent',a.nom)}${pdF('Téléphone',a.tel)}${pdF('Période',fdate(C.debut)+' au '+fdate(C.fin))}${pdF('Statut',st.statut)}</div>
    <div class="pd-sec">Situation</div>
    ${pdTable(['Désignation','Montant (FCFA)'],[['Capital confié',num(C.capital)],['Jours de versement écoulés',st.jEcoules+' / '+st.jTotal],['Versements attendus à ce jour',num(st.attendu)],['Versements reçus',num(st.verse)],
      ['Retard',num(st.retard)],['Primes mensuelles payées',num(st.primeMV)],['Prime de fin de contrat payée',num(st.primeFV)],['Primes restant à payer',num(st.primeMReste+st.primeFReste)],['Capital restitué',num(st.restitue)],['<b>Bénéfice net de N&N Capital</b>','<b>'+num(st.benef)+'</b>']],[1])}
    <div class="pd-sec">Mouvements</div>${pdTable(['Date','Opération','Reçu N°','Montant (FCFA)'],mv,[3])}
    ${pdSig('L’Agent (signature)','Pour N&N Capital (nom, signature)')}${capFoot('Relevé de l’agent')}</div>`;
}
function capDemeurePrintHTML(C){
  const st=capState(C), a=agentOf(C), lim=addD(todayISO(),+C.joursRupture||7);
  return `<div class="pd pd-c">${pdHeadCap()}<div class="pd-cbar"><b>MISE EN DEMEURE DE PAYER</b><span>Contrat d’agent N° ${esc(C.numero)} - Article 6</span></div>
    <p style="text-align:right">Fait à ${esc(C.lieu||siteOf(C))}, le ${fdate(todayISO())}</p>
    <p><b>À l’attention de M. / Mme ${esc(a.nom)}</b>${a.adresse?', demeurant à '+esc(a.adresse):''}${a.tel?', téléphone '+esc(a.tel):''}.</p>
    <p>Par contrat d’agent N° ${esc(C.numero)} signé le ${fdate(C.debut)}, N&amp;N Capital vous a confié un capital de <b>${num(C.capital)} FCFA</b> pour votre activité de micro-crédit, contre un versement de <b>${num(st.daily)} FCFA</b> chaque jour sauf le dimanche (article 2).</p>
    <p>À ce jour, ${st.lastV?'votre dernier versement date du <b>'+fdate(st.lastV)+'</b>':'aucun versement n’a été reçu'}, soit <b>${st.sans} jour(s)</b> sans versement.</p>
    ${pdTable(['Désignation','Montant (FCFA)'],[['Versements attendus à ce jour ('+st.jEcoules+' jours)',num(st.attendu)],['Versements reçus',num(st.verse)],['<b>Montant en retard</b>','<b>'+num(st.retard)+'</b>']],[1])}
    <p>Conformément à l’article 6 du contrat, nous vous mettons en demeure de payer la somme de <b>${num(st.retard)} FCFA</b> (${esc(cap1(enLettres(st.retard)))} francs CFA) au plus tard le <b>${fdate(lim)}</b>.</p>
    <p>Sans paiement dans ce délai, N&amp;N Capital pourra mettre fin au contrat et exiger la restitution du capital et des versements dus ; la prime de fin de contrat ne sera alors pas due. N&amp;N Capital pourra agir en justice pour récupérer ses sommes.</p>
    ${pdSig('Pour N&N Capital (nom, qualité, signature)','Reçu le ____ / ____ / ______ par l’Agent (signature ou « refus de signer »)')}
    ${capFoot('Mise en demeure - contrat d’agent')}</div>`;
}
function capRegistrePrintHTML(){
  const cs=S.cap.contrats.filter(siteOk).slice().sort((a,b)=>(a.debut||'').localeCompare(b.debut||''));
  const R=cs.map((C,i)=>{const st=capState(C);return {C,st,i:i+1};}), T=k=>R.reduce((s,r)=>s+k(r),0);
  return `<div class="pd">${pdHeadCap()}<div class="pd-cbar"><b>REGISTRE DES AGENTS${cur.site!=='Tous'?' — SITE DE '+esc(cur.site.toUpperCase()):''}</b><span>Au ${fdate(todayISO())}</span></div>
    ${pdTable(['N°','Contrat','Agent','Téléphone','Capital','Par jour','Début','Fin','Versé','Retard','Primes payées','Net N&N','Statut'],
      [...R.map(r=>[r.i,esc(r.C.numero),esc(agentOf(r.C).nom),esc(agentOf(r.C).tel||''),num(r.C.capital),num(r.st.daily),fdate(r.C.debut),fdate(r.C.fin),num(r.st.verse),num(r.st.retard),num(r.st.primeMV+r.st.primeFV),num(r.st.benef),r.st.statut]),
       {cls:'tot',c:['','','<b>TOTAL</b>','',num(T(r=>+r.C.capital||0)),num(T(r=>r.st.daily)),'','',num(T(r=>r.st.verse)),num(T(r=>r.st.retard)),num(T(r=>r.st.primeMV+r.st.primeFV)),num(T(r=>r.st.benef)),'']}],[4,5,8,9,10,11])}
    ${capFoot('Registre des agents - usage interne')}</div>`;
}
function capModelPrintHTML(){
  const p=S.capsim, F=capModel({...p,pctJours:100}), n=F.n, opt=capOptions(p), sens=[100,90,80,70,60,55,50];
  return `<div class="pd">${pdHeadCap()}<h1 class="pd-title">MODÈLE D’INVESTISSEMENT PAR AGENT</h1><div class="pd-sub">Micro-crédit - N&amp;N Capital, filiale de N&amp;N Groupe</div>
    <div class="pd-sec">Comment ça marche</div>
    <p class="pd-note" style="font-size:10.5px">N&amp;N Capital confie un capital à un agent, qui l’utilise pour son activité de micro-crédit. L’agent verse chaque jour ${num(p.pctJour,2)} % du capital (sauf les dimanches) pendant ${F.mo} mois. En échange, N&amp;N Capital lui paie une prime chaque mois (${num(p.pctPrimeM,2)} % du capital) et une prime de fin de contrat (${num(p.pctPrimeF,2)} % du capital). N&amp;N Capital est indépendante de N&amp;N Investissements.</p>
    <div class="pd-sec">Un agent à ${num(F.c)} FCFA${n>1?' — et '+n+' agents':''}</div>
    ${pdTable(['Désignation','1 agent (FCFA)',...(n>1?[n+' agents (FCFA)']:[])],[['Capital confié',F.c],['Versement de l’agent par jour (sauf dimanches)',F.daily],['Versement par mois ('+F.jm+' jours)',F.vm],['Prime mensuelle payée à l’agent',F.pm],['Revenu mensuel de N&N Capital',F.revM],
      ['Revenu de N&N Capital sur '+F.mo+' mois',F.rev],['Prime de fin de contrat',F.pf],['Total gagné par l’agent',F.agent],['<b>BÉNÉFICE NET DE N&N CAPITAL</b>',F.net]].map(([l,v])=>[l.startsWith('<')?l:esc(l),num(v),...(n>1?[num(v*n)]:[])]).concat([['<b>RENDEMENT SUR LE CAPITAL</b>',num(F.rend,0)+' %',...(n>1?[num(F.rend,0)+' %']:[])]]),[1,2])}
    <div class="pd-sec">Choix des primes (mensuelle / fin de contrat)</div>
    ${pdTable(['Primes','Gain de l’agent','Gain de N&N Capital','N&N Capital gagne'],opt.map(o=>({cls:o.cur?'tot':'',c:[(o.cur?'Retenu : ':'')+num(o.a)+' % / '+num(o.b)+' %',num(o.M.agent),num(o.M.net),o.M.agent?num(o.M.net/o.M.agent,1)+' fois l’agent':'—']})),[1,2])}
    <div class="pd-sec">Revenu cumulé mois par mois</div>
    ${pdTable(['Mois','1 agent',...(n>1?[n+' agents']:[])],[...[...Array(F.mo)].map((_,i)=>['Mois '+(i+1),num(F.revM*(i+1)),...(n>1?[num(F.revM*(i+1)*n)]:[])]),{cls:'tot',c:['Bénéfice net (après prime de fin)',num(F.net),...(n>1?[num(F.net*n)]:[])]}],[1,2])}
    <div class="pd-sec">Si l’agent ne verse pas tous les jours</div>
    ${pdTable(['Jours payés','Par mois','1 agent',...(n>1?[n+' agents']:[])],sens.map(s=>{const x=capModel(p,s);return [s+' %',num(F.jm*s/100,1)+' jours',num(x.net),...(n>1?[num(x.net*n)]:[])];}),[2,3])}
    <p class="pd-note">Le modèle devient déficitaire sous environ ${num(F.seuil,0)} % des jours payés. ${num(F.rend,0)} % est un maximum théorique : ${F.jm} jours payés par mois, ${F.mo} mois complets, aucun retard ni abandon. Le capital confié n’est pas pris en compte. Les primes sont des engagements : gardez une réserve. Suivez chaque agent chaque jour et arrêtez vite en cas d’impayés répétés.</p>
    ${capFoot('Modèle de calcul - usage interne')}</div>`;
}
function capBilanPrintHTML(){
  const p=prefixNow(), lbl=periodLabel(), kind=cur.bt==='mois'?'mensuel':'annuel', s=capStats(p,cur.site);
  const rows=S.cap.contrats.filter(siteOk).map(C=>{ const O=S.cap.ops.filter(o=>o.contratId===C.id&&(o.date||'').startsWith(p)); const by=t=>sum(O.filter(o=>o.type===t),'montant');
    return {C,v:by('Versement'),pr:by('Prime mensuelle')+by('Prime de fin de contrat')}; }).filter(r=>r.v||r.pr);
  let h=`<div class="pd">${pdHeadCap()}<div class="pd-cbar"><b>BILAN ${kind.toUpperCase()} — ${esc(lbl.toUpperCase())}</b><span>${cur.site==='Tous'?'Tous les sites':esc(cur.site)}</span></div>
    ${pdTable(['Désignation','Montant'],[['Nouveaux contrats d’agent',s.newC],['Versements des agents ('+s.nbVers+')',money(s.verse)],['Primes mensuelles payées',money(s.primeM)],['Primes de fin de contrat payées',money(s.primeF)],
      ['<b>Bénéfice net (versements − primes)</b>','<b>'+money(s.benef)+'</b>'],['Capital confié aux agents',money(s.confie)],['Capital restitué',money(s.restitue)]],[1])}
    <div class="pd-sec">Par agent</div>${pdTable(['Agent','Contrat','Versé','Primes','Net'],rows.map(r=>[esc(agentOf(r.C).nom),esc(r.C.numero),num(r.v),num(r.pr),num(r.v-r.pr)]),[2,3,4])}`;
  if(cur.bt==='an') h+=`<div class="pd-sec">Mois par mois</div>`+pdTable(['Mois','Versé','Primes','Net','Contrats'],[...Array(12)].map((_,i)=>{const x=capStats(cur.by+'-'+pad(i+1),cur.site);
    return [cap1(MOIS[i]),num(x.verse),num(x.primeM+x.primeF),num(x.benef),x.newC]}),[1,2,3,4]);
  return h+capFoot('Document confidentiel')+'</div>';
}

/* ----- Actions N&N Capital ----- */
const ACT3={
  cap:id=>capFiche(id),
  newCap:()=>capForm(),
  newCapFor:id=>{ closeAll(); capForm(null,{agentId:id}); },
  editCap:id=>{ closeAll(); capForm(capById(id)); },
  delCap:id=>{ const C=capById(id); if(!confirm(`Supprimer le contrat ${C.numero} et toutes ses opérations ?`)) return;
    S.cap.contrats=S.cap.contrats.filter(x=>x.id!==id); S.cap.ops=S.cap.ops.filter(o=>o.contratId!==id); save(); closeAll(); render(); toast('Contrat supprimé'); },
  newCapVers:()=>capOpForm('Versement'),
  newCapPrime:()=>capOpForm('Prime'),
  capVersFor:a=>{ const [id,d]=a.split('|'); capOpForm('Versement',id,d||''); },
  capPrimeFor:id=>capOpForm('Prime',id),
  capQuick:a=>{ const [id,d]=a.split('|'), C=capById(id), m=capMoney(C);
    S.cap.ops.push({id:uid(),contratId:id,type:'Versement',date:d,montant:m.daily,mode:'Espèces',ref:'',recu:nextNum('VRS-CAP'),cree:todayISO()});
    save(); render(); toast('Versement de '+agentOf(C).nom+' enregistré'); },
  capRc:id=>{ const o=S.cap.ops.find(x=>x.id===id); if(o) showReceipt(capReceipt(o),{capOp:o.id}); },
  capRemRc:id=>{ const o=S.cap.ops.find(x=>x.contratId===id&&x.type==='Capital confié'); if(o) showReceipt(capReceipt(o),{capOp:o.id}); else toast('Aucune remise enregistrée'); },
  capPrint:id=>{ const C=capById(id); printDoc(capContratPrintHTML(C),'Contrat '+C.numero); },
  capBlank:()=>printDoc(capContratPrintHTML(null),'Contrat d’agent vierge'),
  capCarnet:id=>{ const C=capById(id); printDoc(capCarnetPrintHTML(C),'Carnet '+C.numero); },
  capReleve:id=>{ const C=capById(id); printDoc(capRelevePrintHTML(C),'Relevé '+C.numero); },
  capDemeure:id=>{ const C=capById(id); printDoc(capDemeurePrintHTML(C),'Mise en demeure '+C.numero); },
  capRegPrint:()=>printDoc(capRegistrePrintHTML(),'Registre des agents',true),
  capModelPrint:()=>printDoc(capModelPrintHTML(),'Modèle d’investissement par agent'),
  capSimShare:()=>shareText(capSimText()),
  capPreset:a=>{ const [m,f]=a.split('|'); S.capsim.pctPrimeM=+m; S.capsim.pctPrimeF=+f; save(); render(); },
  capSimToContract:()=>{ const p=S.capsim; capForm(null,{capital:p.capital,pctJour:p.pctJour,joursMois:p.joursMois,mois:p.mois,pctPrimeM:p.pctPrimeM,pctPrimeF:p.pctPrimeF}); },
  capClose:id=>{ const C=capById(id), st=capState(C);
    const rest=[st.primeMReste>=1&&'primes mensuelles '+money(st.primeMReste),st.primeFReste>=1&&'prime de fin '+money(st.primeFReste),st.capDu>=1&&'capital à récupérer '+money(st.capDu),st.retard>=1&&'versements en retard '+money(st.retard)].filter(Boolean);
    if(!confirm(rest.length?'Il reste : '+rest.join(', ')+'.\nClôturer quand même le contrat ?':'Clôturer le contrat '+C.numero+' ?')) return;
    C.cloture=todayISO(); save(); closeAll(); render(); toast('Contrat clôturé'); capFiche(id); },
  capRupture:id=>{ const C=capById(id); if(!confirm('Mettre fin au contrat '+C.numero+' (article 6) ?\nLa prime de fin de contrat ne sera pas due et le capital devient exigible.')) return;
    C.rupture=todayISO(); save(); closeAll(); render(); toast('Contrat rompu'); capFiche(id); },
  capReopen:id=>{ const C=capById(id); C.rupture=''; C.cloture=''; save(); closeAll(); render(); capFiche(id); },
  kf:v=>{ cur.kf=v; keepNav(); render(); },
  kp:v=>{ cur.kp=v; keepNav(); render(); },
  kmAll:()=>{ cur.km=cur.km?'':curYM(); keepNav(); render(); },
  kdToday:()=>{ cur.kd=''; keepNav(); render(); },
};
