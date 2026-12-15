/* ===================== Objectifs mensuels ===================== */
// [clé, libellé, format, valeur du mois, suit le rythme du mois ?]
function objDefs(){ return {
  nsinv:[['pret','Montant prêté','money',ym=>invStats(ym).decaisse,1],['int','Intérêts encaissés','money',ym=>invStats(ym).it,1],
         ['remb','Remboursements encaissés','money',ym=>invStats(ym).rembourse,1],['clients','Nouveaux clients','n',ym=>invStats(ym).newClients,1]],
  nncap:[['vers','Versements des agents','money',ym=>capStats(ym).verse,1],['contrats','Nouveaux contrats d’agent','n',ym=>capStats(ym).newC,1]],
  nntrans:[['vers','Versements des chauffeurs','money',ym=>tmStats(ym).vers,1],['motos','Motos en service','n',()=>tmMotosActives().length,0]],
  nnpart:[['benef','Bénéfices reçus','money',ym=>paStats(ym).benef,1],['place','Argent placé','money',ym=>paStats(ym).place,1]],
  nnimmo:[['loy','Loyers encaissés','money',ym=>imStats(ym).loyers,1],['occ','Taux d’occupation (%)','pct',()=>imOccupation().taux,0]],
}; }
function objRows(fid,ym){ const O=S.cfg.obj[fid]||{}; return (objDefs()[fid]||[]).filter(d=>+O[d[0]]>0).map(([k,l,f,fn,pace])=>({k,l,f,v:fn(ym),o:+O[k],pace})); }
function objHTML(fid,compact){
  const ym=curYM(), rows=objRows(fid,ym), [y,m]=ym.split('-').map(Number), dim=new Date(y,m,0).getDate(), day=new Date().getDate(), frac=day/dim;
  if(!rows.length) return compact?'':`<h2 class="sec">Objectifs du mois</h2><button class="card" style="width:100%;text-align:left;font-size:14px;color:var(--muted)" data-act="cfgObj" data-arg="${fid}">${svg('target',18)} Fixer les objectifs de ${fmtYM(ym)} ›</button>`;
  const fv=(v,f)=>f==='money'?money(v):f==='pct'?num(v)+' %':num(v);
  return `${compact?'':`<h2 class="sec">Objectifs de ${fmtYM(ym)}</h2>`}<div class="card" ${compact?'':`data-act="cfgObj" data-arg="${fid}"`}>${rows.map(r=>{
    const p=r.o?r.v/r.o:0, ok=p>=1, late=r.pace&&p<frac*0.9;
    const col=ok?'var(--ok)':late?'var(--warn)':'var(--accent)';
    return `<div style="margin:4px 0 14px"><div style="display:flex;justify-content:space-between;gap:8px;font-size:14px"><span>${esc(r.l)}</span><b>${num(Math.min(999,p*100))} %</b></div>
      <div class="pbar"><i style="width:${Math.min(100,p*100)}%;background:${col}"></i>${r.pace&&!ok?`<u style="left:${frac*100}%"></u>`:''}</div>
      <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--muted);margin-top:4px"><span>${fv(r.v,r.f)} / ${fv(r.o,r.f)}</span><span>${ok?'✅ Atteint':r.pace?(late?'En retard sur le rythme':'Dans le rythme'):''}</span></div></div>`; }).join('')}
    ${compact?'':`<div style="font-size:12px;color:var(--muted)">Le trait noir indique où il faudrait être aujourd’hui (jour ${day} sur ${dim}). Touchez pour modifier.</div>`}</div>`;
}
function viewObjectifs(){
  const subs=FILIALES.filter(f=>f.id!=='groupe');
  return `<div class="card" style="font-size:14px;line-height:1.5;margin-bottom:6px">Objectifs de <b>${fmtYM(curYM())}</b>, repris chaque mois tant que vous ne les changez pas. Ils sont partagés entre tous les téléphones.</div>
  ${subs.map(f=>`<h2 class="sec" style="color:${f.color}">${esc(f.name)}</h2>${objHTML(f.id,true)||`<div class="card" style="font-size:14px;color:var(--muted)">Aucun objectif fixé</div>`}`).join('')}
  <button class="btn" data-act="cfgObj">Modifier les objectifs</button>`;
}
Object.assign(ACTM,{
  cfgObj:fid=>{ const subs=FILIALES.filter(f=>f.id!=='groupe'&&(!fid||f.id===fid)), D=objDefs();
    const bg=sheet(`<h3>Objectifs mensuels</h3><div class="preview">Laissez 0 pour ne pas suivre un indicateur.</div>
      ${subs.map(f=>`<h4 style="color:${f.color}">${esc(f.name)}</h4>${D[f.id].map(([k,l,t])=>`<div class="field"><label for="o_${f.id}_${k}">${esc(l)}${t==='money'?' ('+esc(S.settings.currency)+')':''}</label>
        <input id="o_${f.id}_${k}" type="number" inputmode="decimal" value="${+S.cfg.obj[f.id]?.[k]||''}" placeholder="0"></div>`).join('')}`).join('')}
      <button class="btn" id="ok">Enregistrer</button><button class="btn ghost" data-act="close">Annuler</button>`);
    bg.querySelector('#ok').onclick=()=>{ subs.forEach(f=>{ S.cfg.obj[f.id]??={}; D[f.id].forEach(([k])=>{ S.cfg.obj[f.id][k]=+bg.querySelector(`#o_${f.id}_${k}`).value||0; }); });
      save(); closeSheet(); render(); toast('Objectifs enregistrés'); }; },
});
function homeObjHTML(){
  const subs=FILIALES.filter(f=>f.id!=='groupe'&&objRows(f.id,curYM()).length);
  if(!subs.length) return '';
  return `<h2 class="sec">Objectifs de ${fmtYM(curYM())}</h2>${subs.map(f=>`<div style="font-weight:700;color:${f.color};margin:6px 4px 4px">${esc(f.name)}</div>${objHTML(f.id,true)}`).join('')}
  <button class="btn ghost" data-go="groupe|objectifs">Gérer les objectifs</button>`;
}
