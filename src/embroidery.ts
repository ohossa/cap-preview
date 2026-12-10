import * as THREE from "three";

export const EMBROIDERY_CANVAS_WIDTH = 1920;
export const EMBROIDERY_CANVAS_HEIGHT = 640;

const NORMAL_MAP_WIDTH = 768;
const NORMAL_MAP_HEIGHT = 256;

export const ARABIC_NAME_FONT_FAMILY =
  '"Diwany Thuluth", "Aref Ruqaa", "Rakkas", Tahoma, Arial, sans-serif';

interface CalligraphyLayout {
  fontSize: number;
  drawX: number;
  baselineY: number;
  cushionWidth: number;
  inkLeft: number;
  inkTop: number;
  inkRight: number;
  inkBottom: number;
}

export class EmbroideryRenderer {
  public readonly colorCanvas: HTMLCanvasElement;
  public readonly normalCanvas: HTMLCanvasElement;
  public readonly colorTexture: THREE.CanvasTexture;
  public readonly normalTexture: THREE.CanvasTexture;

  private readonly colorCtx: CanvasRenderingContext2D;
  private readonly normalCtx: CanvasRenderingContext2D;
  private readonly maskCanvas: HTMLCanvasElement;
  private readonly maskCtx: CanvasRenderingContext2D;
  private readonly mesh: THREE.Mesh;
  private readonly material: THREE.MeshStandardMaterial;

  // Pre-allocated typed buffers for zero-GC normal map synthesis
  private readonly rawAlphaBuf = new Float32Array(NORMAL_MAP_WIDTH * NORMAL_MAP_HEIGHT);
  private readonly blurTempBuf = new Float32Array(NORMAL_MAP_WIDTH * NORMAL_MAP_HEIGHT);
  private readonly smoothBuf = new Float32Array(NORMAL_MAP_WIDTH * NORMAL_MAP_HEIGHT);

  private renderedName = "";

  constructor(mesh: THREE.Mesh, maxAnisotropy: number) {
    this.mesh = mesh;
    const mat = mesh.material;
    if (!(mat instanceof THREE.MeshStandardMaterial)) {
      throw new Error("NameArea material must be a MeshStandardMaterial");
    }
    this.material = mat;

    this.colorCanvas = document.createElement("canvas");
    this.colorCanvas.width = EMBROIDERY_CANVAS_WIDTH;
    this.colorCanvas.height = EMBROIDERY_CANVAS_HEIGHT;

    this.normalCanvas = document.createElement("canvas");
    this.normalCanvas.width = NORMAL_MAP_WIDTH;
    this.normalCanvas.height = NORMAL_MAP_HEIGHT;

    this.maskCanvas = document.createElement("canvas");
    this.maskCanvas.width = NORMAL_MAP_WIDTH;
    this.maskCanvas.height = NORMAL_MAP_HEIGHT;

    const colorCtx = this.colorCanvas.getContext("2d", { willReadFrequently: true });
    const normalCtx = this.normalCanvas.getContext("2d");
    const maskCtx = this.maskCanvas.getContext("2d", { willReadFrequently: true });
    if (!colorCtx || !normalCtx || !maskCtx) {
      throw new Error("Unable to initialize 2D canvas contexts for embroidery");
    }
    this.colorCtx = colorCtx;
    this.normalCtx = normalCtx;
    this.maskCtx = maskCtx;

    const anisotropy = Math.max(1, Math.min(8, maxAnisotropy));

    this.colorTexture = new THREE.CanvasTexture(this.colorCanvas);
    this.colorTexture.colorSpace = THREE.SRGBColorSpace;
    this.colorTexture.flipY = true;
    this.colorTexture.anisotropy = anisotropy;
    this.colorTexture.wrapS = THREE.ClampToEdgeWrapping;
    this.colorTexture.wrapT = THREE.ClampToEdgeWrapping;
    this.colorTexture.minFilter = THREE.LinearMipmapLinearFilter;
    this.colorTexture.magFilter = THREE.LinearFilter;

    this.normalTexture = new THREE.CanvasTexture(this.normalCanvas);
    this.normalTexture.colorSpace = THREE.NoColorSpace;
    this.normalTexture.flipY = true;
    this.normalTexture.anisotropy = anisotropy;
    this.normalTexture.wrapS = THREE.ClampToEdgeWrapping;
    this.normalTexture.wrapT = THREE.ClampToEdgeWrapping;
    this.normalTexture.minFilter = THREE.LinearMipmapLinearFilter;
    this.normalTexture.magFilter = THREE.LinearFilter;

    this.material.color.setHex(0xffffff);
    this.material.map = this.colorTexture;
    this.material.bumpMap = null;
    this.material.normalMap = this.normalTexture;
    this.material.normalScale.set(1.45, 1.45);
    this.material.roughness = 0.36;
    this.material.metalness = 0.08;
    this.material.transparent = true;
    this.material.depthWrite = false;
    this.material.alphaTest = 0.03;

    this.render("");
  }

  public get currentName(): string {
    return this.renderedName;
  }

  public get hasText(): boolean {
    return this.renderedName.trim().length > 0;
  }

  public render(rawName: string): void {
    const trimmed = rawName.trim();
    if (trimmed === this.renderedName.trim() && rawName === this.renderedName && (trimmed === "" ? !this.mesh.visible : this.mesh.visible)) {
      return;
    }
    this.renderedName = rawName;

    const w = EMBROIDERY_CANVAS_WIDTH;
    const h = EMBROIDERY_CANVAS_HEIGHT;

    this.colorCtx.clearRect(0, 0, w, h);
    this.resetFlatNormalMap();

    if (trimmed.length === 0) {
      this.material.color.setHex(0xffffff);
      this.material.transparent = true;
      this.material.opacity = 0;
      this.mesh.visible = false;
      this.colorTexture.needsUpdate = true;
      this.normalTexture.needsUpdate = true;
      this.material.needsUpdate = true;
      return;
    }

    const layout = this.computeCalligraphyLayout(trimmed);
    this.drawColorEmbroidery(trimmed, layout, w, h);
    this.drawNormalEmbroidery(trimmed, layout);

    this.mesh.visible = true;
    this.material.color.setHex(0xffffff);
    this.material.transparent = true;
    this.material.opacity = 1;
    this.material.alphaTest = 0.03;
    this.material.normalScale.set(1.45, 1.45);
    this.colorTexture.needsUpdate = true;
    this.normalTexture.needsUpdate = true;
    this.material.needsUpdate = true;
  }

  public alphaAt(fx: number, fy: number): number {
    const clampedX = Math.max(0, Math.min(1, fx));
    const clampedY = Math.max(0, Math.min(1, fy));
    const px = Math.round(clampedX * (EMBROIDERY_CANVAS_WIDTH - 1));
    const py = Math.round(clampedY * (EMBROIDERY_CANVAS_HEIGHT - 1));
    const pixel = this.colorCtx.getImageData(px, py, 1, 1).data;
    return pixel[3] ?? 0;
  }

  public dispose(): void {
    this.colorTexture.dispose();
    this.normalTexture.dispose();
  }

  private resetFlatNormalMap(): void {
    this.normalCtx.fillStyle = "rgb(128, 128, 255)";
    this.normalCtx.fillRect(0, 0, NORMAL_MAP_WIDTH, NORMAL_MAP_HEIGHT);
  }

  private applyCanvasTextStyle(
    ctx: CanvasRenderingContext2D,
    fontSize: number,
    scale = 1
  ): void {
    const scaled = fontSize * scale;
    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.font = `400 ${scaled}px ${ARABIC_NAME_FONT_FAMILY}`;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    if ("wordSpacing" in ctx) {
      (ctx as CanvasRenderingContext2D & { wordSpacing: string }).wordSpacing = `${Math.round(
        scaled * 0.14
      )}px`;
    }
  }

  private computeCalligraphyLayout(text: string): CalligraphyLayout {
    const w = EMBROIDERY_CANVAS_WIDTH;
    const h = EMBROIDERY_CANVAS_HEIGHT;
    const maxWidth = w * 0.86;
    const maxHeight = h * 0.82;

    this.colorCtx.save();

    let low = 72;
    let high = 360;
    let bestSize = low;
    let bestMetrics: TextMetrics | null = null;

    // Binary search font size (~7 measureText calls instead of ~85 linear steps)
    while (low <= high) {
      const mid = (low + high) >> 1;
      this.applyCanvasTextStyle(this.colorCtx, mid);
      const metrics = this.colorCtx.measureText(text);
      const leftExt = metrics.actualBoundingBoxLeft ?? metrics.width * 0.5;
      const rightExt = metrics.actualBoundingBoxRight ?? metrics.width * 0.5;
      const inkWidth = Math.max(metrics.width, leftExt + rightExt);
      const ascent = metrics.actualBoundingBoxAscent || mid * 0.78;
      const descent = metrics.actualBoundingBoxDescent || mid * 0.34;
      const inkHeight = ascent + descent;

      if (inkWidth <= maxWidth && inkHeight <= maxHeight) {
        bestSize = mid;
        bestMetrics = metrics;
        low = mid + 2;
      } else {
        high = mid - 2;
      }
    }

    if (!bestMetrics) {
      this.applyCanvasTextStyle(this.colorCtx, bestSize);
      bestMetrics = this.colorCtx.measureText(text);
    }

    this.colorCtx.restore();

    const ascent = bestMetrics.actualBoundingBoxAscent || bestSize * 0.78;
    const descent = bestMetrics.actualBoundingBoxDescent || bestSize * 0.34;
    const leftExt = bestMetrics.actualBoundingBoxLeft ?? bestMetrics.width * 0.5;
    const rightExt = bestMetrics.actualBoundingBoxRight ?? bestMetrics.width * 0.5;

    const drawX = w * 0.5 + (leftExt - rightExt) * 0.5;
    const baselineY = h * 0.5 + (ascent - descent) * 0.5;
    const cushionWidth = Math.max(3.8, bestSize * 0.032);

    return {
      fontSize: bestSize,
      drawX,
      baselineY,
      cushionWidth,
      inkLeft: drawX - leftExt - cushionWidth,
      inkRight: drawX + rightExt + cushionWidth,
      inkTop: baselineY - ascent - cushionWidth,
      inkBottom: baselineY + descent + cushionWidth
    };
  }

  private drawColorEmbroidery(
    text: string,
    layout: CalligraphyLayout,
    w: number,
    h: number
  ): void {
    const ctx = this.colorCtx;
    ctx.save();
    this.applyCanvasTextStyle(ctx, layout.fontSize);

    // 1. Soft recessed stitch shadow on navy cotton twill
    ctx.shadowColor = "rgba(8, 12, 22, 0.58)";
    ctx.shadowBlur = 9;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 4;
    ctx.lineWidth = layout.cushionWidth + 2.0;
    ctx.strokeStyle = "#988050";
    ctx.strokeText(text, layout.drawX, layout.baselineY);

    // 2. Satin cushion edge stroke so delicate Thuluth hairlines read cleanly as thread
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = layout.cushionWidth;
    ctx.strokeStyle = "#ceb683";
    ctx.strokeText(text, layout.drawX, layout.baselineY);

    // 3. Warm champagne / gold-cream satin gradient matching front emblem accents
    const sheen = ctx.createLinearGradient(w * 0.14, h * 0.15, w * 0.86, h * 0.85);
    sheen.addColorStop(0.0, "#f5e8c6");
    sheen.addColorStop(0.30, "#e2cf9e");
    sheen.addColorStop(0.58, "#c8b07a");
    sheen.addColorStop(0.84, "#efe0b8");
    sheen.addColorStop(1.0, "#d7bf8a");

    ctx.fillStyle = sheen;
    ctx.fillText(text, layout.drawX, layout.baselineY);

    // 4. Micro satin-stitch thread striations clipped strictly inside glyph alpha
    ctx.globalCompositeOperation = "source-atop";
    const xStart = Math.max(0, Math.floor(layout.inkLeft - 16));
    const xEnd = Math.min(w, Math.ceil(layout.inkRight + 16));
    const yStart = Math.max(0, Math.floor(layout.inkTop - 16));
    const yEnd = Math.min(h, Math.ceil(layout.inkBottom + 16));
    const spanH = yEnd - yStart;

    ctx.strokeStyle = "rgba(255, 249, 232, 0.24)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let x = xStart - spanH; x < xEnd + spanH; x += 5) {
      ctx.moveTo(x, yStart);
      ctx.lineTo(x + spanH * 0.42, yEnd);
    }
    ctx.stroke();

    ctx.strokeStyle = "rgba(124, 102, 56, 0.18)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let x = xStart - spanH + 2.5; x < xEnd + spanH; x += 5) {
      ctx.moveTo(x, yStart);
      ctx.lineTo(x + spanH * 0.42, yEnd);
    }
    ctx.stroke();

    ctx.restore();
  }

  private drawNormalEmbroidery(text: string, layout: CalligraphyLayout): void {
    const nw = NORMAL_MAP_WIDTH;
    const nh = NORMAL_MAP_HEIGHT;
    const scale = nw / EMBROIDERY_CANVAS_WIDTH;

    const pad = 8;
    const x0 = Math.max(0, Math.floor(layout.inkLeft * scale) - pad);
    const x1 = Math.min(nw - 1, Math.ceil(layout.inkRight * scale) + pad);
    const y0 = Math.max(0, Math.floor(layout.inkTop * scale) - pad);
    const y1 = Math.min(nh - 1, Math.ceil(layout.inkBottom * scale) + pad);
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    if (bw <= 2 || bh <= 2) {
      return;
    }

    const mCtx = this.maskCtx;
    mCtx.clearRect(x0, y0, bw, bh);
    mCtx.save();
    this.applyCanvasTextStyle(mCtx, layout.fontSize, scale);

    const mx = layout.drawX * scale;
    const my = layout.baselineY * scale;
    const lw = layout.cushionWidth * scale;

    mCtx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    mCtx.lineWidth = lw * 1.15;
    mCtx.strokeText(text, mx, my);

    mCtx.fillStyle = "#ffffff";
    mCtx.fillText(text, mx, my);
    mCtx.restore();

    const maskPixels = mCtx.getImageData(x0, y0, bw, bh).data;
    const raw = this.rawAlphaBuf;
    const temp = this.blurTempBuf;
    const smooth = this.smoothBuf;

    for (let j = 0; j < bh; j++) {
      const rowOff = j * bw;
      for (let i = 0; i < bw; i++) {
        raw[rowOff + i] = maskPixels[(rowOff + i) * 4 + 3] / 255.0;
      }
    }

    // O(1) sliding-window horizontal box blur
    const r = 2;
    const span = r * 2 + 1;
    for (let j = 0; j < bh; j++) {
      const rowOff = j * bw;
      let acc = raw[rowOff] * (r + 1);
      for (let k = 1; k <= r; k++) {
        acc += raw[rowOff + Math.min(bw - 1, k)];
      }
      for (let i = 0; i < bw; i++) {
        temp[rowOff + i] = acc / span;
        const addIdx = Math.min(bw - 1, i + r + 1);
        const remIdx = Math.max(0, i - r);
        acc += raw[rowOff + addIdx] - raw[rowOff + remIdx];
      }
    }

    // O(1) sliding-window vertical box blur + angled satin thread grooves
    for (let i = 0; i < bw; i++) {
      let acc = temp[i] * (r + 1);
      for (let k = 1; k <= r; k++) {
        acc += temp[Math.min(bh - 1, k) * bw + i];
      }
      for (let j = 0; j < bh; j++) {
        const idx = j * bw + i;
        const a = raw[idx];
        const pillow = acc / span;
        if (a > 0.04) {
          const gx = x0 + i;
          const gy = y0 + j;
          const stitchWave =
            0.5 + 0.5 * Math.sin((gx * 0.72 + gy * 0.69) * ((Math.PI * 2) / 3.4));
          smooth[idx] = 0.80 * pillow + 0.20 * a * stitchWave;
        } else {
          smooth[idx] = 0.0;
        }
        const addRow = Math.min(bh - 1, j + r + 1);
        const remRow = Math.max(0, j - r);
        acc += temp[addRow * bw + i] - temp[remRow * bw + i];
      }
    }

    const regionData = this.normalCtx.createImageData(bw, bh);
    const reg = regionData.data;
    const strength = 2.6;

    for (let j = 0; j < bh; j++) {
      const jm = Math.max(0, j - 1);
      const jp = Math.min(bh - 1, j + 1);
      for (let i = 0; i < bw; i++) {
        const im = Math.max(0, i - 1);
        const ip = Math.min(bw - 1, i + 1);
        const localIdx = j * bw + i;
        const pIdx = localIdx * 4;

        if (raw[localIdx] <= 0.02) {
          reg[pIdx] = 128;
          reg[pIdx + 1] = 128;
          reg[pIdx + 2] = 255;
          reg[pIdx + 3] = 255;
          continue;
        }

        const dhx = smooth[j * bw + ip] - smooth[j * bw + im];
        const dhy = smooth[jp * bw + i] - smooth[jm * bw + i];
        const nx = -dhx * strength;
        const ny = dhy * strength;
        const nz = 1.0;
        const inv = 1.0 / Math.hypot(nx, ny, nz);

        reg[pIdx] = Math.round((nx * inv * 0.5 + 0.5) * 255);
        reg[pIdx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
        reg[pIdx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
        reg[pIdx + 3] = 255;
      }
    }

    this.normalCtx.putImageData(regionData, x0, y0);
  }
}
