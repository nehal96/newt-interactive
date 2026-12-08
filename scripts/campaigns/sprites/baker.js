// Sprite baker: builds low-poly models in three.js and renders them from the
// AoE-style 2:1 dimetric angle (30° elevation, 45° azimuth) into WebP atlases.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const SS = 2;            // supersampling factor
const PPM = 48;          // atlas pixels per metre (atlas is "2x"; shown at 24 px/m at zoom 1)
const ELEV = 30 * Math.PI / 180, AZ = 45 * Math.PI / 180;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x000000, 0);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const hemi = new THREE.HemisphereLight(0xfff3df, 0x6f6048, 1.25); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff6e8, 2.1);
sun.position.set(-5, 14, 1.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 50 });
sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ color: 0x000000, opacity: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
const D = 30;
cam.position.set(D * Math.cos(ELEV) * Math.sin(AZ), D * Math.sin(ELEV), D * Math.cos(ELEV) * Math.cos(AZ));
cam.lookAt(0, 0, 0);

/* ---------- materials ---------- */
const M = {};
function mat(hex, o = {}) {
  const k = hex + JSON.stringify(o);
  if (!M[k]) M[k] = new THREE.MeshLambertMaterial({ color: hex, ...o });
  return M[k];
}
const C = {
  red: 0xb3261e, redD: 0x8a1c16, white: 0xeee8da, cream: 0xe6dcc4, black: 0x1f1c1a, skinE: 0xd8b08a, skinI: 0x8a5a3a,
  saffron: 0xd8921a, saffronD: 0xb07214, jafar: 0xb4a27a, jafarD: 0x8f7f5a, green: 0x3e6b48, blue: 0x2c4a86,
  wood: 0x6b4a2a, woodD: 0x4a321c, bronze: 0x9a7a3a, iron: 0x3a3a3c, horse: 0x6e4a2a, horse2: 0x4a3324, horse3: 0x8a6a48,
  ele: 0x8a847e, scarlet: 0xa81c22, gold: 0xd6a62a, tusk: 0xf1ead6, brick: 0xb46a4c, brickD: 0x8e4f38, plaster: 0xd9b99a,
  leaf: 0x3f5f2c, leaf2: 0x55773a, leaf3: 0x2f4a24, trunk: 0x5a3d24, canvas: 0xefe6d0, stripe: 0xb23a2a, straw: 0xc9a55a, mud: 0xa77f50
};

/* ---------- primitive helpers ---------- */
function box(w, h, d, m, x = 0, y = 0, z = 0) { const g = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); g.position.set(x, y, z); return g; }
function cyl(rt, rb, h, m, seg = 8, x = 0, y = 0, z = 0) { const g = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); g.position.set(x, y, z); return g; }
function sph(r, m, sx = 1, sy = 1, sz = 1, x = 0, y = 0, z = 0, seg = 12) { const g = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg * .75 | 0)), m); g.scale.set(sx, sy, sz); g.position.set(x, y, z); return g; }
function pivot(parent, x, y, z) { const p = new THREE.Group(); p.position.set(x, y, z); parent.add(p); return p; }
// a limb segment hanging down from its pivot
function limb(parent, len, r, m, r2) { const g = cyl(r, r2 ?? r * .85, len, m, 7, 0, -len / 2, 0); parent.add(g); return g; }

/* ---------- humans (detailed) ---------- */
const CM = {};
function cloth(hex) { if (!CM[hex]) CM[hex] = new THREE.MeshLambertMaterial({ color: hex, map: TX.cloth }); return CM[hex]; }
// look: {coat, coatD, legs, skin, hat:'tri'|'tur', hatC, jama, tails, facings, vest, belts, pouch, sash, shield, sword, gaiters, shin:'bare', shoe, jutti, mous, wig, stock, gun, bayonet}
function human(look) {
  const root = new THREE.Group();
  const body = pivot(root, 0, 0.92, 0);
  const shoeM = mat(look.shoe ?? 0x2a1d14);
  const legs = {};
  for (const s of [-1, 1]) {
    const hip = pivot(body, s * 0.1, 0, 0);
    hip.add(cyl(.086, .068, .45, cloth(look.legs), 10, 0, -.225, 0));
    const knee = pivot(hip, 0, -.45, 0);
    knee.add(cyl(.066, .05, .42, look.shin === 'bare' ? mat(look.skin) : cloth(look.legs), 10, 0, -.21, 0));
    if (look.gaiters) { knee.add(cyl(.074, .066, .32, cloth(0x1f1c1a), 10, 0, -.25, 0)); for (let b = 0; b < 3; b++) knee.add(sph(.012, mat(0x6b6458), 1, 1, 1, s * .05, -.14 - b * .08, .05, 5)); }
    const shoe = new THREE.Group(); shoe.position.set(0, -.43, .03); knee.add(shoe);
    shoe.add(box(.1, .07, .19, shoeM)); shoe.add(sph(.05, shoeM, 1, .7, 1.1, 0, 0, .085, 8));
    if (look.jutti) { const tip = new THREE.Mesh(new THREE.ConeGeometry(.022, .09, 6), shoeM); tip.rotation.x = -1.15; tip.position.set(0, .03, .15); shoe.add(tip); }
    legs[s] = { hip, knee };
  }
  const torso = pivot(body, 0, .02, 0);
  const chest = cyl(.2, .165, .5, cloth(look.coat), 14, 0, .28, 0); chest.scale.z = .74; torso.add(chest);
  torso.add(sph(.205, cloth(look.coat), 1, .42, .74, 0, .52, 0, 14));
  if (look.jama) {
    const sk = new THREE.Mesh(new THREE.CylinderGeometry(.17, .35, .64, 18, 1, false), cloth(look.coat)); sk.position.y = -.21; torso.add(sk);
    torso.add(cyl(.352, .352, .03, cloth(look.coatD), 18, 0, -.52, 0));
  } else if (look.tails) {
    const m = new THREE.MeshLambertMaterial({ color: look.coat, map: TX.cloth, side: THREE.DoubleSide });
    const sk = new THREE.Mesh(new THREE.CylinderGeometry(.18, .27, .44, 16, 1, true, Math.PI * .2, Math.PI * 1.6), m); sk.position.y = -.17; torso.add(sk);
    torso.add(box(.2, .36, .05, cloth(look.vest ?? 0xece6d6), 0, .06, .12));
  } else {
    torso.add(cyl(.175, .2, .14, cloth(look.coat), 14, 0, -.03, 0));
  }
  if (look.facings) for (const s of [-1, 1]) { const l = box(.06, .4, .02, cloth(look.facings), s * .07, .3, .142); l.rotation.z = s * .1; torso.add(l); for (let b = 0; b < 3; b++) torso.add(sph(.011, mat(C.gold), 1, 1, 1, s * .07, .42 - b * .1, .155, 5)); }
  torso.add(cyl(.172, .172, .07, cloth(look.belt ?? look.coatD), 14, 0, .04, 0));
  if (look.belts) for (const s of [-1, 1]) { const b = box(.045, .62, .012, cloth(0xefeadd), 0, .28, .145); b.rotation.z = s * .6; torso.add(b); const b2 = b.clone(); b2.position.z = -.145; torso.add(b2); }
  if (look.pouch) { torso.add(box(.17, .13, .07, mat(0x1d1712), .1, .02, -.15)); torso.add(box(.035, .26, .03, mat(0x1d1712), -.17, -.12, .02)); }
  if (look.sash) { torso.add(cyl(.178, .182, .1, cloth(look.sash), 14, 0, .06, 0)); torso.add(box(.07, .34, .02, cloth(look.sash), .06, -.13, .172)); torso.add(box(.075, .04, .022, cloth(C.gold), .06, -.3, .172)); }
  if (look.shield) { const sh = cyl(.21, .21, .03, mat(0x4a2c18), 18); sh.rotation.x = Math.PI / 2; sh.position.set(-.02, .3, -.18); torso.add(sh); torso.add(cyl(.215, .215, .02, mat(0x8a6a2a), 18, -.02, .3, -.17).rotateX(Math.PI / 2)); for (const [x, y] of [[-.07, .07], [.07, .07], [-.07, -.07], [.07, -.07]]) torso.add(sph(.022, mat(C.gold), 1, 1, .6, -.02 + x, .3 + y, -.2, 6)); }
  if (look.sword) { const sc = box(.035, .035, .72, mat(0x2a1a10), -.21, -.14, .06); sc.rotation.x = -1.05; torso.add(sc); torso.add(sph(.03, mat(C.gold), 1, 1, 1, -.21, .1, .2, 6)); }
  const neck = pivot(torso, 0, .56, 0);
  neck.add(cyl(.05, .056, .09, mat(look.skin), 8, 0, .03, 0));
  if (look.stock) neck.add(cyl(.06, .06, .05, mat(0x141414), 8, 0, .025, 0));
  neck.add(sph(.122, mat(look.skin), 1, 1.1, 1, 0, .155, .005, 16));
  neck.add(box(.026, .045, .035, mat(look.skin), 0, .145, .12));
  for (const s of [-1, 1]) { neck.add(sph(.013, mat(0x1a120c), 1, 1, 1, s * .042, .175, .107, 5)); neck.add(sph(.026, mat(look.skin), .6, 1, 1, s * .12, .155, 0, 6)); }
  if (look.mous) neck.add(box(.075, .018, .02, mat(0x1a110b), 0, .118, .116));
  if (look.beard) neck.add(sph(.085, mat(look.beard), 1, 1.05, .7, 0, .075, .075, 10));
  if (look.veil) { const vm = new THREE.MeshLambertMaterial({ color: look.veil, map: TX.cloth, side: THREE.DoubleSide }); const v = new THREE.Mesh(new THREE.SphereGeometry(.145, 16, 10, Math.PI / 2 + .75, Math.PI * 2 - 1.5, 0, Math.PI * .62), vm); v.position.set(0, .16, 0); neck.add(v); const dr = new THREE.Mesh(new THREE.CylinderGeometry(.15, .28, .75, 14, 1, true, Math.PI / 2 + .9, Math.PI * 2 - 1.8), vm); dr.position.set(0, -.2, -.02); neck.add(dr); }
  if (look.plume) { neck.add(new THREE.Mesh(new THREE.ConeGeometry(.025, .2, 6), mat(0xf6f0e0)).translateY(.42).translateZ(.08)); neck.add(sph(.03, mat(0xd8302a), 1, 1, .6, 0, .3, .135, 6)); }
  if (look.wig) { for (const s of [-1, 1]) neck.add(sph(.05, mat(0xe2ddd2), 1, .8, 1, s * .1, .13, -.03, 8)); neck.add(box(.04, .12, .03, mat(0x111111), 0, .07, -.125)); }
  if (look.hat === 'tri') {
    const lace = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .03, 3), mat(0xeee8dc)); lace.position.y = .245; neck.add(lace);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(.212, .212, .06, 3), mat(0x161412)); brim.position.y = .27; neck.add(brim);
    neck.add(cyl(.11, .125, .11, mat(0x161412), 10, 0, .31, 0));
    neck.add(sph(.022, mat(0x1a1a1a), 1, 1, 1, .13, .28, .05, 5));
  } else if (look.hat === 'tur') {
    const tc = cloth(look.hatC);
    neck.add(sph(.14, tc, 1, .62, 1.02, 0, .27, -.005, 14));
    neck.add(new THREE.Mesh(new THREE.TorusGeometry(.12, .042, 8, 18), tc).rotateX(Math.PI / 2).translateZ(-.25));
    neck.add(sph(.075, tc, 1, .9, 1, .02, .34, -.02, 10));
    if (look.hatBand) neck.add(new THREE.Mesh(new THREE.TorusGeometry(.128, .015, 6, 18), cloth(look.hatBand)).rotateX(Math.PI / 2).translateZ(-.22));
    if (look.tail) { const t = box(.06, .22, .02, tc, 0, .14, -.14); t.rotation.x = .25; neck.add(t); }
  }
  const arms = {};
  for (const s of [-1, 1]) {
    const sh = pivot(torso, s * .245, .5, 0);
    sh.add(cyl(.06, .05, .3, cloth(look.coat), 10, 0, -.15, 0));
    const el = pivot(sh, 0, -.3, 0);
    el.add(cyl(.05, .043, .27, cloth(look.coat), 10, 0, -.135, 0));
    if (look.facings || look.cuffs) el.add(cyl(.056, .058, .07, cloth(look.cuffs ?? look.facings), 10, 0, -.21, 0));
    el.add(sph(.05, mat(look.skin), 1, 1.1, .9, 0, -.3, 0, 8));
    arms[s] = { sh, el };
  }
  let gun = null, flash = null;
  if (look.gun === 'musket' || look.gun === 'matchlock') {
    gun = new THREE.Group();
    const ml = look.gun === 'matchlock';
    gun.add(cyl(.013, .015, ml ? 1.45 : 1.15, mat(C.iron), 6, 0, 0, ml ? .25 : .22).rotateX(Math.PI / 2));
    const stock = box(.05, .075, ml ? 1.1 : .55, mat(ml ? 0x6e4424 : C.wood), 0, -.03, ml ? .02 : -.22); gun.add(stock);
    gun.add(box(.055, .1, .2, mat(ml ? 0x6e4424 : C.wood), 0, -.06, ml ? -.52 : -.48));
    for (const z of ml ? [-.1, .25, .6] : [.1, .4]) gun.add(cyl(.02, .02, .025, mat(ml ? C.gold : 0x9c8a50), 6, 0, -.01, z).rotateX(Math.PI / 2));
    if (look.bayonet) gun.add(box(.012, .012, .34, mat(0xd0d0d0), 0, .02, .97));
    if (ml) gun.add(sph(.018, mat(0xff5a20), 1, 1, 1, 0, .03, -.25, 5));
    flash = new THREE.Group();
    flash.add(new THREE.Mesh(new THREE.SphereGeometry(.13, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe08a })));
    flash.add(new THREE.Mesh(new THREE.SphereGeometry(.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: .55 })));
    flash.position.set(0, 0, ml ? 1.0 : .86 + (look.bayonet ? .1 : 0)); flash.visible = false; gun.add(flash);
    torso.add(gun);
    look = { ...look, gun: 'musket' };
  } else if (look.gun === 'rammer') {
    gun = new THREE.Group(); gun.add(cyl(.02, .02, 1.7, mat(C.wood), 5)); gun.add(cyl(.05, .05, .12, mat(C.woodD), 6, 0, .85, 0)); torso.add(gun);
  } else if (look.gun === 'staff') {
    gun = new THREE.Group(); gun.add(cyl(.022, .025, 1.9, mat(0x6a4a2a), 5)); torso.add(gun); look = { ...look, gun: 'rammer' };
  } else if (look.gun === 'ankus') {
    gun = new THREE.Group(); gun.add(cyl(.015, .015, .7, mat(C.gold), 5)); torso.add(gun); look = { ...look, gun: 'rammer' };
  }
  const R = { root, body, torso, neck, legs, arms, gun, flash, look };
  R.pose = (anim, t) => poseHuman(R, anim, t);
  poseHuman(R, 'idle', 0);
  return R;
}

function resetHuman(R) {
  R.root.rotation.set(0, 0, 0); R.root.position.set(0, 0, 0);
  R.body.position.set(0, 0.92, 0); R.body.rotation.set(0, 0, 0); R.torso.rotation.set(0, 0, 0); R.neck.rotation.set(0, 0, 0);
  for (const s of [-1, 1]) { R.legs[s].hip.rotation.set(0, 0, 0); R.legs[s].knee.rotation.set(0, 0, 0); R.arms[s].sh.rotation.set(0, 0, s * 0.08); R.arms[s].el.rotation.set(0, 0, 0); }
  if (R.flash) R.flash.visible = false;
}
function shoulderArms(R) { // musket sloped on the left shoulder, like a column on the march
  if (!R.gun) return;
  if (R.look.gun === 'musket') { R.gun.position.set(-0.2, 0.55, -0.02); R.gun.rotation.set(-1.25, 0, 0.12); R.arms[-1].sh.rotation.set(-0.2, 0, -0.15); R.arms[-1].el.rotation.set(-1.9, 0, 0); }
  else if (R.look.gun === 'spear') { R.gun.position.set(0.24, 0.6, 0.12); R.gun.rotation.set(0.05, 0, 0); R.arms[1].sh.rotation.set(-0.45, 0, 0.1); R.arms[1].el.rotation.set(-0.9, 0, 0); }
  else if (R.look.gun === 'rammer') { R.gun.position.set(0.26, 0.45, 0.14); R.gun.rotation.set(0.08, 0, 0); R.arms[1].sh.rotation.set(-0.4, 0, 0.1); R.arms[1].el.rotation.set(-0.8, 0, 0); }
}
function poseHuman(R, anim, t) {
  resetHuman(R);
  const P = Math.PI * 2 * t;
  if (anim === 'idle') { shoulderArms(R); return; }
  if (anim === 'walk') {
    for (const s of [-1, 1]) {
      const ph = P + (s > 0 ? Math.PI : 0);
      R.legs[s].hip.rotation.x = Math.sin(ph) * 0.55;
      R.legs[s].knee.rotation.x = Math.max(0, -Math.cos(ph)) * 0.9;
    }
    R.body.position.y = 0.92 + Math.abs(Math.cos(P)) * 0.035 - 0.02;
    R.torso.rotation.x = 0.06;
    shoulderArms(R);
    const free = R.look.gun === 'musket' ? 1 : -1;
    R.arms[free].sh.rotation.x = -Math.sin(P) * 0.5; R.arms[free].el.rotation.x = -0.25;
    return;
  }
  if (anim === 'fire') {
    // 0 make ready, 1 present, 2 fire, 3 recoil, 4 recover, 5 order
    const k = Math.round(t * 6) % 6;
    const aim = [0.5, 1, 1, 0.95, 0.6, 0.2][k];
    R.legs[1].hip.rotation.x = -0.25 * aim; R.legs[-1].hip.rotation.x = 0.3 * aim; R.legs[-1].knee.rotation.x = 0.2 * aim;
    if (R.look.gun === 'musket') {
      const back = k === 3 ? -0.08 : 0;
      R.gun.position.set(0.12 * aim + (1 - aim) * -0.15, 0.48 + aim * 0.02, 0.18 * aim + back);
      R.gun.rotation.set((1 - aim) * -1.2 + (k === 3 ? -0.08 : 0), 0, 0);
      R.arms[1].sh.rotation.set(-1.35 * aim, 0, 0.25); R.arms[1].el.rotation.set(-0.9 * aim, 0, 0);
      R.arms[-1].sh.rotation.set(-1.45 * aim, 0, -0.35 * aim); R.arms[-1].el.rotation.set(-0.3, 0, 0);
      R.torso.rotation.x = -0.05 * aim; R.neck.rotation.x = 0.15 * aim; R.torso.rotation.y = -0.15 * aim;
      if (k === 2) R.flash.visible = true;
    } else if (R.look.gun === 'rammer') {
      R.gun.position.set(0.26, 0.45 + Math.sin(P) * .1, 0.2 + aim * 0.2); R.gun.rotation.set(0.25 * aim, 0, 0);
      R.arms[1].sh.rotation.set(-0.8 * aim - 0.3, 0, 0.1); R.arms[-1].sh.rotation.set(-0.6 * aim, 0, -0.1);
      R.torso.rotation.x = 0.2 * aim;
    } else shoulderArms(R);
    return;
  }
  if (anim === 'die') {
    // stagger, buckle, fall backwards; last frame is the corpse
    const k = t; // 0..1
    const fall = Math.min(1, k * 1.25);
    shoulderArms(R);
    R.legs[1].knee.rotation.x = 1.0 * Math.min(1, k * 2); R.legs[-1].knee.rotation.x = 0.6 * Math.min(1, k * 2);
    R.legs[1].hip.rotation.x = -0.5 * Math.min(1, k * 2);
    R.root.rotation.x = -fall * (Math.PI / 2 - 0.05);
    R.root.position.y = 0.12 * fall; R.root.position.z = -0.25 * fall;
    R.arms[1].sh.rotation.set(-2.4 * fall, 0, 0.5); R.arms[-1].sh.rotation.set(-1.8 * fall, 0, -0.6);
    if (R.gun) { R.gun.position.set(0.5, 0.2, 0.3); R.gun.rotation.set(-0.3, 0.8, 0); }
  }
}

/* ---------- horse and rider (detailed) ---------- */
function horseman(look) {
  const root = new THREE.Group();
  const horse = pivot(root, 0, 0, 0);
  const hide = cloth(look.horse), dk = mat(0x1a1410);
  const barrel = pivot(horse, 0, 1.22, 0);
  const cap = new THREE.Mesh(new THREE.CapsuleGeometry(.3, .72, 6, 14), hide); cap.rotation.x = Math.PI / 2; cap.scale.set(.95, 1, 1.12); barrel.add(cap);
  barrel.add(sph(.33, hide, .9, 1.05, 1, 0, .05, .42, 14));
  barrel.add(sph(.35, hide, 1, 1.05, 1, 0, .07, -.46, 14));
  const neckP = pivot(barrel, 0, .2, .52);
  const nk = cyl(.13, .21, .78, hide, 12, 0, .3, .14); nk.rotation.x = .6; neckP.add(nk);
  for (let i = 0; i < 6; i++) { const t = box(.05, .1, .12, dk, 0, .12 + i * .1, -.03 + i * .055); t.rotation.x = .6; neckP.add(t); }
  const head = pivot(neckP, 0, .66, .34);
  const hm = new THREE.Mesh(new THREE.CylinderGeometry(.075, .125, .52, 10), hide); hm.rotation.x = 2.27; hm.position.set(0, -.15, .17); head.add(hm);
  head.add(sph(.1, hide, 1, 1, 1.1, 0, .0, .02, 10));
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.ConeGeometry(.03, .12, 6), hide); e.position.set(s * .06, .1, -.02); head.add(e); head.add(sph(.018, dk, 1, 1, 1, s * .085, -.02, .08, 5)); }
  head.add(sph(.04, dk, 1, .7, 1, 0, -.33, .36, 6));
  const tail = pivot(barrel, 0, .17, -.78);
  tail.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -.1, -.18), new THREE.Vector3(0, -.42, -.24), new THREE.Vector3(0, -.75, -.18)]), 10, .055, 7), dk));
  const legs = [];
  for (const [x, z, front] of [[-.17, .46, 1], [.17, .46, 1], [-.17, -.5, 0], [.17, -.5, 0]]) {
    const up = pivot(barrel, x, -.16, z);
    up.add(cyl(front ? .09 : .11, .065, .48, hide, 10, 0, -.24, front ? 0 : -.03));
    const lo = pivot(up, 0, -.48, 0);
    lo.add(cyl(.045, .04, .46, hide, 8, 0, -.23, 0));
    lo.add(sph(.05, hide, 1, 1, 1, 0, -.42, .01, 6));
    lo.add(cyl(.055, .066, .08, dk, 8, 0, -.5, .01));
    legs.push({ up, lo, front, x });
  }
  // saddle cloth with gold edge and tassels, saddle, breast strap
  const clothM = cloth(look.cloth);
  barrel.add(box(.74, .44, .66, clothM, 0, .1, -.03));
  barrel.add(box(.76, .05, .68, mat(C.gold), 0, -.13, -.03));
  for (const [x, z] of [[-.38, .3], [.38, .3], [-.38, -.36], [.38, -.36]]) { const t = new THREE.Mesh(new THREE.ConeGeometry(.04, .14, 6), mat(0xb3202a)); t.rotation.x = Math.PI; t.position.set(x, -.2, z); barrel.add(t); }
  barrel.add(box(.34, .1, .46, mat(0x5a3a1c), 0, .35, -.03));
  barrel.add(new THREE.Mesh(new THREE.TorusGeometry(.36, .025, 6, 18, Math.PI), mat(0x5a3a1c)).rotateY(Math.PI / 2).translateY(.02).translateX(-.5));
  for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.ConeGeometry(.035, .12, 6), mat(0xb3202a)); t.rotation.x = Math.PI; t.position.set(-.18 + i * .18, -.12, .74); barrel.add(t); }
  // rider
  const rider = pivot(barrel, 0, .38, -.03);
  const rc = cloth(look.coat);
  rider.add(cyl(.15, .18, .5, rc, 12, 0, .27, 0)); rider.add(sph(.18, rc, 1, .4, .8, 0, .5, 0, 12));
  const sk = new THREE.Mesh(new THREE.CylinderGeometry(.18, .3, .3, 16), rc); sk.position.y = .02; rider.add(sk);
  if (look.sash) rider.add(cyl(.165, .17, .08, cloth(look.sash), 12, 0, .1, 0));
  for (const s of [-1, 1]) { const th = cyl(.07, .065, .42, cloth(look.legs), 8, s * .21, -.07, .12); th.rotation.x = 1.2; th.rotation.z = s * .35; rider.add(th); rider.add(cyl(.06, .05, .42, cloth(look.legs), 8, s * .3, -.32, .18)); rider.add(box(.09, .06, .18, mat(0x7a2a1a), s * .3, -.54, .22)); }
  const sh = cyl(.2, .2, .03, mat(0x4a2c18), 16); sh.rotation.x = Math.PI / 2; sh.position.set(0, .3, -.17); rider.add(sh);
  for (const [x, y] of [[-.06, .06], [.06, .06], [-.06, -.06], [.06, -.06]]) rider.add(sph(.02, mat(C.gold), 1, 1, .6, x, .3 + y, -.19, 6));
  const rn = pivot(rider, 0, .55, 0);
  rn.add(sph(.115, mat(look.skin), 1, 1.1, 1, 0, .12, .01, 14)); rn.add(box(.024, .04, .03, mat(look.skin), 0, .11, .12)); rn.add(box(.07, .016, .02, mat(0x1a110b), 0, .085, .115));
  const hc = cloth(look.hatC);
  rn.add(sph(.14, hc, 1, .62, 1, 0, .25, 0, 14)); rn.add(new THREE.Mesh(new THREE.TorusGeometry(.12, .04, 8, 18), hc).rotateX(Math.PI / 2).translateZ(-.23)); rn.add(sph(.07, hc, 1, .9, 1, 0, .31, -.02, 10));
  rn.add(new THREE.Mesh(new THREE.ConeGeometry(.02, .16, 5), mat(0xf4efe2)).translateY(.4).translateZ(.06));
  const rArm = pivot(rider, .21, .48, 0); rArm.add(cyl(.055, .045, .55, rc, 8, 0, -.27, 0)); rArm.add(sph(.048, mat(look.skin), 1, 1, 1, 0, -.56, 0, 6));
  const lArm = pivot(rider, -.21, .48, 0); lArm.add(cyl(.055, .045, .52, rc, 8, 0, -.26, 0)); lArm.add(sph(.048, mat(look.skin), 1, 1, 1, 0, -.53, 0, 6));
  const lance = new THREE.Group(); lance.add(cyl(.018, .018, 3.0, mat(C.wood), 6)); const tip = new THREE.Mesh(new THREE.ConeGeometry(.035, .24, 6), mat(0xd8d8d8)); tip.position.y = 1.62; lance.add(tip);
  lance.add(box(.01, .13, .28, clothM, 0, 1.4, -.14)); lance.add(sph(.03, mat(0xb3202a), 1, 1.4, 1, 0, 1.47, 0, 6));
  rider.add(lance);
  const R = { root, horse, barrel, neckP, head, tail, legs, rider, rArm, lArm, lance };
  R.pose = (anim, t) => poseHorse(R, anim, t);
  poseHorse(R, 'idle', 0);
  return R;
}

function poseHorse(R, anim, t) {
  const P = Math.PI * 2 * t;
  R.root.rotation.set(0, 0, 0); R.root.position.set(0, 0, 0); R.barrel.position.set(0, 1.18, 0); R.barrel.rotation.set(0, 0, 0);
  R.neckP.rotation.set(0, 0, 0); R.tail.rotation.set(0.4, 0, 0); R.rider.rotation.set(0, 0, 0); R.rider.position.set(0, 0.36, -0.02);
  for (const L of R.legs) { L.up.rotation.set(0, 0, 0); L.lo.rotation.set(0, 0, 0); }
  // lance couched forward for the charge, upright at rest
  R.lance.position.set(0.24, 0.4, 0.1); R.lance.rotation.set(anim === 'idle' ? 0.12 : 1.18, 0, 0);
  R.rArm.rotation.set(anim === 'idle' ? -0.4 : -0.9, 0, 0.15); R.lArm.rotation.set(-0.9, 0, -0.1);
  if (anim === 'gallop') {
    // transverse gallop: hind pair then fore pair, with suspension
    const ph = [0.0, 0.12, 0.5, 0.62];
    R.legs.forEach((L, i) => { const a = P + ph[[2, 3, 0, 1][i]] * Math.PI * 2; L.up.rotation.x = Math.sin(a) * 0.75; L.lo.rotation.x = (L.front ? -1 : 1) * Math.max(0, Math.cos(a)) * 1.0; });
    R.barrel.rotation.x = Math.sin(P) * 0.09; R.barrel.position.y = 1.18 + Math.cos(P) * 0.07 + 0.03;
    R.neckP.rotation.x = -Math.sin(P) * 0.15 + 0.12; R.tail.rotation.x = 0.9;
    R.rider.rotation.x = 0.18 - Math.sin(P) * 0.06;
  }
  if (anim === 'die') {
    const k = Math.min(1, t * 1.2);
    R.root.rotation.z = k * 1.45; R.root.position.x = k * 0.15; R.root.position.y = -k * 0.25;
    R.legs.forEach((L, i) => { L.up.rotation.x = (i % 2 ? .6 : -.5) * k; L.lo.rotation.x = (L.front ? -1 : 1) * 0.8 * k; });
    R.rider.position.set(-0.35 * k, 0.36 - 0.25 * k, -0.1 * k); R.rider.rotation.z = -0.9 * k; R.lance.rotation.set(1.4, 0.4 * k, 0.6 * k);
    R.neckP.rotation.x = 0.5 * k;
  }
}

/* ---------- field gun with crew ---------- */
function fieldGun(look) {
  const root = new THREE.Group();
  const s = look.big ? 1.25 : 1;
  const gunG = pivot(root, 0, 0, 0);
  const cw = mat(look.carriage), cwD = mat(C.woodD);
  for (const x of [-0.2, 0.2]) { const ch = box(0.08, 0.32, 1.2, cw, x * s, 0.55 * s, 0.05 * s); ch.scale.setScalar(s); gunG.add(ch); }
  const trail = box(0.22 * s, 0.12 * s, 1.3 * s, cw, 0, 0.3 * s, -0.75 * s); trail.rotation.x = -0.35; gunG.add(trail);
  for (const x of [-0.36, 0.36]) {
    const w = new THREE.Group(); w.position.set(x * s, 0.5 * s, 0.25 * s);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46 * s, 0.05 * s, 6, 18), cwD); rim.rotation.y = Math.PI / 2; w.add(rim);
    for (let i = 0; i < 6; i++) { const sp = box(0.04, 0.9 * s, 0.04, cw); sp.rotation.x = i * Math.PI / 6; w.add(sp); }
    w.add(cyl(0.09 * s, 0.09 * s, 0.16 * s, cwD, 8)); w.children[w.children.length - 1].rotation.z = Math.PI / 2;
    gunG.add(w);
  }
  const barrel = pivot(gunG, 0, 0.78 * s, 0.1 * s);
  const b = cyl(0.11 * s, 0.16 * s, 1.75 * s, mat(look.metal), 12, 0, 0, 0); b.rotation.x = Math.PI / 2 - 0.06; barrel.add(b);
  barrel.add(sph(0.16 * s, mat(look.metal), 1, 1, 1, 0, 0, -0.86 * s, 8));
  const flash = new THREE.Group();
  flash.add(new THREE.Mesh(new THREE.SphereGeometry(0.25 * s, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff0b0 })));
  flash.add(new THREE.Mesh(new THREE.SphereGeometry(0.45 * s, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: .55 })));
  flash.position.set(0, 0.05, 1.02 * s); flash.visible = false; barrel.add(flash);
  const crew = [];
  const c1 = human({ ...look.crew, gun: 'rammer' }); c1.root.position.set(0.75 * s, 0, 0.75 * s); c1.root.rotation.y = -0.4; root.add(c1.root); crew.push(c1);
  const c2 = human({ ...look.crew, gun: 'none' }); c2.root.position.set(-0.7 * s, 0, -0.9 * s); c2.root.rotation.y = 0.5; root.add(c2.root); crew.push(c2);
  const R = { root, gunG, flash, crew };
  R.pose = (anim, t) => {
    const k = Math.round(t * 6) % 6;
    gunG.position.z = 0; flash.visible = false;
    crew[0].pose('idle', 0); crew[1].pose('idle', 0);
    if (anim === 'fire') {
      const recoil = [0, 0, -0.35, -0.28, -0.15, -0.05][k] * s;
      gunG.position.z = recoil; flash.visible = k === 1;
      crew[0].pose('fire', t); crew[1].torso.rotation.x = k === 1 ? -0.2 : 0.05; crew[1].arms[1].sh.rotation.x = -1.2;
    }
  };
  R.pose('idle', 0);
  return R;
}

/* ---------- elephant (detailed) ---------- */
function elephant() {
  const root = new THREE.Group();
  const body = pivot(root, 0, 1.78, 0);
  const g = new THREE.MeshLambertMaterial({ color: 0xa49d96, map: TX.skin });
  body.add(sph(.9, g, 1.05, .96, 1.55, 0, 0, 0, 20));
  body.add(sph(.75, g, 1, 1, 1, 0, .12, -.75, 16));
  const legs = [];
  for (const [x, z] of [[-.46, .8], [.46, .8], [-.46, -.82], [.46, -.82]]) { const p = pivot(body, x, -.42, z); p.add(cyl(.28, .22, 1.38, g, 14, 0, -.69, 0)); for (let k = -1; k <= 1; k++) p.add(sph(.045, mat(0xe8e0cc), 1, .7, 1, Math.sin(k * .6) * .2, -1.33, .19, 6)); legs.push(p); }
  const head = pivot(body, 0, .38, 1.25);
  head.add(sph(.62, g, .95, 1.02, .9, 0, 0, 0, 18));
  for (const s of [-1, 1]) head.add(sph(.28, g, 1, 1, 1, s * .22, .38, .05, 12));
  // painted forehead
  for (let i = 0; i < 5; i++) head.add(sph(.05, mat(i % 2 ? 0xf2ead2 : 0xe07a22), 1, 1, .4, (i - 2) * .11, .18 + Math.abs(i - 2) * -.05, .56, 6));
  head.add(sph(.09, mat(0xc0302a), 1, 1, .4, 0, .02, .6, 8));
  const ears = [];
  for (const s of [-1, 1]) { const ep = pivot(head, s * .5, .08, -.12); const e = sph(.58, new THREE.MeshLambertMaterial({ color: 0x847d78, map: TX.skin }), .14, 1, .78, s * .05, -.1, -.1, 14); ep.add(e); ears.push(ep); }
  for (const s of [-1, 1]) { const t = new THREE.Mesh(new THREE.ConeGeometry(.06, .6, 8), mat(C.tusk)); t.position.set(s * .22, -.5, .46); t.rotation.x = 1.95; head.add(t); }
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -.15, .45), new THREE.Vector3(0, -.8, .64), new THREE.Vector3(0, -1.35, .52), new THREE.Vector3(0, -1.62, .38)]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, .13, 10, false), g); head.add(trunk);
  const tail = cyl(.03, .03, .9, g, 6, 0, -.3, -1.42); tail.rotation.x = .25; body.add(tail);
  // caparison, howdah, mahout
  const span = 3.2;
  const capM = tmat(TX.scarlet, 3, 1, { side: THREE.DoubleSide });
  const cl = new THREE.Mesh(new THREE.CylinderGeometry(.99, .99, 1.55, 24, 1, true, Math.PI - span / 2, span), capM); cl.rotation.x = Math.PI / 2; cl.position.set(0, .06, -.1); body.add(cl);
  for (const s of [-1, 1]) { body.add(box(.05, .12, 1.56, mat(C.gold), s * .99, -.02, -.1)); for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(new THREE.ConeGeometry(.04, .14, 6), mat(C.gold)); t.rotation.x = Math.PI; t.position.set(s * 1.0, -.15, -.8 + i * .28); body.add(t); } }
  body.add(tbox(.82, .38, .88, TX.wood, .8, 0, 1.06, -.15));
  body.add(box(.86, .06, .92, mat(C.gold), 0, 1.26, -.15));
  for (const [x, z] of [[-.37, -.56], [.37, -.56], [-.37, .26], [.37, .26]]) body.add(cyl(.025, .025, .46, mat(C.gold), 5, x, 1.5, z));
  body.add(sph(.5, mat(0xd8aa30), .9, .42, 1, 0, 1.74, -.15, 14));
  body.add(cyl(.015, .015, .32, mat(C.gold), 4, 0, 2.02, -.15));
  for (const s of [-1, 1]) body.add(box(.02, .32, .86, cloth(0xb3202a), s * .44, 1.42, -.15));
  const mahout = human({ coat: 0xefe8da, coatD: 0xd8d0bc, legs: 0xefe8da, skin: C.skinI, hat: 'tur', hatC: 0xefe8da, jama: true, mous: 1, gun: 'ankus', shin: 'bare' });
  mahout.root.position.set(0, .55, 1.05); mahout.root.scale.setScalar(.85); mahout.legs[1].hip.rotation.x = -1.4; mahout.legs[-1].hip.rotation.x = -1.4; body.add(mahout.root);
  const R = { root, body, legs, head, trunk, ears };
  R.pose = (anim, t) => {
    const P = Math.PI * 2 * t;
    body.position.y = 1.78; body.rotation.set(0, 0, 0); head.rotation.set(0, 0, 0);
    legs.forEach(l => l.rotation.set(0, 0, 0));
    if (anim === 'walk') {
      [0, .5, .25, .75].forEach((o, i) => { legs[i].rotation.x = Math.sin(P + o * Math.PI * 2) * .3; });
      body.rotation.z = Math.sin(P) * .025; body.position.y = 1.78 + Math.abs(Math.sin(P)) * .03;
      head.rotation.x = Math.sin(P * 2) * .03;
    }
    ears.forEach((e, i) => { e.rotation.y = (i ? -1 : 1) * (.15 + Math.sin(P * 2 + i) * .18); });
    head.rotation.y = Math.sin(P) * .08;
  };
  return R;
}

/* ---------- scenery: textured, with sky occlusion (AoE-style) ---------- */
let seed = 1;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
function ctex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
function speckle(g, w, h, n, amp, sz) { for (let i = 0; i < n; i++) { const v = (rnd() - .5) * amp; g.fillStyle = v > 0 ? `rgba(255,248,230,${v})` : `rgba(35,22,10,${-v})`; const s = sz * (.4 + rnd()); g.fillRect(rnd() * w, rnd() * h, s, s); } }
const TX = {};
function makeTextures() {
  seed = 4242;
  TX.brick = ctex(256, 256, (g, w, h) => { g.fillStyle = '#cbb596'; g.fillRect(0, 0, w, h); const bh = 16, bw = 42; for (let r = 0; r < h / bh; r++) { const off = (r % 2) * bw / 2; for (let c = -1; c < w / bw + 1; c++) { const x = c * bw + off, y = r * bh, k = rnd(); g.fillStyle = `rgb(${160 + k * 34 | 0},${82 + k * 24 | 0},${56 + k * 16 | 0})`; g.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3); g.fillStyle = 'rgba(255,225,190,.14)'; g.fillRect(x + 1.5, y + 1.5, bw - 3, 3); g.fillStyle = 'rgba(40,18,8,.18)'; g.fillRect(x + 1.5, y + bh - 4.5, bw - 3, 3); } } speckle(g, w, h, 2500, .22, 3); const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(50,30,15,.18)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  TX.plaster = ctex(256, 256, (g, w, h) => { g.fillStyle = '#e3cda8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '120,90,50' : '255,245,220'},${.06 + rnd() * .08})`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 10 + rnd() * 40, 6 + rnd() * 24, rnd() * 3, 0, 7); g.fill(); } speckle(g, w, h, 3000, .18, 2.5); for (let i = 0; i < 26; i++) { const x = rnd() * w; g.fillStyle = 'rgba(90,70,40,.08)'; g.fillRect(x, h * .5 + rnd() * h * .3, 2 + rnd() * 3, h); } });
  TX.stone = ctex(256, 256, (g, w, h) => { g.fillStyle = '#9d8a6c'; g.fillRect(0, 0, w, h); const bh = 32, bw = 64; for (let r = 0; r < h / bh; r++) { const off = (r % 2) * bw / 2; for (let c = -1; c < w / bw + 1; c++) { const k = rnd(); g.fillStyle = `rgb(${196 + k * 26 | 0},${176 + k * 22 | 0},${138 + k * 18 | 0})`; g.fillRect(c * bw + off + 2, r * bh + 2, bw - 4, bh - 4); } } speckle(g, w, h, 2600, .2, 3); });
  TX.roof = ctex(256, 256, (g, w, h) => { g.fillStyle = '#c9a986'; g.fillRect(0, 0, w, h); speckle(g, w, h, 5000, .22, 4); });
  TX.thatch = ctex(256, 256, (g, w, h) => { g.fillStyle = '#b08c48'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4200; i++) { const x = rnd() * w, y = rnd() * h, l = 8 + rnd() * 18; g.strokeStyle = rnd() < .5 ? `rgba(226,196,120,${.35 + rnd() * .4})` : `rgba(110,80,30,${.3 + rnd() * .4})`; g.lineWidth = 1 + rnd(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - .5) * 3, y + l); g.stroke(); } for (let y = 30; y < h; y += 42) { g.fillStyle = 'rgba(70,45,15,.28)'; g.fillRect(0, y, w, 5); } });
  TX.mud = ctex(256, 256, (g, w, h) => { g.fillStyle = '#a47547'; g.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '80,50,25' : '220,180,130'},.1)`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 14 + rnd() * 30, 8 + rnd() * 16, 0, 0, 7); g.fill(); } speckle(g, w, h, 3200, .24, 3); g.fillStyle = 'rgba(235,220,190,.35)'; g.fillRect(0, h - 26, w, 26); });
  TX.stripe = ctex(256, 256, (g, w, h) => { for (let x = 0; x < w; x += 32) { g.fillStyle = (x / 32) % 2 ? '#ad2f22' : '#eee4cc'; g.fillRect(x, 0, 32, h); } for (let i = 0; i < 14; i++) { const y = rnd() * h; const gr = g.createLinearGradient(0, y - 10, 0, y + 10); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(.5, 'rgba(60,30,10,.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, y - 10, w, 20); } speckle(g, w, h, 1500, .12, 2); });
  TX.scarlet = ctex(256, 256, (g, w, h) => { g.fillStyle = '#9e1a1f'; g.fillRect(0, 0, w, h); for (let x = 16; x < w; x += 32) for (let y = 20; y < h - 50; y += 36) { g.fillStyle = 'rgba(214,166,42,.55)'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); } g.fillStyle = '#d0a12c'; g.fillRect(0, h - 40, w, 14); g.fillRect(0, 10, w, 6); speckle(g, w, h, 1200, .14, 2); });
  TX.bark = ctex(128, 256, (g, w, h) => { g.fillStyle = '#5a3e26'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.strokeStyle = rnd() < .5 ? 'rgba(30,18,8,.5)' : 'rgba(140,105,70,.4)'; g.lineWidth = 1 + rnd() * 2; const x = rnd() * w; g.beginPath(); g.moveTo(x, rnd() * h); g.lineTo(x + (rnd() - .5) * 4, rnd() * h); g.stroke(); } });
  TX.cloth = ctex(256, 256, (g, w, h) => { g.fillStyle = '#fafafa'; g.fillRect(0, 0, w, h); for (let i = 0; i < 22; i++) { const x = rnd() * w, gw = 6 + rnd() * 16; const gr = g.createLinearGradient(x - gw, 0, x + gw, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(.5, `rgba(40,30,20,${.05 + rnd() * .07})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - gw, 0, gw * 2, h); } speckle(g, w, h, 2600, .1, 2); });
  TX.skin = ctex(256, 256, (g, w, h) => { g.fillStyle = '#e4e0dc'; g.fillRect(0, 0, w, h); for (let i = 0; i < 420; i++) { g.strokeStyle = `rgba(40,34,30,${.12 + rnd() * .16})`; g.lineWidth = 1 + rnd(); const x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 8, y + (rnd() - .5) * 6, x + 14 + rnd() * 10, y + (rnd() - .5) * 4); g.stroke(); } speckle(g, w, h, 2200, .16, 3); });
  TX.palmbark = ctex(128, 256, (g, w, h) => { g.fillStyle = '#937650'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 9) { g.fillStyle = `rgba(30,20,10,${.3 + rnd() * .2})`; g.fillRect(0, y, w, 3); g.fillStyle = 'rgba(190,160,110,.25)'; g.fillRect(0, y + 3, w, 2); } speckle(g, w, h, 600, .2, 2); });
  TX.wood = ctex(256, 128, (g, w, h) => { g.fillStyle = '#7a5532'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) { g.fillStyle = `rgba(0,0,0,${.1 + rnd() * .1})`; g.fillRect(0, y, w, 2); } speckle(g, w, h, 900, .16, 2); });
}
function tmat(tex, rx, ry, o = {}) { const t = tex.clone(); t.needsUpdate = true; t.repeat.set(Math.max(.25, rx), Math.max(.25, ry)); return new THREE.MeshLambertMaterial({ map: t, ...o }); }
// box whose texture repeats once per `unit` metres on every face
function tbox(w, h, d, tex, unit, x = 0, y = 0, z = 0) { const u = unit; const ms = [tmat(tex, d / u, h / u), tmat(tex, d / u, h / u), tmat(tex, w / u, d / u), tmat(tex, w / u, d / u), tmat(tex, w / u, h / u), tmat(tex, w / u, h / u)]; const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ms); m.position.set(x, y, z); return m; }
const dark = () => mat(0x3a2618);
function arch(parent, x, y, z, w, h, axis) { // a dark arched opening with a plaster frame, on a face pointing +z (axis 'z') or +x
  const g = new THREE.Group(); g.position.set(x, y, z); if (axis === 'x') g.rotation.y = Math.PI / 2; parent.add(g);
  g.add(tbox(w + .34, h + w / 2 + .2, .1, TX.plaster, 2, 0, (h + w / 2) / 2, 0));
  g.add(box(w, h, .08, dark(), 0, h / 2, .07));
  const top = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, .08, 16, 1, false, -Math.PI / 2, Math.PI), dark()); top.rotation.x = Math.PI / 2; top.position.set(0, h, .07); g.add(top);
  return g;
}

/* blobby, painterly tree crowns: merged icosahedra with jittered vertices and per-vertex colour */
function blob(r, palette, jit = .22, det = 2) {
  let geo = new THREE.IcosahedronGeometry(r, det); geo.deleteAttribute('normal'); geo.deleteAttribute('uv'); geo = mergeVertices(geo);
  const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + (Math.sin(v.x * 5.1 + seed) * Math.cos(v.z * 4.3) * .5 + (rnd() - .5)) * jit; v.multiplyScalar(n); p.setXYZ(i, v.x, v.y, v.z); c.setHex(palette[(rnd() * palette.length) | 0]); const k = .85 + rnd() * .3; col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
}
/* leaf-card trees: hundreds of small alpha-tested cards of painted leaves round a dark core */
const LT = {};
function leafTex(kind) {
  if (LT[kind]) return LT[kind];
  const pal = { mango: ['#24401a', '#2f5222', '#3b6328', '#4a7631', '#5b8a3a'], banyan: ['#22391a', '#2c4a20', '#365a26', '#43692d'], palash: ['#56602a', '#6a7232', '#7c843a'], bush: ['#2f5420', '#3d6a29', '#4f7d33', '#5f8f3a'], bamboo: ['#5d7a2a', '#6f8c32', '#86a03c', '#4c6822'] }[kind];
  const t = ctex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const n = kind === 'bamboo' ? 26 : kind === 'bush' ? 46 : 40;
    for (let i = 0; i < n; i++) {
      const x = 14 + rnd() * 100, y = 14 + rnd() * 100, a = rnd() * 6.283;
      const L = kind === 'mango' ? 22 + rnd() * 10 : kind === 'bamboo' ? 26 + rnd() * 10 : kind === 'banyan' ? 15 + rnd() * 6 : 13 + rnd() * 7;
      const Wd = kind === 'mango' ? 6 + rnd() * 2 : kind === 'bamboo' ? 3.5 : kind === 'banyan' ? 8 + rnd() * 3 : 7 + rnd() * 3;
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = pal[(rnd() * pal.length) | 0];
      g.beginPath(); g.moveTo(-L / 2, 0); g.quadraticCurveTo(0, -Wd, L / 2, 0); g.quadraticCurveTo(0, Wd, -L / 2, 0); g.fill();
      g.strokeStyle = 'rgba(200,220,140,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(L / 2, 0); g.stroke();
      g.restore();
    }
    if (kind === 'palash') for (let i = 0; i < 9; i++) { const x = 18 + rnd() * 92, y = 18 + rnd() * 92; for (let k = 0; k < 7; k++) { g.fillStyle = ['#e2581a', '#f07a24', '#f6a03a', '#c8401a'][k % 4]; g.beginPath(); g.ellipse(x + (rnd() - .5) * 14, y + (rnd() - .5) * 14, 5, 2.5, rnd() * 3, 0, 7); g.fill(); } }
  });
  LT[kind] = t; return t;
}
function crown(root, c, r, n, kind, core, size) {
  const k = blob(1, core, .15, 2); k.scale.set(r[0] * .8, r[1] * .78, r[2] * .8); k.position.set(...c); root.add(k);
  const geo = new THREE.PlaneGeometry(size, size), m = new THREE.MeshLambertMaterial({ map: leafTex(kind), alphaTest: .45, side: THREE.DoubleSide });
  for (let i = 0; i < n; i++) {
    let u = rnd() * 2 - 1; if (u < -.55) u = -.55 + rnd() * .3; const a = rnd() * 6.283, s = Math.sqrt(1 - u * u), d = [s * Math.cos(a), u, s * Math.sin(a)], f = .82 + rnd() * .28;
    const p = new THREE.Mesh(geo, m); p.position.set(c[0] + d[0] * r[0] * f, c[1] + d[1] * r[1] * f, c[2] + d[2] * r[2] * f);
    p.lookAt(c[0] + d[0] * r[0] * 3, c[1] + d[1] * r[1] * 3, c[2] + d[2] * r[2] * 3); p.rotateZ(rnd() * 6.283); p.rotateX((rnd() - .5) * .9); p.rotateY((rnd() - .5) * .9);
    root.add(p);
  }
}
function trunk(root, h, r, lean = 0) { const t = new THREE.Mesh(new THREE.CylinderGeometry(r * .7, r, h, 10), tmat(TX.bark, 1, h / 1.2)); t.position.y = h / 2; t.rotation.z = lean; root.add(t); return t; }
function branch(root, from, to, r, mm) { const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), l = a.distanceTo(b); const m = new THREE.Mesh(new THREE.CylinderGeometry(r * .6, r, l, 7), mm || tmat(TX.bark, 1, l)); m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); root.add(m); }
function frondTex() { if (LT.frond) return LT.frond; LT.frond = ctex(64, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#6b6a2a'; g.lineWidth = 3; g.beginPath(); g.moveTo(32, 0); g.lineTo(32, h); g.stroke(); for (let y = 6; y < h - 4; y += 5) { const L = 28 * Math.sin(Math.PI * (1 - y / h) * .95 + .1); for (const s of [-1, 1]) { g.strokeStyle = ['#4f6e24', '#5f7e2c', '#6f8e34', '#3f5a1c'][(rnd() * 4) | 0]; g.lineWidth = 2.2; g.beginPath(); g.moveTo(32, y); g.lineTo(32 + s * L, y + 8 + rnd() * 4); g.stroke(); } } }); return LT.frond; }
function tree(kind, sd) {
  seed = sd; const root = new THREE.Group();
  if (kind === 'mango') {
    trunk(root, 2.3, .27, (rnd() - .5) * .08);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + rnd() * .6; branch(root, [0, 2.0, 0], [Math.cos(a) * 1.0, 3.1 + rnd() * .4, Math.sin(a) * 1.0], .1); }
    const subs = [[0, 3.7, 0, 1.9, 1.35, 1.9]];
    for (let i = 0; i < 4; i++) { const a = rnd() * 6.283; subs.push([Math.cos(a) * 1.1, 3.4 + rnd() * .8, Math.sin(a) * 1.1, 1.05 + rnd() * .3, .9, 1.05 + rnd() * .3]); }
    subs.forEach((q, i) => crown(root, q.slice(0, 3), q.slice(3), i ? 110 : 260, 'mango', [0x1e3415, 0x24401a], .78));
  } else if (kind === 'banyan') {
    trunk(root, 2.8, .52); for (let i = 0; i < 3; i++) { const a = i * 2.1; branch(root, [0, 2.4, 0], [Math.cos(a) * 2.2, 3.3, Math.sin(a) * 2.2], .16); }
    for (let i = 0; i < 11; i++) { const a = rnd() * 6.283, r = 1.0 + rnd() * 2.1; const t = new THREE.Mesh(new THREE.CylinderGeometry(.035, .06, 3.2, 5), tmat(TX.bark, 1, 2)); t.position.set(Math.cos(a) * r, 1.6, Math.sin(a) * r); root.add(t); }
    crown(root, [0, 3.8, 0], [3.3, 1.2, 3.1], 520, 'banyan', [0x1c3014, 0x22391a], .8);
    for (let i = 0; i < 3; i++) { const a = rnd() * 6.283; crown(root, [Math.cos(a) * 1.6, 4.4, Math.sin(a) * 1.6], [1.3, .8, 1.3], 90, 'banyan', [0x22391a], .75); }
  } else if (kind === 'palash') {
    trunk(root, 1.8, .15, .1); for (let i = 0; i < 4; i++) { const a = i * 1.57 + rnd(); branch(root, [.08, 1.6, 0], [Math.cos(a) * .8, 2.5 + rnd() * .3, Math.sin(a) * .8], .06); }
    crown(root, [.1, 2.8, 0], [1.25, .9, 1.25], 170, 'palash', [0x3e4a1e], .6);
  } else if (kind === 'bush') {
    crown(root, [0, .45, 0], [.7, .5, .7], 70, 'bush', [0x22401a], .42);
  } else if (kind === 'rock') {
    for (let i = 0; i < 3; i++) { const m = blob(.35 + rnd() * .3, [0x8a8070, 0x9a8f7c, 0x75695a, 0xa59a86], .35, 1); m.position.set((rnd() - .5) * .7, .12, (rnd() - .5) * .6); m.scale.set(1, .6, 1); root.add(m); }
  } else if (kind === 'hay') {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(.7, .75, .9, 14), tmat(TX.thatch, 2, 1)); c.position.y = .45; root.add(c);
    const t = new THREE.Mesh(new THREE.ConeGeometry(.85, 1.0, 14), tmat(TX.thatch, 2, 1)); t.position.y = 1.4; root.add(t);
    root.add(cyl(.03, .03, .5, mat(C.wood), 4, 0, 2.0, 0));
  } else if (kind === 'palm') {
    const H = 5.2 + rnd() * 1.6, lean = (rnd() - .5) * .3;
    const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3(Math.sin(t * 1.4) * lean * H * .35, t * H, 0)); }
    const tc = new THREE.CatmullRomCurve3(pts);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(tc, 16, .17, 9), tmat(TX.palmbark, 1, 4)));
    const top = pts[8], fm = new THREE.MeshLambertMaterial({ map: frondTex(), alphaTest: .4, side: THREE.DoubleSide });
    for (let i = 0; i < 16; i++) {
      const geo = new THREE.PlaneGeometry(.75, 2.8, 1, 10); geo.translate(0, 1.4, 0);
      const p = geo.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k); p.setZ(k, (y * y) * .13); }
      geo.computeVertexNormals();
      const f = new THREE.Mesh(geo, fm); f.position.copy(top); const a = i / 16 * 6.283 + rnd() * .2; f.rotation.set(0, a, 0); f.rotateX(.75 + (i % 3) * .3 + rnd() * .2); root.add(f);
    }
    for (let i = 0; i < 5; i++) root.add(sph(.12, mat(0xb3602a), 1, 1.3, 1, top.x + (rnd() - .5) * .4, top.y - .25, (rnd() - .5) * .4, 6));
  } else if (kind === 'bamboo') {
    const cm = new THREE.MeshLambertMaterial({ color: 0x9cab48 });
    for (let i = 0; i < 22; i++) { const a = rnd() * 6.283, r = rnd() * .55, h = 4.2 + rnd() * 2.2, lx = Math.cos(a) * (.25 + rnd() * .35), lz = Math.sin(a) * (.25 + rnd() * .35);
      branch(root, [Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * r + lx * h * .35, h, Math.sin(a) * r + lz * h * .35], .045, cm);
      const bm = new THREE.MeshLambertMaterial({ map: leafTex('bamboo'), alphaTest: .45, side: THREE.DoubleSide }), bg = new THREE.PlaneGeometry(.7, .7);
      for (let k = 0; k < 11; k++) { const t = .45 + rnd() * .58, q = new THREE.Mesh(bg, bm); q.position.set(Math.cos(a) * r + lx * h * .35 * t + (rnd() - .5) * .5, h * t, Math.sin(a) * r + lz * h * .35 * t + (rnd() - .5) * .5); q.rotation.set(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3); root.add(q); } }
  }
  return { root, pose() {} };
}

function lodge() {
  const root = new THREE.Group(); const W = 8, D = 6, H = 3.5, B = .55;
  root.add(tbox(W + 1.0, B, D + 1.0, TX.stone, 1.4, 0, B / 2, 0));
  root.add(tbox(W, H, D, TX.brick, 2.2, 0, B + H / 2, 0));
  const top = B + H;
  root.add(tbox(W + .2, .3, D + .2, TX.plaster, 2, 0, top - .18, 0));
  root.add(tbox(W + .5, .2, D + .5, TX.plaster, 2, 0, top + .06, 0));
  root.add(tbox(W + .3, .12, D + .3, TX.roof, 2, 0, top + .2, 0));
  const py = top + .42;
  for (const [x, z, w, d] of [[0, (D + .3) / 2, W + .45, .16], [0, -(D + .3) / 2, W + .45, .16], [(W + .3) / 2, 0, .16, D + .45], [-(W + .3) / 2, 0, .16, D + .45]]) root.add(tbox(w, .36, d, TX.plaster, 2, x, py, z));
  for (let x = -W / 2; x <= W / 2 + .01; x += .66) { root.add(tbox(.26, .26, .2, TX.plaster, 2, x, py + .3, (D + .3) / 2)); }
  for (let z = -D / 2; z <= D / 2 + .01; z += .66) { root.add(tbox(.2, .26, .26, TX.plaster, 2, (W + .3) / 2, py + .3, z)); }
  // front arcade with pilasters
  for (const x of [-2.6, 0, 2.6]) arch(root, x, B, D / 2 + .02, 1.25, 1.9, 'z');
  for (const x of [-3.85, -1.3, 1.3, 3.85]) root.add(tbox(.34, H, .2, TX.plaster, 2, x, B + H / 2, D / 2 + .08));
  // side windows
  for (const z of [-1.5, 1.5]) arch(root, W / 2 + .02, B + .8, z, .8, 1.1, 'x');
  root.add(tbox(.34, H, .2, TX.plaster, 2, W / 2 + .08, B + H / 2, 0).rotateY(Math.PI / 2));
  // front steps
  for (let i = 0; i < 3; i++) root.add(tbox(2.2 - i * .2, .18, .5, TX.stone, 1.4, 0, .09 + i * .18, D / 2 + 1.25 - i * .4));
  // rooftop chhatri at the back corner and a stair kiosk
  const ch = new THREE.Group(); ch.position.set(-2.6, top + .26, -1.6); root.add(ch);
  ch.add(tbox(1.5, .14, 1.5, TX.plaster, 2, 0, .07, 0));
  for (const [x, z] of [[-.58, -.58], [.58, -.58], [-.58, .58], [.58, .58]]) ch.add(cyl(.07, .08, 1.0, mat(0xe3cda8), 8, x, .64, z));
  ch.add(tbox(1.55, .14, 1.55, TX.plaster, 2, 0, 1.2, 0));
  ch.add(sph(.72, mat(0xe8d4b0), 1, .78, 1, 0, 1.3, 0, 16));
  ch.add(cyl(.02, .04, .4, mat(C.gold), 6, 0, 2.05, 0)); ch.add(sph(.07, mat(C.gold), 1, 1, 1, 0, 2.28, 0, 8));
  root.add(tbox(1.6, 1.1, 1.4, TX.plaster, 2, 2.4, top + .75, -1.8));
  root.add(box(.6, .8, .06, dark(), 2.4, top + .62, -1.07));
  return { root, pose() {} };
}
function tent(royal) {
  const root = new THREE.Group();
  if (royal) {
    root.add(tbox(5.2, 1.9, 4.0, TX.scarlet, 2.6, 0, .95, 0));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.9, 1.9, 4, 1), tmat(TX.stripe, 3, 1)); roof.position.y = 2.85; roof.rotation.y = Math.PI / 4; roof.scale.z = .8; root.add(roof);
    for (let i = 0; i < 24; i++) { const s = i / 24; const per = 2 * (5.4 + 4.2); let d = s * per, x, z; if (d < 5.4) { x = -2.7 + d; z = 2.1; } else if (d < 9.6) { x = 2.7; z = 2.1 - (d - 5.4); } else if (d < 15) { x = 2.7 - (d - 9.6); z = -2.1; } else { x = -2.7; z = -2.1 + (d - 15); } const sc = new THREE.Mesh(new THREE.ConeGeometry(.2, .32, 6), mat(C.gold)); sc.rotation.x = Math.PI; sc.position.set(x, 1.8, z); root.add(sc); }
    root.add(cyl(.04, .04, 1.2, mat(C.wood), 6, 0, 4.2, 0)); root.add(box(.02, .4, .7, mat(C.gold), 0, 4.6, .36)); root.add(sph(.1, mat(C.gold), 1, 1, 1, 0, 4.82, 0, 8));
    for (const [x, z] of [[-3.6, 3], [3.6, 3], [3.6, -3], [-3.6, -3]]) { const r = cyl(.012, .012, 4.6, mat(0xd9ccaa), 4, x * .55, 1.2, z * .55); r.lookAt(x, 0, z); r.rotateX(Math.PI / 2); root.add(r); }
  } else {
    const shape = new THREE.Shape(); shape.moveTo(-1.4, 0); shape.lineTo(1.4, 0); shape.lineTo(0, 2.1); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 3.0, bevelEnabled: false }); geo.translate(0, 0, -1.5);
    const t = new THREE.Mesh(geo, tmat(TX.stripe, .9, .9)); root.add(t);
    for (const z of [-1.55, 1.55]) { root.add(cyl(.035, .035, 2.4, mat(C.wood), 5, 0, 1.2, z)); root.add(sph(.08, mat(C.gold), 1, 1, 1, 0, 2.45, z, 8)); }
    root.add(box(2.9, .12, 3.04, mat(C.stripe), 0, .2, 0));
  }
  return { root, pose() {} };
}
function hut(sd) {
  seed = sd; const root = new THREE.Group();
  root.add(tbox(3.2, .22, 2.8, TX.mud, 1.5, 0, .11, 0));
  root.add(tbox(2.7, 1.5, 2.3, TX.mud, 1.5, 0, .22 + .75, 0));
  root.add(box(.62, 1.05, .06, dark(), .35, .22 + .52, 1.16));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.45, 1.75, 4, 1), tmat(TX.thatch, 2.2, 1.2)); roof.position.y = .22 + 1.5 + .8; roof.rotation.y = Math.PI / 4; roof.scale.set(1.17, 1, 1); root.add(roof);
  root.add(cyl(.05, .05, .3, mat(0x5a4022), 5, 0, .22 + 1.5 + 1.7, 0));
  for (const [x, z] of [[-1.5, 1.6], [1.5, 1.6]]) root.add(cyl(.045, .05, 1.6, mat(0x8a6a3a), 5, x, .8, z));
  const lean = tbox(3.3, .1, 1.1, TX.thatch, 1.6, 0, 1.68, 1.6); lean.rotation.x = .28; root.add(lean);
  for (let i = 0; i < 3; i++) root.add(sph(.16 + rnd() * .06, mat(0x9c5a32), 1, .85, 1, -.9 + i * .3, .38, 1.55, 10));
  return { root, pose() {} };
}

/* ---------- flight chapter: travellers ---------- */
function camelRider() {
  const root = new THREE.Group(); const hide = cloth(0xc49a5c), dk = mat(0x4a3420);
  const body = pivot(root, 0, 1.75, 0);
  const cap = new THREE.Mesh(new THREE.CapsuleGeometry(.36, .8, 6, 14), hide); cap.rotation.x = Math.PI / 2; cap.scale.set(.95, 1, 1.1); body.add(cap);
  body.add(sph(.42, hide, .9, .85, 1.1, 0, .42, -.05, 14));
  const neckP = pivot(body, 0, .1, .62);
  neckP.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, .1, .35), new THREE.Vector3(0, .55, .55), new THREE.Vector3(0, .95, .5)]), 12, .12, 8), hide));
  const head = pivot(neckP, 0, .98, .52); head.add(box(.17, .2, .44, hide, 0, 0, .16)); for (const s of [-1, 1]) { head.add(sph(.022, dk, 1, 1, 1, s * .085, .05, .08, 5)); head.add(new THREE.Mesh(new THREE.ConeGeometry(.025, .08, 5), hide).translateX(s * .06).translateY(.13)); }
  const legs = [];
  for (const [x, z, front] of [[-.2, .55, 1], [.2, .55, 1], [-.2, -.55, 0], [.2, -.55, 0]]) { const up = pivot(body, x, -.2, z); up.add(cyl(.09, .07, .7, hide, 8, 0, -.35, 0)); const lo = pivot(up, 0, -.7, 0); lo.add(cyl(.06, .05, .75, hide, 8, 0, -.37, 0)); lo.add(cyl(.09, .1, .05, dk, 8, 0, -.76, .03)); legs.push({ up, lo, front, x }); }
  body.add(box(.82, .26, .9, cloth(0xa3202a), 0, .55, -.05)); body.add(box(.84, .05, .92, mat(C.gold), 0, .43, -.05));
  for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.ConeGeometry(.035, .14, 6), mat(C.gold)); t.rotation.x = Math.PI; t.position.set(i < 2 ? -.42 : .42, .38, i % 2 ? .3 : -.4); body.add(t); }
  const rider = human({ ...LOOK.siraj, gun: 'none' }); rider.root.position.set(0, .2, -.05); rider.legs[1].hip.rotation.set(-1.4, 0, -.35); rider.legs[-1].hip.rotation.set(-1.4, 0, .35); rider.legs[1].knee.rotation.x = 1.3; rider.legs[-1].knee.rotation.x = 1.3; body.add(rider.root);
  const R = { root, body, neckP, head, legs, rider };
  R.pose = (anim, t) => { const P = Math.PI * 2 * t; body.position.y = 1.75; body.rotation.set(0, 0, 0); neckP.rotation.set(0, 0, 0); legs.forEach(L => { L.up.rotation.set(0, 0, 0); L.lo.rotation.set(0, 0, 0); });
    if (anim === 'walk') { legs.forEach(L => { const a = P + (L.x < 0 ? 0 : Math.PI); L.up.rotation.x = Math.sin(a) * .42; L.lo.rotation.x = (L.front ? -1 : 1) * Math.max(0, Math.cos(a)) * .5; }); body.rotation.z = Math.sin(P) * .04; body.position.y = 1.75 + Math.abs(Math.cos(P)) * .05; neckP.rotation.x = Math.sin(P * 2) * .06; }
    rider.pose('idle', 0); rider.legs[1].hip.rotation.set(-1.4, 0, -.35); rider.legs[-1].hip.rotation.set(-1.4, 0, .35); rider.legs[1].knee.rotation.x = 1.3; rider.legs[-1].knee.rotation.x = 1.3; };
  R.pose('idle', 0); return R;
}
function riverBoat(look) {
  const root = new THREE.Group(); const hull = pivot(root, 0, 0, 0);
  const wood = tmat(TX.wood, 2, 1), dark2 = mat(0x3d2814);
  const h = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshLambertMaterial({ map: TX.wood, color: 0xd8c0a0, side: THREE.DoubleSide })); h.scale.set(1.05, .55, 3.4); h.position.y = .55; hull.add(h);
  hull.add(box(1.9, .06, 5.8, wood, 0, .45, 0));
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.ConeGeometry(.16, 1.1, 6), dark2); p.position.set(0, .95, s * 3.35); p.rotation.x = s * -.5; hull.add(p); }
  // cabin with a curved thatched roof
  if (look.cabin) { hull.add(tbox(1.5, .9, 2.0, TX.wood, 1, 0, .92, -1.0)); const roof = new THREE.Mesh(new THREE.CylinderGeometry(.85, .85, 2.3, 14, 1, true, -Math.PI / 2, Math.PI), new THREE.MeshLambertMaterial({ map: TX.thatch, side: THREE.DoubleSide })); roof.rotation.x = Math.PI / 2; roof.rotation.z = Math.PI / 2; roof.position.set(0, 1.35, -1.0); roof.scale.set(1, 1, .7); hull.add(roof); hull.add(box(1.56, .1, 2.06, cloth(look.trim ?? 0xa3202a), 0, 1.38, -1.0)); }
  if (look.flag) { hull.add(cyl(.025, .025, 1.8, mat(C.wood), 5, 0, 2.2, -2.2)); hull.add(box(.02, .35, .6, cloth(look.flag), 0, 2.9, -1.9)); }
  const oars = [], rowers = [];
  const n = look.rowers ?? 4;
  for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, z = .6 + Math.floor(i / 2) * .9; const r = human({ ...LOOK.boatman, gun: 'none' }); r.root.scale.setScalar(.92); r.root.position.set(s * .45, .2, z); r.root.rotation.y = Math.PI; r.legs[1].hip.rotation.x = -1.3; r.legs[-1].hip.rotation.x = -1.3; r.legs[1].knee.rotation.x = 1.2; r.legs[-1].knee.rotation.x = 1.2; hull.add(r.root); rowers.push(r);
    const o = pivot(hull, s * .95, .75, z); const shaft = cyl(.025, .025, 2.6, mat(C.wood), 5, s * 1.1, -.2, 0); shaft.rotation.z = s * 1.15; o.add(shaft); o.add(box(.04, .45, .18, mat(C.wood), s * 2.2, -.7, 0)); oars.push({ o, s }); }
  const st = human({ ...LOOK.boatman, gun: 'none' }); st.root.position.set(0, .45, -2.6); hull.add(st.root);
  const rud = pivot(hull, 0, 1.0, -3.0); const rs = cyl(.03, .03, 2.0, mat(C.wood), 5, 0, -.4, -.5); rs.rotation.x = .9; rud.add(rs);
  if (look.party) for (const [x, z, k] of [[.35, -.2, 'woman'], [-.35, -.2, 'woman'], [0, .1, 'siraj']]) { const p = human({ ...LOOK[k], gun: 'none' }); p.root.position.set(x, .45, z); p.root.scale.setScalar(.95); hull.add(p.root); }
  if (look.soldiers) for (const [x, z] of [[.4, -.4], [-.4, -.4], [.4, -1.5], [-.4, -1.5]]) { const p = human({ ...LOOK.jinf }); p.root.position.set(x, .45, z); hull.add(p.root); }
  const R = { root, hull, oars };
  R.pose = (anim, t) => { const P = Math.PI * 2 * t; hull.rotation.set(0, 0, 0); hull.position.y = 0; oars.forEach(({ o, s }) => { o.rotation.set(0, 0, 0); if (anim === 'walk') { o.rotation.y = s * Math.sin(P) * .5; o.rotation.z = s * (Math.cos(P) * .15); } }); if (anim === 'walk') { hull.rotation.x = Math.sin(P) * .015; hull.position.y = Math.sin(P * 2) * .02; } };
  R.pose('idle', 0); return R;
}
function bullock(parent, x, z) {
  const b = pivot(parent, x, 0, z); const hide = cloth(0xe8e0d0), dk = mat(0x2a2018);
  const body = pivot(b, 0, 1.05, 0); const cap = new THREE.Mesh(new THREE.CapsuleGeometry(.3, .7, 6, 12), hide); cap.rotation.x = Math.PI / 2; body.add(cap);
  body.add(sph(.2, hide, 1, 1, 1, 0, .28, .4, 10)); body.add(box(.2, .26, .42, hide, 0, .05, .78)); body.add(box(.08, .3, .2, hide, 0, -.2, .45));
  for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.ConeGeometry(.03, .26, 5), mat(0xd8c8a0)); h.position.set(s * .1, .3, .82); h.rotation.z = -s * .5; body.add(h); }
  const legs = []; for (const [lx, lz] of [[-.17, .45], [.17, .45], [-.17, -.45], [.17, -.45]]) { const l = pivot(body, lx, -.2, lz); l.add(cyl(.06, .045, .82, hide, 7, 0, -.41, 0)); l.add(cyl(.05, .05, .06, dk, 7, 0, -.83, 0)); legs.push(l); }
  return { b, body, legs };
}
function cart() {
  const root = new THREE.Group();
  const ox = [bullock(root, -.42, 1.8), bullock(root, .42, 1.8)];
  root.add(box(1.5, .1, .12, mat(C.wood), 0, 1.3, 2.25));
  const bed = pivot(root, 0, 0, -.4);
  bed.add(box(.08, .08, 3.2, mat(C.wood), 0, 1.05, 1.0));
  bed.add(tbox(1.5, .12, 2.0, TX.wood, 1, 0, .95, 0));
  const wheels = [];
  for (const s of [-1, 1]) { const w = pivot(bed, s * .85, .7, 0); const rim = new THREE.Mesh(new THREE.TorusGeometry(.62, .05, 6, 18), mat(0x4a321c)); rim.rotation.y = Math.PI / 2; w.add(rim); for (let i = 0; i < 6; i++) { const sp = box(.04, 1.2, .04, mat(C.wood)); sp.rotation.x = i * Math.PI / 6; w.add(sp); } wheels.push(w); }
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(.8, .8, 2.0, 14, 1, true, -Math.PI / 2, Math.PI), new THREE.MeshLambertMaterial({ map: TX.scarlet, side: THREE.DoubleSide })); hood.rotation.x = Math.PI / 2; hood.rotation.z = Math.PI / 2; hood.position.set(0, 1.05, 0); bed.add(hood);
  const drv = human({ ...LOOK.townsman, gun: 'none' }); drv.root.position.set(0, .95, 1.25); drv.legs[1].hip.rotation.x = -1.4; drv.legs[-1].hip.rotation.x = -1.4; drv.root.scale.setScalar(.9); bed.add(drv.root);
  const R = { root };
  R.pose = (anim, t) => { const P = Math.PI * 2 * t; ox.forEach((o, k) => { o.body.position.y = 1.05; o.legs.forEach((l, i) => { l.rotation.x = anim === 'walk' ? Math.sin(P + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0) + k) * .35 : 0; }); if (anim === 'walk') o.body.position.y = 1.05 + Math.abs(Math.sin(P)) * .03; }); wheels.forEach(w => { w.rotation.x = anim === 'walk' ? -P * .5 : 0; }); };
  R.pose('idle', 0); return R;
}
function palki() {
  const root = new THREE.Group();
  const box1 = pivot(root, 0, 1.15, 0);
  box1.add(tbox(.9, .8, 1.5, TX.scarlet, 1, 0, 0, 0));
  box1.add(tbox(1.04, .1, 1.64, TX.plaster, 1, 0, .45, 0)); box1.add(sph(.5, mat(0xd6a62a), 1.0, .55, 1.45, 0, .5, 0, 14));
  box1.add(sph(.08, mat(C.gold), 1, 1, 1, 0, .8, 0, 8));
  box1.add(cyl(.05, .05, 4.2, mat(0x8a5a2a), 6, 0, .35, 0).rotateX(Math.PI / 2));
  const bearers = [];
  for (const [x, z] of [[0, 1.75], [0, 2.35], [0, -1.75], [0, -2.35]]) { const b = human({ ...LOOK.bearer, gun: 'none' }); const g = pivot(root, x, 0, z); g.add(b.root); bearers.push(b); }
  const R = { root, box1, bearers };
  R.pose = (anim, t) => { bearers.forEach((b, i) => { b.pose(anim === 'walk' ? 'walk' : 'idle', (t + i * .25) % 1); b.arms[1].sh.rotation.set(-2.9, 0, .2); b.arms[1].el.rotation.set(0, 0, 0); }); box1.position.y = 1.15 + (anim === 'walk' ? Math.abs(Math.sin(Math.PI * 2 * t)) * .03 : 0); };
  R.pose('idle', 0); return R;
}
function person(k) { const R = human({ ...LOOK[k] }); return R; }

/* ---------- flight chapter: buildings ---------- */
function palace() {
  const root = new THREE.Group(); const W = 14, D = 9;
  root.add(tbox(W + 1.4, .7, D + 1.4, TX.stone, 1.4, 0, .35, 0));
  root.add(tbox(W, 3.4, D, TX.plaster, 2.4, 0, .7 + 1.7, 0));
  root.add(tbox(W + .3, .3, D + .3, TX.plaster, 2, 0, 4.25, 0));
  root.add(tbox(W - 2, 3.0, D - 2, TX.plaster, 2.4, 0, 4.4 + 1.5, 0));
  root.add(tbox(W - 1.7, .25, D - 1.7, TX.plaster, 2, 0, 7.5, 0));
  for (let i = 0; i < 7; i++) arch(root, -W / 2 + 1 + i * (W - 2) / 6, .7, D / 2 + .02, 1.15, 2.1, 'z');
  for (let i = 0; i < 5; i++) arch(root, -W / 2 + 2 + i * (W - 4) / 4, 4.4, (D - 2) / 2 + .02, .9, 1.8, 'z');
  for (let i = 0; i < 4; i++) arch(root, W / 2 + .02, .7, -D / 2 + 1.4 + i * (D - 2.8) / 3, 1.0, 2.0, 'x');
  for (const [x, z] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2]]) { const ch = new THREE.Group(); ch.position.set(x, 4.4, z); root.add(ch); for (const [a, b] of [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]]) ch.add(cyl(.06, .07, 1.1, mat(0xece0c8), 8, a, .55, b)); ch.add(tbox(1.3, .12, 1.3, TX.plaster, 2, 0, 1.15, 0)); ch.add(sph(.62, mat(0xf2e8d6), 1, .85, 1, 0, 1.22, 0, 16)); ch.add(cyl(.02, .04, .35, mat(C.gold), 6, 0, 1.95, 0)); }
  root.add(cyl(2.0, 2.0, .6, mat(0xece0c8), 20, 0, 7.9, 0)); root.add(sph(2.1, mat(0xf4ecdc), 1, .9, 1, 0, 8.2, 0, 22)); root.add(cyl(.03, .07, .9, mat(C.gold), 6, 0, 10.4, 0));
  for (let x = -W / 2 + .4; x <= W / 2 - .3; x += .7) root.add(tbox(.26, .3, .2, TX.plaster, 2, x, 4.55, D / 2 + .1));
  for (let i = 0; i < 4; i++) root.add(tbox(3.2 - i * .3, .18, .55, TX.stone, 1.4, 0, .09 + i * .18, D / 2 + 1.6 - i * .45));
  return { root, pose() {} };
}
function mosque() {
  const root = new THREE.Group(); const W = 13, D = 6;
  root.add(tbox(W + 3, 1.2, D + 6, TX.stone, 1.4, 0, .6, 1.5));
  root.add(tbox(W, 5, D, TX.brick, 2.2, 0, 1.2 + 2.5, 0));
  root.add(tbox(W + .3, .3, D + .3, TX.plaster, 2, 0, 6.3, 0));
  for (let i = 0; i < 4; i++) { arch(root, -W / 2 + 1.6 + i * (W - 3.2) / 3, 1.2, D / 2 + .02, 1.6, 2.8, 'z'); root.add(cyl(1.4, 1.4, .5, mat(0xc98a6a), 14, -W / 2 + 1.6 + i * (W - 3.2) / 3, 6.7, 0)); root.add(sph(1.5, tmat(TX.brick, 2, 1), 1, .95, 1, -W / 2 + 1.6 + i * (W - 3.2) / 3, 6.9, 0, 16)); root.add(cyl(.02, .05, .7, mat(C.gold), 5, -W / 2 + 1.6 + i * (W - 3.2) / 3, 8.6, 0)); }
  for (const s of [-1, 1]) { const m = new THREE.Group(); m.position.set(s * (W / 2 + 1.2), 1.2, D / 2 + 2.6); root.add(m); { const mm = new THREE.Mesh(new THREE.CylinderGeometry(.9, 1.1, 12, 10), tmat(TX.brick, 1.5, 6)); mm.position.y = 6; m.add(mm); } for (const y of [4, 8, 11.6]) m.add(cyl(1.25, 1.25, .25, mat(0xd8c0a0), 12, 0, y, 0)); m.add(sph(.95, tmat(TX.brick, 1, 1), 1, 1, 1, 0, 12.4, 0, 12)); m.add(cyl(.02, .04, .6, mat(C.gold), 5, 0, 13.6, 0)); }
  for (let i = 0; i < 4; i++) root.add(tbox(4 - i * .4, .25, .6, TX.stone, 1.4, 0, .12 + i * .25, D / 2 + 5.5 - i * .5));
  return { root, pose() {} };
}
function house(sd) {
  seed = sd; const root = new THREE.Group(); const two = rnd() < .5, w = 4 + rnd() * 1.5, d = 3.6 + rnd();
  const tx = rnd() < .6 ? TX.plaster : TX.brick;
  root.add(tbox(w + .4, .3, d + .4, TX.stone, 1.4, 0, .15, 0));
  root.add(tbox(w, 3, d, tx, 2.2, 0, .3 + 1.5, 0));
  root.add(tbox(w + .2, .18, d + .2, TX.plaster, 2, 0, 3.4, 0));
  for (const [x, z, ww, dd] of [[0, d / 2 + .05, w + .2, .14], [w / 2 + .05, 0, .14, d + .2]]) root.add(tbox(ww, .45, dd, TX.plaster, 2, x, 3.7, z));
  root.add(box(.8, 1.6, .06, dark(), -.6, 1.1, d / 2 + .02)); root.add(box(.5, .6, .06, dark(), w / 2 + .02, 2.1, .4).rotateY(Math.PI / 2));
  if (two) { root.add(tbox(w * .55, 2.4, d * .6, tx, 2.2, -w * .2, 3.5 + 1.2, -d * .15)); root.add(tbox(w * .55 + .2, .16, d * .6 + .2, TX.plaster, 2, -w * .2, 5.9, -d * .15)); root.add(box(.5, .7, .06, dark(), -w * .2, 4.9, -d * .15 + d * .3 + .02)); }
  const aw = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, w * .6, 12, 1, true, -Math.PI / 2, Math.PI / 2), new THREE.MeshLambertMaterial({ map: TX.stripe, side: THREE.DoubleSide })); aw.rotation.z = Math.PI / 2; aw.position.set(.6, 2.6, d / 2 + .1); root.add(aw);
  return { root, pose() {} };
}
function tombs() {
  const root = new THREE.Group(); const S = 10;
  for (const [x, z, w, d] of [[0, -S / 2, S, .35], [-S / 2, 0, .35, S], [S / 2, 0, .35, S]]) root.add(tbox(w, 1.3, d, TX.plaster, 2, x, .65, z));
  root.add(tbox(3.6, 1.3, .35, TX.plaster, 2, -3.2, .65, S / 2)); root.add(tbox(3.6, 1.3, .35, TX.plaster, 2, 3.2, .65, S / 2));
  root.add(tbox(1.1, 2.6, .5, TX.plaster, 2, -1.4, 1.3, S / 2)); root.add(tbox(1.1, 2.6, .5, TX.plaster, 2, 1.4, 1.3, S / 2)); arch(root, 0, 0, S / 2 + .2, 1.5, 1.9, 'z');
  root.add(tbox(7, .5, 6, TX.stone, 1.4, 0, .25, -.5));
  for (let i = 0; i < 6; i++) root.add(tbox(.6, .45, 1.6, TX.plaster, 1, -2.4 + i * .95, .7, -.5));
  root.add(tbox(.8, .7, 2.0, TX.plaster, 1, 0, .85, 1.8));
  return { root, pose() {} };
}

/* ---------- looks ---------- */
const LOOK = {
  euro: { coat: C.red, coatD: C.redD, legs: C.white, skin: C.skinE, hat: 'tri', belts: 1, tails: 1, facings: 0xefe8d6, vest: 0xece6d6, gaiters: 1, pouch: 1, stock: 1, wig: 1, gun: 'musket', bayonet: 1, shoe: 0x161210 },
  sepoy: { coat: C.red, coatD: C.redD, legs: C.white, shin: 'bare', skin: C.skinI, hat: 'tur', hatC: C.white, hatBand: C.red, cuffs: C.white, belts: 1, pouch: 1, mous: 1, gun: 'musket', bayonet: 1, shoe: 0x3a2414 },
  ninf: { coat: C.saffron, coatD: C.saffronD, legs: C.cream, skin: C.skinI, hat: 'tur', hatC: C.white, tail: 1, jama: 1, sash: C.green, shield: 1, sword: 1, mous: 1, jutti: 1, shoe: 0x7a2a1a, gun: 'matchlock' },
  jinf: { coat: C.jafar, coatD: C.jafarD, legs: C.cream, skin: C.skinI, hat: 'tur', hatC: 0xe8e0cc, tail: 1, jama: 1, sash: 0x6e6852, shield: 1, sword: 1, mous: 1, jutti: 1, shoe: 0x5a3a20, gun: 'matchlock' },
  ncav: { coat: C.saffron, legs: C.cream, skin: C.skinI, hatC: C.white, sash: C.green, cloth: C.saffron, horse: 0x6e4224 },
  jcav: { coat: C.jafar, legs: C.cream, skin: C.skinI, hatC: 0xe8e0cc, sash: 0x6e6852, cloth: C.jafar, horse: 0x4a3324 },
  cgun: { big: 0, carriage: 0x4f5a3a, metal: C.bronze, crew: { coat: C.blue, coatD: 0x1f3463, cuffs: C.red, legs: C.white, skin: C.skinE, hat: 'tri', wig: 1, stock: 1, gaiters: 1, shoe: 0x161210 } },
  ngun: { big: 1, carriage: 0x7a2c1c, metal: 0x7f6a3a, crew: { coat: C.white, coatD: C.cream, legs: C.white, skin: C.skinI, hat: 'tur', hatC: C.saffron, jama: 1, mous: 1, jutti: 1, shoe: 0x7a2a1a } },
  siraj: { coat: 0xf2e2b0, coatD: 0xd6a62a, legs: 0xf4ecd8, skin: 0x9a6a46, hat: 'tur', hatC: 0xd6a62a, hatBand: 0xa3202a, jama: 1, sash: 0xa3202a, mous: 1, jutti: 1, shoe: 0xa3202a, sword: 1, plume: 1 },
  woman: { coat: 0xb8406a, coatD: 0x8a2a4c, legs: 0xb8406a, skin: 0xa8784e, hat: 'none', jama: 1, veil: 0xe8a0b8, jutti: 1, shoe: 0x7a2a1a },
  woman2: { coat: 0x3f7a5a, coatD: 0x2a5a40, legs: 0x3f7a5a, skin: 0xa8784e, hat: 'none', jama: 1, veil: 0xd8c070, jutti: 1, shoe: 0x5a3a20 },
  fakir: { coat: 0xb8742c, coatD: 0x8a5420, legs: 0xb8742c, skin: 0x7a4e30, hat: 'tur', hatC: 0xc9843a, jama: 1, beard: 0xe8e2d6, shin: 'bare', shoe: 0x7a4e30, gun: 'staff' },
  townsman: { coat: 0xefe8da, coatD: 0xd8d0bc, legs: 0xefe8da, skin: 0x8a5a3a, hat: 'tur', hatC: 0xefe8da, jama: 1, mous: 1, jutti: 1, shoe: 0x6a3a20 },
  boatman: { coat: 0x8a5a3a, coatD: 0x6a4028, legs: 0xefe8da, shin: 'bare', skin: 0x7a4e30, hat: 'tur', hatC: 0xefe8da, belt: 0xefe8da, shoe: 0x7a4e30 },
  bearer: { coat: 0x7a4e30, coatD: 0xefe8da, legs: 0xefe8da, shin: 'bare', skin: 0x7a4e30, hat: 'tur', hatC: 0xefe8da, belt: 0xefe8da, shoe: 0x7a4e30 }
};

/* ---------- bake specs ---------- */
// cell = [w,h] in atlas px, ay = feet position from top (0..1)
const SPECS = [
  { id: 'euro', make: () => human(LOOK.euro), cell: [112, 120], ay: 0.78, anims: { idle: 1, walk: 8, fire: 6, die: 6 } , ao: 2, shadowBox: 2.5 },
  { id: 'sepoy', make: () => human(LOOK.sepoy), cell: [112, 120], ay: 0.78, anims: { idle: 1, walk: 8, fire: 6, die: 6 } , ao: 2, shadowBox: 2.5 },
  { id: 'ninf', make: () => human(LOOK.ninf), cell: [112, 120], ay: 0.78, anims: { idle: 1, walk: 8, fire: 6, die: 6 } , ao: 2, shadowBox: 2.5 },
  { id: 'jinf', make: () => human(LOOK.jinf), cell: [112, 120], ay: 0.78, anims: { idle: 1, walk: 8, die: 6 } , ao: 2, shadowBox: 2.5 },
  { id: 'ncav', make: () => horseman(LOOK.ncav), cell: [200, 190], ay: 0.74, anims: { idle: 1, gallop: 8, die: 6 } , ao: 2, shadowBox: 3.5 },
  { id: 'jcav', make: () => horseman(LOOK.jcav), cell: [200, 190], ay: 0.74, anims: { idle: 1, gallop: 8 } , ao: 2, shadowBox: 3.5 },
  { id: 'cgun', make: () => fieldGun(LOOK.cgun), cell: [200, 160], ay: 0.68, anims: { idle: 1, fire: 6 } , ao: 2, shadowBox: 3.5 },
  { id: 'ngun', make: () => fieldGun(LOOK.ngun), cell: [232, 184], ay: 0.66, anims: { idle: 1, fire: 6 } , ao: 2, shadowBox: 4 },
  { id: 'ele', make: () => elephant(), cell: [256, 256], ay: 0.76, anims: { idle: 1, walk: 8 } , ao: 2, shadowBox: 4.5 },
  { id: 'camel', make: () => camelRider(), cell: [230, 260], ay: 0.78, anims: { idle: 1, walk: 8 }, ao: 2, shadowBox: 3.5 },
  { id: 'boat', make: () => riverBoat({ cabin: 1, flag: 0xa3202a, party: 1 }), cell: [380, 272], ay: 0.64, anims: { idle: 1, walk: 4 }, ao: 2, shadowBox: 5 },
  { id: 'boatq', make: () => riverBoat({ cabin: 0, soldiers: 1, flag: 0xb4a27a, rowers: 4 }), cell: [380, 272], ay: 0.64, anims: { idle: 1, walk: 4 }, ao: 2, shadowBox: 5 },
  { id: 'barge', make: () => riverBoat({ cabin: 1, trim: 0x3a5a8a, rowers: 4 }), cell: [380, 272], ay: 0.64, anims: { idle: 1, walk: 4 }, ao: 2, shadowBox: 5 },
  { id: 'cart', make: () => cart(), cell: [330, 260], ay: 0.68, anims: { idle: 1, walk: 8 }, ao: 2, shadowBox: 4 },
  { id: 'palki', make: () => palki(), cell: [330, 240], ay: 0.66, anims: { idle: 1, walk: 8 }, ao: 2, shadowBox: 4 },
  { id: 'siraj', make: () => person('siraj'), cell: [112, 124], ay: 0.78, anims: { idle: 1, walk: 8 }, ao: 2, shadowBox: 2.5 },
  { id: 'woman', make: () => person('woman'), cell: [112, 120], ay: 0.78, anims: { idle: 1, walk: 8 }, ao: 2, shadowBox: 2.5 },
  { id: 'woman2', make: () => person('woman2'), cell: [112, 120], ay: 0.78, anims: { idle: 1, walk: 8 }, ao: 2, shadowBox: 2.5 },
  { id: 'fakir', make: () => person('fakir'), cell: [112, 124], ay: 0.78, anims: { idle: 1, walk: 8 }, ao: 2, shadowBox: 2.5 },
  { id: 'townsman', make: () => person('townsman'), cell: [112, 120], ay: 0.78, anims: { idle: 1, walk: 8 }, ao: 2, shadowBox: 2.5 },
  { id: 'palace', make: () => palace(), cell: [1000, 860], ax: 0.47, ay: 0.68, anims: { idle: 1 }, dirs: 1, ao: 1, shadowBox: 14 },
  { id: 'mosque', make: () => mosque(), cell: [1100, 960], ax: 0.53, ay: 0.66, anims: { idle: 1 }, dirs: 1, ao: 1, shadowBox: 16 },
  { id: 'house1', make: () => house(3), cell: [380, 380], ax: 0.47, ay: 0.72, anims: { idle: 1 }, dirs: 1, ao: 1, shadowBox: 6 },
  { id: 'house2', make: () => house(8), cell: [380, 380], ax: 0.47, ay: 0.72, anims: { idle: 1 }, dirs: 1, ao: 1, shadowBox: 6 },
  { id: 'house3', make: () => house(21), cell: [380, 380], ax: 0.47, ay: 0.72, anims: { idle: 1 }, dirs: 1, ao: 1, shadowBox: 6 },
  { id: 'tombs', make: () => tombs(), cell: [760, 520], ax: 0.48, ay: 0.66, anims: { idle: 1 }, dirs: 1, ao: 1, shadowBox: 9 },
  { id: 'mango1', make: () => tree('mango', 11), cell: [380, 350], ax: 0.42, ay: 0.86, anims: { idle: 1 }, dirs: 1, ao: 1 },
  { id: 'mango2', make: () => tree('mango', 37), cell: [380, 350], ax: 0.42, ay: 0.86, anims: { idle: 1 }, dirs: 1, ao: 1 },
  { id: 'mango3', make: () => tree('mango', 93), cell: [380, 350], ax: 0.42, ay: 0.86, anims: { idle: 1 }, dirs: 1, ao: 1 },
  { id: 'mango4', make: () => tree('mango', 151), cell: [380, 350], ax: 0.42, ay: 0.86, anims: { idle: 1 }, dirs: 1, ao: 1 },
  { id: 'banyan', make: () => tree('banyan', 5), cell: [540, 410], ax: 0.45, ay: 0.82, anims: { idle: 1 }, dirs: 1, ao: 1 },
  { id: 'palash', make: () => tree('palash', 21), cell: [240, 240], ax: 0.42, ay: 0.84, anims: { idle: 1 }, dirs: 1, ao: 1 },
  { id: 'palm1', make: () => tree('palm', 7), cell: [420, 420], ax: 0.38, ay: 0.88, anims: { idle: 1 }, dirs: 1, ao: 1 },
  { id: 'palm2', make: () => tree('palm', 29), cell: [420, 420], ax: 0.38, ay: 0.88, anims: { idle: 1 }, dirs: 1, ao: 1 },
  { id: 'bamboo', make: () => tree('bamboo', 13), cell: [320, 380], ax: 0.45, ay: 0.86, anims: { idle: 1 }, dirs: 1, ao: 1 },
  { id: 'bush1', make: () => tree('bush', 61), cell: [120, 96], ax: 0.44, ay: 0.74, anims: { idle: 1 }, dirs: 1, ao: 1 },
  { id: 'bush2', make: () => tree('bush', 88), cell: [120, 96], ax: 0.44, ay: 0.74, anims: { idle: 1 }, dirs: 1, ao: 1 },
  { id: 'rock1', make: () => tree('rock', 17), cell: [110, 80], ax: 0.46, ay: 0.7, anims: { idle: 1 }, dirs: 1, ao: 1 },
  { id: 'hay', make: () => tree('hay', 3), cell: [120, 150], ax: 0.46, ay: 0.78, anims: { idle: 1 }, dirs: 1, ao: 1 },
  { id: 'lodge', make: () => lodge(), cell: [700, 580], ax: 0.46, ay: 0.74, anims: { idle: 1 }, dirs: 1, ao: 1, shadowBox: 9 },
  { id: 'tent', make: () => tent(false), cell: [290, 230], ax: 0.5, ay: 0.74, anims: { idle: 1 }, dirs: 1, ao: 1 },
  { id: 'royal', make: () => tent(true), cell: [480, 350], ax: 0.5, ay: 0.74, anims: { idle: 1 }, dirs: 1, ao: 1 },
  { id: 'hut1', make: () => hut(5), cell: [330, 260], ax: 0.5, ay: 0.74, anims: { idle: 1 }, dirs: 1, ao: 1 },
  { id: 'hut2', make: () => hut(77), cell: [330, 260], ax: 0.5, ay: 0.74, anims: { idle: 1 }, dirs: 1, ao: 1 }
];
// dir d faces world heading 45° + d*45°; d=0 faces the viewer (screen south), d=2 screen east, d=4 north, d=6 west
const dirAngle = d => (45 + d * 45) * Math.PI / 180;

function setCell(w, h, ay, ax = 0.5) {
  renderer.setSize(w * SS, h * SS, false);
  cam.left = -(w * ax) / PPM; cam.right = (w * (1 - ax)) / PPM; cam.top = (h * ay) / PPM; cam.bottom = -(h * (1 - ay)) / PPM;
  cam.updateProjectionMatrix();
}
function setShadowMode(obj, on) {
  obj.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = !on;
    if (on) { o.userData.m = o.material; o.material = shadowOnly; } else if (o.userData.m) { o.material = o.userData.m; }
  });
}
const shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });


/* sky occlusion: average of shadowed lights from a dome, added (in linear light) to a sun-only pass */
const dome = new THREE.DirectionalLight(0xd8e4ff, 1.75); dome.castShadow = true; dome.shadow.mapSize.set(1024, 1024); dome.shadow.bias = -0.0008; dome.shadow.normalBias = 0.03; dome.visible = false; scene.add(dome); scene.add(dome.target);
const DOME = (() => { const o = [], n = 18; for (let i = 0; i < n; i++) { const y = .22 + .78 * (i + .5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; o.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); } return o; })();
const LIN = new Float32Array(256).map((_, i) => Math.pow(i / 255, 2.2));
function aoFrame(w, h, box, half) {
  const dirs = half ? DOME.filter((_, i) => i % 2 === 0) : DOME;
  const sc = document.createElement('canvas'); sc.width = w; sc.height = h; const g = sc.getContext('2d', { willReadFrequently: true });
  const grab = () => { g.clearRect(0, 0, w, h); g.drawImage(renderer.domElement, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
  Object.assign(dome.shadow.camera, { left: -box, right: box, top: box, bottom: -box, near: .5, far: 80 }); dome.shadow.camera.updateProjectionMatrix();
  hemi.visible = false; sun.visible = true; dome.visible = false; renderer.render(scene, cam); const A = grab();
  const acc = new Float32Array(w * h * 3); sun.visible = false; dome.visible = true;
  for (const d of dirs) { dome.position.copy(d).multiplyScalar(30).add(new THREE.Vector3(0, 1, 0)); dome.target.position.set(0, 1, 0); dome.target.updateMatrixWorld(); renderer.render(scene, cam); const B = grab(); for (let i = 0, j = 0; i < B.length; i += 4, j += 3) { acc[j] += LIN[B[i]]; acc[j + 1] += LIN[B[i + 1]]; acc[j + 2] += LIN[B[i + 2]]; } }
  hemi.visible = true; sun.visible = true; dome.visible = false;
  const out = g.createImageData(w, h), o = out.data, n = dirs.length;
  for (let i = 0, j = 0; i < A.length; i += 4, j += 3) { if (!A[i + 3]) continue; for (let k = 0; k < 3; k++) o[i + k] = Math.min(255, Math.pow(LIN[A[i + k]] + acc[j + k] / n, 1 / 2.2) * 255); o[i + 3] = A[i + 3]; }
  g.putImageData(out, 0, 0); return sc;
}

/* Packing: every frame trimmed to its pixels, on even edges so the 1x pages are an exact half. */
const PAD = 8, MAX = 4096;

function trim(c) {
  const { width: w, height: h } = c;
  const a = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[(y * w + x) * 4 + 3] > 2) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return { c, x: 0, y: 0, w: 2, h: 2 };
  x0 &= ~1; y0 &= ~1; x1 = Math.min(w, (x1 + 2) & ~1); y1 = Math.min(h, (y1 + 2) & ~1);
  return { c, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function pack(crops) {
  const order = crops.map((_, i) => i).sort((a, b) => crops[b].h - crops[a].h);
  const pages = [], at = [];
  let page = null;
  const open = () => { page = { w: 0, h: 0, x: PAD, y: PAD, row: 0, items: [] }; pages.push(page); };
  open();
  for (const i of order) {
    const f = crops[i];
    if (page.x + f.w + PAD > MAX) { page.x = PAD; page.y += page.row + PAD; page.row = 0; }
    if (page.y + f.h + PAD > MAX) open();
    at[i] = [pages.length - 1, page.x, page.y];
    page.items.push(i);
    page.w = Math.max(page.w, page.x + f.w + PAD); page.h = Math.max(page.h, page.y + f.h + PAD);
    page.x += f.w + PAD; page.row = Math.max(page.row, f.h);
  }
  const canvases = pages.map((pg) => {
    const c = document.createElement('canvas'); c.width = (pg.w + 1) & ~1; c.height = (pg.h + 1) & ~1;
    const g = c.getContext('2d');
    for (const i of pg.items) { const f = crops[i], [, x, y] = at[i]; g.drawImage(f.c, f.x, f.y, f.w, f.h, x, y, f.w, f.h); }
    return c;
  });
  return { canvases, frames: crops.flatMap((f, i) => [at[i][0], at[i][1], at[i][2], f.w, f.h, f.x, f.y]) };
}

function half(c) {
  const h = document.createElement('canvas'); h.width = c.width / 2; h.height = c.height / 2;
  const g = h.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(c, 0, 0, h.width, h.height);
  return h;
}

async function bake(spec) {
  const model = spec.make();
  scene.add(model.root);
  const [w, h] = spec.cell, dirs = spec.dirs || 8;
  const list = []; // frames in sprites.json order: every anim, dir and frame, then each anim's shadow per dir
  for (const a in spec.anims) for (let d = 0; d < dirs; d++) for (let f = 0; f < spec.anims[a]; f++) list.push({ a, d, f });
  for (const a in spec.anims) for (let d = 0; d < dirs; d++) list.push({ a, d, f: a === 'die' ? spec.anims[a] - 1 : 0, sh: 1 });
  setCell(w, h, spec.ay, spec.ax ?? 0.5);
  const crops = list.map((fr) => {
    model.root.rotation.y = dirs === 1 ? 0 : dirAngle(fr.d);
    model.pose(fr.a, spec.anims[fr.a] > 1 ? fr.f / (fr.a === 'die' ? spec.anims[fr.a] - 1 : spec.anims[fr.a]) : 0);
    ground.visible = !!fr.sh;
    setShadowMode(model.root, !!fr.sh);
    const cell = document.createElement('canvas'); cell.width = w; cell.height = h;
    const g = cell.getContext('2d', { willReadFrequently: true });
    if (spec.ao && !fr.sh) g.drawImage(aoFrame(w, h, spec.shadowBox || 6, spec.ao === 2), 0, 0);
    else { renderer.render(scene, cam); g.drawImage(renderer.domElement, 0, 0, w, h); }
    return trim(cell);
  });
  setShadowMode(model.root, false);
  scene.remove(model.root);
  const { canvases, frames } = pack(crops);
  return {
    id: spec.id,
    meta: { cell: [w, h], anchor: [Math.round(w * (spec.ax ?? 0.5)), Math.round(h * spec.ay)], dirs, anims: spec.anims, pages: canvases.length, frames },
    images: { '2x': canvases.map((c) => c.toDataURL('image/webp', 0.92)), '1x': canvases.map((c) => half(c).toDataURL('image/webp', 0.9)) },
  };
}
window.SPEC_IDS = SPECS.map((s) => s.id);
window.bakeOne = async (id) => {
  if (!TX.cloth) makeTextures();
  return bake(SPECS.find((s) => s.id === id));
};
window.ready = true;
