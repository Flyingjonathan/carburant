/* Prévision solaire de la maison (31/12/2026) : même calcul que energie/outils/solaire.py.
   Moyenne de 5 modèles météo (ICON-D2, ICON-EU, ECMWF, UKMO, DMI), orientation, ombre et échauffement ajustés sur la production réelle (donnees/calage.json, modele.toit).
   Partout dans les pages, « g » = rayonnement utile (W/m²) : puissance = min(gain × g / 1000, onduleur). */
const Solaire=(()=>{
 const LAT=50.69,LON=5.25,R=Math.PI/180,MOD=['icon_d2','icon_eu','ecmwf_ifs025','ukmo_seamless','dmi_harmonie_arome_europe'],
  AZN=[-80,-65,-50,-40,-30,-20,-10,0,10,20,30,40,50,60,75,90,120],PAS=[1/12,3/12,5/12,7/12,9/12,11/12],
  VAR=['shortwave_radiation','direct_normal_irradiance','diffuse_radiation','temperature_2m'],
  DEF=/*DEFAUT*/{"inclinaison":38.2959,"azimut":59.9001,"gain":4.97,"echauffement":0.0662,"diffus":0.8684,"largeur":0.7,"reste":0.3487,"horizon":[2.72,5.39,8.05,10.71,13.39,15.66,13.19,11.05,11.7,17.26,20.09,15.27,9.45,3.75,-0.11,-1.66,-2.0],"onduleur":4.6}/*FIN*/,
  ANC={kc:3.752,gamma:-.004,kt:.03,facteur_mois:[.719,1.052,1.058,1.099,1.107,1.25,1.077,1.06,1.125,1.051,.797,.608]};
 const toit=C=>(C&&C.modele&&C.modele.toit)||DEF;
 function soleil(ts){const j=ts/86400,d=(((j-20453)%365.25)+365.25)%365.25,h=(j%1)*1440,g=2*Math.PI*(d-1)/365,c=Math.cos,s=Math.sin,
   eq=229.18*(.000075+.001868*c(g)-.032077*s(g)-.014615*c(2*g)-.040849*s(2*g)),de=.006918-.399912*c(g)+.070257*s(g)-.006758*c(2*g)+.000907*s(2*g)-.002697*c(3*g)+.00148*s(3*g),
   H=((h+eq+4*LON)/4-180)*R,la=LAT*R;
  return [Math.asin(s(la)*s(de)+c(la)*c(de)*c(H)),Math.atan2(s(H)*c(de),s(la)*c(de)*c(H)-c(la)*s(de))];}
 function hor(p,z){const h=p.horizon;if(z<=AZN[0])return h[0];for(let i=1;i<AZN.length;i++)if(z<=AZN[i])return h[i-1]+(h[i]-h[i-1])*(z-AZN[i-1])/(AZN[i]-AZN[i-1]);return h[h.length-1];}
 /* fin : secondes UNIX de la FIN de l'heure (convention Open-Meteo) */
 function utile(p,fin,G,B,D,T){const b=p.inclinaison*R,a=p.azimut*R;let bm=0,mu=0;
  for(const f of PAS){const [e,z]=soleil(fin-3600*(1-f));if(e<=0)continue;const c=Math.max(0,Math.sin(e)*Math.cos(b)+Math.cos(e)*Math.sin(b)*Math.cos(z-a)),
    t=1/(1+Math.exp(-Math.max(-30,Math.min(30,(e/R-hor(p,z/R))/p.largeur))));bm+=c*(p.reste+(1-p.reste)*t);mu+=Math.sin(e);}
  bm/=6;mu=Math.max(mu/6,.12);const A=Math.max(0,Math.min(1,B/1250)),x=bm*(B+D*A/mu)+p.diffus*(D*(1-A)*(1+Math.cos(b))/2+.2*G*(1-Math.cos(b))/2);
  return Math.max(0,x*(1-.004*(T+p.echauffement*x-25)));}
 const kw=(g,C,ech,ond)=>{if(!(g>0))return 0;const p=toit(C);return Math.min(p.gain*(ech||1)*g/1000,ond||p.onduleur);};
 /* ancien calcul (toit 35°/200°) : secours si les 5 modèles ne répondent pas, et relevés d'avant le 31/12/2026 */
 const ancien=(g,t,mo)=>g>0?Math.min(ANC.kc*g*(1+ANC.gamma*((t??10)+ANC.kt*g-25))/1000*(ANC.facteur_mois[mo]??1),4.6):0;
 const URLM='https://api.open-meteo.com/v1/forecast?latitude=50.69&longitude=5.25&timeformat=unixtime&timezone=UTC&past_days=2&forecast_days=6&models='+MOD.join(',')+'&hourly='+VAR.join(',');
 let mem=null,memT=0;
 async function modeles(C){if(mem&&Date.now()-memT<9*6e4)return mem;const r=await fetch(URLM);if(!r.ok)throw r.status;const h=(await r.json()).hourly,p=toit(C),o={};
  h.time.forEach((t,i)=>{const v=VAR.map(n=>{let s=0,k=0;for(const m of MOD){const a=h[n+'_'+m],x=a&&a[i];if(x!=null){s+=x;k++;}}return k?s/k:null;});if(v[0]==null||v[1]==null||v[2]==null)return;o[t]=utile(p,t,v[0],v[1],v[2],v[3]??10);});
  if(Object.keys(o).length<24)throw 'vide';mem=o;memT=Date.now();return o;}
 /* hourly d'Open-Meteo (heures locales) : remplace global_tilted_irradiance par le rayonnement utile */
 async function enrichir(hourly,C){let M=null;try{M=await modeles(C);}catch(e){console.warn('Solaire : météo multi-modèles absente',e);}
  const p=toit(C);hourly.global_tilted_irradiance=hourly.time.map((v,i)=>{const d=new Date(v),t=Math.round(d.getTime()/1000);if(M&&M[t]!=null)return M[t];const g=hourly.global_tilted_irradiance[i];return g==null?null:ancien(g,hourly.temperature_2m&&hourly.temperature_2m[i],d.getMonth())*1000/p.gain;});
  hourly.multi=!!M;return hourly;}
 /* relevé GitHub : production prévue la veille (sinon le jour même), en kWh */
 const releve=(e,mo)=>e.p1??e.p0??(e.g1!=null?ancien(e.g1,e.t1,mo):e.g0!=null?ancien(e.g0,e.t0,mo):null);
 /* ciel parfaitement clair à cette date (milieu d'heure), en rayonnement utile */
 function clair(d,C){const t=d.getTime()/1000,e=soleil(t)[0];if(e<=.017)return 0;const dni=1353*Math.pow(.7,Math.pow(1/Math.sin(e),.678)),dhi=.1*dni;return utile(toit(C),t+1800,dni*Math.sin(e)+dhi,dni,dhi,10);}
 return {kw,enrichir,releve,clair,utile,soleil,toit,URLM};
})();
if(typeof module!=='undefined')module.exports=Solaire;
