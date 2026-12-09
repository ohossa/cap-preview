import * as THREE from "three";

export const EMBROIDERY_CANVAS_WIDTH = 1536;
export const EMBROIDERY_CANVAS_HEIGHT = 512;

export class EmbroideryRenderer {
  public readonly colorCanvas: HTMLCanvasElement;
  public readonly bumpCanvas: HTMLCanvasElement;
  public readonly colorTexture: THREE.CanvasTexture;
  public readonly bumpTexture: THREE.CanvasTexture;

  private readonly colorCtx: CanvasRenderingContext2D;
  private readonly bumpCtx: CanvasRenderingContext2D;
  private readonly mesh: THREE.Mesh;
  private readonly material: THREE.MeshStandardMaterial;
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

    this.bumpCanvas = document.createElement("canvas");
    this.bumpCanvas.width = EMBROIDERY_CANVAS_WIDTH;
    this.bumpCanvas.height = EMBROIDERY_CANVAS_HEIGHT;

    const colorCtx = this.colorCanvas.getContext("2d");
    const bumpCtx = this.bumpCanvas.getContext("2d");
    if (!colorCtx || !bumpCtx) {
      throw new Error("Unable to initialize 2D canvas contexts for embroidery");
    }
    this.colorCtx = colorCtx;
    this.bumpCtx = bumpCtx;

    const anisotropy = Math.max(1, Math.min(8, maxAnisotropy));

    this.colorTexture = new THREE.CanvasTexture(this.colorCanvas);
    this.colorTexture.colorSpace = THREE.SRGBColorSpace;
    this.colorTexture.flipY = true;
    this.colorTexture.anisotropy = anisotropy;
    this.colorTexture.wrapS = THREE.ClampToEdgeWrapping;
    this.colorTexture.wrapT = THREE.ClampToEdgeWrapping;

    this.bumpTexture = new THREE.CanvasTexture(this.bumpCanvas);
    this.bumpTexture.colorSpace = THREE.NoColorSpace;
    this.bumpTexture.flipY = true;
    this.bumpTexture.anisotropy = anisotropy;
    this.bumpTexture.wrapS = THREE.ClampToEdgeWrapping;
    this.bumpTexture.wrapT = THREE.ClampToEdgeWrapping;

    this.material.color.setHex(0xffffff);
    this.material.map = this.colorTexture;
    this.material.bumpMap = this.bumpTexture;
    this.material.bumpScale = 0.0025;
    this.material.roughness = 0.42;
    this.material.metalness = 0.08;
    this.material.transparent = true;
    this.material.depthWrite = false;
    this.material.alphaTest = 0.04;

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
    this.renderedName = rawName;

    const w = EMBROIDERY_CANVAS_WIDTH;
    const h = EMBROIDERY_CANVAS_HEIGHT;

    this.colorCtx.clearRect(0, 0, w, h);
    this.bumpCtx.globalCompositeOperation = "source-over";
    this.bumpCtx.fillStyle = "#000000";
    this.bumpCtx.fillRect(0, 0, w, h);

    if (trimmed.length === 0) {
      this.material.color.setHex(0xffffff);
      this.material.transparent = true;
      this.material.opacity = 0;
      this.mesh.visible = false;
      this.colorTexture.needsUpdate = true;
      this.bumpTexture.needsUpdate = true;
      this.material.needsUpdate = true;
      return;
    }

    const fontSize = this.computeFontSize(trimmed);
    const font = `700 ${fontSize}px "Aref Ruqaa", "Rakkas", Tahoma, Arial, sans-serif`;
    const cx = w * 0.5;
    const cy = h * 0.52;

    this.drawColorEmbroidery(trimmed, font, cx, cy, w, h);
    this.drawBumpEmbroidery(trimmed, font, cx, cy, w, h);

    this.mesh.visible = true;
    this.material.color.setHex(0xffffff);
    this.material.transparent = true;
    this.material.opacity = 1;
    this.material.alphaTest = 0.04;
    this.material.bumpScale = 0.0025;
    this.colorTexture.needsUpdate = true;
    this.bumpTexture.needsUpdate = true;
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
    this.bumpTexture.dispose();
  }

  private computeFontSize(text: string): number {
    const maxWidth = EMBROIDERY_CANVAS_WIDTH * 0.84;
    const maxHeight = EMBROIDERY_CANVAS_HEIGHT * 0.78;

    this.colorCtx.save();
    this.colorCtx.direction = "rtl";
    this.colorCtx.textAlign = "center";
    this.colorCtx.textBaseline = "middle";

    for (let size = 270; size >= 72; size -= 4) {
      this.colorCtx.font = `700 ${size}px "Aref Ruqaa", "Rakkas", Tahoma, Arial, sans-serif`;
      const metrics = this.colorCtx.measureText(text);
      const measuredHeight =
        (metrics.actualBoundingBoxAscent || size * 0.65) +
        (metrics.actualBoundingBoxDescent || size * 0.25);

      if (metrics.width <= maxWidth && measuredHeight <= maxHeight) {
        this.colorCtx.restore();
        return size;
      }
    }

    this.colorCtx.restore();
    return 72;
  }

  private drawColorEmbroidery(
    text: string,
    font: string,
    cx: number,
    cy: number,
    w: number,
    h: number
  ): void {
    const ctx = this.colorCtx;
    ctx.save();
    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = font;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    // Subtle dark satin under-stitch edge for separation on washed-navy twill
    ctx.shadowColor = "rgba(12, 16, 28, 0.45)";
    ctx.shadowBlur = 6;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 3;
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#a8905e";
    ctx.strokeText(text, cx, cy);

    // Warm champagne / gold-cream satin gradient fill
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    const sheen = ctx.createLinearGradient(w * 0.14, h * 0.18, w * 0.86, h * 0.84);
    sheen.addColorStop(0.0, "#e5d6b0");
    sheen.addColorStop(0.32, "#d6c397");
    sheen.addColorStop(0.62, "#bfa773");
    sheen.addColorStop(0.86, "#e3d3ab");
    sheen.addColorStop(1.0, "#cdb682");

    ctx.fillStyle = sheen;
    ctx.fillText(text, cx, cy);

    // Micro thread-strand striations clipped strictly inside glyph alpha
    ctx.globalCompositeOperation = "source-atop";
    ctx.strokeStyle = "rgba(255, 248, 228, 0.22)";
    ctx.lineWidth = 1.6;
    for (let x = -h; x < w + h; x += 5) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + h * 0.45, h);
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(130, 108, 62, 0.18)";
    ctx.lineWidth = 1.2;
    for (let x = -h + 2.5; x < w + h; x += 5) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + h * 0.45, h);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawBumpEmbroidery(
    text: string,
    font: string,
    cx: number,
    cy: number,
    w: number,
    h: number
  ): void {
    const ctx = this.bumpCtx;
    ctx.save();
    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = font;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    // Soft bevel step rising from opaque #000000 baseline
    ctx.strokeStyle = "#787878";
    ctx.lineWidth = 7;
    ctx.strokeText(text, cx, cy);

    ctx.fillStyle = "#d4d4d4";
    ctx.fillText(text, cx, cy);

    // Inner bright ridge for rounded satin thread crown
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.fillStyle = "#f2f2f2";
    ctx.fillText(text, cx, cy);

    // Subtle thread ridge modulation over non-black raised strokes
    ctx.globalCompositeOperation = "multiply";
    ctx.strokeStyle = "rgba(220, 220, 220, 0.72)";
    ctx.lineWidth = 1.8;
    for (let x = -h; x < w + h; x += 5) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + h * 0.45, h);
      ctx.stroke();
    }

    ctx.restore();
  }
}
