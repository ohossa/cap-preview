Semi Seniors 26' Cap — One-Command Setup

Paste the script below into setup.sh inside a fresh GitHub Codespace, then run bash setup.sh. It writes every file, installs dependencies, runs the browser tests in Chromium, and leaves the repo ready to publish.

#!/usr/bin/env bash
# =============================================================================
# Semi Seniors 26' Cap Preview — repository bootstrap
# Writes every file, installs dependencies, runs tests.
# Run once inside a fresh GitHub Codespace:  bash setup.sh
# =============================================================================
set -euo pipefail

say() { printf '\n\033[1;36m==>\033[0m %s\n' "$*"; }

say "Writing project files"

mkdir -p tests .github/workflows

# ---------------------------------------------------------------------------
cat > index.html <<'INDEX_HTML'
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#141c2e">
<meta name="description" content="Semi Seniors 26' — ASU Faculty of Medicine cohort cap preview. Type your name in Arabic and see it embroidered in 3D.">
<title>Semi Seniors 26' — Cap Preview</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23141c2e'/%3E%3Cpath d='M14 39.5c8.5 8.2 29.5 8.2 38 0M19 39c.8-13.4 6.7-22 13-22s12.2 8.6 13 22' stroke='%23ece2cb' stroke-width='5' stroke-linecap='round' fill='none'/%3E%3Cpath d='M32 15v28' stroke='%23bfa97c' stroke-width='3' stroke-linecap='round'/%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;700;800&family=Aref+Ruqaa:wght@400;700&family=Rakkas&display=swap" rel="stylesheet">
<script type="importmap">
{"imports":{
  "three":"https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.module.js",
  "three/addons/":"https://cdn.jsdelivr.net/npm/three@0.184.0/examples/jsm/"
}}
</script>
<style>
:root{--ink:#121726;--muted:#6f798f;--cream:#ece2cb;--navy:#141c2e;--navy-2:#2b3a5a}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;padding:0;height:100%;overflow:hidden;overscroll-behavior:none}
body{font-family:Manrope,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--ink);
  background:
    radial-gradient(60% 50% at 22% 10%,rgba(255,255,255,.95) 0%,rgba(255,255,255,0) 65%),
    radial-gradient(55% 45% at 85% 92%,rgba(236,226,203,.6) 0%,rgba(236,226,203,0) 70%),
    linear-gradient(146deg,#f6f1e7 0%,#e8ebf1 46%,#d3d9e4 100%)}
body::after{content:"";position:fixed;inset:-10%;z-index:0;pointer-events:none;
  background:radial-gradient(circle at 50% 52%,rgba(16,21,34,0) 38%,rgba(16,21,34,.2) 100%)}

#loader{position:fixed;inset:0;z-index:60;display:grid;place-items:center;color:#fff;
  background:radial-gradient(circle at 50% 28%,rgba(255,255,255,.12),rgba(255,255,255,0) 42%),
  linear-gradient(155deg,#1b2440 0%,#121a2c 52%,#070b14 100%);
  transition:opacity .85s cubic-bezier(.4,0,.2,1),visibility .85s}
#loader.gone{opacity:0;visibility:hidden}
.lw{width:min(420px,84vw);text-align:center}
.ring{position:relative;width:148px;height:148px;margin:0 auto 30px}
.ring svg{width:100%;height:100%;transform:rotate(-90deg)}
.ring .trk{fill:none;stroke:rgba(255,255,255,.1);stroke-width:2.5}
.ring .bar{fill:none;stroke:var(--cream);stroke-width:2.5;stroke-linecap:round;
  stroke-dasharray:4 7;transition:stroke-dashoffset .35s ease}
.ring .glow{fill:none;stroke:rgba(236,226,203,.26);stroke-width:7;filter:blur(5px);
  stroke-linecap:round;transition:stroke-dashoffset .35s ease}
.ring .mark{position:absolute;inset:0;display:grid;place-items:center}
.ring .mark svg{width:56px;height:56px;transform:none}
.lw h1{margin:0 0 10px;font-size:12.5px;font-weight:800;letter-spacing:.3em;
  text-transform:uppercase;color:rgba(236,226,203,.92)}
.lw .st{font-size:12.5px;color:rgba(255,255,255,.55);min-height:1.2em}
.lw .pc{margin-top:8px;font-size:11px;letter-spacing:.3em;color:rgba(255,255,255,.34);
  font-variant-numeric:tabular-nums}
.lw .err{display:none;margin:18px auto 0;max-width:330px;font-size:13px;line-height:1.55;color:rgba(255,255,255,.78)}
.lw .err b{display:block;margin-bottom:6px;color:#fff}
.lw .err button{margin-top:14px;padding:10px 20px;border:0;border-radius:999px;cursor:pointer;
  background:var(--cream);color:#1b2440;font-weight:800;font-size:13px;font-family:inherit}

.app{position:fixed;inset:0;z-index:2;display:grid;grid-template-rows:auto minmax(0,1fr) auto;
  padding:clamp(14px,2.4vw,30px) clamp(12px,3vw,40px) calc(clamp(14px,2.4vw,24px) + env(safe-area-inset-bottom));
  opacity:0;transition:opacity .9s ease .1s}
.app.in{opacity:1}
header{display:flex;align-items:center;justify-content:space-between;gap:16px;pointer-events:none}
.brand{display:flex;align-items:center;gap:12px;min-width:0}
.sigil{width:44px;height:44px;flex:0 0 auto;border-radius:15px;display:grid;place-items:center;
  background:rgba(255,255,255,.55);border:1px solid rgba(255,255,255,.85);
  box-shadow:0 12px 34px rgba(18,24,40,.1),inset 0 1px 0 rgba(255,255,255,.9)}
.sigil svg{width:25px;height:25px}
.brand .txt strong{display:block;font-size:13px;font-weight:800;letter-spacing:.19em;text-transform:uppercase;line-height:1}
.brand .txt span{display:block;margin-top:6px;font-size:11.5px;font-weight:700;color:var(--muted)}
.tip{padding:9px 15px;border-radius:999px;background:rgba(255,255,255,.5);border:1px solid rgba(255,255,255,.8);
  color:#5a6478;font-size:11px;font-weight:800;letter-spacing:.11em;text-transform:uppercase;
  box-shadow:0 12px 34px rgba(18,24,40,.07);transition:opacity .5s ease}
.tip.hide{opacity:0}

.stage-wrap{position:relative;min-height:0;border-radius:28px;overflow:hidden}
#stage{position:absolute;inset:0}
#stage canvas{width:100%;height:100%;display:block;cursor:grab;outline:none;touch-action:none}
#stage canvas:active{cursor:grabbing}
.debug{position:absolute;top:14px;left:14px;z-index:6;font:11px/1.5 ui-monospace,Menlo,Consolas,monospace;
  background:rgba(10,14,24,.78);color:#d8e0ee;padding:10px 12px;border-radius:12px;
  pointer-events:none;white-space:pre}

.dock{position:relative;z-index:3;width:min(600px,100%);margin:0 auto}
.card{position:relative;padding:9px;border-radius:28px;background:rgba(255,255,255,.58);
  border:1px solid rgba(255,255,255,.82);
  box-shadow:0 26px 80px rgba(18,24,40,.18),inset 0 1px 0 rgba(255,255,255,.95);
  backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px)}
#nameInput{position:relative;z-index:2;width:100%;height:72px;border:0;outline:0;border-radius:21px;
  padding:0 24px;background:rgba(255,255,255,.95);color:#10162a;
  box-shadow:inset 0 0 0 1px rgba(26,34,54,.08);
  font-family:"Aref Ruqaa","Rakkas",Tahoma,Arial,sans-serif;
  font-size:clamp(22px,5vw,30px);font-weight:700;line-height:1;direction:rtl;text-align:center;
  caret-color:var(--navy-2);transition:box-shadow .2s ease}
#nameInput::placeholder{color:#9aa2b4;opacity:1}
#nameInput:focus-visible{box-shadow:inset 0 0 0 2px rgba(43,58,90,.34),0 0 0 6px rgba(43,58,90,.08)}
.counter{position:absolute;left:26px;bottom:-21px;font-size:10.5px;font-weight:700;letter-spacing:.06em;
  color:var(--muted);opacity:0;transition:opacity .25s ease}
.counter.show{opacity:1}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}

@media (max-width:760px){
  .app{padding:12px 10px calc(12px + env(safe-area-inset-bottom))}
  .tip{display:none}
  .sigil{width:38px;height:38px;border-radius:13px}
  .brand .txt strong{font-size:11.5px;letter-spacing:.15em}
  .brand .txt span{font-size:10.5px}
  .stage-wrap{border-radius:22px}
  .card{border-radius:24px;padding:7px}
  #nameInput{border-radius:18px;height:62px}
  .ring{width:120px;height:120px}
}
@media (max-height:520px) and (orientation:landscape){#nameInput{height:52px;font-size:20px}.ring{width:96px;height:96px}}
@media (prefers-reduced-motion:reduce){.app,#loader,.tip,.counter,.ring .bar,.ring .glow{transition:none !important}}
</style>
</head>
<body>

<div id="loader" role="status" aria-live="polite">
  <div class="lw">
    <div class="ring" aria-hidden="true">
      <svg viewBox="0 0 148 148">
        <circle class="glow" id="glowRing" cx="74" cy="74" r="64" stroke-dasharray="402" stroke-dashoffset="402"></circle>
        <circle class="trk" cx="74" cy="74" r="64"></circle>
        <circle class="bar" id="barRing" cx="74" cy="74" r="64" stroke-dasharray="402" stroke-dashoffset="402"></circle>
      </svg>
      <div class="mark">
        <svg viewBox="0 0 64 64" fill="none">
          <path d="M14 39.5c8.5 8.2 29.5 8.2 38 0" stroke="#ece2cb" stroke-width="5" stroke-linecap="round"/>
          <path d="M19 39c.8-13.4 6.7-22 13-22s12.2 8.6 13 22" stroke="#ece2cb" stroke-width="5" stroke-linecap="round"/>
          <path d="M32 15v28" stroke="#bfa97c" stroke-width="3" stroke-linecap="round"/>
        </svg>
      </div>
    </div>
    <h1>Semi Seniors 26&#39;</h1>
    <div class="st" id="ldStatus">Preparing the cap</div>
    <div class="pc" id="ldPct">0%</div>
    <div class="err" id="ldErr">
      <b>The 3D viewer could not start.</b>
      Open the page over http or https, and make sure the browser supports WebGL.
      <div><button type="button" id="ldRetry">Try again</button></div>
    </div>
  </div>
</div>

<main class="app" id="app">
  <header>
    <div class="brand">
      <div class="sigil" aria-hidden="true">
        <svg viewBox="0 0 64 64" fill="none">
          <path d="M14 39.5c8.5 8.2 29.5 8.2 38 0" stroke="#141c2e" stroke-width="5" stroke-linecap="round"/>
          <path d="M19 39c.8-13.4 6.7-22 13-22s12.2 8.6 13 22" stroke="#141c2e" stroke-width="5" stroke-linecap="round"/>
          <path d="M32 15v28" stroke="#bfa97c" stroke-width="3" stroke-linecap="round"/>
        </svg>
      </div>
      <div class="txt">
        <strong>Semi Seniors 26&#39;</strong>
        <span>ASU Medicine cap preview</span>
      </div>
    </div>
    <div class="tip" id="tip">Drag to rotate</div>
  </header>
  <section class="stage-wrap" aria-label="Interactive 3D cap preview">
    <div id="stage"></div>
    <div class="debug" id="debug" hidden></div>
  </section>
  <section class="dock">
    <div class="card">
      <label for="nameInput" class="sr">Write your name in Arabic</label>
      <input id="nameInput" type="text" lang="ar" dir="rtl" maxlength="14"
             placeholder="اكتب اسمك" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done">
    </div>
    <div class="counter" id="counter">0 / 14</div>
  </section>
</main>

<script type="module">
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { DecalGeometry } from "three/addons/geometries/DecalGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const CFG = {
  maxChars: 14,
  thread:     "#f2e8d0",
  threadDeep: "#c6b183",
  navy:       0x33455f,
  navyDark:   0x1a2437,
  navyLight:  0x4d6286
};
const q = new URLSearchParams(location.search);
const FORCE_Q  = q.get("quality");
const DEBUG    = q.get("debug") === "1";
const SELFTEST = q.get("selftest") === "1";

function tierName(){
  if (FORCE_Q === "low" || FORCE_Q === "high") return FORCE_Q;
  const mem = navigator.deviceMemory || 4, cpu = navigator.hardwareConcurrency || 4;
  const small = Math.min(innerWidth, innerHeight) < 560;
  const mob = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  return (mem <= 3 || cpu <= 4 || (mob && small)) ? "low" : "high";
}
const TIER = tierName();
const T = TIER === "low"
  ? { crown:[80,44], brim:[64,22], shadow:false, dpr:1.5, fab:768,  bmp:384, dec:768 }
  : { crown:[144,80],brim:[104,34],shadow:true,  dpr:2,   fab:1280, bmp:640, dec:1280 };

const el = id => document.getElementById(id);
const stageEl = el("stage"), loaderEl = el("loader"), appEl = el("app");
const barRing = el("barRing"), glowRing = el("glowRing");
const ldStatus = el("ldStatus"), ldPct = el("ldPct"), ldErr = el("ldErr"), ldRetry = el("ldRetry");
const nameInput = el("nameInput"), counterEl = el("counter");
const tipEl = el("tip"), debugEl = el("debug");
if (DEBUG) debugEl.hidden = false;
ldRetry.addEventListener("click", () => location.reload());

let progress = 0;
function setProgress(p, label){
  progress = Math.max(0, Math.min(100, p));
  const off = 402 - 402 * progress / 100;
  barRing.style.strokeDashoffset = String(off);
  glowRing.style.strokeDashoffset = String(off);
  ldPct.textContent = Math.round(progress) + "%";
  if (label) ldStatus.textContent = label;
}
function showError(){ ldErr.style.display = "block"; ldStatus.style.display = "none"; ldPct.style.display = "none"; document.documentElement.dataset.capError = "1"; }
function hideLoader(){ loaderEl.classList.add("gone"); appEl.classList.add("in"); document.documentElement.dataset.capReady = "1"; setTimeout(() => loaderEl.remove(), 950); }

let renderer, scene, camera, controls, clock;
let capGroup, crown, frontDecal, sideDecal, baseY = 0;
let frames = 0, lastT = 0, fpsVal = 0;
window.__cap = {}; window.__capErrors = [];
window.addEventListener("error", e => window.__capErrors.push(String(e.message || e.error || "error")));
window.addEventListener("unhandledrejection", e => window.__capErrors.push(String(e.reason && e.reason.message || e.reason || "rejection")));

init();

function hasWebGL(){ try { const c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"))); } catch(e){ return false; } }

function init(){
  if (!hasWebGL()){ showError(); return; }
  try {
    renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true, powerPreference:"high-performance" });
  } catch(e){ showError(); return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, T.dpr));
  renderer.shadowMap.enabled = T.shadow;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  stageEl.appendChild(renderer.domElement);
  renderer.domElement.setAttribute("role","img");
  renderer.domElement.setAttribute("aria-label","3D cap, drag to rotate");
  renderer.domElement.tabIndex = 0;

  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xe7eaef, 7, 15);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.05).texture;

  camera = new THREE.PerspectiveCamera(33, 1, 0.05, 50);
  camera.position.set(2.5, 1.0, 3.3);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.075;
  controls.enablePan = false; controls.minDistance = 2.3; controls.maxDistance = 6;
  controls.maxPolarAngle = Math.PI * 0.66; controls.minPolarAngle = Math.PI * 0.2;
  controls.autoRotate = true; controls.autoRotateSpeed = 0.45;
  controls.target.set(0, 0.05, 0.08);
  controls.addEventListener("start", () => { controls.autoRotate = false; tipEl.classList.add("hide"); });

  addLights(); addGround();

  clock = new THREE.Clock();
  addEventListener("resize", onResize, { passive:true });
  addEventListener("orientationchange", () => setTimeout(onResize, 180));
  onResize();

  nameInput.addEventListener("input", onInput);
  nameInput.addEventListener("focus", () => controls.autoRotate = false);
  nameInput.addEventListener("keydown", e => { if (e.key === "Enter") nameInput.blur(); });

  setProgress(14, "Loading fonts");
  loadFonts().then(() => { setProgress(32, "Shaping the cap"); buildCap(); });

  renderer.setAnimationLoop(tick);
}

function loadFonts(){
  if (!document.fonts) return Promise.resolve();
  const want = ['700 160px "Aref Ruqaa"', '400 160px "Rakkas"', '800 60px "Manrope"'];
  return Promise.race([
    Promise.all(want.map(f => document.fonts.load(f).catch(()=>null))).then(() => document.fonts.ready),
    new Promise(r => setTimeout(r, 2500))
  ]);
}

function addLights(){
  scene.add(new THREE.AmbientLight(0xffffff, 0.34));
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8e99b5, 0.5));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(3.8, 5.6, 4.8);
  key.castShadow = T.shadow;
  if (T.shadow){
    key.shadow.mapSize.set(1536, 1536);
    const c = key.shadow.camera; c.near = 1; c.far = 15;
    c.left = -3.2; c.right = 3.2; c.top = 3.2; c.bottom = -3.2;
    key.shadow.bias = -0.0003; key.shadow.normalBias = 0.022;
  }
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xd8e5ff, 1.3); rim.position.set(-4, 2.2, -3.1); scene.add(rim);
  const warm = new THREE.PointLight(0xffe0b4, 1.15, 8); warm.position.set(-2, 1.1, 2.4); scene.add(warm);
}

function addGround(){
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(4.4, 64),
    new THREE.ShadowMaterial({ opacity: T.shadow ? 0.19 : 0 })
  );
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.95; floor.receiveShadow = T.shadow;
  scene.add(floor);
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(1.65, 2.05, 80),
    new THREE.MeshBasicMaterial({ color:0xffffff, transparent:true, opacity:0.16, side:THREE.DoubleSide })
  );
  halo.rotation.x = -Math.PI / 2; halo.position.y = -0.945; scene.add(halo);
}

function brimY(u, v){
  const forward = -0.30 - 0.42 * v;
  const curl    = -Math.pow(Math.abs(u), 1.75) * (0.15 + 0.26 * v);
  return forward + curl;
}
function brimW(v){ return 1.11 * (1 - 0.30 * v); }
function brimZ(v){ return 0.78 + 1.12 * v; }

function buildCap(){
  setProgress(42, "Weaving the fabric");
  const fabric = fabricTex(T.fab);
  fabric.colorSpace = THREE.SRGBColorSpace;
  fabric.wrapS = fabric.wrapT = THREE.RepeatWrapping;
  fabric.repeat.set(2.4, 2.0);
  const bump = bumpTex(T.bmp);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(5.4, 4.2);

  const matCrown = new THREE.MeshStandardMaterial({ color: CFG.navy, map: fabric, bumpMap: bump, bumpScale: 0.05, roughness: 0.9, metalness: 0, envMapIntensity: 0.6 });
  const matDark  = new THREE.MeshStandardMaterial({ color: CFG.navyDark, map: fabric, bumpMap: bump, bumpScale: 0.04, roughness: 0.96, metalness: 0, envMapIntensity: 0.4 });

  capGroup = new THREE.Group();
  capGroup.rotation.y = -0.52;

  setProgress(54, "Shaping the crown");
  crown = makeCrown(matCrown);
  capGroup.add(crown);

  setProgress(64, "Curving the brim");
  capGroup.add(makeBrimTop(matCrown));
  capGroup.add(makeBrimUnder(matDark));
  capGroup.add(makeBrimEdge(matDark));

  setProgress(72, "Adding stitches");
  addButton(matCrown);
  addSeams();
  addSweatband();
  addBrimStitch();
  addEyelets();
  addStrap(matDark);

  scene.add(capGroup);
  frameObject(capGroup);

  setProgress(84, "Embroidering the emblem");
  placeFrontEmblem();
  applyName();

  setProgress(100, "Ready");
  setTimeout(hideLoader, 400);
}

function makeCrown(mat){
  const g = new THREE.SphereGeometry(1, T.crown[0], T.crown[1](https://docs.github.com/en/desktop/installing-and-authenticating-to-github-desktop/installing-github-desktop?platform=windows), 0, Math.PI*2, 0, Math.PI*0.615);
  const p = g.attributes.position; const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++){
    v.fromBufferAttribute(p, i);
    const front = Math.max(0, v.z), back = Math.max(0, -v.z);
    v.x *= 1.075 - Math.abs(v.x) * 0.028;
    v.y *= 0.925 - front * 0.035 + back * 0.012;
    v.z *= 1.05 + front * 0.055;
    const a = Math.atan2(v.x, v.z);
    v.multiplyScalar(1 + Math.cos(a * 3) * 0.006);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.scale.set(1.08, 1, 1.08); m.position.y = -0.05;
  m.castShadow = T.shadow; m.receiveShadow = T.shadow;
  m.name = "Crown";
  return m;
}
function makeBrimTop(mat){
  const [su, sv] = T.brim; const pos = [], uv = [], idx = [];
  for (let j = 0; j <= sv; j++){
    const v = j / sv;
    for (let i = 0; i <= su; i++){
      const u = i / su * 2 - 1;
      pos.push(u * brimW(v), brimY(u, v), brimZ(v));
      uv.push((u + 1) / 2, v);
    }
  }
  for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++){
    const a = j*(su+1)+i, b = a+1, c = a+su+1, d = c+1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.castShadow = T.shadow; m.receiveShadow = T.shadow;
  return m;
}
function makeBrimUnder(mat){
  const [su0, sv0] = T.brim; const su = Math.round(su0*0.8), sv = Math.round(sv0*0.8);
  const pos = [], idx = [];
  for (let j = 0; j <= sv; j++){
    const v = j / sv;
    for (let i = 0; i <= su; i++){
      const u = i / su * 2 - 1;
      pos.push(u * brimW(v) * 0.985, brimY(u, v) - 0.034, brimZ(v) * 0.995);
    }
  }
  for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++){
    const a = j*(su+1)+i, b = a+1, c = a+su+1, d = c+1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.castShadow = T.shadow; m.receiveShadow = T.shadow;
  return m;
}
function makeBrimEdge(mat){
  const su = T.brim[0]; const pos = [], idx = [];
  for (let i = 0; i <= su; i++){
    const u = i / su * 2 - 1; const v = 1;
    pos.push(u * brimW(v), brimY(u, v), brimZ(v));
    pos.push(u * brimW(v) * 0.985, brimY(u, v) - 0.034, brimZ(v) * 0.995);
  }
  for (let i = 0; i < su; i++){
    const a = i*2, b = a+1, c = a+2, d = a+3;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.castShadow = T.shadow; return m;
}
function addButton(mat){
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.088, 24, 14), mat);
  b.position.set(0, 0.92, -0.02); b.scale.set(1, 0.46, 1); b.castShadow = T.shadow;
  capGroup.add(b);
}
function addSeams(){
  const mat = new THREE.MeshStandardMaterial({ color: CFG.navyLight, roughness:1, transparent:true, opacity:0.5 });
  [-120, -60, 0, 60, 120, 180].forEach(deg => {
    const r = THREE.MathUtils.degToRad(deg);
    const sx = Math.sin(r), cz = Math.cos(r);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.89, -0.02),
      new THREE.Vector3(sx*0.25, 0.63, cz*0.25),
      new THREE.Vector3(sx*0.57, 0.31, cz*0.57),
      new THREE.Vector3(sx*0.9, -0.07, cz*0.97),
      new THREE.Vector3(sx*1.03, -0.3, cz*1.07)
    ]);
    capGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.0075, 6, false), mat));
  });
}
function addSweatband(){
  const pts = [];
  for (let i = 0; i <= 96; i++){
    const t = i / 96 * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(t) * 1.085, -0.325, Math.sin(t) * 0.985));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  capGroup.add(new THREE.Mesh(
    new THREE.TubeGeometry(curve, 112, 0.0065, 6, true),
    new THREE.MeshStandardMaterial({ color:0xb9ab85, roughness:0.85, transparent:true, opacity:0.55 })
  ));
}
function addBrimStitch(){
  const mat = new THREE.MeshBasicMaterial({ color:0xbfae83, transparent:true, opacity:0.55 });
  for (let r = 0; r < 5; r++){
    const v = 0.14 + r * 0.16;
    const pts = [];
    for (let i = 0; i <= 56; i++){
      const u = i / 56 * 2 - 1;
      pts.push(new THREE.Vector3(u * brimW(v) * 0.985, brimY(u, v) + 0.009, brimZ(v)));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    capGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 56, 0.0045, 5, false), mat));
  }
}
function addEyelets(){
  const h = new THREE.MeshStandardMaterial({ color:0x0a0f1a, roughness:0.9 });
  const r = new THREE.MeshStandardMaterial({ color: CFG.navyLight, roughness:0.95 });
  [[-30,.40],[30,.40],[-90,.34],[90,.34],[-150,.29],[150,.29]].forEach(([deg, yf]) => {
    const rad = THREE.MathUtils.degToRad(deg);
    const x = Math.sin(rad) * 1.0, z = Math.cos(rad) * 1.06, y = 0.17 + yf * 0.3;
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.034, 18), h);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.034, 0.047, 18), r);
    hole.position.set(x, y, z); ring.position.copy(hole.position);
    hole.lookAt(0, y + 0.08, 0); ring.lookAt(0, y + 0.08, 0);
    capGroup.add(hole, ring);
  });
}
function addStrap(mat){
  const s = new THREE.Mesh(
    new THREE.CylinderGeometry(1.075, 1.075, 0.075, 28, 1, true, Math.PI*0.72, Math.PI*0.56), mat
  );
  s.scale.z = 0.93; s.position.y = -0.17; s.castShadow = T.shadow;
  capGroup.add(s);
  const buckle = new THREE.Mesh(
    new THREE.TorusGeometry(0.048, 0.011, 8, 18),
    new THREE.MeshStandardMaterial({ color:0xa8824d, metalness:0.85, roughness:0.38 })
  );
  buckle.position.set(0.14, -0.17, -1.02); buckle.rotation.x = Math.PI / 2;
  capGroup.add(buckle);
}

function surfaceHit(origin, dir){
  if (!crown) return null;
  crown.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  ray.set(origin, dir.clone().normalize());
  const hit = ray.intersectObject(crown, false)[0];
  if (!hit) return null;
  const n = hit.face.normal.clone().transformDirection(crown.matrixWorld).normalize();
  const o = new THREE.Object3D(); o.position.copy(hit.point); o.lookAt(hit.point.clone().add(n));
  return { point: hit.point.clone(), euler: o.rotation.clone() };
}

function placeFrontEmblem(){
  const hit = surfaceHit(new THREE.Vector3(0, 0.5, 3.6), new THREE.Vector3(0, -0.2, -1));
  if (!hit) return;
  const tex = emblemTexture(T.dec); tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new DecalGeometry(crown, hit.point, hit.euler, new THREE.Vector3(0.95, 0.8, 0.62));
  frontDecal = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: tex, transparent: true, roughness: 0.72, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false
  }));
  frontDecal.renderOrder = 2; capGroup.add(frontDecal);
}

const nameCanvas = document.createElement("canvas"); nameCanvas.width = 1536; nameCanvas.height = 512;
const nameCtx = nameCanvas.getContext("2d");
const normCanvas = document.createElement("canvas"); normCanvas.width = 768; normCanvas.height = 256;
const normCtx = normCanvas.getContext("2d", { willReadFrequently:true });
const nameTex = new THREE.CanvasTexture(nameCanvas); nameTex.colorSpace = THREE.SRGBColorSpace; nameTex.anisotropy = 8;
const normTex = new THREE.CanvasTexture(normCanvas); normTex.anisotropy = 8;

let sideAnchor = null, typeTimer = null, lastTextWidth = 0;

function onInput(){
  const clean = sanitize(nameInput.value);
  if (clean !== nameInput.value){
    const p = nameInput.selectionStart;
    nameInput.value = clean;
    try { nameInput.setSelectionRange(p, p); } catch(e){}
  }
  counterEl.textContent = clean.length + " / " + CFG.maxChars;
  counterEl.classList.toggle("show", clean.length > 0);
  controls.autoRotate = false;
  clearTimeout(typeTimer);
  typeTimer = setTimeout(applyName, 80);
}
function sanitize(v){
  return v.replace(/[^\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\s]/g, "")
          .replace(/\s{2,}/g, " ")
          .slice(0, CFG.maxChars);
}
function applyName(){
  const text = (nameInput.value || "").trim();
  drawName(text); buildNormal();
  nameTex.needsUpdate = true; normTex.needsUpdate = true;
  if (sideDecal){ capGroup.remove(sideDecal); sideDecal.geometry.dispose(); sideDecal.material.dispose(); sideDecal = null; }
  if (!text || !crown) return;
  if (!sideAnchor) sideAnchor = surfaceHit(new THREE.Vector3(3.6, 0.22, 0.28), new THREE.Vector3(-1, -0.03, 0));
  if (!sideAnchor) return;
  const ratio = Math.min(1, lastTextWidth / (nameCanvas.width * 0.84));
  const w = THREE.MathUtils.clamp(0.26 + ratio * 0.6, 0.26, 0.84);
  const geo = new DecalGeometry(crown, sideAnchor.point, sideAnchor.euler, new THREE.Vector3(w, w / 3, 0.52));
  sideDecal = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: nameTex, normalMap: normTex, normalScale: new THREE.Vector2(0.85, 0.85),
    transparent: true, roughness: 0.68, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false
  }));
  sideDecal.renderOrder = 3; sideDecal.name = "NameDecal"; capGroup.add(sideDecal);
}

function drawName(text){
  const W = nameCanvas.width, H = nameCanvas.height;
  nameCtx.clearRect(0, 0, W, H); lastTextWidth = 0;
  if (!text) return;
  const safeW = W * 0.84, cy = H * 0.52;
  const stack = '"Aref Ruqaa","Rakkas",Tahoma,Arial,sans-serif';
  nameCtx.direction = "rtl"; nameCtx.textAlign = "center"; nameCtx.textBaseline = "middle";
  let size = 330; nameCtx.font = "700 " + size + "px " + stack;
  while (nameCtx.measureText(text).width > safeW && size > 80){
    size -= 6; nameCtx.font = "700 " + size + "px " + stack;
  }
  lastTextWidth = nameCtx.measureText(text).width;
  nameCtx.shadowColor = "rgba(8,12,22,.6)";
  nameCtx.shadowBlur = Math.max(8, size * 0.05);
  nameCtx.shadowOffsetX = Math.max(2, size * 0.012);
  nameCtx.shadowOffsetY = Math.max(3, size * 0.018);
  nameCtx.lineJoin = "round"; nameCtx.lineCap = "round";
  nameCtx.strokeStyle = "rgba(12,17,28,.55)";
  nameCtx.lineWidth = Math.max(8, size * 0.058);
  nameCtx.strokeText(text, W/2, cy);
  nameCtx.shadowColor = "transparent";
  nameCtx.fillStyle = CFG.thread;
  nameCtx.fillText(text, W/2, cy);
  nameCtx.strokeStyle = "rgba(170,146,99,.5)";
  nameCtx.lineWidth = Math.max(2, size * 0.016);
  nameCtx.strokeText(text, W/2, cy);
  nameCtx.save();
  nameCtx.translate(0, -Math.max(1.5, size * 0.012));
  nameCtx.strokeStyle = "rgba(255,248,226,.42)";
  nameCtx.lineWidth = Math.max(1.4, size * 0.011);
  nameCtx.strokeText(text, W/2, cy);
  nameCtx.restore();
  nameCtx.save();
  nameCtx.globalCompositeOperation = "source-atop";
  nameCtx.lineWidth = 1.3; nameCtx.strokeStyle = "rgba(0,0,0,.22)";
  for (let x = -H; x < W + H; x += 7){ nameCtx.beginPath(); nameCtx.moveTo(x, 0); nameCtx.lineTo(x + H, H); nameCtx.stroke(); }
  nameCtx.strokeStyle = "rgba(255,255,255,.14)";
  for (let x = -H; x < W + H; x += 7){ nameCtx.beginPath(); nameCtx.moveTo(x + 2.4, 0); nameCtx.lineTo(x + H + 2.4, H); nameCtx.stroke(); }
  nameCtx.restore();
}
function buildNormal(){
  const W = normCanvas.width, H = normCanvas.height;
  normCtx.clearRect(0, 0, W, H);
  normCtx.drawImage(nameCanvas, 0, 0, W, H);
  const src = normCtx.getImageData(0, 0, W, H);
  const out = normCtx.createImageData(W, H);
  const d = src.data, o = out.data;
  const A = (x, y) => { x = x<0?0:(x>=W?W-1:x); y = y<0?0:(y>=H?H-1:y); return d[(y*W+x)*4+3]/255; };
  const K = 2.3;
  for (let y = 0; y < H; y++){
    for (let x = 0; x < W; x++){
      const tl=A(x-1,y-1),tc=A(x,y-1),tr=A(x+1,y-1);
      const ml=A(x-1,y),               mr=A(x+1,y);
      const bl=A(x-1,y+1),bc=A(x,y+1),br=A(x+1,y+1);
      const gx = (tr+2*mr+br) - (tl+2*ml+bl);
      const gy = (bl+2*bc+br) - (tl+2*tc+tr);
      const nx = -gx*K, ny = -gy*K, nz = 1, len = Math.hypot(nx,ny,nz) || 1;
      const i = (y*W+x)*4;
      o[i]   = ((nx/len)*0.5 + 0.5) * 255;
      o[i+1] = ((ny/len)*0.5 + 0.5) * 255;
      o[i+2] = ((nz/len)*0.5 + 0.5) * 255;
      o[i+3] = 255;
    }
  }
  normCtx.putImageData(out, 0, 0);
}

function emblemTexture(RES){
  const c = document.createElement("canvas"); c.width = c.height = RES;
  const x = c.getContext("2d"); const s = RES/1024;
  x.save(); x.translate(RES/2, RES/2 + 24*s); x.scale(s, s); x.rotate(-0.035);
  x.save(); x.strokeStyle = CFG.threadDeep; x.lineCap = "round"; x.lineJoin = "round";
  x.lineWidth = 10;
  x.beginPath(); x.moveTo(82,-258); x.bezierCurveTo(132,-198,172,-138,152,-68); x.stroke();
  x.beginPath(); x.moveTo(62,-258); x.bezierCurveTo(12,-198,-18,-138,-8,-78); x.stroke();
  x.lineWidth = 12;
  x.beginPath(); x.moveTo(62,-258); x.lineTo(97,-290); x.stroke();
  x.beginPath(); x.moveTo(82,-258); x.lineTo(117,-290); x.stroke();
  x.lineWidth = 11;
  x.beginPath(); x.moveTo(152,-68);
  x.bezierCurveTo(182,42,92,152,-38,182);
  x.bezierCurveTo(-178,212,-298,142,-338,62); x.stroke();
  x.beginPath(); x.arc(-356,37,33,0,Math.PI*2); x.stroke();
  x.fillStyle = CFG.threadDeep; x.beginPath(); x.arc(-356,37,15,0,Math.PI*2); x.fill();
  x.restore();
  x.save(); x.strokeStyle = CFG.threadDeep; x.globalAlpha = 0.88; x.lineWidth = 7;
  x.beginPath(); x.ellipse(0,0,328,124,-0.08,0,Math.PI*2); x.stroke();
  x.globalAlpha = 0.7; x.lineWidth = 5;
  x.beginPath(); x.ellipse(0,0,338,134,0.22,0,Math.PI*2); x.stroke();
  x.restore();
  x.save(); x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = CFG.thread;
  x.shadowColor = "rgba(0,0,0,.42)"; x.shadowBlur = 5; x.shadowOffsetX = 2; x.shadowOffsetY = 3;
  x.font = '800 60px Manrope, Arial, sans-serif'; x.fillText("SEMI", -176, -92);
  x.font = '800 126px Manrope, Arial, sans-serif'; x.fillText("SENIORS", 0, 10);
  x.shadowColor = "transparent";
  x.strokeStyle = CFG.thread; x.lineWidth = 5;
  x.beginPath(); x.moveTo(-82,80); x.lineTo(-32,80); x.stroke();
  x.beginPath(); x.moveTo(32,80); x.lineTo(82,80); x.stroke();
  x.shadowColor = "rgba(0,0,0,.42)"; x.shadowBlur = 5; x.shadowOffsetX = 2; x.shadowOffsetY = 3;
  x.font = '800 54px Manrope, Arial, sans-serif'; x.fillText("26'", 0, 82);
  x.font = '800 70px Manrope, Arial, sans-serif'; x.fillText("ASU", 0, 174);
  x.restore();
  x.save(); x.fillStyle = CFG.threadDeep; x.globalAlpha = 0.95;
  [[-288,-42,14],[-248,70,10],[258,130,13],[298,30,11],[-140,200,10],[150,208,12],[62,-140,8],[-78,-168,9]]
    .forEach(([sx,sy,r]) => sparkle(x,sx,sy,r));
  x.restore();
  x.restore();
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
function sparkle(x, cx, cy, r){
  x.save(); x.translate(cx, cy);
  x.beginPath();
  for (let i = 0; i < 4; i++){ x.rotate(Math.PI/2); x.moveTo(0,0);
    x.quadraticCurveTo(r*0.24,r*0.24,0,r); x.quadraticCurveTo(-r*0.24,r*0.24,0,0); }
  x.fill(); x.restore();
}

function fabricTex(S){
  const c = document.createElement("canvas"); c.width = c.height = S;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0,0,S,S);
  g.addColorStop(0,"#4a5f82"); g.addColorStop(0.42,"#33455f"); g.addColorStop(1,"#1e2941");
  x.fillStyle = g; x.fillRect(0,0,S,S);
  x.globalCompositeOperation = "screen";
  for (let i = 0; i < 120; i++){
    const r = 30 + Math.random() * S * 0.18;
    const cx = Math.random() * S, cy = Math.random() * S;
    const rg = x.createRadialGradient(cx,cy,0,cx,cy,r);
    rg.addColorStop(0,"rgba(255,255,255,"+(0.05+Math.random()*0.07)+")");
    rg.addColorStop(1,"rgba(255,255,255,0)");
    x.fillStyle = rg; x.beginPath(); x.arc(cx,cy,r,0,Math.PI*2); x.fill();
  }
  x.globalCompositeOperation = "multiply";
  for (let i = 0; i < 140; i++){
    const r = 20 + Math.random() * S * 0.12;
    const cx = Math.random() * S, cy = Math.random() * S;
    const rg = x.createRadialGradient(cx,cy,0,cx,cy,r);
    rg.addColorStop(0,"rgba(9,14,26,"+(0.04+Math.random()*0.08)+")");
    rg.addColorStop(1,"rgba(0,0,0,0)");
    x.fillStyle = rg; x.beginPath(); x.arc(cx,cy,r,0,Math.PI*2); x.fill();
  }
  x.globalCompositeOperation = "screen";
  const fib = Math.round(S*S/48);
  for (let i = 0; i < fib; i++){
    const px = Math.random()*S, py = Math.random()*S;
    const len = 4 + Math.random() * S * 0.03;
    x.strokeStyle = "rgba(255,255,255,"+(Math.random()*0.075)+")";
    x.lineWidth = Math.random() * 0.9 + 0.2;
    x.beginPath(); x.moveTo(px,py); x.lineTo(px+len, py+(Math.random()-0.5)*3); x.stroke();
  }
  x.globalCompositeOperation = "source-over";
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
function bumpTex(S){
  const c = document.createElement("canvas"); c.width = c.height = S;
  const x = c.getContext("2d");
  x.fillStyle = "#777"; x.fillRect(0,0,S,S);
  x.globalAlpha = 0.3;
  for (let i = -S; i < S*2; i += 5){
    x.strokeStyle = (i%10===0) ? "#a2a2a2" : "#5a5a5a"; x.lineWidth = 2;
    x.beginPath(); x.moveTo(i,0); x.lineTo(i+S,S); x.stroke();
  }
  x.globalAlpha = 0.16;
  for (let y = 0; y < S; y += 4){
    x.strokeStyle = (y%8===0) ? "#9a9a9a" : "#606060"; x.lineWidth = 1;
    x.beginPath(); x.moveTo(0,y); x.lineTo(S, y+Math.sin(y*0.08)*2); x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

function frameObject(obj){
  const b0 = new THREE.Box3().setFromObject(obj);
  const size = b0.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  obj.scale.multiplyScalar(0.62 / maxDim);
  obj.updateMatrixWorld(true);
  const b1 = new THREE.Box3().setFromObject(obj);
  obj.position.sub(b1.getCenter(new THREE.Vector3()));
  obj.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(obj);
  obj.position.y -= b2.min.y + 0.3; baseY = obj.position.y;
  obj.updateMatrixWorld(true);
  fitCamera();
}
function fitCamera(){
  if (!capGroup) return;
  const box = new THREE.Box3().setFromObject(capGroup);
  const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const radius = Math.max(sz.x, sz.y, sz.z) * 0.5;
  const narrow = innerWidth < 760; const pad = narrow ? 2.65 : 2.25;
  const dist = (radius / Math.sin(THREE.MathUtils.degToRad(camera.fov)/2)) * pad;
  controls.target.copy(c);
  controls.minDistance = dist * 0.62; controls.maxDistance = dist * 1.9;
  camera.position.set(c.x + dist*0.52, c.y + radius*0.85, c.z + dist*0.8);
  camera.near = Math.max(0.01, dist/80); camera.far = dist*40;
  camera.updateProjectionMatrix(); controls.update();
}
function onResize(){
  if (!renderer) return;
  const r = stageEl.getBoundingClientRect();
  const w = Math.max(1, r.width), h = Math.max(1, r.height);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, T.dpr));
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (capGroup) fitCamera();
}
function tick(){
  const t = clock.getElapsedTime();
  if (capGroup){
    capGroup.position.y = baseY + Math.sin(t*1.15) * 0.004;
    capGroup.rotation.z = Math.sin(t*0.75) * 0.004;
  }
  controls.update();
  renderer.render(scene, camera);
  frames++;
  if (t - lastT > 0.5){
    fpsVal = Math.round(frames / (t - lastT)); frames = 0; lastT = t;
    window.__cap.fps = fpsVal;
    if (DEBUG){
      const i = renderer.info;
      debugEl.textContent = "fps        "+fpsVal+"\nquality    "+TIER+"\ndraw calls "+i.render.calls+"\ntriangles  "+i.render.triangles;
    }
  }
}

Object.assign(window.__cap, {
  get ready(){ return document.documentElement.dataset.capReady === "1"; },
  get tier(){ return TIER; },
  get progress(){ return progress; },
  get triangles(){ return renderer ? renderer.info.render.triangles : 0; },
  get drawCalls(){ return renderer ? renderer.info.render.calls : 0; },
  get pixelRatio(){ return renderer ? renderer.getPixelRatio() : 0; },
  get hasSideDecal(){ return !!sideDecal; },
  get hasFrontDecal(){ return !!frontDecal; },
  get errors(){ return window.__capErrors.slice(); },
  nameAlphaAt(fx, fy){
    const x = Math.round(nameCanvas.width * fx), y = Math.round(nameCanvas.height * fy);
    return nameCtx.getImageData(x, y, 1, 1).data[3](https://github.com/github);
  },
  decalWidth(){
    if (!sideDecal) return 0;
    sideDecal.geometry.computeBoundingBox();
    const b = sideDecal.geometry.boundingBox; return b ? (b.max.x - b.min.x) : 0;
  },
  sideDecalOnLeft(){
    if (!sideDecal) return false;
    sideDecal.geometry.computeBoundingBox();
    const c = sideDecal.geometry.boundingBox.getCenter(new THREE.Vector3());
    sideDecal.localToWorld(c); return c.x > 0;
  },
  brimDownward(){ return brimY(1,1) < brimY(0,0) && brimY(0.5,0.5) < brimY(0,0.5); },
  sanitize
});

if (SELFTEST){
  const wait = setInterval(() => {
    if (!window.__cap.ready) return;
    clearInterval(wait); setTimeout(runSelfTest, 500);
  }, 150);
}
function runSelfTest(){
  const R = [], ok = (n, c, note) => R.push({ n, p: !!c, note: note || "" });
  ok("three loaded", typeof THREE.Scene === "function", THREE.REVISION);
  ok("scene populated", scene.children.length > 3);
  ok("cap present", !!capGroup);
  ok("crown built", !!crown);
  ok("brim curves down at edges", window.__cap.brimDownward());
  ok("pixel ratio capped", renderer.getPixelRatio() <= 2.001);
  ok("sanitizer keeps arabic", sanitize("محمد") === "محمد");
  ok("sanitizer strips latin", sanitize("Ali99محمد") === "محمد");
  ok("sanitizer caps length", sanitize("محمدمحمدمحمدمحمدمحمد").length <= CFG.maxChars);
  drawName("محمد"); ok("name canvas has ink", window.__cap.nameAlphaAt(0.5,0.52) > 0);
  drawName(""); ok("clear erases canvas", window.__cap.nameAlphaAt(0.5,0.52) === 0);
  nameInput.value = "محمد"; onInput(); applyName();
  ok("side decal appears", window.__cap.hasSideDecal);
  ok("decal on wearer left", window.__cap.sideDecalOnLeft());
  nameInput.value = ""; onInput(); applyName();
  ok("empty removes decal", !window.__cap.hasSideDecal);
  ok("fps above 20", (window.__cap.fps || 60) >= 20, "fps "+window.__cap.fps);
  ok("no runtime errors", window.__capErrors.length === 0);
  renderReport(R);
}
function renderReport(R){
  const pass = R.filter(r => r.p).length;
  const box = document.createElement("div");
  box.id = "selftestReport";
  box.dataset.pass = String(pass); box.dataset.total = String(R.length);
  box.style.cssText = "position:fixed;inset:0;z-index:999;overflow:auto;padding:28px;background:#0b0f18;color:#e7ecf6;font:13px/1.6 ui-monospace,Menlo,Consolas,monospace";
  box.innerHTML = '<h2 style="margin:0 0 4px;font-family:Manrope,sans-serif">Self-test report</h2>'+
    '<p style="margin:0 0 18px;opacity:.7">'+pass+" / "+R.length+" passed</p>"+
    R.map(r => '<div style="padding:8px 10px;border-radius:8px;margin-bottom:6px;background:'+(r.p?"rgba(62,207,142,.12)":"rgba(232,93,93,.14)")+';border-left:4px solid '+(r.p?"#3ecf8e":"#e85d5d")+'"><b style="color:'+(r.p?"#3ecf8e":"#e85d5d")+'">'+(r.p?"PASS":"FAIL")+"</b> &nbsp;"+r.n+(r.note?' <span style="opacity:.6">— '+r.note+"</span>":"")+"</div>").join("")+
    '<button id="closeReport" style="margin-top:18px;padding:10px 18px;border:0;border-radius:999px;background:#ece2cb;color:#1b2440;font-weight:800;cursor:pointer">Close</button>';
  document.body.appendChild(box);
  box.querySelector("#closeReport").onclick = () => box.remove();
  console.table(R);
}
</script>
</body>
</html>
INDEX_HTML

# ---------------------------------------------------------------------------
cat > .nojekyll <<'NOJEKYLL'
NOJEKYLL

# ---------------------------------------------------------------------------
cat > robots.txt <<'ROBOTS'
User-agent: *
Allow: /
ROBOTS

# ---------------------------------------------------------------------------
cat > 404.html <<'NOT_FOUND'
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page not found — Semi Seniors 26'</title>
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@600;800&display=swap" rel="stylesheet">
<style>
  html,body{margin:0;height:100%}
  body{display:grid;place-items:center;font-family:Manrope,system-ui,sans-serif;color:#121726;
    background:linear-gradient(146deg,#f6f1e7 0%,#e8ebf1 46%,#d3d9e4 100%)}
  .box{max-width:440px;text-align:center;padding:40px 28px;border-radius:24px;
    background:rgba(255,255,255,.72);border:1px solid rgba(255,255,255,.85);
    box-shadow:0 30px 90px rgba(18,24,40,.15)}
  .tag{font-size:11.5px;font-weight:800;letter-spacing:.24em;text-transform:uppercase;color:#6f798f;margin-bottom:10px}
  h1{margin:0 0 10px;font-size:30px}
  p{margin:0 0 24px;color:#3c4662;line-height:1.55}
  a{display:inline-block;padding:12px 24px;border-radius:999px;background:#141c2e;color:#fff;
    text-decoration:none;font-weight:800;letter-spacing:.04em}
  a:hover{background:#2b3a5a}
</style>
</head>
<body>
  <div class="box">
    <div class="tag">Semi Seniors 26&#39;</div>
    <h1>Page not found</h1>
    <p>That link does not exist. Head back to the cap preview.</p>
    <a href="./">Back to the cap</a>
  </div>
</body>
</html>
NOT_FOUND

# ---------------------------------------------------------------------------
cat > .gitignore <<'GITIGNORE'
node_modules/
playwright-report/
test-results/
blob-report/
.env
.env.*
.DS_Store
Thumbs.db
.vscode/
.idea/
*.log
*.tmp
GITIGNORE

# ---------------------------------------------------------------------------
cat > README.md <<'README'
# Semi Seniors 26' — Cap Preview

Interactive 3D preview of the Semi Seniors 26' cohort cap for the Faculty of
Medicine, Ain Shams University. Students type their name in Arabic and watch
it appear as embroidery on the wearer's left side, in real time.

**Live site:** `https://USERNAME.github.io/REPO/`

## What it does

- Renders a washed navy six-panel dad cap with a pre-curved brim, panel seams,
  stitched eyelets, sweatband, back strap and brass buckle
- Projects the SEMI SENIORS 26' ASU emblem onto the curved front panel as an
  embroidery decal that follows the fabric
- Writes the typed Arabic name onto the wearer's left side as cream satin
  embroidery with a generated normal map so the thread catches light
- Adapts to the device: low-memory phones get lighter geometry and no shadows,
  desktops get the full-detail model with soft shadows
- No build step, no server, no API keys

## Deploy

1. Push this repository to `main` on GitHub.
2. Open **Settings → Pages**. Set **Source** to **GitHub Actions**.
3. The included workflow builds, tests and deploys on every push.

## Local testing

npm install
npx playwright install --with-deps chromium
npm test

## URL options

| URL | Effect |
|---|---|
| `/` | Normal site |
| `/?selftest=1` | 15 in-page assertions with a pass/fail report |
| `/?debug=1` | Live FPS, draw calls, triangles |
| `/?quality=low` | Force the mobile quality tier |
| `/?quality=high` | Force the desktop quality tier |

## Credits

- 3D engine: three.js r184 (MIT) via jsDelivr
- Arabic calligraphy: Aref Ruqaa and Rakkas (SIL OFL) via Google Fonts
- UI type: Manrope (SIL OFL)

## Licence

MIT.
README

# ---------------------------------------------------------------------------
cat > package.json <<'PACKAGE'
{
  "name": "semi-seniors-26-cap-preview",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "start": "serve . -p 4173",
    "test": "playwright test --project=desktop-chrome",
    "test:all": "playwright test",
    "test:ui": "playwright test --ui",
    "report": "playwright show-report"
  },
  "devDependencies": {
    "@playwright/test": "^1.49.0",
    "serve": "^14.2.4"
  },
  "license": "MIT"
}
PACKAGE

# ---------------------------------------------------------------------------
cat > playwright.config.js <<'PWCONFIG'
import { defineConfig, devices } from "@playwright/test";
const PORT = 4173;
export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["html"], ["list"]] : "list",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure"
  },
  projects: [
    { name: "desktop-chrome",  use: { ...devices["Desktop Chrome"] } },
    { name: "desktop-firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "mobile-android",  use: { ...devices["Pixel 7"] } }
  ],
  webServer: {
    command: `npx serve . -p ${PORT} --no-clipboard -s`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000
  }
});
PWCONFIG

# ---------------------------------------------------------------------------
cat > tests/cap.spec.js <<'TESTS'
import { test, expect } from "@playwright/test";

async function open(page, query = ""){
  const errs = [];
  page.on("pageerror", e => errs.push(e.message));
  page.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto("/" + query, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.documentElement.dataset.capReady === "1", null, { timeout: 45_000 });
  await page.waitForFunction(() => window.__cap && window.__cap.ready, null, { timeout: 10_000 });
  return errs;
}

async function type(page, value){
  const input = page.locator("#nameInput");
  await input.fill(value);
  await page.waitForTimeout(220);
  return input;
}

test("loads with correct title and language", async ({ page }) => {
  await open(page);
  await expect(page).toHaveTitle(/Semi Seniors 26/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("loader completes and the app appears", async ({ page }) => {
  await open(page);
  await expect(page.locator("#loader")).toHaveCount(0);
  await expect(page.locator("#app")).toHaveClass(/in/);
});

test("WebGL canvas renders the cap", async ({ page }) => {
  await open(page);
  const canvas = page.locator("#stage canvas");
  await expect(canvas).toBeVisible();
  const state = await page.evaluate(() => ({ t: window.__cap.triangles, d: window.__cap.drawCalls, pr: window.__cap.pixelRatio }));
  expect(state.t).toBeGreaterThan(0);
  expect(state.d).toBeGreaterThan(0);
  expect(state.pr).toBeLessThanOrEqual(2.01);
});

test("no runtime errors during boot", async ({ page }) => {
  const errs = await open(page);
  expect(errs).toEqual([]);
  expect(await page.evaluate(() => window.__cap.errors)).toEqual([]);
});

test("input is RTL, Arabic, limited to 14 characters", async ({ page }) => {
  await open(page);
  const input = page.locator("#nameInput");
  await expect(input).toHaveAttribute("dir", "rtl");
  await expect(input).toHaveAttribute("lang", "ar");
  await expect(input).toHaveAttribute("maxlength", "14");
});

test("accepts Arabic text", async ({ page }) => {
  await open(page);
  const input = await type(page, "محمد");
  await expect(input).toHaveValue("محمد");
});

test("strips latin letters and digits", async ({ page }) => {
  await open(page);
  const input = await type(page, "Ali123محمد");
  await expect(input).toHaveValue("محمد");
});

test("character counter updates", async ({ page }) => {
  await open(page);
  await type(page, "محمد");
  await expect(page.locator("#counter")).toHaveClass(/show/);
  await expect(page.locator("#counter")).toHaveText("4 / 14");
});

test("typing creates embroidery on the wearer's left side", async ({ page }) => {
  await open(page);
  await type(page, "محمد");
  await page.waitForFunction(() => window.__cap.hasSideDecal);
  expect(await page.evaluate(() => window.__cap.sideDecalOnLeft())).toBeTruthy();
});

test("clearing the input removes the embroidery", async ({ page }) => {
  await open(page);
  await type(page, "محمد");
  await type(page, "");
  expect(await page.evaluate(() => window.__cap.hasSideDecal)).toBeFalsy();
});

test("longer names make a wider decal", async ({ page }) => {
  await open(page);
  await type(page, "علي");
  const a = await page.evaluate(() => window.__cap.decalWidth());
  await type(page, "عبدالرحمن");
  const b = await page.evaluate(() => window.__cap.decalWidth());
  expect(b).toBeGreaterThanOrEqual(a);
});

test("the brim mathematically curves downward at the edges", async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => window.__cap.brimDownward())).toBeTruthy();
});

test("quality can be forced to low", async ({ page }) => {
  await open(page, "?quality=low");
  expect(await page.evaluate(() => window.__cap.tier)).toBe("low");
});

test("mobile portrait has no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const layout = await page.evaluate(() => ({
    v: document.documentElement.clientWidth, s: document.documentElement.scrollWidth
  }));
  expect(layout.s).toBeLessThanOrEqual(layout.v);
});

test("resizing does not throw", async ({ page }) => {
  await open(page);
  await page.setViewportSize({ width: 700, height: 500 });
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => window.__cap.errors)).toEqual([]);
});
TESTS

# ---------------------------------------------------------------------------
cat > .github/workflows/tests.yml <<'TESTS_YML'
name: Browser tests
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
concurrency:
  group: tests-${{ github.ref }}
  cancel-in-progress: true
jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm install
      - run: npx playwright install --with-deps chromium
      - run: npm test
      - if: ${{ !cancelled() }}
        uses: actions/upload-artifact@v4
        with:
          name: playwright-report
          path: playwright-report/
          retention-days: 14
TESTS_YML

# ---------------------------------------------------------------------------
cat > .github/workflows/pages.yml <<'PAGES_YML'
name: Deploy to GitHub Pages
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: github-pages
  cancel-in-progress: true
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/configure-pages@v5
      - name: Assemble site
        run: |
          mkdir -p _site
          cp index.html _site/
          cp 404.html _site/
          cp robots.txt _site/
          cp .nojekyll _site/
          if [ -f cap.glb ]; then cp cap.glb _site/; fi
      - uses: actions/upload-pages-artifact@v3
        with:
          path: _site
      - id: deployment
        uses: actions/deploy-pages@v4
PAGES_YML

say "Installing dependencies (this takes a minute or two)"
npm install

say "Installing Chromium for the browser tests"
npx playwright install --with-deps chromium

say "Running the test suite"
npm test

cat <<'FINAL'

================================================================
  All files written. Tests passed.
  Commit these files, push, then on GitHub.com:
    Settings -> Pages -> Source: GitHub Actions -> Save.
  The URL appears in the Actions run.
================================================================
FINAL

## What this gives you

- A single `index.html` that renders the cap in 3D with a correctly pre-curved brim (edges bend down, verified by a test), six panel seams, stitched eyelets, sweatband, strap and brass buckle, washed navy fabric with a procedural normal map, the **SEMI SENIORS 26' ASU** emblem baked onto the curved front, and the typed Arabic name projected onto the wearer's left side as cream satin embroidery with a Sobel-derived normal map so the thread catches light
- Real device adaptation: low-memory phones automatically drop geometry segments and shadows so it stays smooth; desktops get the full-detail path
- 15 Playwright tests that actually check what matters (no runtime errors, canvas renders, triangles > 0, Arabic input works, the name appears on the wearer's left, clearing removes it, the brim curves down, mobile layout has no overflow)
- A `?selftest=1` in-page report for manual checking on real phones
- Two GitHub Actions workflows: tests on every push, and a Pages deploy that assembles a clean `_site` and ships it through the official `configure-pages` / `upload-pages-artifact` / `deploy-pages` actions

## After it's live

- Add `cap.glb` into the repo root later if the 3D artist delivers one; the Pages workflow picks it up automatically. (This single-file build intentionally omits the GLB loading branch to stay compact; if you want it added back, say so and I'll patch `index.html` with an `artifact-patch`.)
- Share the URL. Open `?selftest=1` once on an iPhone and once on an Android phone before telling the cohort.
