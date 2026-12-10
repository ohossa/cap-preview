import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { sanitizeArabicName } from "./arabic";
import {
  EMBROIDERY_CANVAS_HEIGHT,
  EMBROIDERY_CANVAS_WIDTH,
  EmbroideryRenderer
} from "./embroidery";
import type {
  CameraFocusSide,
  CapDebugAPI,
  NameAreaInfo,
  QualityTier
} from "./types";

export interface ViewerCallbacks {
  onProgress?: (percent: number, phase?: string) => void;
  onUserInteraction?: () => void;
  onNameChanged?: (sanitized: string) => void;
}

export interface CapViewerHandle {
  setName: (rawName: string) => string;
  dispose: () => void;
}

function detectQualityTier(): QualityTier {
  const params = new URLSearchParams(window.location.search);
  const override = params.get("quality");
  if (override === "low" || override === "high") {
    return override;
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const lowMemory = typeof nav.deviceMemory === "number" && nav.deviceMemory <= 4;
  const lowCores =
    typeof navigator.hardwareConcurrency === "number" && navigator.hardwareConcurrency <= 4;
  const smallTouch =
    window.matchMedia("(pointer: coarse)").matches && window.innerWidth <= 480;

  return lowMemory || (lowCores && smallTouch) ? "low" : "high";
}

function isDebugEnabled(): boolean {
  return new URLSearchParams(window.location.search).get("debug") === "1";
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(256, 256, 18, 256, 256, 240);
    grad.addColorStop(0.0, "rgba(14, 19, 32, 0.34)");
    grad.addColorStop(0.45, "rgba(14, 19, 32, 0.16)");
    grad.addColorStop(0.78, "rgba(14, 19, 32, 0.04)");
    grad.addColorStop(1.0, "rgba(14, 19, 32, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export async function createCapViewer(
  stageEl: HTMLElement,
  debugHudEl: HTMLElement,
  callbacks: ViewerCallbacks = {}
): Promise<CapViewerHandle> {
  const errors: string[] = [];
  const onWindowError = (event: ErrorEvent) => {
    if (event.message) {
      errors.push(event.message);
    }
  };
  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    errors.push(String(event.reason));
  };
  window.addEventListener("error", onWindowError);
  window.addEventListener("unhandledrejection", onUnhandledRejection);

  const tier = detectQualityTier();
  const debugMode = isDebugEnabled();
  const pixelRatio =
    tier === "low"
      ? Math.min(window.devicePixelRatio || 1, 1.25)
      : Math.min(window.devicePixelRatio || 1, 2);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "high-performance"
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = tier === "high";
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const initialRect = stageEl.getBoundingClientRect();
  const initWidth = Math.max(1, Math.floor(initialRect.width));
  const initHeight = Math.max(1, Math.floor(initialRect.height));
  renderer.setSize(initWidth, initHeight, false);
  stageEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.78;

  const camera = new THREE.PerspectiveCamera(34, initWidth / initHeight, 0.02, 10);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.enablePan = false;
  controls.rotateSpeed = 0.72;
  controls.zoomSpeed = 0.82;
  controls.minPolarAngle = Math.PI * 0.14;
  controls.maxPolarAngle = Math.PI * 0.62;
  controls.autoRotate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  controls.autoRotateSpeed = 0.58;

  let glideTargetPos: THREE.Vector3 | null = null;
  let userInteracted = false;
  let viewPinnedByApi = false;

  const handleFirstInteraction = () => {
    userInteracted = true;
    glideTargetPos = null;
    controls.autoRotate = false;
    callbacks.onUserInteraction?.();
  };
  controls.addEventListener("start", handleFirstInteraction);

  // Calibrated studio lighting for navy twill depth & gold-cream satin relief
  const hemiLight = new THREE.HemisphereLight(0xfcf8f0, 0xd0cac0, 0.68);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff7ea, 2.08);
  keyLight.position.set(0.46, 0.92, 0.74);
  if (tier === "high") {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.1;
    keyLight.shadow.camera.far = 2.6;
    keyLight.shadow.camera.left = -0.25;
    keyLight.shadow.camera.right = 0.25;
    keyLight.shadow.camera.top = 0.25;
    keyLight.shadow.camera.bottom = -0.25;
    keyLight.shadow.bias = -0.0003;
    keyLight.shadow.normalBias = 0.006;
    keyLight.shadow.radius = 4.2;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xd5e2ff, 0.96);
  rimLight.position.set(-0.72, 0.54, -0.76);
  scene.add(rimLight);

  const sideEmbroLight = new THREE.DirectionalLight(0xfff3de, 0.78);
  sideEmbroLight.position.set(0.95, 0.44, 0.24);
  scene.add(sideEmbroLight);

  callbacks.onProgress?.(8, "Loading 3D cap model…");

  const modelUrl = new URL("cap.glb", document.baseURI).href;
  const loader = new GLTFLoader();

  const gltf = await new Promise<import("three/examples/jsm/loaders/GLTFLoader.js").GLTF>(
    (resolve, reject) => {
      loader.load(
        modelUrl,
        (loaded) => resolve(loaded),
        (progress) => {
          if (progress.lengthComputable && progress.total > 0) {
            const pct = Math.min(80, Math.round((progress.loaded / progress.total) * 80));
            callbacks.onProgress?.(pct, "Loading 3D cap model…");
          } else {
            callbacks.onProgress?.(45, "Loading 3D cap model…");
          }
        },
        (err) => reject(err instanceof Error ? err : new Error(String(err)))
      );
    }
  );

  callbacks.onProgress?.(85, "Preparing Diwany Thuluth embroidery…");

  const capRoot = gltf.scene.getObjectByName("Cap_Root") ?? gltf.scene;
  scene.add(gltf.scene);

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const nodeNames: string[] = [];
  const materialSet = new Set<string>();
  let nameMesh: THREE.Mesh | null = null;
  let brimTopMesh: THREE.Mesh | null = null;

  gltf.scene.traverse((obj) => {
    if (obj.name) {
      nodeNames.push(obj.name);
    }
    if (obj instanceof THREE.Mesh) {
      const isNameArea = obj.name === "NameArea";
      const isFrontEmblem = obj.name === "FrontEmblem";
      if (isNameArea) {
        nameMesh = obj;
        obj.renderOrder = 2;
      }
      if (isFrontEmblem) {
        obj.renderOrder = 1;
      }
      if (obj.name === "BrimTop") {
        brimTopMesh = obj;
      }

      obj.castShadow = tier === "high" && !isNameArea && !isFrontEmblem;
      obj.receiveShadow = tier === "high";

      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of materials) {
        if (mat?.name) {
          materialSet.add(mat.name);
        }
        if (mat instanceof THREE.MeshStandardMaterial) {
          for (const tex of [mat.map, mat.normalMap, mat.roughnessMap]) {
            if (tex) {
              tex.anisotropy = Math.max(tex.anisotropy || 1, maxAniso);
              tex.needsUpdate = true;
            }
          }
        }
      }
    }
  });

  if (!nameMesh) {
    throw new Error("Loaded GLB is missing required NameArea mesh");
  }

  const embroidery = new EmbroideryRenderer(nameMesh, maxAniso);

  // Ensure world matrices & bounding box are up to date before framing
  gltf.scene.updateMatrixWorld(true);
  const capBox = new THREE.Box3().setFromObject(capRoot);
  const capCenter = capBox.getCenter(new THREE.Vector3());
  const capSphere = capBox.getBoundingSphere(new THREE.Sphere());
  const baseDistance = Math.max(0.42, capSphere.radius * 3.0);

  // Grounding contact shadow + directional studio shadow
  const contactTexture = createContactShadowTexture();
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.34),
    new THREE.MeshBasicMaterial({
      map: contactTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.72
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(capCenter.x, capBox.min.y - 0.0014, capCenter.z + 0.014);
  scene.add(contactShadow);

  let shadowCatcher: THREE.Mesh | null = null;
  if (tier === "high") {
    shadowCatcher = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 1.4),
      new THREE.ShadowMaterial({ opacity: 0.14 })
    );
    shadowCatcher.rotation.x = -Math.PI / 2;
    shadowCatcher.position.set(capCenter.x, capBox.min.y - 0.001, capCenter.z);
    shadowCatcher.receiveShadow = true;
    scene.add(shadowCatcher);
  }

  controls.minDistance = Math.max(0.24, capSphere.radius * 1.65);
  controls.maxDistance = Math.max(0.95, capSphere.radius * 5.6);

  const sideDirection = (side: CameraFocusSide): { dir: THREE.Vector3; distScale: number } => {
    const dir = new THREE.Vector3();
    let distScale = 1.0;

    switch (side) {
      case "front":
        dir.set(0, 0.22, 1);
        break;
      case "left":
        dir.set(1, 0.14, 0.08);
        distScale = 0.94;
        break;
      case "right":
        dir.set(-1, 0.14, 0.08);
        distScale = 0.94;
        break;
      case "back":
        dir.set(0, 0.22, -1);
        break;
      case "top":
        dir.set(0, 1, 0.12);
        break;
      case "hero":
      default:
        dir.set(0.82, 0.34, 0.96);
        break;
    }

    return { dir: dir.normalize(), distScale };
  };

  const focusSide = (side: CameraFocusSide) => {
    const { dir, distScale } = sideDirection(side);
    glideTargetPos = null;
    controls.target.copy(capCenter);
    camera.position.copy(capCenter).addScaledVector(dir, baseDistance * distScale);
    camera.lookAt(capCenter);
    controls.update();
    renderer.render(scene, camera);
  };

  const startSmoothGlide = (dirVec: THREE.Vector3, distScale = 1.0) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      glideTargetPos = null;
      controls.target.copy(capCenter);
      camera.position
        .copy(capCenter)
        .addScaledVector(dirVec.clone().normalize(), baseDistance * distScale);
      camera.lookAt(capCenter);
      controls.update();
      return;
    }
    glideTargetPos = capCenter
      .clone()
      .addScaledVector(dirVec.clone().normalize(), baseDistance * distScale);
  };

  const onDoubleClick = () => {
    const { dir, distScale } = sideDirection("hero");
    controls.autoRotate = false;
    startSmoothGlide(dir, distScale);
  };
  renderer.domElement.addEventListener("dblclick", onDoubleClick);

  // Frame hero front-left 3/4 view showing both front emblem and +X NameArea
  focusSide("hero");

  // Explicitly preload self-hosted Diwany Thuluth font (and fallbacks) before first paint
  await Promise.all([
    document.fonts.load('400 64px "Diwany Thuluth"', "اكتب اسمك أحمد لمى محمد علي"),
    document.fonts.load('700 48px "Aref Ruqaa"', "اكتب اسمك"),
    document.fonts.load('400 48px "Rakkas"', "اكتب اسمك"),
    document.fonts.ready
  ]);

  callbacks.onProgress?.(95, "Calibrating studio lighting…");

  // Compile materials & render first frame
  renderer.compile(scene, camera);
  renderer.render(scene, camera);
  callbacks.onProgress?.(100, "Ready");

  const computeNameAreaInfo = (): NameAreaInfo => {
    if (!nameMesh) {
      return {
        exists: false,
        visible: false,
        opacity: 0,
        width: 0,
        height: 0,
        depth: 0,
        centerX: 0,
        centerY: 0,
        centerZ: 0,
        onWearerLeft: false,
        canvasWidth: EMBROIDERY_CANVAS_WIDTH,
        canvasHeight: EMBROIDERY_CANVAS_HEIGHT
      };
    }
    nameMesh.updateWorldMatrix(true, false);
    const box = new THREE.Box3().setFromObject(nameMesh);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const mat = nameMesh.material as THREE.MeshStandardMaterial;

    return {
      exists: true,
      visible: nameMesh.visible,
      opacity: mat.opacity,
      width: size.z,
      height: size.y,
      depth: size.x,
      centerX: center.x,
      centerY: center.y,
      centerZ: center.z,
      onWearerLeft: center.x > 0.05,
      canvasWidth: EMBROIDERY_CANVAS_WIDTH,
      canvasHeight: EMBROIDERY_CANVAS_HEIGHT
    };
  };

  const computeBrimDownward = (): boolean => {
    if (!brimTopMesh) {
      return false;
    }
    brimTopMesh.updateWorldMatrix(true, false);
    const pos = brimTopMesh.geometry.getAttribute("position");
    if (!pos) {
      return false;
    }

    const v = new THREE.Vector3();
    let centerMinZ = Infinity;
    let centerMaxZ = -Infinity;
    let maxAbsX = 0;

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(brimTopMesh.matrixWorld);
      const ax = Math.abs(v.x);
      if (ax > maxAbsX) maxAbsX = ax;
      if (ax <= 0.025) {
        if (v.z < centerMinZ) centerMinZ = v.z;
        if (v.z > centerMaxZ) centerMaxZ = v.z;
      }
    }

    if (!Number.isFinite(centerMinZ) || !Number.isFinite(centerMaxZ) || maxAbsX <= 0) {
      return false;
    }

    const centerInnerZLimit = centerMinZ + (centerMaxZ - centerMinZ) * 0.55;
    let centerSum = 0;
    let centerCount = 0;
    let outerSum = 0;
    let outerCount = 0;
    let minY = Infinity;

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(brimTopMesh.matrixWorld);
      if (v.y < minY) minY = v.y;
      if (Math.abs(v.x) <= 0.025 && v.z <= centerInnerZLimit) {
        centerSum += v.y;
        centerCount++;
      }
      if (Math.abs(v.x) >= maxAbsX * 0.65) {
        outerSum += v.y;
        outerCount++;
      }
    }

    if (centerCount === 0 || outerCount === 0) {
      return false;
    }
    const centerAvgY = centerSum / centerCount;
    const outerEdgeY = outerSum / outerCount;
    return outerEdgeY < centerAvgY && minY < centerAvgY;
  };

  let currentFps = 60;
  let frameCounter = 0;
  let fpsWindowStart = performance.now();

  const updateDebugHud = () => {
    if (!debugMode) {
      return;
    }
    debugHudEl.hidden = false;
    const info = computeNameAreaInfo();
    debugHudEl.textContent = [
      `fps: ${currentFps}`,
      `quality: ${tier} (dpr ${pixelRatio.toFixed(2)})`,
      `usingGLB: true`,
      `draw calls: ${renderer.info.render.calls}`,
      `triangles: ${renderer.info.render.triangles}`,
      `NameArea: ${info.visible ? "visible" : "hidden"} | opacity=${info.opacity.toFixed(2)} | X=${info.centerX.toFixed(3)}`
    ].join("\n");
  };

  let hadTextBefore = false;

  const applyName = (rawValue: string): string => {
    const sanitized = sanitizeArabicName(rawValue);
    embroidery.render(sanitized);
    const hasTextNow = sanitized.trim().length > 0;

    // On first live typing when untouched by manual drag or test API, smoothly angle
    // slightly toward wearer's left (+X) so the calligraphy becomes immediately readable
    if (hasTextNow && !hadTextBefore && !userInteracted && !viewPinnedByApi) {
      controls.autoRotate = false;
      startSmoothGlide(new THREE.Vector3(0.92, 0.24, 0.56), 0.96);
    } else if (!hasTextNow && hadTextBefore && !userInteracted && !viewPinnedByApi) {
      const { dir, distScale } = sideDirection("hero");
      startSmoothGlide(dir, distScale);
    }
    hadTextBefore = hasTextNow;

    callbacks.onNameChanged?.(sanitized);
    updateDebugHud();
    return sanitized;
  };

  const api: CapDebugAPI = {
    ready: true,
    usingGLB: true,
    tier,
    get triangles() {
      return renderer.info.render.triangles;
    },
    get drawCalls() {
      return renderer.info.render.calls;
    },
    pixelRatio,
    errors,
    get fps() {
      return currentFps;
    },
    get hasSideName() {
      return embroidery.hasText;
    },
    get currentName() {
      return embroidery.currentName;
    },
    nodeNames,
    materialNames: Array.from(materialSet),
    sanitize: sanitizeArabicName,
    setName: (value: string) => {
      applyName(value);
    },
    nameAlphaAt: (fx: number, fy: number) => embroidery.alphaAt(fx, fy),
    nameAreaInfo: computeNameAreaInfo,
    brimDownward: computeBrimDownward,
    focusSide: (side: CameraFocusSide) => {
      viewPinnedByApi = true;
      controls.autoRotate = false;
      focusSide(side);
      updateDebugHud();
    }
  };

  window.__cap = api;
  updateDebugHud();

  const handleResize = () => {
    const rect = stageEl.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    renderer.render(scene, camera);
  };

  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(stageEl);
  window.addEventListener("resize", handleResize);

  let rafId = 0;
  let disposed = false;

  const tick = (now: number) => {
    if (disposed) {
      return;
    }
    rafId = requestAnimationFrame(tick);

    if (glideTargetPos) {
      camera.position.lerp(glideTargetPos, 0.095);
      if (camera.position.distanceTo(glideTargetPos) < 0.0018) {
        camera.position.copy(glideTargetPos);
        glideTargetPos = null;
      }
      camera.lookAt(capCenter);
    }

    controls.update();
    renderer.render(scene, camera);

    frameCounter++;
    const elapsed = now - fpsWindowStart;
    if (elapsed >= 500) {
      currentFps = Math.round((frameCounter * 1000) / elapsed);
      frameCounter = 0;
      fpsWindowStart = now;
      updateDebugHud();
    }
  };
  rafId = requestAnimationFrame(tick);

  return {
    setName: applyName,
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("error", onWindowError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
      renderer.domElement.removeEventListener("dblclick", onDoubleClick);
      controls.removeEventListener("start", handleFirstInteraction);
      controls.dispose();
      embroidery.dispose();
      contactTexture.dispose();
      (contactShadow.material as THREE.Material).dispose();
      contactShadow.geometry.dispose();
      if (shadowCatcher) {
        (shadowCatcher.material as THREE.Material).dispose();
        shadowCatcher.geometry.dispose();
      }
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}
