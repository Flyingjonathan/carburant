// Vue Voiture : SUV électrique noir en 3D (WebGL), studio sombre avec sol réfléchissant, borne poteau blanc + câble animé.
// Modèle construit à partir des cotes réelles (4,75 m × 1,92 m × 1,62 m, empattement 2,89 m, jantes 20") — aucun fichier externe.
import * as THREE from './lib/three.module.min.js';
import { RoomEnvironment } from './lib/RoomEnvironment.js';

const U = 0.0625;                       // 1 unité du profil = 6,25 cm
const P = (x, y) => [(x - 44) * U, (68 - y) * U];   // profil (avant à gauche) -> mètres, sol = 0

function shapeFrom(cmds) {
  const s = new THREE.Shape();
  for (const [c, ...a] of cmds) {
    if (c === 'M') s.moveTo(...P(a[0], a[1]));
    else if (c === 'L') s.lineTo(...P(a[0], a[1]));
    else if (c === 'Q') { const [x1, y1] = P(a[0], a[1]), [x, y] = P(a[2], a[3]); s.quadraticCurveTo(x1, y1, x, y); }
    else if (c === 'A') { const [cx, cy] = P(a[0], a[1]); s.absarc(cx, cy, a[2] * U, a[3], a[4], a[5]); }
  }
  return s;
}
// arc de passage de roue : centre roue (cx, 62.3), rayon 7.1, de l'arrière vers l'avant par le haut
const arch = (cx) => ['A', cx, 62.3, 7.1, -Math.asin(2.3 / 7.1), Math.PI + Math.asin(2.3 / 7.1), false];
const LOWER = [['M', 7.4, 64.6], ['Q', 5.6, 63.6, 5.8, 60.6], ['Q', 5.9, 57.9, 7.6, 56.6], ['Q', 14, 54.6, 27, 51.7],
  ['Q', 50, 50.2, 73.6, 49.9], ['Q', 76, 49.3, 77.6, 49.1], ['L', 79.4, 49.6], ['Q', 81.6, 51, 82.1, 54.6], ['Q', 82.4, 59.5, 80.9, 64.6],
  ['L', 73.5, 64.6], arch(66.6), ['L', 27.3, 64.6], arch(20.4), ['L', 7.4, 64.6]];
const CABIN = [['M', 26.6, 51.9], ['Q', 31.5, 47.4, 37.6, 43.6], ['Q', 42, 42.1, 48, 41.9], ['Q', 58, 41.8, 65.5, 43], ['Q', 72.5, 44.6, 77.6, 49.1],
  ['Q', 76, 49.3, 73.6, 49.9], ['Q', 50, 50.2, 26.6, 51.9]];

function extrude(cmds, width, bevel, taper) {
  const g = new THREE.ExtrudeGeometry(shapeFrom(cmds), { depth: width, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: 8, curveSegments: 48, steps: 1 });
  g.translate(0, 0, -width / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setZ(i, z * taper(x, y)); }
  g.computeVertexNormals(); return g;
}
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// rétrécissement en plan (nez et poupe arrondis) et en hauteur (pavillon plus étroit)
const tLower = (x, y) => (1 - 0.16 * sm(1.75, 2.62, -x) - 0.10 * sm(1.9, 2.5, x)) * (1 - 0.06 * sm(0.62, 1.05, y)) * (1 - 0.05 * (1 - sm(0.18, 0.5, y)));
const tCabin = (x, y) => (1 - 0.24 * sm(1.0, 1.62, y)) * (1 - 0.10 * sm(1.0, 1.9, -x)) * (1 - 0.14 * sm(1.2, 2.2, x));

export function mountCar(host) {
  const W = () => host.clientWidth || 300, H = () => host.clientHeight || 200;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(W(), H());
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.35; renderer.outputColorSpace = THREE.SRGBColorSpace;
  Object.assign(renderer.domElement.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', borderRadius: 'inherit',
    background: 'radial-gradient(120% 70% at 50% 28%, #2b3542 0%, #18202a 55%, #11161d 100%)' });
  host.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture;
  const cam = new THREE.PerspectiveCamera(28, W() / H(), 0.1, 100);

  // éclairage studio : plafond doux + liseré
  scene.add(new THREE.HemisphereLight(0xbfd3ff, 0x0a0c10, 0.35));
  const key = new THREE.SpotLight(0xffffff, 90, 20, 0.7, 0.7, 1.4); key.position.set(-1.5, 6.5, 3.5); key.target.position.set(0, 0, 0); scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x9fc2ff, 1.4); rim.position.set(5, 3, -4); scene.add(rim);

  // sol : reflet (voiture et borne en miroir) sous un sol vernis sombre qui se fond dans le fond
  const floorTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
    const g = x.createRadialGradient(256, 256, 0, 256, 256, 256);
    g.addColorStop(0, 'rgba(19,24,31,.66)'); g.addColorStop(.28, 'rgba(19,24,31,.84)'); g.addColorStop(.5, 'rgba(19,24,31,.97)'); g.addColorStop(1, 'rgba(19,24,31,0)');
    x.fillStyle = g; x.fillRect(0, 0, 512, 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), new THREE.MeshBasicMaterial({ map: floorTex, transparent: true, depthWrite: false, toneMapped: false }));
  veil.rotation.x = -Math.PI / 2; veil.position.y = 0.001; veil.renderOrder = 1; scene.add(veil);
  const ao = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
    x.setTransform(2, 0, 0, 1, 0, 0); const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(0,0,0,.95)'); g.addColorStop(.6, 'rgba(0,0,0,.8)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.beginPath(); x.arc(64, 64, 64, 0, 7); x.fill(); return new THREE.CanvasTexture(c); })();
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.5), new THREE.MeshBasicMaterial({ map: ao, transparent: true, depthWrite: false, toneMapped: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.004; shadow.renderOrder = 2; scene.add(shadow);

  // voiture
  const car = new THREE.Group(); scene.add(car);
  const paint = new THREE.MeshPhysicalMaterial({ color: 0x0c0e12, metalness: 0.25, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.4 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x07090c, metalness: 0.2, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.6 });
  car.add(new THREE.Mesh(extrude(LOWER, 1.74, 0.09, tLower), paint));
  const cab = new THREE.Mesh(extrude(CABIN, 1.58, 0.1, tCabin), glass); cab.position.y = -0.004; car.add(cab);
  // bas de caisse et boucliers noir mat
  const trimM = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.85 });
  [[0.88], [-0.88]].forEach(([z]) => { const sill = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.07, 0.05), trimM); sill.position.set(-0.03, 0.235, z); car.add(sill); });
  // éclairages : bandeau avant + feux arrière
  const lightW = new THREE.MeshBasicMaterial({ color: 0xeef6ff }), lightR = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 1.22), lightW); bar.position.set(-2.335, 0.70, 0); car.add(bar);
  const glow = new THREE.PointLight(0xdfeeff, 0.6, 1.6); glow.position.set(-2.7, 0.7, 0); car.add(glow);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 1.38), lightR); tail.position.set(2.43, 0.99, 0); car.add(tail);
  [-0.74, 0.74].forEach(z => { const t = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.05), lightR); t.position.set(2.3, 0.99, z); car.add(t); });
  // rétroviseurs
  [-1, 1].forEach(s => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 16), paint); m.scale.set(1.1, 0.62, 0.55); m.position.set(-1.0, 1.0, s * 0.98); car.add(m); });
  // roues 20" aéro
  const tyreM = new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.92 });
  const rimM = new THREE.MeshPhysicalMaterial({ color: 0x2b3038, metalness: 0.85, roughness: 0.32, clearcoat: 0.6 });
  const capM = new THREE.MeshPhysicalMaterial({ color: 0x15181d, metalness: 0.7, roughness: 0.25 });
  const tyreProf = []; for (let i = 0; i <= 24; i++) { const a = -Math.PI / 2 + Math.PI * i / 24; tyreProf.push(new THREE.Vector2(0.258 + 0.1 * Math.cos(a), 0.12 * Math.sin(a))); }
  const tyreG = new THREE.LatheGeometry(tyreProf, 64);
  const wheel = (x, z, s) => {
    const w = new THREE.Group(); w.position.set(x, 0.356, z);
    const t = new THREE.Mesh(tyreG, tyreM); t.rotation.x = Math.PI / 2; w.add(t);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.262, 0.262, 0.2, 64), rimM); disc.rotation.x = Math.PI / 2; w.add(disc);
    const face = new THREE.Group(); face.position.z = s * 0.103; w.add(face);
    for (let i = 0; i < 5; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.075, 0.028), capM); sp.position.set(0.12 * Math.cos(i * 1.2566), 0.12 * Math.sin(i * 1.2566), 0);
      sp.rotation.z = i * 1.2566; face.add(sp); const ed = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.03), rimM); ed.position.copy(sp.position); ed.position.y += 0.03 * Math.cos(i * 1.2566); ed.rotation.z = sp.rotation.z; face.add(ed); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 32), capM); hub.rotation.x = Math.PI / 2; face.add(hub);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.32, 48), new THREE.MeshBasicMaterial({ color: 0x010101 })); hole.position.z = -s * 0.01; w.add(hole);
    car.add(w); return w; };
  const xf = P(20.4, 0)[0], xr = P(66.6, 0)[0];
  [[xf, 0.79, 1], [xr, 0.79, 1], [xf, -0.79, -1], [xr, -0.79, -1]].forEach(a => wheel(...a));
  // trappe de recharge (feu arrière gauche = côté +z)
  const port = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), new THREE.MeshBasicMaterial({ color: 0x3ddc84 })); port.position.set(2.27, 0.93, 0.83); car.add(port);

  // borne : poteau blanc, tête noire vitrée, LED
  const ch = new THREE.Group(); ch.position.set(3.05, 0, 1.75); ch.rotation.y = -0.5; scene.add(ch);
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf2f4f7, roughness: 0.25, clearcoat: 1 });
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.05, 0.12), white); post.position.y = 0.525; ch.add(post);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.13), new THREE.MeshPhysicalMaterial({ color: 0x0a0c10, roughness: 0.1, clearcoat: 1, metalness: 0.3 }));
  head.position.set(0, 1.22, 0.01); ch.add(head);
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.12, 0.004), new THREE.MeshBasicMaterial({ color: 0x3ddc84 })); led.position.set(0, 1.28, 0.078); ch.add(led);
  const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 24), new THREE.MeshBasicMaterial({ color: 0x1c222c })); sock.rotation.x = Math.PI / 2; sock.position.set(0, 1.13, 0.08); ch.add(sock);
  // câble : borne -> trappe, avec flux lumineux
  scene.updateMatrixWorld(true);
  const a = new THREE.Vector3(0, 1.13, 0.09).applyMatrix4(ch.matrixWorld), b = port.getWorldPosition(new THREE.Vector3());
  const curve = new THREE.CatmullRomCurve3([a, new THREE.Vector3(a.x - 0.05, 0.55, a.z - 0.05), new THREE.Vector3((a.x + b.x) / 2, 0.08, (a.z + b.z) / 2 + 0.25),
    new THREE.Vector3(b.x + 0.25, 0.45, b.z + 0.12), b]);
  car.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 96, 0.018, 12), new THREE.MeshPhysicalMaterial({ color: 0x0b0d10, roughness: 0.4, clearcoat: 0.6 })));
  const stripes = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 4; const x = c.getContext('2d');
    x.fillStyle = 'rgba(61,220,132,0)'; x.fillRect(0, 0, 128, 4); x.fillStyle = '#3ddc84'; x.fillRect(0, 0, 40, 4);
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(9, 1); return t; })();
  const flowM = new THREE.MeshBasicMaterial({ map: stripes, transparent: true, depthWrite: false });
  const flow = new THREE.Mesh(new THREE.TubeGeometry(curve, 96, 0.021, 12), flowM); flow.name = 'flow'; car.add(flow);
  const refl = new THREE.Group(); refl.add(car.clone(), ch.clone()); refl.scale.y = -1; scene.add(refl);
  const flows = []; scene.traverse(o => { if (o.name === 'flow') flows.push(o); });

  // caméra : 3/4 avant gauche, léger balancement de vitrine
  const target = new THREE.Vector3(0.35, 1.05, 0.2);
  let t0 = performance.now(), charging = false, plugged = false, speed = 1, raf = 0;
  const frame = (now) => {
    const t = (now - t0) / 1000, ang = -0.78 + 0.12 * Math.sin(t * 0.18);
    cam.position.set(target.x + 11.5 * Math.sin(ang), 2.45, target.z + 11.5 * Math.cos(ang)); cam.lookAt(target);
    stripes.offset.x -= 0.012 * speed; flows.forEach(f => f.visible = charging);
    const pulse = 0.55 + 0.45 * Math.sin(t * 3);
    led.material.color.setHex(charging ? 0x3ddc84 : plugged ? 0xffb347 : 0x39414e); led.material.color.multiplyScalar(charging ? 0.7 + 0.3 * pulse : 1);
    port.material.color.setHex(charging ? 0x3ddc84 : plugged ? 0xffb347 : 0x2a313c);
    renderer.render(scene, cam); raf = requestAnimationFrame(frame); };
  const resize = () => { renderer.setSize(W(), H()); cam.aspect = W() / H(); cam.fov = cam.aspect < 1.2 ? 36 : 28; cam.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(host); resize(); raf = requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => { cancelAnimationFrame(raf); if (!document.hidden) raf = requestAnimationFrame(frame); });
  return { set(chg, plug, kw) { charging = !!chg; plugged = !!plug; speed = 0.4 + Math.min(1.6, (kw || 0) / 5); } };
}
