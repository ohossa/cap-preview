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
  onProgress?: (percent: number) => void;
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
  renderer.toneMappingExposure = 1.06;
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
  scene.environmentIntensity = 0.72;

  const camera = new THREE.PerspectiveCamera(34, initWidth / initHeight, 0.02, 10);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = false;
  controls.rotateSpeed = 0.75;
  controls.zoomSpeed = 0.85;
  controls.minPolarAngle = Math.PI * 0.14;
  controls.maxPolarAngle = Math.PI * 0.62;
  controls.autoRotate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  controls.autoRotateSpeed = 0.7;

  const handleFirstInteraction = () => {
    controls.autoRotate = false;
    callbacks.onUserInteraction?.();
  };
  controls.addEventListener("start", handleFirstInteraction);

  // Studio 3-point + hemisphere lighting
  const hemiLight = new THREE.HemisphereLight(0xfaf6ee, 0xc3c8d4, 0.58);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff7ea, 2.05);
  keyLight.position.set(0.48, 0.88, 0.76);
  if (tier === "high") {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.1;
    keyLight.shadow.camera.far = 2.6;
    keyLight.shadow.camera.left = -0.26;
    keyLight.shadow.camera.right = 0.26;
    keyLight.shadow.camera.top = 0.26;
    keyLight.shadow.camera.bottom = -0.26;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.008;
    keyLight.shadow.radius = 4;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xd1ddff, 0.92);
  rimLight.position.set(-0.68, 0.55, -0.78);
  scene.add(rimLight);

  const sideFill = new THREE.DirectionalLight(0xf3ede2, 0.68);
  sideFill.position.set(0.88, 0.24, -0.22);
  scene.add(sideFill);

  const modelUrl = new URL("cap.glb", document.baseURI).href;
  const loader = new GLTFLoader();

  const gltf = await new Promise<import("three/examples/jsm/loaders/GLTFLoader.js").GLTF>(
    (resolve, reject) => {
      loader.load(
        modelUrl,
        (loaded) => resolve(loaded),
        (progress) => {
          if (progress.lengthComputable && progress.total > 0) {
            const pct = Math.min(82, Math.round((progress.loaded / progress.total) * 82));
            callbacks.onProgress?.(pct);
          } else {
            callbacks.onProgress?.(45);
          }
        },
        (err) => reject(err instanceof Error ? err : new Error(String(err)))
      );
    }
  );

  callbacks.onProgress?.(88);

  const capRoot = gltf.scene.getObjectByName("Cap_Root") ?? gltf.scene;
  scene.add(gltf.scene);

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
      if (isNameArea) {
        nameMesh = obj;
      }
      if (obj.name === "BrimTop") {
        brimTopMesh = obj;
      }

      obj.castShadow = tier === "high" && !isNameArea;
      obj.receiveShadow = tier === "high";

      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of materials) {
        if (mat?.name) {
          materialSet.add(mat.name);
        }
      }
    }
  });

  if (!nameMesh) {
    throw new Error("Loaded GLB is missing required NameArea mesh");
  }

  const embroidery = new EmbroideryRenderer(
    nameMesh,
    renderer.capabilities.getMaxAnisotropy()
  );

  // Ensure world matrices & bounding box are up to date before framing
  gltf.scene.updateMatrixWorld(true);
  const capBox = new THREE.Box3().setFromObject(capRoot);
  const capCenter = capBox.getCenter(new THREE.Vector3());
  const capSphere = capBox.getBoundingSphere(new THREE.Sphere());
  const baseDistance = Math.max(0.42, capSphere.radius * 3.05);

  if (tier === "high") {
    const shadowCatcher = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 1.4),
      new THREE.ShadowMaterial({ opacity: 0.16 })
    );
    shadowCatcher.rotation.x = -Math.PI / 2;
    shadowCatcher.position.set(capCenter.x, capBox.min.y - 0.001, capCenter.z);
    shadowCatcher.receiveShadow = true;
    scene.add(shadowCatcher);
  }

  controls.minDistance = Math.max(0.24, capSphere.radius * 1.65);
  controls.maxDistance = Math.max(0.95, capSphere.radius * 5.8);

  const focusSide = (side: CameraFocusSide) => {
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
        dir.set(0.76, 0.36, 1.0);
        break;
    }

    dir.normalize();
    controls.target.copy(capCenter);
    camera.position.copy(capCenter).addScaledVector(dir, baseDistance * distScale);
    camera.lookAt(capCenter);
    controls.update();
    renderer.render(scene, camera);
  };

  // Frame hero front-left 3/4 view showing both front emblem and +X NameArea
  focusSide("hero");

  // Explicitly load self-hosted Arabic fonts before initial embroidery & ready signal
  await Promise.all([
    document.fonts.load('700 48px "Aref Ruqaa"', "اكتب اسمك"),
    document.fonts.load('400 48px "Rakkas"', "اكتب اسمك"),
    document.fonts.ready
  ]);

  callbacks.onProgress?.(96);

  // Compile materials & render first frame
  renderer.compile(scene, camera);
  renderer.render(scene, camera);
  callbacks.onProgress?.(100);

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

  const applyName = (rawValue: string): string => {
    const sanitized = sanitizeArabicName(rawValue);
    embroidery.render(sanitized);
    renderer.render(scene, camera);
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
      controls.removeEventListener("start", handleFirstInteraction);
      controls.dispose();
      embroidery.dispose();
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}
