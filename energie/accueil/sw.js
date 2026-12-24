/* Cache de les tuiles de l'accueil : la page et la bibliothèque MQTT s'affichent depuis l'appareil, puis se rafraîchissent en arrière-plan.
   Seulement ces fichiers fixes : jamais la météo, la production ni les valeurs de la maison. */
const C='accueil-1',OK=/\/energie\/(accueil\/((index|ciel|maison|temp|eclairage)\.html)?|mqtt\.min\.js|donnees\/calage\.json)$/;
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||!OK.test(u.pathname))return;
  const cle=u.origin+u.pathname.replace(/index\.html$/,'');
  e.respondWith(caches.open(C).then(async c=>{
    const net=()=>fetch(u.origin+u.pathname+u.search,{cache:'no-cache'}).then(r=>{if(r.ok)c.put(cle,r.clone());return r;});
    const old=await c.match(cle);
    if(!old||u.searchParams.has('maj'))return net().catch(()=>old||Response.error());
    e.waitUntil(net().catch(()=>{}));return old;}));});
