/* ===================== N&N Investissements : calculs ===================== */
const SITES=['Pointe-Noire','Brazzaville'];
const defSite=()=>S.settings.site||'Pointe-Noire';
const INV_HEAD='N&N INVESTISSEMENTS - filiale de N&N Groupe';
const PART_HEAD='N&N GROUPE - INVESTISSEURS PARTENAIRES';
const PAYOUT=['Rémunération versée','Remboursement du capital','Retrait'];
const siteOf=x=>x.site||defSite();

function calcPret(p){
  const P=+p.montant||0;
  if(p.mode==='unique'){ const it=P*(+p.taux||0)/100, frais=+p.frais||0;
    return {n:1,rows:[{i:1,ech:P+it,it,cap:P,rest:0}],premiere:P+it,derniere:P+it,interets:it,assTot:0,frais,cout:it+frais,total:P+it+frais,P}; }
  const n=Math.max(1,Math.round((+p.duree||0)*(p.unite==='ans'?12:1)));
  const r=p.tunit==='mois'?(+p.taux||0)/100:(+p.taux||0)/100/12;
  const ass=P*(+p.assurance||0)/100/12, rows=[]; let rest=P, interets=0;
  const m0=p.mode==='constante'?(r?P*r/(1-Math.pow(1+r,-n)):P/n):0;
  for(let i=1;i<=n;i++){
    const it=p.mode==='simple'?P*r:rest*r, cap=p.mode==='constante'?m0-it:P/n, ech=cap+it;
    rest=Math.max(0,rest-cap); interets+=it; rows.push({i,ech:ech+ass,it,cap,rest});
  }
  const frais=+p.frais||0, assTot=ass*n;
  return {n,rows,premiere:rows[0].ech,derniere:rows[n-1].ech,interets,assTot,frais,cout:interets+assTot+frais,total:P+interets+assTot+frais,P};
}
const MODE_LBL={unique:'En une fois à l’échéance',constante:'Mensualités fixes',degressif:'Mensualités dégressives',simple:'Mensualités à intérêt fixe'};
const TYPE_LBL={simple:'Prêt sans garantie',gage:'Prêt avec garantie (gage)'};
const tauxLbl=L=>L.mode==='unique'?num(L.taux,2)+' %':num(L.taux,2)+' % par '+(L.tunit==='mois'?'mois':'an');
const loanById=id=>S.inv.loans.find(L=>L.id===id);
const clientOf=L=>S.data.nsinv.clients.find(c=>c.id===L.clientId)||{nom:L.clientNom||'—'};
const byDate=(a,b)=>(a.date||'').localeCompare(b.date||'')||(a.cree||'').localeCompare(b.cree||'');
function sched(L){
  const R=calcPret({montant:L.montant,taux:L.taux,tunit:L.tunit,duree:L.duree,unite:'mois',mode:L.mode});
  if(L.mode==='unique') R.rows[0].due=L.echeance||addD(L.debut||todayISO(),30);
  else { const first=L.premiere||addM(L.debut||todayISO(),1); R.rows.forEach((r,i)=>r.due=addM(first,i)); }
  return R;
}
const loanEch=L=>{const R=sched(L); return R.rows[R.n-1].due;};
const gageTotal=L=>(L.gage||[]).reduce((s,g)=>s+(+g.valeur||0),0);
function loanState(L){
  const R=sched(L), t=todayISO();
  const pays=S.inv.pays.filter(p=>p.loanId===L.id&&p.type==='Remboursement').sort(byDate);
  const paid=sum(pays,'montant'), total=R.rows.reduce((s,r)=>s+r.ech,0);
  let expected=0, cum=paid;
  R.rows.forEach(r=>{ if(r.due<t) expected+=r.ech;
    const cov=Math.min(r.ech,Math.max(0,cum)); cum-=r.ech; r.paid=cov;
    r.st=cov>=r.ech-1?'Payé':r.due<t?'En retard':cov>0?'Partiel':'À venir'; });
  const retard=Math.max(0,expected-paid), reste=Math.max(0,total-paid);
  const next=R.rows.find(r=>r.st!=='Payé'), late=R.rows.find(r=>r.st==='En retard');
  let c=0, soldeLe=''; for(const p of pays){ c+=+p.montant||0; if(c>=total-1){ soldeLe=p.date; break; } }
  const statut=reste<1?'Soldé':L.litige?'En litige':retard>=1?'En retard':'Actif';
  const stDate={Soldé:soldeLe,'En litige':L.litige,'En retard':late?addD(late.due,1):'',Actif:''}[statut];
  return {R,pays,paid,total,reste,retard,next,jours:late?daysBetween(late.due,t):0,statut,stDate,pct:total?Math.min(100,paid/total*100):0};
}
function allocPays(L){
  const R=sched(L), pays=S.inv.pays.filter(p=>p.loanId===L.id&&p.type==='Remboursement').sort(byDate), out=[];
  let ri=0, left=R.rows[0]?.ech||0;
  pays.forEach(p=>{ let amt=+p.montant||0, it=0, cap=0;
    while(amt>1e-9&&ri<R.rows.length){ const r=R.rows[ri], take=Math.min(amt,left);
      if(r.ech>0){ it+=take*r.it/r.ech; cap+=take*r.cap/r.ech; }
      amt-=take; left-=take; if(left<=1e-9){ ri++; left=R.rows[ri]?.ech||0; } }
    cap+=amt; out.push({p,it,cap}); });
  return out;
}
function convState(C){
  const t=todayISO(), rem=(+C.montant||0)*(+C.taux||0)/100, total=(+C.montant||0)+rem;
  const mv=S.inv.imv.filter(m=>m.convId===C.id).sort(byDate);
  const verse=sum(mv.filter(m=>PAYOUT.includes(m.type)||m.type==='Renouvellement'),'montant');
  const el=Math.min(1,Math.max(0,daysBetween(C.date,t)/(+C.jours||30)));
  const reste=Math.max(0,total-verse);
  const statut=reste<1?(mv.some(m=>m.type==='Renouvellement')?'Renouvelée':'Clôturée'):t>C.echeance?'Échéance dépassée':'En cours';
  return {rem,total,verse,acquise:rem*el,reste,statut,mv};
}
const trOrigin=t=>t.sens==='PNR-BZV'?'Pointe-Noire':'Brazzaville';
const SENS_LBL={'BZV-PNR':'De Brazzaville vers Pointe-Noire','PNR-BZV':'De Pointe-Noire vers Brazzaville'};
function invStats(prefix,site='Tous'){
  const inSite=x=>site==='Tous'||siteOf(x)===site;
  const loans=S.inv.loans.filter(inSite), ids=new Set(loans.map(L=>L.id));
  const P=S.inv.pays.filter(p=>ids.has(p.loanId)&&(p.date||'').startsWith(prefix));
  const by=t=>sum(P.filter(p=>p.type===t),'montant');
  let it=0, cap=0;
  loans.forEach(L=>allocPays(L).forEach(a=>{ if((a.p.date||'').startsWith(prefix)){ it+=a.it; cap+=a.cap; } }));
  const nl=loans.filter(L=>(L.debut||'').startsWith(prefix));
  const convs=S.inv.convs.filter(inSite), cids=new Set(convs.map(c=>c.id));
  const MV=S.inv.imv.filter(m=>cids.has(m.convId)&&(m.date||'').startsWith(prefix));
  const cl=site==='Tous'?S.data.nsinv.clients:S.data.nsinv.clients.filter(c=>loans.some(L=>L.clientId===c.id));
  return {decaisse:by('Décaissement'),rembourse:by('Remboursement'),frais:by('Frais'),penal:by('Pénalité'),it,cap,
    nbRemb:P.filter(p=>p.type==='Remboursement').length,newLoans:nl.length,newAmt:sum(nl,'montant'),
    newClients:cl.filter(c=>(c.cree||'').startsWith(prefix)).length,
    apports:sum(MV.filter(m=>m.type==='Apport'),'montant'),verseInv:sum(MV.filter(m=>PAYOUT.includes(m.type)),'montant'),
    newConvs:convs.filter(c=>(c.date||'').startsWith(prefix)&&!c.parent).length,
    fraisTr:sum(S.inv.transfers.filter(t=>(t.date||'').startsWith(prefix)&&(site==='Tous'||trOrigin(t)===site)),'frais')};
}
function invFlux(prefix){
  const s=invStats(prefix);
  return {inc:s.rembourse+s.frais+s.penal+s.apports,exp:s.decaisse+s.verseInv+s.fraisTr,
    parts:[{l:'Remboursements de prêts',v:s.rembourse,s:1},{l:'Frais de dossier',v:s.frais,s:1},{l:'Pénalités',v:s.penal,s:1},{l:'Apports des investisseurs',v:s.apports,s:1},
      {l:'Prêts décaissés',v:s.decaisse,s:-1},{l:'Versements aux investisseurs',v:s.verseInv,s:-1},{l:'Frais de transfert',v:s.fraisTr,s:-1}]};
}
function encoursAt(D,site='Tous'){
  let tot=0; const actifs=new Set();
  S.inv.loans.filter(L=>(L.debut||'')<=D&&(site==='Tous'||siteOf(L)===site)).forEach(L=>{
    const capRemb=allocPays(L).filter(a=>(a.p.date||'')<=D).reduce((s,a)=>s+a.cap,0);
    const rest=Math.max(0,(+L.montant||0)-capRemb); tot+=rest; if(rest>1) actifs.add(L.clientId); });
  return {encours:tot,actifs:actifs.size};
}

/* ===================== N&N Investissements : vues ===================== */
const ST_CLS={'En retard':'red','En litige':'warn','Soldé':'ok','Échéance dépassée':'red','Clôturée':'ok','Renouvelée':'ok','Reçu':'ok','Écart':'red','En attente':'warn'};
const badgeSt=st=>`<span class="badge ${ST_CLS[st]||''}">${esc(st)}</span>`;
function siteChips(){ return `<div class="filters">${['Tous',...SITES].map(s=>`<button class="${cur.site===s?'on':''}" data-act="site" data-arg="${s}">${s==='Tous'?'Tous les sites':s}</button>`).join('')}</div>`; }
const siteOk=x=>cur.site==='Tous'||siteOf(x)===cur.site;
function loanItem(L,st){
  st=st||loanState(L); const c=clientOf(L);
  return `<button class="card item" data-s="${esc((c.nom+' '+L.numero+' '+(L.objet||'')+' '+(c.tel||'')).toLowerCase())}" data-act="loan" data-arg="${L.id}">
    <div class="ic">${svg(L.type==='gage'?'key':'coin',20)}</div>
    <div class="tx"><div class="t">${esc(c.nom)}</div><div class="s">${esc(L.numero)} · ${money(L.montant)} · éch. ${fdate(loanEch(L))}</div>
      <div class="prog"><i style="width:${st.pct}%"></i></div>${badgeSt(st.statut)}${st.retard>=1?` <span class="badge red">${st.jours} j</span>`:''} <span class="badge">${esc(siteOf(L))}</span></div>
    <div class="r">${money(st.reste)}<div class="s">reste dû</div></div></button>`;
}
function viewInvDash(){
  const t=todayISO(), lim=addD(t,7), ym=curYM();
  const states=S.inv.loans.map(L=>({L,st:loanState(L)}));
  const actifs=states.filter(x=>x.st.statut!=='Soldé'), late=states.filter(x=>x.st.statut==='En retard');
  const ms=invStats(ym), enc=encoursAt(t);
  const cs=S.inv.convs.map(C=>({C,st:convState(C)})).filter(x=>x.st.reste>=1);
  const soon=actifs.filter(x=>x.st.next&&x.st.next.st!=='En retard'&&x.st.next.due<=lim&&x.st.statut!=='En litige');
  const trw=S.inv.transfers.filter(x=>!x.recuLe);
  const alerts=[...late.map(x=>({red:1,t:clientOf(x.L).nom+' — '+x.L.numero,s:`${money(x.st.retard)} en retard depuis ${x.st.jours} jour(s) · ${esc(siteOf(x.L))}`,act:'loan',arg:x.L.id})),
    ...soon.map(x=>({t:clientOf(x.L).nom+' — échéance le '+fdate(x.st.next.due),s:money(x.st.next.ech-x.st.next.paid)+' à payer',act:'loan',arg:x.L.id})),
    ...cs.filter(x=>x.C.echeance<=lim).map(x=>({red:x.C.echeance<t,t:'Investisseur '+x.C.nom+' — échéance le '+fdate(x.C.echeance),s:money(x.st.reste)+' à rendre · '+esc(x.C.option||''),act:'conv',arg:x.C.id})),
    ...trw.map(x=>({t:'Transfert '+x.numero+' non confirmé',s:SENS_LBL[x.sens]+' · '+money(x.montant),act:'tr',arg:x.id}))];
  const last=S.inv.pays.slice().sort(byDate).reverse().slice(0,5);
  return `${backupBanner()}
  <div class="card actions" style="padding:8px">
    <button class="act" data-act="newLoan"><span class="ic">${svg('plus')}</span>Nouveau prêt</button>
    <button class="act" data-act="newPay"><span class="ic">${svg('coin')}</span>Paiement</button>
    <button class="act" data-act="newConv"><span class="ic">${svg('hand')}</span>Apport</button>
    <button class="act" data-act="newTr"><span class="ic">${svg('swap')}</span>Transfert</button></div>
  <h2 class="sec">Situation au ${fdate(t)}</h2>
  ${kpiHTML([{l:'Clients',v:S.data.nsinv.clients.length},{l:'Prêts actifs',v:actifs.length},{l:'Capital prêté à récupérer',v:enc.encours,f:'money'},
    {l:'Total restant dû (avec intérêts)',v:actifs.reduce((s,x)=>s+x.st.reste,0),f:'money'},{l:'Encaissé ce mois (prêts)',v:ms.rembourse+ms.frais+ms.penal,f:'money'},
    {l:'Montant en retard',v:late.reduce((s,x)=>s+x.st.retard,0),f:'money',red:1},{l:'Apports investisseurs en cours',v:sum(cs.map(x=>x.C),'montant'),f:'money'},
    {l:'Dû aux investisseurs',v:cs.reduce((s,x)=>s+x.st.reste,0),f:'money'}])}
  ${alertsHTML(alerts)}
  ${sinceHTML(F_('nsinv'))}
  <h2 class="sec">Derniers paiements</h2>
  <div class="list">${last.length?last.map(payItem).join(''):'<div class="card empty">Aucun paiement</div>'}</div>
  <h2 class="sec">Menus</h2>
  <div class="sub-grid">${[['prets','Prêts','coin',S.inv.loans.length+' prêt(s)'],['registre','Registre des prêts','list','Par site'],['paiements','Paiements','receipt',S.inv.pays.length+' opération(s)'],
    ['investisseurs','Investisseurs','hand',S.inv.convs.length+' convention(s)'],['transferts','Transferts','swap',S.inv.transfers.length+' bordereau(x)'],['clients','Clients','user',S.data.nsinv.clients.length+' client(s)'],
    ['bilans','Bilans','chart','Mensuel et annuel'],['simulateur','Simulateur','calc','Calcul d’un prêt']]
    .map(([id,l,ic,s])=>`<button class="card tile" data-go="nsinv|${id}"><div class="ic" style="background:#107958">${svg(ic)}</div><div><b>${l}</b><br><span>${s}</span></div></button>`).join('')}</div>`;
}
function viewLoans(){
  const F2=['Tous','Actif','En retard','En litige','Soldé'];
  const states=S.inv.loans.filter(siteOk).map(L=>({L,st:loanState(L)})).filter(x=>cur.lf==='Tous'||x.st.statut===cur.lf).sort((a,b)=>(b.L.debut||'').localeCompare(a.L.debut||''));
  return `${siteChips()}<input id="q" class="search" type="search" placeholder="Rechercher un client, un n° de prêt, un téléphone…" oninput="NN.filter(this.value)">
  <div class="filters">${F2.map(x=>`<button class="${cur.lf===x?'on':''}" data-act="lf" data-arg="${x}">${{Tous:'Tous',Actif:'Actifs','En retard':'En retard','En litige':'En litige',Soldé:'Soldés'}[x]}</button>`).join('')}</div>
  <div class="list" id="lst">${states.map(x=>loanItem(x.L,x.st)).join('')}</div>
  <div class="card empty" id="emp" style="${states.length?'display:none':''}">Aucun prêt${cur.lf!=='Tous'?' dans ce filtre':''}.<br>Appuyez sur <b>+</b> pour enregistrer un prêt.</div>`;
}
function registreRows(site){
  return S.inv.loans.filter(L=>site==='Tous'||siteOf(L)===site).slice().sort((a,b)=>(a.debut||'').localeCompare(b.debut||'')||(a.cree||'').localeCompare(b.cree||''))
    .map((L,i)=>{ const st=loanState(L), c=clientOf(L);
      return {i:i+1,L,c,st,gage:L.type==='gage'?(L.gage||[]).map(g=>g.bien).filter(Boolean).join(', '):'—',int:st.R.interets}; });
}
function viewRegistre(){
  const rows=registreRows(cur.site), T=k=>rows.reduce((s,r)=>s+r[k],0);
  const tot={m:sum(rows.map(r=>r.L),'montant'),i:T('int'),d:rows.reduce((s,r)=>s+r.st.total,0),p:rows.reduce((s,r)=>s+r.st.paid,0),r:rows.reduce((s,r)=>s+r.st.reste,0)};
  return `${siteChips()}
  <div class="card" style="font-size:13px;color:var(--muted);margin-bottom:10px">Une ligne par prêt accordé${cur.site!=='Tous'?' — site de '+esc(cur.site):''}. Le registre se met à jour tout seul à chaque prêt et à chaque paiement.</div>
  <div class="card scroll" style="padding:8px 10px"><table class="tbl"><thead><tr><th>N°</th><th>Date</th><th>Emprunteur</th><th>Téléphone</th><th>Prêté</th><th>Intérêt</th><th>Total dû</th><th>Payé</th><th>Reste dû</th><th>Échéance</th><th>Gage</th><th>Statut</th></tr></thead>
  <tbody>${rows.map(r=>`<tr data-act="loan" data-arg="${r.L.id}" style="cursor:pointer"><td>${r.i}</td><td>${fdate(r.L.debut)}</td><td>${esc(r.c.nom)}</td><td>${esc(r.c.tel||'')}</td><td>${num(r.L.montant)}</td><td>${num(r.int)}</td><td>${num(r.st.total)}</td><td>${num(r.st.paid)}</td>
    <td>${num(r.st.reste)}</td><td>${fdate(loanEch(r.L))}</td><td style="text-align:left">${esc(r.gage)}</td><td class="st ${r.st.statut==='Soldé'?'pos':r.st.statut==='Actif'?'':'neg'}">${r.st.statut}</td></tr>`).join('')}
  <tr class="tot"><td colspan="4">TOTAL (${rows.length} prêts)</td><td>${num(tot.m)}</td><td>${num(tot.i)}</td><td>${num(tot.d)}</td><td>${num(tot.p)}</td><td>${num(tot.r)}</td><td colspan="3"></td></tr></tbody></table></div>
  <p style="font-size:12px;color:var(--muted);margin:6px 4px">Montants en ${esc(S.settings.currency)}. Touchez une ligne pour ouvrir la fiche.</p>
  <button class="btn" data-act="regPrint">Imprimer le registre (PDF)</button>`;
}
function payItem(p){
  const L=loanById(p.loanId), c=L?clientOf(L):{nom:'—'}, out=p.type==='Décaissement';
  return `<button class="card item" data-s="${esc((c.nom+' '+p.type+' '+(p.recu||'')+' '+(L?.numero||'')).toLowerCase())}" data-act="payRc" data-arg="${p.id}">
    <div class="ic">${svg(out?'hand':'receipt',20)}</div>
    <div class="tx"><div class="t">${esc(p.type==='Décaissement'?'Prêt accordé':p.type)} — ${esc(c.nom)}</div><div class="s">${fdate(p.date)} · ${esc(L?.numero||'')} · ${esc(p.mode||'')}</div></div>
    <div class="r ${out?'neg':'pos'}">${out?'− ':'+ '}${money(p.montant)}</div></button>`;
}
function viewPays(){
  const T=['Tous','Remboursement','Décaissement','Frais','Pénalité'];
  const list=S.inv.pays.filter(p=>{const L=loanById(p.loanId); return (!L||siteOk(L))&&(cur.pf==='Tous'||p.type===cur.pf)&&(!cur.pm||(p.date||'').startsWith(cur.pm));}).sort(byDate).reverse();
  const inc=sum(list.filter(p=>p.type!=='Décaissement'),'montant'), out=sum(list.filter(p=>p.type==='Décaissement'),'montant');
  return `${siteChips()}<div class="two"><div class="field" style="margin:0"><input type="month" aria-label="Mois" value="${cur.pm}" onchange="NN.setPeriod('pm',this.value)"></div>
    <button class="btn ghost" style="margin:0" data-act="pmAll">${cur.pm?'Tous les mois':'Ce mois-ci'}</button></div>
  <div class="filters" style="margin-top:10px">${T.map(x=>`<button class="${cur.pf===x?'on':''}" data-act="pf" data-arg="${x}">${{Tous:'Tous',Remboursement:'Paiements reçus',Décaissement:'Prêts accordés',Frais:'Frais',Pénalité:'Pénalités'}[x]}</button>`).join('')}</div>
  ${kpiHTML([{l:'Encaissé',v:inc,f:'money'},{l:'Décaissé',v:out,f:'money'}])}
  <h2 class="sec">${list.length} opération(s)${cur.pm?' — '+fmtYM(cur.pm):''}</h2>
  <input id="q" class="search" type="search" placeholder="Rechercher un client, un n° de reçu…" oninput="NN.filter(this.value)">
  <div class="list" id="lst">${list.map(payItem).join('')}</div>
  <div class="card empty" id="emp" style="${list.length?'display:none':''}">Aucune opération.</div>`;
}
function convItem(C,st){
  st=st||convState(C);
  return `<button class="card item" data-s="${esc((C.nom+' '+C.numero+' '+(C.tel||'')).toLowerCase())}" data-act="conv" data-arg="${C.id}">
    <div class="ic">${svg('hand',20)}</div>
    <div class="tx"><div class="t">${esc(C.nom)}</div><div class="s">${esc(C.numero)} · ${money(C.montant)} · éch. ${fdate(C.echeance)}</div>${badgeSt(st.statut)} <span class="badge">${esc(siteOf(C))}</span></div>
    <div class="r">${money(st.reste)}<div class="s">à rendre</div></div></button>`;
}
function viewInvestors(){
  const all=S.inv.convs.filter(siteOk).map(C=>({C,st:convState(C)}));
  const FI=['En cours','Échéance dépassée','Clôturées','Toutes'];
  const list=all.filter(x=>cur.cf==='Toutes'||(cur.cf==='Clôturées'?['Clôturée','Renouvelée'].includes(x.st.statut):x.st.statut===cur.cf)).sort((a,b)=>(a.C.echeance||'').localeCompare(b.C.echeance||''));
  const open=all.filter(x=>x.st.reste>=1);
  return `${siteChips()}
  ${kpiHTML([{l:'Apports en cours',v:sum(open.map(x=>x.C),'montant'),f:'money'},{l:'Total à rendre',v:open.reduce((s,x)=>s+x.st.reste,0),f:'money'},
    {l:'Rémunération acquise à ce jour',v:open.reduce((s,x)=>s+x.st.acquise,0),f:'money'},{l:'Investisseurs actifs',v:new Set(open.map(x=>x.C.nom)).size}])}
  <div class="filters" style="margin-top:12px">${FI.map(x=>`<button class="${cur.cf===x?'on':''}" data-act="cf" data-arg="${x}">${x}</button>`).join('')}</div>
  <input id="q" class="search" type="search" placeholder="Rechercher un investisseur, un n° de convention…" oninput="NN.filter(this.value)">
  <div class="list" id="lst">${list.map(x=>convItem(x.C,x.st)).join('')}</div>
  <div class="card empty" id="emp" style="${list.length?'display:none':''}">Aucune convention ici.<br>Appuyez sur <b>+</b> pour enregistrer un apport.</div>
  <p style="font-size:12px;color:var(--muted);margin:10px 4px">Rappel : la rémunération est fixe, mais son paiement dépend de la capacité de N&amp;N à payer.</p>`;
}
const trStatut=x=>!x.recuLe?'En attente':Math.abs((+x.montant||0)-(+x.montantRecu||0))>=1?'Écart':'Reçu';
function viewTransfers(){
  const list=S.inv.transfers.slice().sort(byDate).reverse();
  return `${kpiHTML([{l:'Vers Pointe-Noire (ce mois)',v:sum(list.filter(x=>x.sens==='BZV-PNR'&&(x.date||'').startsWith(curYM())),'montant'),f:'money'},
    {l:'Vers Brazzaville (ce mois)',v:sum(list.filter(x=>x.sens==='PNR-BZV'&&(x.date||'').startsWith(curYM())),'montant'),f:'money'}])}
  <h2 class="sec">Bordereaux de transfert</h2>
  <input id="q" class="search" type="search" placeholder="Rechercher un n°, un motif…" oninput="NN.filter(this.value)">
  <div class="list" id="lst">${list.map(x=>`<button class="card item" data-s="${esc((x.numero+' '+x.motif+' '+(x.contrats||'')+' '+(x.emetteur||'')).toLowerCase())}" data-act="tr" data-arg="${x.id}">
    <div class="ic">${svg('swap',20)}</div><div class="tx"><div class="t">${esc(SENS_LBL[x.sens])}</div><div class="s">${esc(x.numero)} · ${fdate(x.date)} · ${esc(x.motif)}</div>${badgeSt(trStatut(x))}</div>
    <div class="r">${money(x.montant)}</div></button>`).join('')}</div>
  <div class="card empty" id="emp" style="${list.length?'display:none':''}">Aucun transfert.<br>À établir pour tout envoi d’argent entre Brazzaville et Pointe-Noire.</div>`;
}
function viewInvBilan(){
  const p=prefixNow(), s=invStats(p,cur.site);
  const D=cur.bt==='mois'?(cur.bm===curYM()?todayISO():endOfMonth(cur.bm)):(cur.by===String(new Date().getFullYear())?todayISO():cur.by+'-12-31');
  const enc=encoursAt(D,cur.site), late=S.inv.loans.filter(siteOk).map(loanState).filter(x=>x.statut==='En retard');
  const convs=S.inv.convs.filter(siteOk).map(convState).filter(x=>x.reste>=1);
  return `${siteChips()}${periodPicker()}
  ${kpiHTML([{l:'Encaissé (prêts)',v:s.rembourse+s.frais+s.penal,f:'money'},{l:'Prêts accordés',v:s.decaisse,f:'money'}])}
  <h2 class="sec">Prêts — ${periodLabel()}</h2>
  <div class="card">
    <div class="row"><span>Nouveaux prêts accordés</span><b>${s.newLoans} · ${money(s.newAmt)}</b></div>
    <div class="row"><span>Nouveaux clients</span><b>${s.newClients}</b></div>
    <div class="row"><span>Paiements reçus</span><b>${s.nbRemb} · ${money(s.rembourse)}</b></div>
    <div class="row"><span>dont capital</span><b>${money(s.cap)}</b></div>
    <div class="row"><span>dont intérêts (gain)</span><b class="pos">${money(s.it)}</b></div>
    <div class="row"><span>Frais de dossier</span><b class="pos">${money(s.frais)}</b></div>
    <div class="row"><span>Pénalités</span><b class="pos">${money(s.penal)}</b></div>
    <div class="row"><span><b style="color:var(--text)">Revenus des prêts</b></span><b class="pos">${money(s.it+s.frais+s.penal)}</b></div></div>
  <h2 class="sec">Investisseurs partenaires — ${periodLabel()}</h2>
  <div class="card">
    <div class="row"><span>Nouvelles conventions</span><b>${s.newConvs}</b></div>
    <div class="row"><span>Apports reçus</span><b>${money(s.apports)}</b></div>
    <div class="row"><span>Sommes versées aux investisseurs</span><b class="neg">${money(s.verseInv)}</b></div>
    <div class="row"><span>Reste dû aux investisseurs (aujourd’hui)</span><b>${money(convs.reduce((a,x)=>a+x.reste,0))}</b></div>
    <div class="row"><span>Frais de transfert entre sites</span><b class="neg">${money(s.fraisTr)}</b></div></div>
  <h2 class="sec">Portefeuille au ${fdate(D)}</h2>
  <div class="card">
    <div class="row"><span>Total des clients</span><b>${cur.site==='Tous'?S.data.nsinv.clients.length:new Set(S.inv.loans.filter(siteOk).map(L=>L.clientId)).size}</b></div>
    <div class="row"><span>Clients avec un prêt en cours</span><b>${enc.actifs}</b></div>
    <div class="row"><span>Capital prêté restant à récupérer</span><b>${money(enc.encours)}</b></div>
    <div class="row"><span>Prêts en retard (aujourd’hui)</span><b class="${late.length?'neg':''}">${late.length} · ${money(late.reduce((a,x)=>a+x.retard,0))}</b></div></div>
  ${cur.bt==='an'?`<h2 class="sec">Mois par mois</h2>${yearTable(ym=>{const x=invStats(ym,cur.site);return {dec:x.decaisse,remb:x.rembourse,rev:x.it+x.frais+x.penal,app:x.apports,nb:x.newLoans}},
    [{k:'dec',l:'Prêté'},{k:'remb',l:'Payé'},{k:'rev',l:'Revenus'},{k:'app',l:'Apports'},{k:'nb',l:'Prêts',cnt:1}])}`:''}
  <p style="font-size:12px;color:var(--muted);margin:8px 4px">Les intérêts sont comptés au fur et à mesure des paiements reçus.</p>
  <button class="btn ghost" data-act="printBilan" data-arg="nsinv">Imprimer / PDF</button>`;
}
function clientLoansHTML(c){
  const loans=S.inv.loans.filter(L=>L.clientId===c.id);
  return `<h4>Prêts du client (${loans.length})</h4><div class="list">${loans.map(L=>loanItem(L)).join('')||'<div class="card empty" style="padding:12px">Aucun prêt</div>'}</div>
    <button class="btn" data-act="newLoanFor" data-arg="${c.id}">Nouveau prêt pour ce client</button>`;
}

/* ===================== Formulaire de prêt ===================== */
function loanForm(L,preset={}){
  const t=todayISO();
  const v=L?{...L,gage:(L.gage||[]).map(g=>({...g}))}:{type:'simple',site:defSite(),montant:'',taux:'',tunit:'mois',mode:'unique',debut:t,echeance:addD(t,30),duree:'',premiere:addM(t,1),frais:'',modeDecaiss:'Espèces',gage:[],...preset};
  if(!v.gage.length) v.gage=[{bien:'',marque:'',valeur:''}];
  const clients=S.data.nsinv.clients.map(c=>[c.id,c.nom]);
  const cid=v.clientId||(clients.length?'':'__new');
  const F=(k,l,t,o)=>fieldHTML({k,l,t,o},v[k],'l_');
  const bg=sheet(`<h3>${L?'Modifier le prêt '+esc(L.numero):'Nouveau prêt'}</h3>
    <div class="seg" style="margin-bottom:12px"><button data-t="simple" class="${v.type==='simple'?'on':''}">Sans garantie</button><button data-t="gage" class="${v.type==='gage'?'on':''}">Avec gage</button></div>
    ${F('site','Site','select',SITES)}
    <h4>Prêté à</h4>
    <div class="field"><label for="l_client">Client</label><select id="l_client"><option value="">— Choisir un client —</option><option value="__new" ${cid==='__new'?'selected':''}>+ Nouveau client</option>
      ${clients.map(([a,b])=>`<option value="${a}" ${a===cid?'selected':''}>${esc(b)}</option>`).join('')}</select></div>
    <div id="newc" style="display:${cid==='__new'?'block':'none'}">
      <div class="field"><label for="l_cnom">Nom et prénoms</label><input id="l_cnom" type="text"></div>
      <div class="two"><div class="field"><label for="l_ctel">Téléphone</label><input id="l_ctel" type="tel"></div>
      <div class="field"><label for="l_cpnum">Pièce d’identité N°</label><input id="l_cpnum" type="text"></div></div>
      <div class="field"><label for="l_cadr">Adresse</label><input id="l_cadr" type="text"></div></div>
    <h4>Conditions</h4>
    <div class="preview" id="lprev"></div>
    ${F('montant','Total prêté','money')}
    ${F('mode','Remboursement','select',Object.entries(MODE_LBL))}
    <div class="two"><div class="field"><label for="l_taux" id="lbl_taux">Taux d’intérêt (%)</label>${inputHTML({k:'taux',t:'percent'},v.taux,'l_')}</div>
      <div id="w_tunit">${F('tunit','Le taux est','select',[['mois','par mois'],['an','par an']])}</div></div>
    <div class="two">${F('debut','Date du prêt','date')}<div id="w_ech">${F('echeance','Date d’échéance','date')}</div></div>
    <div id="w_mens" class="two">${F('duree','Durée (mois)','number')}${F('premiere','1ʳᵉ échéance','date')}</div>
    <div class="two">${F('frais','Frais de dossier','money')}${F('modeDecaiss','Remis en','select',MODES_PAY)}</div>
    <div id="w_gage"><h4>Gage (biens donnés en garantie)</h4><div id="gage"></div>
      <button class="btn ghost" id="addg" style="margin-top:0">+ Ajouter un bien</button>
      <p style="font-size:12px;color:var(--muted)">La valeur totale du gage doit couvrir le prêt et ses intérêts.</p></div>
    <h4>Autres informations</h4>
    ${F('objet','Objet du prêt')}${F('garantNom','Avaliste / caution (nom)')}${F('garantTel','Téléphone de l’avaliste','tel')}${F('agent','Établi par (agent)')}${F('notes','Observations','textarea')}
    <button class="btn" id="ok">${L?'Enregistrer les modifications':'Enregistrer le prêt'}</button><button class="btn ghost" data-act="close">Annuler</button>`);
  const q=id=>bg.querySelector('#'+id);
  bg.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{ v.type=b.dataset.t; bg.querySelectorAll('[data-t]').forEach(x=>x.classList.toggle('on',x===b)); upd(); });
  q('l_client').onchange=e=>{ q('newc').style.display=e.target.value==='__new'?'block':'none'; };
  q('l_debut').addEventListener('change',e=>{ if(!e.target.value) return; q('l_premiere').value=addM(e.target.value,1); q('l_echeance').value=addD(e.target.value,30); });
  const drawGage=()=>{ q('gage').innerHTML=v.gage.map((g,i)=>`<div class="card" style="padding:10px;margin-bottom:8px">
      <div class="field" style="margin-bottom:8px"><input data-i="${i}" data-k="bien" placeholder="Bien (télévision, congélateur…)" value="${esc(g.bien)}"></div>
      <div class="two"><div class="field" style="margin:0"><input data-i="${i}" data-k="marque" placeholder="Marque / n° de série" value="${esc(g.marque)}"></div>
      <div class="field" style="margin:0"><input data-i="${i}" data-k="valeur" type="number" inputmode="decimal" placeholder="Valeur (${esc(S.settings.currency)})" value="${esc(g.valeur)}"></div></div>
      ${v.gage.length>1?`<button data-rm="${i}" style="color:var(--red);font-size:13px;margin-top:6px">Retirer ce bien</button>`:''}</div>`).join(''); };
  q('gage').addEventListener('input',e=>{ const el=e.target; if(el.dataset.i!=null) v.gage[+el.dataset.i][el.dataset.k]=el.value; prev(); });
  q('gage').addEventListener('click',e=>{ const b=e.target.closest('[data-rm]'); if(b){ v.gage.splice(+b.dataset.rm,1); drawGage(); prev(); } });
  q('addg').onclick=()=>{ v.gage.push({bien:'',marque:'',valeur:''}); drawGage(); };
  const NUMS=['montant','taux','duree','frais'];
  const read=()=>{ const o={}; ['site','montant','mode','taux','tunit','debut','echeance','duree','premiere','frais','modeDecaiss','objet','garantNom','garantTel','agent','notes']
      .forEach(k=>{ let x=q('l_'+k).value.trim(); if(NUMS.includes(k)&&x!=='') x=+x; o[k]=x; }); return o; };
  const upd=()=>{ const m=q('l_mode').value; q('w_ech').style.display=m==='unique'?'':'none'; q('w_mens').style.display=m==='unique'?'none':'';
    q('w_tunit').style.display=m==='unique'?'none':''; q('lbl_taux').textContent=m==='unique'?'Taux d’intérêt (%) sur le prêt':'Taux d’intérêt (%)';
    q('w_gage').style.display=v.type==='gage'?'':'none'; prev(); };
  const prev=()=>{ const o=read(); if(!(o.montant>0)||(o.mode!=='unique'&&!(o.duree>0))){ q('lprev').innerHTML='Saisissez le montant'+(o.mode!=='unique'?' et la durée':'')+' pour voir le total à rembourser.'; return; }
    const R=calcPret({...o,unite:'mois'}), tot=R.P+R.interets, gv=v.gage.reduce((s,g)=>s+(+g.valeur||0),0);
    q('lprev').innerHTML=`Intérêt enregistré : <b>${money(R.interets)}</b><br>Total à rembourser : <b>${money(tot)}</b>${o.mode!=='unique'?` · ${R.n} échéance(s) de <b>${money(R.premiere)}</b>`:''}`+
      (v.type==='gage'?`<br>Valeur du gage : <b style="color:${gv<tot?'var(--red)':'var(--ok)'}">${money(gv)}</b>${gv<tot?' — ne couvre pas le total':''}`:''); };
  bg.querySelector('.sheet').addEventListener('input',prev); q('l_mode').addEventListener('change',upd);
  drawGage(); upd();
  q('ok').onclick=()=>{
    const o=read(); let cId=q('l_client').value;
    if(!cId){ toast('Choisissez un client'); return; }
    if(!(o.montant>0)){ toast('Saisissez le total prêté'); return; }
    if(o.taux===''||o.taux<0) o.taux=0;
    if(!o.debut) o.debut=todayISO();
    if(o.mode==='unique'){ if(!o.echeance) o.echeance=addD(o.debut,30); if(o.echeance<o.debut){ toast('L’échéance doit être après la date du prêt'); return; }
      o.duree=Math.max(1,Math.round(daysBetween(o.debut,o.echeance)/30)); o.premiere=o.echeance; }
    else { if(!(o.duree>=1)){ toast('Saisissez la durée en mois'); return; } if(!o.premiere) o.premiere=addM(o.debut,1); o.echeance=''; }
    const gage=v.type==='gage'?v.gage.filter(g=>String(g.bien).trim()).map(g=>({bien:String(g.bien).trim(),marque:String(g.marque||'').trim(),valeur:+g.valeur||0})):[];
    if(v.type==='gage'&&!gage.length){ toast('Ajoutez au moins un bien en gage'); return; }
    if(cId==='__new'){ const nom=q('l_cnom').value.trim(); if(!nom){ toast('Saisissez le nom du client'); return; }
      const c={id:uid(),cree:todayISO(),nom,tel:q('l_ctel').value.trim(),piece:'CNI',pieceNum:q('l_cpnum').value.trim(),adresse:q('l_cadr').value.trim()};
      S.data.nsinv.clients.push(c); cId=c.id; }
    const c=S.data.nsinv.clients.find(z=>z.id===cId);
    let target=L;
    if(L) Object.assign(L,o,{type:v.type,gage,clientId:cId,clientNom:c.nom});
    else { target={id:uid(),numero:nextNum('PRT'),cree:todayISO(),litige:'',clientId:cId,clientNom:c.nom,type:v.type,gage,...o}; S.inv.loans.push(target); }
    syncAutoPay(target,'Décaissement',target.montant,target.modeDecaiss);
    syncAutoPay(target,'Frais',+target.frais||0,target.modeDecaiss);
    save(); closeAll(); render(); toast(L?'Prêt modifié':'Prêt enregistré');
    loanFiche(target.id);
  };
}
function syncAutoPay(L,type,amount,mode){
  const p=S.inv.pays.find(x=>x.loanId===L.id&&x.type===type&&x.auto);
  if(amount>0){ if(p){ p.montant=amount; p.date=L.debut; p.mode=mode; }
    else S.inv.pays.push({id:uid(),loanId:L.id,type,date:L.debut,montant:amount,mode,auto:1,recu:nextNum('REC-INV'),cree:todayISO()}); }
  else if(p) S.inv.pays=S.inv.pays.filter(x=>x!==p);
}
const OP_LBL={Décaissement:'Prêt accordé',Remboursement:'Paiement reçu',Frais:'Frais de dossier','Pénalité':'Pénalité de retard'};

/* ===================== Fiche de prêt (écran) ===================== */
function loanFiche(id){
  const L=loanById(id); if(!L) return; const st=loanState(L), c=clientOf(L);
  const pays=S.inv.pays.filter(p=>p.loanId===L.id).sort(byDate).reverse();
  const stCls=s=>s==='Payé'?'pos':s==='En retard'?'neg':'';
  const gv=gageTotal(L);
  sheet(`<h3>${esc(c.nom)}</h3>
    <div style="margin:-8px 0 12px">${esc(L.numero)} · ${esc(TYPE_LBL[L.type||'simple'])} · ${esc(siteOf(L))}<br>${badgeSt(st.statut)}${st.stDate?` <span style="font-size:13px;color:var(--muted)">le ${fdate(st.stDate)}</span>`:''}</div>
    <div class="card"><div style="display:flex;justify-content:space-between;font-size:14px;gap:8px"><span>Remboursé ${num(st.pct)} %</span><b>${money(st.paid)} / ${money(st.total)}</b></div>
      <div class="prog" style="height:10px"><i style="width:${st.pct}%"></i></div></div>
    <div class="kpis" style="margin-top:10px">
      <div class="card kpi"><div class="l">Reste dû</div><div class="v">${money(st.reste)}</div></div>
      <div class="card kpi ${st.retard>=1?'red':''}"><div class="l">En retard${st.jours?' ('+st.jours+' j)':''}</div><div class="v">${money(st.retard)}</div></div></div>
    ${st.next?`<div class="card" style="margin-top:10px;font-size:14px">${L.mode==='unique'?'Échéance':'Prochaine échéance'} : <b>${fdate(st.next.due)}</b> — <b>${money(st.next.ech-st.next.paid)}</b></div>`:''}
    ${st.statut!=='Soldé'?`<button class="btn" data-act="newPayFor" data-arg="${L.id}">${svg('coin',18)} Enregistrer un paiement</button>`:''}
    <div class="btn2"><button class="btn ghost" data-act="printLoan" data-arg="${L.id}">Fiche de prêt (PDF)</button><button class="btn ghost" data-act="decRc" data-arg="${L.id}">Reçu de remise</button></div>
    <h4>Prêté à</h4>
    <div class="card">${[['Nom et prénoms',c.nom],['Téléphone',c.tel],['Pièce d’identité N°',[c.piece,c.pieceNum].filter(Boolean).join(' ')],['Adresse',c.adresse]]
      .map(([l,v])=>`<div class="row"><span>${l}</span><b>${esc(v||'—')}</b></div>`).join('')}</div>
    ${c.tel?`<a class="btn ghost" href="tel:${esc(c.tel)}">Appeler ${esc(c.tel)}</a>`:''}
    <h4>Conditions</h4>
    <div class="card">${[['Date du prêt',fdate(L.debut)],['Date d’échéance',fdate(loanEch(L))],['Total prêté',money(L.montant)],['Intérêt enregistré (taux : '+tauxLbl(L)+')',money(st.R.interets)],['Total à rembourser',money(st.total)],
      ['Remboursement',MODE_LBL[L.mode]+(L.mode!=='unique'?' · '+st.R.n+' × '+money(st.R.premiere):'')],['Frais de dossier',money(L.frais||0)],['Objet',L.objet],['Avaliste',[L.garantNom,L.garantTel].filter(Boolean).join(' · ')],['Établi par',L.agent],['Observations',L.notes]]
      .map(([l,v])=>`<div class="row"><span>${l}</span><b>${esc(v||'—')}</b></div>`).join('')}</div>
    ${L.type==='gage'?`<h4>Gage</h4><div class="card">${(L.gage||[]).map(g=>`<div class="row"><span>${esc(g.bien)}${g.marque?'<br><small>'+esc(g.marque)+'</small>':''}</span><b>${money(g.valeur)}</b></div>`).join('')}
      <div class="row"><span><b style="color:var(--text)">Valeur totale du gage</b></span><b class="${gv<st.total?'neg':'pos'}">${money(gv)}</b></div></div>`:''}
    ${L.mode!=='unique'?`<h4>Échéancier</h4><div class="card" style="padding:8px 10px"><div class="tblwrap"><table class="tbl"><thead><tr><th>N°</th><th>Date</th><th>Échéance</th><th>Payé</th><th>État</th></tr></thead>
      <tbody>${st.R.rows.map(r=>`<tr><td>${r.i}</td><td>${fdate(r.due)}</td><td>${num(r.ech)}</td><td>${num(r.paid)}</td><td class="st ${stCls(r.st)}">${r.st}</td></tr>`).join('')}</tbody></table></div></div>`:''}
    <h4>Activité (${pays.length})</h4>
    <div class="list">${pays.map(payItem).join('')}</div>
    ${st.statut!=='Soldé'?`<button class="btn ghost" data-act="litige" data-arg="${L.id}">${L.litige?'Retirer le litige':'Marquer en litige'}</button>`:''}
    <div class="btn2"><button class="btn ghost" data-act="editLoan" data-arg="${L.id}">Modifier</button><button class="btn danger" data-act="delLoan" data-arg="${L.id}">Supprimer</button></div>`);
}

/* ===================== Paiements de prêts ===================== */
function payForm(loanId,p){
  const loans=S.inv.loans.map(L=>({L,st:loanState(L)})).filter(x=>x.st.statut!=='Soldé'||x.L.id===loanId||x.L.id===p?.loanId);
  if(!loans.length){ toast('Aucun prêt en cours. Enregistrez d’abord un prêt.'); return; }
  const lid=p?.loanId||loanId||'';
  const sugg=id=>{ const x=loans.find(z=>z.L.id===id); if(!x) return ''; const s=x.st; return Math.round(s.retard>=1?s.retard:s.next?s.next.ech-s.next.paid:0)||''; };
  const bg=sheet(`<h3>${p?'Modifier le paiement':'Enregistrer un paiement'}</h3>
    <div class="field"><label for="p_loan">Dossier de prêt</label><select id="p_loan"><option value="">— Choisir un prêt —</option>${loans.map(x=>`<option value="${x.L.id}" ${x.L.id===lid?'selected':''}>${esc(clientOf(x.L).nom)} — ${esc(x.L.numero)} (reste ${money(x.st.reste)})</option>`).join('')}</select></div>
    <div class="preview" id="pinfo"></div>
    <div class="field"><label for="p_type">Type</label><select id="p_type">${['Remboursement','Pénalité','Frais'].map(x=>`<option value="${x}" ${x===(p?.type||'Remboursement')?'selected':''}>${OP_LBL[x]}</option>`).join('')}</select></div>
    <div class="two"><div class="field"><label for="p_montant">Montant reçu (${esc(S.settings.currency)})</label><input id="p_montant" type="number" inputmode="decimal" step="any" value="${p?p.montant:sugg(lid)}"></div>
    <div class="field"><label for="p_date">Date du paiement</label><input id="p_date" type="date" value="${p?.date||todayISO()}"></div></div>
    <div class="two"><div class="field"><label for="p_mode">Mode</label><select id="p_mode">${MODES_PAY.map(x=>`<option ${x===(p?.mode||'Espèces')?'selected':''}>${x}</option>`).join('')}</select></div>
    <div class="field"><label for="p_ref">Référence (facultatif)</label><input id="p_ref" type="text" value="${esc(p?.ref||'')}"></div></div>
    <button class="btn" id="ok">${p?'Enregistrer':'Enregistrer et faire le reçu'}</button><button class="btn ghost" data-act="close">Annuler</button>`);
  const q=id=>bg.querySelector('#'+id);
  const info=()=>{ const x=loans.find(z=>z.L.id===q('p_loan').value); q('pinfo').innerHTML=x?`Reste dû : <b>${money(x.st.reste)}</b>${x.st.retard>=1?` · En retard : <b style="color:var(--red)">${money(x.st.retard)}</b>`:''}${x.st.next?`<br>Échéance : ${fdate(x.st.next.due)} — <b>${money(x.st.next.ech-x.st.next.paid)}</b>`:''}`:'Choisissez le prêt concerné.'; };
  q('p_loan').onchange=()=>{ info(); if(!p) q('p_montant').value=sugg(q('p_loan').value); }; info();
  q('ok').onclick=()=>{
    const loan=q('p_loan').value, montant=+q('p_montant').value;
    if(!loan){ toast('Choisissez un prêt'); return; } if(!(montant>0)){ toast('Saisissez le montant'); return; }
    const o=p||{id:uid(),cree:todayISO(),recu:nextNum('REC-INV')};
    Object.assign(o,{loanId:loan,type:q('p_type').value,montant,date:q('p_date').value||todayISO(),mode:q('p_mode').value,ref:q('p_ref').value.trim()});
    if(!p) S.inv.pays.push(o);
    save(); closeAll(); render(); toast(p?'Paiement modifié':'Paiement enregistré');
    showReceipt(payReceipt(o),{payId:o.id});
  };
}
function payReceipt(p){
  const L=loanById(p.loanId), c=L?clientOf(L):{nom:'—'}, f=F_('nsinv');
  const base={num:p.recu||'—',f,date:p.date,from:c.nom,total:p.montant,head:INV_HEAD,sigs:['Le client','Pour N&N Investissements (nom et signature)'],copies:['EXEMPLAIRE CLIENT','EXEMPLAIRE N&N INVESTISSEMENTS']};
  if(p.type==='Décaissement') return {...base,title:'Reçu de remise de prêt',ref:'Reçu de remise de fonds (2 exemplaires)',fromLabel:'Remis à M. / Mme',
    lines:[['Dossier de prêt N°',L?.numero],['Date de remise',fdate(p.date)],['Date d’échéance',L?fdate(loanEch(L)):''],['Total à rembourser',L?money(loanState(L).total):'']],
    checks:[{l:'Mode',o:['Espèces','Mobile Money','Virement'],v:p.mode}],
    note:`Je soussigné(e) ${c.nom} reconnais avoir reçu de N&N Investissements la somme ci-dessus au titre du prêt ${L?.numero||''}, et m’engage à la rembourser à l’échéance convenue.`};
  let reste='', total=false;
  if(L){ const st=loanState(L);
    if(p.type==='Remboursement'){ const i=st.pays.findIndex(x=>x.id===p.id); const paidTo=st.pays.slice(0,i+1).reduce((s,x)=>s+(+x.montant||0),0); const r=Math.max(0,st.total-paidTo); reste=money(r); total=r<1; }
    else reste=money(st.reste); }
  return {...base,title:p.type==='Remboursement'?'Reçu de paiement de prêt':'Reçu de '+OP_LBL[p.type].toLowerCase(),ref:'Réf. NN-INV-23 | Reçu de paiement de prêt (2 exemplaires)',fromLabel:'Reçu de M. / Mme',
    lines:[['Dossier de prêt N°',L?.numero],['Date du paiement',fdate(p.date)],['Reste à payer',reste],['Référence',p.ref]],
    checks:[{l:'Mode',o:['Espèces','Mobile Money','Virement'],v:p.mode},...(p.type==='Remboursement'?[{l:'Paiement',o:['Paiement partiel','Paiement total (dette soldée)'],v:total?'Paiement total (dette soldée)':'Paiement partiel'}]:[])]};
}

/* ===================== Investisseurs partenaires ===================== */
function convForm(C){
  const t=todayISO();
  const v=C?{...C}:{site:defSite(),nom:'',tel:'',pieceNum:'',adresse:'',montant:'',date:t,taux:20,jours:30,echeance:addD(t,30),mode:'Espèces',option:'Retrait à l’échéance',agent:''};
  const FL=[{k:'site',l:'Site',t:'select',o:SITES},{k:'nom',l:'Investisseur (nom et prénoms)'},{k:'tel',l:'Téléphone',t:'tel'},{k:'pieceNum',l:'Pièce d’identité N°'},{k:'adresse',l:'Adresse'},
    {k:'montant',l:'Montant de l’apport',t:'money'},{k:'date',l:'Date de versement',t:'date'},{k:'taux',l:'Taux fixe (%)',t:'percent'},{k:'jours',l:'Pour (jours)',t:'number'},
    {k:'echeance',l:'Échéance',t:'date'},{k:'mode',l:'Mode',t:'select',o:['Espèces','Mobile Money','Virement','Chèque']},{k:'option',l:'Option à l’échéance',t:'select',o:['Retrait à l’échéance','Renouvellement à l’échéance','Rémunération seule, capital renouvelé']},{k:'agent',l:'Établi par'}];
  const bg=sheet(`<h3>${C?'Modifier la convention '+esc(C.numero):'Nouvel apport investisseur'}</h3>
    <div class="preview" id="cprev"></div>
    ${FL.slice(0,5).map(fl=>fieldHTML(fl,v[fl.k],'c_')).join('')}
    ${fieldHTML(FL[5],v.montant,'c_')}<div class="two">${fieldHTML(FL[6],v.date,'c_')}${fieldHTML(FL[9],v.echeance,'c_')}</div>
    <div class="two">${fieldHTML(FL[7],v.taux,'c_')}${fieldHTML(FL[8],v.jours,'c_')}</div>
    <div class="two">${fieldHTML(FL[10],v.mode,'c_')}${fieldHTML(FL[12],v.agent,'c_')}</div>${fieldHTML(FL[11],v.option,'c_')}
    <p style="font-size:12px;color:var(--muted)">La fiche d’information sur les risques doit être signée avant l’apport.</p>
    <button class="btn" id="ok">${C?'Enregistrer':'Enregistrer et faire le reçu d’apport'}</button><button class="btn ghost" data-act="close">Annuler</button>`);
  const q=id=>bg.querySelector('#'+id);
  const read=()=>{ const o={}; FL.forEach(fl=>o[fl.k]=readVal(fl,q('c_'+fl.k))); return o; };
  const prev=()=>{ const o=read(), rem=(+o.montant||0)*(+o.taux||0)/100; q('cprev').innerHTML=`Rémunération : <b>${money(rem)}</b> · Total à rendre : <b>${money((+o.montant||0)+rem)}</b>`; };
  const updE=()=>{ const d=q('c_date').value, j=+q('c_jours').value||30; if(d) q('c_echeance').value=addD(d,j); prev(); };
  q('c_date').addEventListener('change',updE); q('c_jours').addEventListener('input',updE);
  bg.querySelector('.sheet').addEventListener('input',prev); prev();
  q('ok').onclick=()=>{
    const o=read(); if(!o.nom){ toast('Saisissez le nom de l’investisseur'); return; } if(!(o.montant>0)){ toast('Saisissez le montant'); return; }
    if(!o.date) o.date=todayISO(); if(!o.echeance) o.echeance=addD(o.date,+o.jours||30);
    let target=C;
    if(C){ Object.assign(C,o); const m=S.inv.imv.find(x=>x.convId===C.id&&x.auto); if(m){ m.montant=C.montant; m.date=C.date; m.mode=C.mode; } }
    else { target={id:uid(),numero:nextNum('CONV'),cree:todayISO(),...o}; S.inv.convs.push(target);
      S.inv.imv.push({id:uid(),convId:target.id,type:'Apport',date:o.date,montant:o.montant,mode:o.mode,auto:1,recu:nextNum('APP'),cree:todayISO()}); }
    save(); closeAll(); render(); toast(C?'Convention modifiée':'Apport enregistré');
    if(!C) showReceipt(apportReceipt(target)); else convFiche(target.id);
  };
}
function apportReceipt(C,m){
  m=m||S.inv.imv.find(x=>x.convId===C.id&&(x.type==='Apport'||x.type==='Report (renouvellement)'));
  const st=convState(C);
  return {num:m?.recu||'—',f:F_('nsinv'),title:'Reçu d’apport',head:PART_HEAD,ref:'Réf. NN-INV-32 | Reçu d’apport (2 exemplaires)',date:C.date,from:C.nom,fromLabel:'Reçu de M. / Mme',total:C.montant,
    lines:[['Convention N°',C.numero],['Date de versement',fdate(C.date)],['Échéance',fdate(C.echeance)],['Taux fixe',num(C.taux,2)+' % pour '+C.jours+' jours'],['Total à rendre',money(st.total)]],
    checks:[{l:'Mode',o:['Espèces','Mobile Money','Virement','Chèque'],v:m?.mode||C.mode}],
    sigs:['L’investisseur','Pour N&N Groupe (cachet et signature)'],copies:['EXEMPLAIRE INVESTISSEUR','EXEMPLAIRE N&N GROUPE']};
}
function versementReceipt(C,m){
  const st=convState(C), i=st.mv.findIndex(x=>x.id===m.id);
  const paidTo=st.mv.slice(0,i+1).filter(x=>PAYOUT.includes(x.type)||x.type==='Renouvellement').reduce((s,x)=>s+(+x.montant||0),0);
  return {num:m.recu||'—',f:F_('nsinv'),title:'Reçu de versement',head:PART_HEAD,ref:'Versement à l’investisseur (2 exemplaires)',date:m.date,from:C.nom,fromLabel:'Versé à M. / Mme',total:m.montant,
    lines:[['Convention N°',C.numero],['Opération',m.type],['Date',fdate(m.date)],['Reste dû à l’investisseur',money(Math.max(0,st.total-paidTo))],['Référence',m.ref]],
    checks:[{l:'Mode',o:['Espèces','Mobile Money','Virement','Chèque'],v:m.mode}],
    sigs:['Reçu par l’investisseur','Pour N&N Groupe (cachet et signature)'],copies:['EXEMPLAIRE INVESTISSEUR','EXEMPLAIRE N&N GROUPE']};
}
function convFiche(id){
  const C=S.inv.convs.find(x=>x.id===id); if(!C) return; const st=convState(C);
  const open=st.reste>=1;
  sheet(`<h3>${esc(C.nom)}</h3><div style="margin:-8px 0 12px">${esc(C.numero)} · ${esc(siteOf(C))} · ${badgeSt(st.statut)}</div>
    <div class="kpis"><div class="card kpi"><div class="l">Reste dû à l’investisseur</div><div class="v">${money(st.reste)}</div></div>
      <div class="card kpi"><div class="l">Rémunération acquise</div><div class="v">${money(st.acquise)}</div></div></div>
    <div class="card" style="margin-top:10px">${[['Apport investi',money(C.montant)],['Taux fixe appliqué',num(C.taux,2)+' % pour '+C.jours+' jours'],['Rémunération à l’échéance',money(st.rem)],['Total à rembourser à l’échéance',money(st.total)],
      ['Sommes déjà versées',money(st.verse)],['Date de versement',fdate(C.date)],['Échéance',fdate(C.echeance)],['Option choisie',C.option],['Téléphone',C.tel],['Pièce N°',C.pieceNum],['Adresse',C.adresse],['Établi par',C.agent]]
      .map(([l,v])=>`<div class="row"><span>${l}</span><b>${esc(v||'—')}</b></div>`).join('')}</div>
    ${open?`<button class="btn" data-act="convPay" data-arg="${C.id}">Verser à l’investisseur</button>
      <button class="btn ghost" data-act="convRenew" data-arg="${C.id}">Renouveler la convention</button>`:''}
    <div class="btn2"><button class="btn ghost" data-act="convRc" data-arg="${C.id}">Reçu d’apport</button><button class="btn ghost" data-act="convReleve" data-arg="${C.id}">Relevé (PDF)</button></div>
    ${C.tel?`<a class="btn ghost" href="tel:${esc(C.tel)}">Appeler ${esc(C.tel)}</a>`:''}
    <h4>Mouvements (${st.mv.length})</h4>
    <div class="list">${st.mv.slice().reverse().map(m=>`<button class="card item" data-act="mvRc" data-arg="${m.id}"><div class="ic">${svg(m.type==='Apport'?'hand':'receipt',20)}</div>
      <div class="tx"><div class="t">${esc(m.type)}</div><div class="s">${fdate(m.date)} · ${esc(m.mode||'')} · ${esc(m.recu||'')}</div></div>
      <div class="r ${m.type==='Apport'||m.type.startsWith('Report')?'pos':'neg'}">${money(m.montant)}</div></button>`).join('')}</div>
    <div class="btn2" style="margin-top:8px"><button class="btn ghost" data-act="editConv" data-arg="${C.id}">Modifier</button><button class="btn danger" data-act="delConv" data-arg="${C.id}">Supprimer</button></div>`);
}
function convPayForm(C){
  const st=convState(C);
  const bg=sheet(`<h3>Verser à ${esc(C.nom)}</h3><div class="preview">Reste dû : <b>${money(st.reste)}</b> (dont rémunération ${money(st.rem)})</div>
    <div class="field"><label for="v_type">Opération</label><select id="v_type">${PAYOUT.map(x=>`<option>${x}</option>`).join('')}</select></div>
    <div class="two"><div class="field"><label for="v_montant">Montant (${esc(S.settings.currency)})</label><input id="v_montant" type="number" inputmode="decimal" value="${Math.round(st.reste)}"></div>
    <div class="field"><label for="v_date">Date</label><input id="v_date" type="date" value="${todayISO()}"></div></div>
    <div class="two"><div class="field"><label for="v_mode">Mode</label><select id="v_mode">${['Espèces','Mobile Money','Virement','Chèque'].map(x=>`<option>${x}</option>`).join('')}</select></div>
    <div class="field"><label for="v_ref">Référence</label><input id="v_ref" type="text"></div></div>
    <button class="btn" id="ok">Enregistrer et faire le reçu</button><button class="btn ghost" data-act="close">Annuler</button>`);
  const q=id=>bg.querySelector('#'+id);
  q('v_type').onchange=e=>{ q('v_montant').value=Math.round(e.target.value==='Rémunération versée'?Math.min(st.rem,st.reste):st.reste); };
  q('ok').onclick=()=>{ const montant=+q('v_montant').value; if(!(montant>0)){ toast('Saisissez le montant'); return; }
    const m={id:uid(),convId:C.id,type:q('v_type').value,date:q('v_date').value||todayISO(),montant,mode:q('v_mode').value,ref:q('v_ref').value.trim(),recu:nextNum('VER'),cree:todayISO()};
    S.inv.imv.push(m); save(); closeAll(); render(); toast('Versement enregistré'); showReceipt(versementReceipt(C,m)); };
}
function convRenew(C){
  const st=convState(C);
  const bg=sheet(`<h3>Renouveler ${esc(C.numero)}</h3>
    <div class="preview">Reste dû : <b>${money(st.reste)}</b>. Choisissez le montant à réinvestir ; le reste peut être versé ensuite à l’investisseur.</div>
    <div class="field"><label for="r_montant">Montant réinvesti (${esc(S.settings.currency)})</label><input id="r_montant" type="number" inputmode="decimal" value="${Math.round(st.reste)}"></div>
    <div class="two"><div class="field"><label for="r_date">Nouvelle date de départ</label><input id="r_date" type="date" value="${C.echeance>todayISO()?C.echeance:todayISO()}"></div>
    <div class="field"><label for="r_jours">Pour (jours)</label><input id="r_jours" type="number" value="${C.jours}"></div></div>
    <div class="field"><label for="r_taux">Taux fixe (%)</label><input id="r_taux" type="number" inputmode="decimal" value="${C.taux}"></div>
    <button class="btn" id="ok">Créer la nouvelle convention</button><button class="btn ghost" data-act="close">Annuler</button>`);
  const q=id=>bg.querySelector('#'+id);
  q('ok').onclick=()=>{ const montant=+q('r_montant').value; if(!(montant>0)||montant>st.reste+1){ toast('Montant invalide'); return; }
    const date=q('r_date').value||todayISO(), jours=+q('r_jours').value||30;
    S.inv.imv.push({id:uid(),convId:C.id,type:'Renouvellement',date,montant,mode:'Report',recu:nextNum('VER'),cree:todayISO()});
    const N={...C,id:uid(),numero:nextNum('CONV'),cree:todayISO(),parent:C.id,montant,date,jours,taux:+q('r_taux').value||0,echeance:addD(date,jours)};
    S.inv.convs.push(N); S.inv.imv.push({id:uid(),convId:N.id,type:'Report (renouvellement)',date,montant,mode:'Report',auto:1,recu:nextNum('APP'),cree:todayISO()});
    save(); closeAll(); render(); toast('Convention renouvelée'); convFiche(N.id); };
}

/* ===================== Transferts entre sites ===================== */
const MOTIFS=['Dépôts collectés (capital)','Fonds pour prêts','Remboursement de déposants','Intérêts / part N&N Groupe','Autre'];
const TR_MODES=['Espèces remises en main propre','Mobile Money','Virement bancaire','Transporteur / agence'];
function trForm(T){
  const v=T?{...T}:{date:todayISO(),sens:defSite()==='Pointe-Noire'?'PNR-BZV':'BZV-PNR',montant:'',motif:'Fonds pour prêts',motifAutre:'',contrats:'',mode:TR_MODES[0],ref:'',frais:'',emetteur:'',recepteur:''};
  const FL=[{k:'date',l:'Date',t:'date'},{k:'sens',l:'Sens du transfert',t:'select',o:Object.entries(SENS_LBL)},{k:'montant',l:'Montant',t:'money'},{k:'motif',l:'Motif',t:'select',o:MOTIFS},{k:'motifAutre',l:'Précisez (si autre)'},
    {k:'contrats',l:'Contrats concernés (N°)'},{k:'mode',l:'Mode de transfert',t:'select',o:TR_MODES},{k:'ref',l:'Référence de la transaction'},{k:'frais',l:'Frais de transfert',t:'money'},{k:'emetteur',l:'Émetteur (nom)'},{k:'recepteur',l:'Récepteur (nom)'}];
  const bg=sheet(`<h3>${T?'Modifier le bordereau '+esc(T.numero):'Bordereau de transfert'}</h3>${FL.map(fl=>fieldHTML(fl,v[fl.k],'t_')).join('')}
    <button class="btn" id="ok">Enregistrer</button><button class="btn ghost" data-act="close">Annuler</button>`);
  bg.querySelector('#ok').onclick=()=>{ const o={}; FL.forEach(fl=>o[fl.k]=readVal(fl,bg.querySelector('#t_'+fl.k)));
    if(!(o.montant>0)){ toast('Saisissez le montant'); return; }
    let target=T; if(T) Object.assign(T,o); else { target={id:uid(),numero:nextNum('BTS'),cree:todayISO(),recuLe:'',montantRecu:'',observations:'',...o}; S.inv.transfers.push(target); }
    save(); closeAll(); render(); toast('Bordereau enregistré'); trFiche(target.id); };
}
function trFiche(id){
  const T=S.inv.transfers.find(x=>x.id===id); if(!T) return; const st=trStatut(T);
  sheet(`<h3>Bordereau ${esc(T.numero)}</h3><div style="margin:-8px 0 12px">${badgeSt(st)}</div>
    <div class="card">${[['Date',fdate(T.date)],['Sens',SENS_LBL[T.sens]],['Montant',money(T.montant)],['En lettres',cap1(enLettres(T.montant))+' '+curWord()],['Motif',T.motif==='Autre'?'Autre : '+(T.motifAutre||''):T.motif],
      ['Contrats concernés',T.contrats],['Mode',T.mode],['Référence',T.ref],['Frais',money(T.frais||0)],['Émetteur',T.emetteur],['Récepteur',T.recepteur]].map(([l,v])=>`<div class="row"><span>${l}</span><b>${esc(v||'—')}</b></div>`).join('')}</div>
    <h4>Confirmation de réception</h4>
    <div class="card">${[['Reçu le',T.recuLe?fdate(T.recuLe):'—'],['Montant reçu',T.montantRecu!==''&&T.montantRecu!=null?money(T.montantRecu):'—'],['Écart éventuel',T.recuLe?money((+T.montant||0)-(+T.montantRecu||0)):'—'],['Observations',T.observations]]
      .map(([l,v])=>`<div class="row"><span>${l}</span><b>${esc(v||'—')}</b></div>`).join('')}</div>
    <button class="btn" data-act="trConfirm" data-arg="${T.id}">${T.recuLe?'Modifier la réception':'Confirmer la réception'}</button>
    <button class="btn ghost" data-act="trPrint" data-arg="${T.id}">Imprimer le bordereau (PDF)</button>
    <div class="btn2"><button class="btn ghost" data-act="editTr" data-arg="${T.id}">Modifier</button><button class="btn danger" data-act="delTr" data-arg="${T.id}">Supprimer</button></div>`);
}
function trConfirm(T){
  const bg=sheet(`<h3>Réception du transfert ${esc(T.numero)}</h3>
    <div class="two"><div class="field"><label for="x_d">Reçu le</label><input id="x_d" type="date" value="${T.recuLe||todayISO()}"></div>
    <div class="field"><label for="x_m">Montant reçu</label><input id="x_m" type="number" inputmode="decimal" value="${T.montantRecu!==''&&T.montantRecu!=null?T.montantRecu:T.montant}"></div></div>
    <div class="field"><label for="x_o">Observations</label><textarea id="x_o">${esc(T.observations||'')}</textarea></div>
    <button class="btn" id="ok">Confirmer</button><button class="btn ghost" data-act="close">Annuler</button>`);
  bg.querySelector('#ok').onclick=()=>{ T.recuLe=bg.querySelector('#x_d').value||todayISO(); T.montantRecu=+bg.querySelector('#x_m').value||0; T.observations=bg.querySelector('#x_o').value.trim();
    save(); closeAll(); render(); toast('Réception confirmée'); trFiche(T.id); };
}

/* ===================== Reçus : écran, image, impression ===================== */
function companyLine(){ const c=S.settings.company; return ['N&N Groupe',c.adresse||'Pointe-Noire - Brazzaville, République du Congo',c.tel&&'Tél. '+c.tel,c.email,c.rccm&&'RCCM '+c.rccm].filter(Boolean).join(' | '); }
const rLines=r=>[...r.lines,...(r.checks||[]).map(c=>[c.l,c.v])].filter(l=>l[1]!==''&&l[1]!=null&&l[1]!=='—');
function receiptHTML(r){
  const sg=r.sigs||['Signature du client','Cachet et signature'];
  return `<div class="rcpt" style="--rc:${r.f.color}">
    <div class="rh"><img src="${LOGO}" alt=""><div><b>N&amp;N Groupe</b><span>${esc(r.f.name)}</span></div><div class="rn">${esc(r.title)}<br><small>N° ${esc(r.num)}</small></div></div>
    <div class="rb"><div class="rl"><div><span>${esc(r.fromLabel||'Reçu de')}</span><b>${esc(r.from)}</b></div>
      ${rLines(r).map(([l,v])=>`<div><span>${esc(l)}</span><b>${esc(v)}</b></div>`).join('')}</div>
    <div class="rt"><span>Montant</span><b>${esc(money(r.total))}</b></div>
    <p class="rw">Montant en lettres : <i>${esc(cap1(enLettres(r.total)))} ${esc(curWord())}</i>.</p>
    ${r.note?`<p class="rw">${esc(r.note)}</p>`:''}
    <div class="rs"><div>${esc(sg[0])}</div><div>${esc(sg[1])}</div></div>
    <div class="rf">${esc(companyLine())}</div></div></div>`;
}
function wrapText(ctx,text,maxW){ const words=text.split(' '), lines=[]; let l='';
  words.forEach(w=>{ const t=l?l+' '+w:w; if(ctx.measureText(t).width>maxW&&l){ lines.push(l); l=w; } else l=t; }); if(l) lines.push(l); return lines; }
function receiptCanvas(r){
  const W=1000, P=60, c=document.createElement('canvas'), x=c.getContext('2d'), font='-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif';
  const lines=[[r.fromLabel||'Reçu de',r.from],...rLines(r)], sg=r.sigs||['Signature du client','Cachet et signature'];
  x.font=`italic 26px ${font}`;
  const words=wrapText(x,'Montant en lettres : '+cap1(enLettres(r.total))+' '+curWord()+'.',W-2*P);
  const note=r.note?wrapText(x,r.note,W-2*P):[];
  const H=200+90+lines.length*60+150+(words.length+note.length)*36+230;
  c.width=W; c.height=H;
  const rr=(a,b,w,h,rad)=>{ x.beginPath(); if(x.roundRect) x.roundRect(a,b,w,h,rad); else x.rect(a,b,w,h); x.fill(); };
  x.fillStyle='#fff'; x.fillRect(0,0,W,H);
  x.fillStyle='#12284C'; x.fillRect(0,0,W,190); x.fillStyle='#1E8A4C'; x.fillRect(0,190,W,8);
  x.fillStyle='#fff'; rr(P,45,100,100,18);
  try{ x.drawImage(LOGOIMG,P+6,51,88,88); }catch(e){}
  x.fillStyle='#fff'; x.font=`bold 38px ${font}`; x.fillText('N&N Groupe',P+130,95); x.font=`26px ${font}`; x.fillText(r.f.name,P+130,135);
  x.textAlign='right'; x.font=`bold 27px ${font}`; x.fillText(r.title,W-P,95); x.font=`24px ${font}`; x.fillText('N° '+r.num,W-P,132); x.textAlign='left';
  let y=275;
  lines.forEach(([l,v])=>{ x.fillStyle='#6B7280'; x.font=`25px ${font}`; x.fillText(l,P,y);
    x.fillStyle='#1B1F2A'; x.font=`600 25px ${font}`; x.textAlign='right'; let s=String(v); while(x.measureText(s).width>W-2*P-330&&s.length>4) s=s.slice(0,-2); if(s!==String(v)) s+='…'; x.fillText(s,W-P,y); x.textAlign='left';
    x.strokeStyle='#E5E7EB'; x.setLineDash([6,6]); x.beginPath(); x.moveTo(P,y+20); x.lineTo(W-P,y+20); x.stroke(); x.setLineDash([]); y+=60; });
  y+=20; x.fillStyle='#E8F3EC'; rr(P,y,W-2*P,100,16);
  x.fillStyle='#1B1F2A'; x.font=`28px ${font}`; x.fillText('Montant',P+28,y+60);
  x.fillStyle='#12284C'; x.font=`bold 44px ${font}`; x.textAlign='right'; x.fillText(money(r.total),W-P-28,y+66); x.textAlign='left';
  y+=150; x.fillStyle='#1B1F2A'; x.font=`italic 26px ${font}`; [...words,...note].forEach(l=>{ x.fillText(l,P,y); y+=36; });
  y+=90; x.strokeStyle='#9CA3AF'; x.beginPath(); x.moveTo(P,y); x.lineTo(P+380,y); x.moveTo(W-P-380,y); x.lineTo(W-P,y); x.stroke();
  x.fillStyle='#6B7280'; x.font=`21px ${font}`; x.textAlign='center'; x.fillText(sg[0],P+190,y+32); x.fillText(sg[1].replace(/ \(.*\)/,''),W-P-190,y+32);
  x.font=`19px ${font}`; x.fillText(companyLine(),W/2,H-30); x.textAlign='left';
  return c;
}
function printDoc(html,title,landscape){
  $('#print').innerHTML=html; const t=document.title; if(title) document.title=title;
  const ps=document.createElement('style'); ps.textContent=`@page{size:A4 ${landscape?'landscape':'portrait'};margin:12mm}`; document.head.appendChild(ps);
  setTimeout(()=>{ window.print(); document.title=t; setTimeout(()=>ps.remove(),500); },100);
}
function showReceipt(r,opt={}){
  let file=null;
  const bg=sheet(`<h3>${esc(r.title)}</h3>${receiptHTML(r)}
    <button class="btn" id="shimg">Partager l’image (WhatsApp…)</button>
    <button class="btn ghost" id="pr">Imprimer en 2 exemplaires / PDF</button>
    ${opt.payId?`<div class="btn2"><button class="btn ghost" id="ed">Modifier</button><button class="btn danger" id="del">Supprimer</button></div>`:''}
    <button class="btn ghost" data-act="close">Fermer</button>`);
  receiptCanvas(r).toBlob(b=>{ if(b) file=new File([b],r.num+'.png',{type:'image/png'}); },'image/png');
  bg.querySelector('#shimg').onclick=async()=>{
    if(!file){ toast('Image en préparation…'); return; }
    try{ if(navigator.canShare&&navigator.canShare({files:[file]})){ await navigator.share({files:[file],title:r.title}); return; } }catch(e){ if(e.name==='AbortError') return; }
    const a=document.createElement('a'); a.href=URL.createObjectURL(file); a.download=file.name; document.body.appendChild(a); a.click(); a.remove(); toast('Image téléchargée');
  };
  bg.querySelector('#pr').onclick=()=>printDoc(receiptPrintHTML(r),r.num);
  if(opt.payId){ const p=S.inv.pays.find(z=>z.id===opt.payId);
    bg.querySelector('#ed').onclick=()=>{ if(p.auto){ toast('Modifiez le prêt pour changer ce montant'); return; } closeSheet(); payForm(null,p); };
    bg.querySelector('#del').onclick=()=>{ if(p.auto){ toast('Ce montant suit le prêt : modifiez ou supprimez le prêt'); return; }
      if(!confirm('Supprimer ce paiement ?')) return; S.inv.pays=S.inv.pays.filter(z=>z.id!==p.id); save(); closeAll(); render(); toast('Paiement supprimé'); }; }
}

/* ===================== Documents imprimables (modèle N&N) ===================== */
const pdHead=(head,ref)=>`<div class="pd-h"><div class="pd-logo"><img src="${LOGO}" alt=""><b>N&amp;N GROUPE</b></div><div class="pd-r"><b>${esc(head)}</b><span>${esc(ref||'')}</span></div></div>`;
const pdFoot=(right)=>`<div class="pd-foot"><span>${esc(companyLine())}</span><span>${esc(right||'Document confidentiel')}</span></div>`;
const pdF=(l,v)=>`<div class="pd-f"><span>${esc(l)}</span><b>${esc(v??'')}</b></div>`;
const pdChk=(opts,sel)=>`<div class="pd-chk">${opts.map(o=>`<span>${o===sel?'☒':'☐'} ${esc(o)}</span>`).join('')}</div>`;
const pdSig=(a,b)=>`<div class="pd-sig"><div><b>${esc(a)}</b></div><div><b>${esc(b)}</b></div></div>`;
const pdTable=(heads,rows,numCols=[])=>`<table class="pd-t"><tr>${heads.map((h,i)=>`<th class="${numCols.includes(i)?'n':''}">${esc(h)}</th>`).join('')}</tr>${rows.map(r=>`<tr${r.cls?` class="${r.cls}"`:''}>${(r.c||r).map((c,i)=>`<td class="${numCols.includes(i)?'n':''}">${c}</td>`).join('')}</tr>`).join('')}</table>`;
function receiptCopy(r,label){
  const pairs=[...r.lines.filter(l=>l[1]!==''&&l[1]!=null)];
  return `<div class="pd-bar"><span>${esc(r.title.toUpperCase())} - ${esc(label)}</span><span>N° ${esc(r.num)}</span></div>
    ${pdF(r.fromLabel||'Reçu de',r.from)}
    <div class="pd-g">${pdF('Montant ('+S.settings.currency+')',num(r.total))}${pairs.map(([l,v])=>pdF(l,v)).join('')}</div>
    ${pdF('Montant en lettres',cap1(enLettres(r.total))+' '+curWord())}
    ${(r.checks||[]).map(c=>pdChk(c.o,c.v)).join('')}
    ${r.note?`<p class="pd-note">${esc(r.note)}</p>`:''}
    ${pdSig(...(r.sigs||['Le client','Pour '+r.f.name+' (nom et signature)']))}`;
}
function receiptPrintHTML(r){
  const cp=r.copies||['EXEMPLAIRE CLIENT','EXEMPLAIRE '+r.f.name.toUpperCase()];
  return `<div class="pd">${pdHead(r.head||r.f.name.toUpperCase()+' - filiale de N&N Groupe',r.ref||r.title+' (2 exemplaires)')}
    ${receiptCopy(r,cp[0])}<div class="pd-cut">✂ - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -</div>${receiptCopy(r,cp[1])}
    ${pdFoot('Page 1 / 1')}</div>`;
}
function loanPrintHTML(L){
  const st=loanState(L), c=clientOf(L), pays=S.inv.pays.filter(p=>p.loanId===L.id).sort(byDate);
  const S1=['Actif','Soldé','En retard','En litige'];
  const gage=L.type==='gage'?(L.gage||[]):[];
  const lines=Math.max(5,pays.length);
  return `<div class="pd">${pdHead('FICHE DE PRÊT','N&N GROUPE')}
    <h1 class="pd-title">FICHE DE PRÊT</h1><div class="pd-sub">${L.type==='gage'?'PRÊT AVEC GARANTIE (GAGE)':'PRÊT SANS GARANTIE'}</div>
    <div class="pd-meta">N° <b>${esc(L.numero)}</b> · Établie le <b>${fdate(L.cree||L.debut)}</b> · Site : ${SITES.map(s=>(siteOf(L)===s?'☒ ':'☐ ')+s).join(' ')}</div>
    <div class="pd-sec">PRÊTÉ À</div>
    ${pdF('Nom et prénoms',c.nom)}<div class="pd-g">${pdF('Téléphone',c.tel)}${pdF('Pièce d’identité N°',[c.piece,c.pieceNum].filter(Boolean).join(' '))}</div>${pdF('Adresse',c.adresse)}
    <div class="pd-g">${pdF('Date du prêt',fdate(L.debut))}${pdF('Date d’échéance',fdate(loanEch(L)))}</div>
    <div class="pd-tot"><span>Total prêté</span><b>${num(L.montant)} FCFA</b></div>
    <div class="pd-tot"><span>Intérêt enregistré (taux : ${esc(tauxLbl(L))})</span><b>${num(st.R.interets)} FCFA</b></div>
    <div class="pd-tot"><span>Total à rembourser (prêté + intérêt)</span><b>${num(st.total)} FCFA</b></div>
    <div class="pd-tot"><span>Statut</span><b style="font-weight:500">${S1.map(s=>(st.statut===s?'☒ ':'☐ ')+s+(st.statut===s&&st.stDate?' le '+fdate(st.stDate):'')).join(' &nbsp; ')}</b></div>
    ${L.mode!=='unique'?`<div class="pd-sec">ÉCHÉANCIER (${esc(MODE_LBL[L.mode])})</div>${pdTable(['N°','Date','Échéance','Payé','État'],st.R.rows.map(r=>[r.i,fdate(r.due),num(r.ech),num(r.paid),r.st]),[2,3])}`:''}
    <div class="pd-sec">ACTIVITÉ (prêt accordé, paiements reçus)</div>
    ${pdTable(['Date','Opération','Montant (FCFA)'],[...pays.map(p=>[fdate(p.date),esc(OP_LBL[p.type]||p.type)+(p.recu?' — reçu '+esc(p.recu):''),num(p.montant)]),...Array(lines-pays.length).fill(['&nbsp;','',''])],[2])}
    ${L.type==='gage'?`<div class="pd-sec">GAGE (biens donnés en garantie)</div>
      ${pdTable(['Bien (télévision, congélateur, autre...)','Marque / n° de série','Valeur estimée (FCFA)'],[...gage.map(g=>[esc(g.bien),esc(g.marque),num(g.valeur)]),...Array(Math.max(0,3-gage.length)).fill(['&nbsp;','',''])],[2])}
      <p class="pd-b">Valeur totale du gage : ${num(gageTotal(L))} FCFA (elle doit couvrir le prêt et ses intérêts)</p>
      <p class="pd-note">Le client déclare être propriétaire de ces biens et les donner en gage à N&amp;N Groupe pour garantir ce prêt. En cas de non-paiement, N&amp;N Groupe peut les faire vendre dans les conditions prévues par la loi pour récupérer son argent.</p>`:''}
    ${L.garantNom||L.objet||L.notes?`<p class="pd-note">${[L.objet&&'Objet : '+esc(L.objet),L.garantNom&&'Avaliste : '+esc(L.garantNom)+(L.garantTel?' ('+esc(L.garantTel)+')':''),L.notes&&'Observations : '+esc(L.notes)].filter(Boolean).join(' · ')}</p>`:''}
    ${pdSig('Le client (nom et signature)','Pour N&N Groupe (nom et signature)')}
    ${pdFoot('Document à conserver dans le dossier du client')}</div>`;
}
function registrePrintHTML(){
  const rows=registreRows(cur.site);
  const tot=k=>rows.reduce((s,r)=>s+k(r),0);
  return `<div class="pd">${pdHead(INV_HEAD,'Réf. NN-INV-22 | Registre des prêts')}
    <div class="pd-bar"><span>REGISTRE DES PRÊTS${cur.site!=='Tous'?' — SITE DE '+esc(cur.site.toUpperCase()):''}</span><span>Au ${fdate(todayISO())}</span></div>
    ${pdTable(['N°','Date','Emprunteur','Téléphone','Montant prêté (FCFA)','Intérêt (FCFA)','Total dû (FCFA)','Payé (FCFA)','Reste dû (FCFA)','Échéance','Gage (résumé)','Statut'],
      [...rows.map(r=>[r.i,fdate(r.L.debut),esc(r.c.nom),esc(r.c.tel||''),num(r.L.montant),num(r.int),num(r.st.total),num(r.st.paid),num(r.st.reste),fdate(loanEch(r.L)),esc(r.gage),r.st.statut]),
       {cls:'tot',c:['','','<b>TOTAL</b>','',num(tot(r=>+r.L.montant||0)),num(tot(r=>r.int)),num(tot(r=>r.st.total)),num(tot(r=>r.st.paid)),num(tot(r=>r.st.reste)),'','','']}],[4,5,6,7,8])}
    ${pdFoot('Document confidentiel')}</div>`;
}
function relevePrintHTML(C){
  const st=convState(C); let solde=0;
  const mv=st.mv.map(m=>{ const sign=m.type==='Apport'||m.type.startsWith('Report')?1:-1; solde+=sign*(+m.montant||0); return [fdate(m.date),esc(m.type),(sign<0?'− ':'')+num(m.montant),num(solde)]; });
  return `<div class="pd">${pdHead(PART_HEAD,'Réf. NN-INV-33 | Relevé de l’investisseur')}
    <div class="pd-bar"><span>RELEVÉ DE L’INVESTISSEUR</span><span>${esc(C.numero)}</span></div>
    ${pdF('Investisseur (nom et prénoms)',C.nom)}
    <div class="pd-g">${pdF('Convention N°',C.numero)}${pdF('Période du relevé',fdate(C.date)+' au '+fdate(todayISO()<C.echeance?todayISO():C.echeance))}${pdF('Date d’édition',fdate(todayISO()))}${pdF('Établi par',C.agent)}</div>
    <div class="pd-sec">Situation</div>
    ${pdTable(['Désignation','Montant (FCFA)'],[['Apport investi',num(C.montant)],['Taux fixe appliqué ('+num(C.taux,2)+' % pour '+C.jours+' jours)',num(st.rem)],['Rémunération acquise à ce jour',num(st.acquise)],
      ['Total à rembourser à l’échéance',num(st.total)],['Sommes déjà versées à l’investisseur',num(st.verse)],['Reste dû à l’investisseur',num(st.reste)]],[1])}
    <div class="pd-g">${pdF('Prochaine échéance',fdate(C.echeance))}${pdF('Option choisie',C.option)}</div>
    <div class="pd-sec">Mouvements de la période</div>
    ${pdTable(['Date','Opération (apport, rémunération, renouvellement, paiement, retrait)','Montant (FCFA)','Solde (FCFA)'],mv,[2,3])}
    <p class="pd-note">Rappel : la rémunération est fixe, mais son paiement dépend de la capacité de N&amp;N à payer. Voir la fiche d’information sur les risques signée avant l’apport.</p>
    ${pdSig('Pour N&N Groupe (nom, signature)','Reçu par l’investisseur (signature)')}
    ${pdFoot('Document confidentiel')}</div>`;
}
function bordereauPrintHTML(T){
  return `<div class="pd">${pdHead('N&N DÉPÔT PARTENAIRE','Réf. NN-DEP-16 | Bordereau de transfert inter-sites')}
    <div class="pd-bar"><span>BORDEREAU DE TRANSFERT DE FONDS ENTRE SITES</span><span>N° ${esc(T.numero)}</span></div>
    <div class="pd-g">${pdF('Bordereau N°',T.numero)}${pdF('Date',fdate(T.date))}</div>
    <div class="pd-sec">Sens du transfert</div>${pdChk(Object.values(SENS_LBL),SENS_LBL[T.sens])}
    <div class="pd-sec">Montant</div>${pdF('Montant (chiffres)',num(T.montant)+' FCFA')}${pdF('Montant (en lettres)',cap1(enLettres(T.montant))+' '+curWord())}
    <div class="pd-sec">Motif du transfert</div>${pdChk(MOTIFS.map(m=>m==='Autre'?'Autre'+(T.motif==='Autre'&&T.motifAutre?' : '+T.motifAutre:''):m),T.motif==='Autre'?'Autre'+(T.motifAutre?' : '+T.motifAutre:''):T.motif)}
    ${pdF('Contrats concernés (N°)',T.contrats)}
    <div class="pd-sec">Mode de transfert</div>${pdChk(TR_MODES,T.mode)}
    <div class="pd-g">${pdF('Référence de la transaction',T.ref)}${pdF('Frais de transfert (FCFA)',T.frais?num(T.frais):'')}</div>
    <div class="pd-sec">Confirmation de réception</div>
    <div class="pd-g">${pdF('Reçu le',T.recuLe?fdate(T.recuLe):'')}${pdF('Montant reçu (FCFA)',T.recuLe?num(T.montantRecu):'')}${pdF('Écart éventuel (FCFA)',T.recuLe?num((+T.montant||0)-(+T.montantRecu||0)):'')}${pdF('Observations',T.observations)}</div>
    ${pdSig('Émetteur (nom et signature)'+(T.emetteur?' : '+T.emetteur:''),'Récepteur (nom et signature)'+(T.recepteur?' : '+T.recepteur:''))}
    ${pdFoot('Page 1 / 1')}</div>`;
}
function bilanPrintHTML(fid){
  const p=prefixNow(), lbl=periodLabel(), kind=cur.bt==='mois'?'mensuel':'annuel';
  if(fid==='nsinv'){ const s=invStats(p,cur.site), D=cur.bt==='mois'?(cur.bm===curYM()?todayISO():endOfMonth(cur.bm)):(cur.by+'-12-31'<todayISO()?cur.by+'-12-31':todayISO()), enc=encoursAt(D,cur.site);
    const rows=registreRows(cur.site).filter(r=>r.st.statut!=='Soldé');
    let h=`<div class="pd">${pdHead(INV_HEAD,'Bilan '+kind)}<div class="pd-bar"><span>BILAN ${kind.toUpperCase()} — ${esc(lbl.toUpperCase())}</span><span>${cur.site==='Tous'?'Tous les sites':esc(cur.site)}</span></div>
      <div class="pd-sec">Prêts</div>${pdTable(['Désignation','Valeur'],[['Nouveaux prêts accordés',s.newLoans+' — '+money(s.newAmt)],['Nouveaux clients',s.newClients],['Paiements reçus',s.nbRemb+' — '+money(s.rembourse)],
        ['dont capital',money(s.cap)],['dont intérêts',money(s.it)],['Frais de dossier',money(s.frais)],['Pénalités',money(s.penal)],['<b>Revenus des prêts</b>','<b>'+money(s.it+s.frais+s.penal)+'</b>']],[1])}
      <div class="pd-sec">Investisseurs partenaires</div>${pdTable(['Désignation','Valeur'],[['Nouvelles conventions',s.newConvs],['Apports reçus',money(s.apports)],['Sommes versées aux investisseurs',money(s.verseInv)],['Frais de transfert entre sites',money(s.fraisTr)]],[1])}
      <div class="pd-sec">Portefeuille au ${fdate(D)}</div>${pdTable(['Désignation','Valeur'],[['Clients avec un prêt en cours',enc.actifs],['Capital prêté restant à récupérer',money(enc.encours)]],[1])}`;
    if(cur.bt==='an') h+=`<div class="pd-sec">Mois par mois</div>`+pdTable(['Mois','Prêté','Payé','Revenus','Apports','Prêts'],[...Array(12)].map((_,i)=>{const x=invStats(cur.by+'-'+pad(i+1),cur.site);
      return [cap1(MOIS[i]),num(x.decaisse),num(x.rembourse),num(x.it+x.frais+x.penal),num(x.apports),x.newLoans]}),[1,2,3,4,5]);
    h+=`<div class="pd-sec">Prêts non soldés (${rows.length})</div>`+pdTable(['N°','Emprunteur','Prêté','Payé','Reste dû','Échéance','Statut'],rows.map(r=>[esc(r.L.numero),esc(r.c.nom),num(r.L.montant),num(r.st.paid),num(r.st.reste),fdate(loanEch(r.L)),r.st.statut]),[2,3,4]);
    return h+pdFoot('Document confidentiel')+'</div>'; }
  const subs=fid==='groupe'?FILIALES.filter(x=>x.id!=='groupe'):[F_(fid)];
  let h=`<div class="pd">${pdHead(fid==='groupe'?'N&N GROUPE':F_(fid).name.toUpperCase()+' - filiale de N&N Groupe','Bilan '+kind)}<div class="pd-bar"><span>BILAN ${kind.toUpperCase()}${fid==='groupe'?' DU GROUPE':''} — ${esc(lbl.toUpperCase())}</span><span></span></div>`;
  subs.forEach(f=>{ const fl=flux(f,p); h+=`<div class="pd-sec">${esc(f.name)}</div>`+pdTable(['Désignation','Montant'],[...fl.parts.map(x=>[esc(x.l),(x.s<0?'− ':'')+money(x.v)]),['<b>Résultat</b>','<b>'+money(fl.inc-fl.exp)+'</b>']],[1]); });
  if(cur.bt==='an') h+=`<div class="pd-sec">Mois par mois</div>`+pdTable(['Mois','Encaissé','Décaissé','Solde'],[...Array(12)].map((_,i)=>{const ym=cur.by+'-'+pad(i+1);let a=0,b=0;subs.forEach(f=>{const fl=flux(f,ym);a+=fl.inc;b+=fl.exp});
    return [cap1(MOIS[i]),num(a),num(b),num(a-b)]}),[1,2,3]);
  return h+pdFoot('Document confidentiel')+'</div>';
}

/* ===================== Actions N&N Investissements ===================== */
const ACT2={
  site:s=>{ cur.site=s; keepNav(); render(); },
  cf:v=>{ cur.cf=v; keepNav(); render(); },
  regPrint:()=>printDoc(registrePrintHTML(),'Registre des prêts',true),
  litige:id=>{ const L=loanById(id); L.litige=L.litige?'':todayISO(); save(); closeAll(); render(); toast(L.litige?'Prêt marqué en litige':'Litige retiré'); loanFiche(id); },
  newConv:()=>convForm(),
  conv:id=>convFiche(id),
  editConv:id=>{ closeAll(); convForm(S.inv.convs.find(x=>x.id===id)); },
  delConv:id=>{ const C=S.inv.convs.find(x=>x.id===id); if(!confirm(`Supprimer la convention ${C.numero} et ses mouvements ?`)) return;
    S.inv.convs=S.inv.convs.filter(x=>x.id!==id); S.inv.imv=S.inv.imv.filter(m=>m.convId!==id); save(); closeAll(); render(); toast('Convention supprimée'); },
  convPay:id=>convPayForm(S.inv.convs.find(x=>x.id===id)),
  convRenew:id=>convRenew(S.inv.convs.find(x=>x.id===id)),
  convRc:id=>showReceipt(apportReceipt(S.inv.convs.find(x=>x.id===id))),
  convReleve:id=>{ const C=S.inv.convs.find(x=>x.id===id); printDoc(relevePrintHTML(C),'Relevé '+C.numero); },
  mvRc:id=>{ const m=S.inv.imv.find(x=>x.id===id), C=S.inv.convs.find(x=>x.id===m.convId);
    if(m.type==='Apport'||m.type.startsWith('Report')) showReceipt(apportReceipt(C,m)); else {
      showReceipt(versementReceipt(C,m));
      const bg=document.querySelectorAll('.sheet-bg'), last=bg[bg.length-1].querySelector('.sheet');
      const b=document.createElement('button'); b.className='btn danger'; b.textContent='Supprimer ce versement';
      b.onclick=()=>{ if(!confirm('Supprimer ce versement ?')) return; S.inv.imv=S.inv.imv.filter(x=>x.id!==id); save(); closeAll(); render(); toast('Supprimé'); convFiche(C.id); };
      last.appendChild(b); } },
  newTr:()=>trForm(),
  tr:id=>trFiche(id),
  editTr:id=>{ closeAll(); trForm(S.inv.transfers.find(x=>x.id===id)); },
  delTr:id=>{ if(!confirm('Supprimer ce bordereau ?')) return; S.inv.transfers=S.inv.transfers.filter(x=>x.id!==id); save(); closeAll(); render(); toast('Supprimé'); },
  trConfirm:id=>{ closeAll(); trConfirm(S.inv.transfers.find(x=>x.id===id)); },
  trPrint:id=>{ const T=S.inv.transfers.find(x=>x.id===id); printDoc(bordereauPrintHTML(T),'Bordereau '+T.numero); },
};

