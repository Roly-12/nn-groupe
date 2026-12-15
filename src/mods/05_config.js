/* ===================== Configuration partagée (synchronisée entre les fondateurs) ===================== */
// Appelée pendant le chargement des données : ne doit utiliser aucune constante de module.
function cfgMerge(o){
  const D={
    penal:{actif:true,grace:3,taux:1,plafond:30},
    plafond:{actif:true,nouveau:50000,max:1000000,fidele:1.5,bon:1.2,risque:0.5},
    obj:{nsinv:{pret:0,int:0,remb:0,clients:0},nncap:{vers:0,contrats:0},nntrans:{vers:0,motos:0},nnimmo:{loy:0,occ:0},nnpart:{benef:0,place:0}},
    rappelJours:3,
    wa:{
      avant:'Bonjour {nom}, N&N Investissements vous rappelle que votre échéance de {montant} (prêt {numero}) arrive le {date}. Merci de prévoir votre paiement. Pour toute question : Pointe-Noire 06 878 18 44 / Brazzaville 06 556 44 73.',
      jour:'Bonjour {nom}, votre échéance de {montant} (prêt {numero}) arrive à échéance aujourd’hui, {date}. Merci de passer régler ou d’effectuer le paiement par Mobile Money. N&N Investissements — Pointe-Noire 06 878 18 44 / Brazzaville 06 556 44 73.',
      retard:'Bonjour {nom}, sauf erreur de notre part, votre paiement de {montant} pour le prêt {numero} (échéance du {date}) est en retard de {jours} jour(s). Pénalités de retard à ce jour : {penalite}. Merci de régulariser au plus vite pour éviter des frais supplémentaires. N&N Investissements — Pointe-Noire 06 878 18 44 / Brazzaville 06 556 44 73.',
      cap:'Bonjour {nom}, N&N Capital constate {jours} jour(s) de versement en retard sur votre contrat {numero}, soit {montant}. Merci de régulariser rapidement. Pointe-Noire 06 878 18 44 / Brazzaville 06 556 44 73.',
      moto:'Bonjour {nom}, N&N Transport : il manque {montant} de versements ({jours} jour(s)) pour la moto {numero}. Merci de régulariser aujourd’hui. Pointe-Noire 06 878 18 44 / Brazzaville 06 556 44 73.',
      loyer:'Bonjour {nom}, N&N Immobilier vous rappelle que le loyer de {mois} ({montant}) pour {bien} {etat}. Merci de régulariser. Pointe-Noire 06 878 18 44 / Brazzaville 06 556 44 73.',
      part:'Bonjour {nom}, N&N Groupe revient vers vous au sujet de notre placement {numero} ({montant}) chez {bien}. Pouvons-nous faire le point sur les résultats et la date du prochain retour (prévu le {date}) ? Merci.'
    }
  };
  const merge=(d,x)=>{ if(x==null||typeof x!=='object'||Array.isArray(x)) return x??d;
    const r={...d}; for(const k in x) r[k]=(d&&typeof d[k]==='object'&&!Array.isArray(d[k]))?merge(d[k],x[k]):x[k]; return r; };
  return merge(D,o||{});
}
