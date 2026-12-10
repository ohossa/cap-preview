import { sanitizeArabicName } from "./arabic";

const RING_CIRCUMFERENCE = 2 * Math.PI * 52;

export interface UiElements {
  app: HTMLElement;
  stage: HTMLElement;
  loader: HTMLElement;
  loaderText: HTMLElement;
  loaderProgress: HTMLProgressElement;
  loaderArc: SVGCircleElement | null;
  retryButton: HTMLButtonElement;
  rotateHint: HTMLElement;
  debugHud: HTMLElement;
  nameInput: HTMLInputElement;
}

export function getUiElements(): UiElements {
  const requireEl = <T extends HTMLElement>(id: string): T => {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Missing required DOM element #${id}`);
    }
    return el as T;
  };

  return {
    app: requireEl<HTMLElement>("app"),
    stage: requireEl<HTMLElement>("stage"),
    loader: requireEl<HTMLElement>("loader"),
    loaderText: requireEl<HTMLElement>("loaderText"),
    loaderProgress: requireEl<HTMLProgressElement>("loaderProgress"),
    loaderArc: document.getElementById("loaderArc") as SVGCircleElement | null,
    retryButton: requireEl<HTMLButtonElement>("retryButton"),
    rotateHint: requireEl<HTMLElement>("rotateHint"),
    debugHud: requireEl<HTMLElement>("debugHud"),
    nameInput: requireEl<HTMLInputElement>("nameInput")
  };
}

export function setLoaderProgress(ui: UiElements, percent: number, phase?: string): void {
  const clamped = Math.max(0, Math.min(100, percent));
  ui.loaderProgress.value = clamped;
  if (phase) {
    ui.loaderText.textContent = phase;
  }
  if (ui.loaderArc) {
    const offset = RING_CIRCUMFERENCE * (1 - clamped / 100);
    ui.loaderArc.style.strokeDashoffset = offset.toFixed(2);
  }
}

export function showLoaderError(
  ui: UiElements,
  message: string,
  onRetry: () => void
): void {
  ui.loaderText.textContent = message;
  ui.loaderProgress.hidden = true;
  ui.retryButton.hidden = false;
  ui.retryButton.addEventListener("click", onRetry, { once: true });
}

export function dismissLoader(ui: UiElements): void {
  document.documentElement.dataset.capReady = "1";
  ui.app.classList.add("is-ready");
  ui.loader.classList.add("is-leaving");

  const removeOverlay = () => {
    ui.loader.remove();
  };

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const animations = typeof ui.loader.getAnimations === "function" ? ui.loader.getAnimations() : [];

  if (reducedMotion || animations.length === 0) {
    removeOverlay();
    return;
  }

  let finished = false;
  const finishOnce = () => {
    if (finished) return;
    finished = true;
    removeOverlay();
  };

  ui.loader.addEventListener("transitionend", finishOnce, { once: true });
  window.setTimeout(finishOnce, 650);
}

export function hideRotateHint(ui: UiElements): void {
  ui.rotateHint.classList.add("is-hidden");
}

export function bindNameInput(
  input: HTMLInputElement,
  onNameUpdate: (sanitized: string) => void
): () => void {
  let isComposing = false;
  let lastCompositionEndAt: number | null = null;

  const syncValue = () => {
    const raw = input.value;
    const sanitized = sanitizeArabicName(raw);

    if (sanitized !== raw) {
      const selStart = input.selectionStart ?? raw.length;
      const beforeCursor = sanitizeArabicName(raw.slice(0, selStart));
      input.value = sanitized;
      const nextPos = Math.min(beforeCursor.length, sanitized.length);
      try {
        input.setSelectionRange(nextPos, nextPos);
      } catch {
        // Ignore selection errors on unsupported input states
      }
    }

    input.closest(".input-capsule")?.classList.toggle("has-value", sanitized.trim().length > 0);
    onNameUpdate(sanitized);
  };

  const onCompositionStart = () => {
    isComposing = true;
  };

  const onCompositionEnd = (event: CompositionEvent) => {
    isComposing = false;
    lastCompositionEndAt = event.timeStamp;
    syncValue();
  };

  const onInput = (event: Event) => {
    const inputEvt = event as InputEvent;
    if (isComposing || inputEvt.isComposing) {
      return;
    }
    syncValue();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter") {
      if (event.isComposing || isComposing || event.keyCode === 229) {
        return;
      }
      if (
        lastCompositionEndAt !== null &&
        Math.abs(event.timeStamp - lastCompositionEndAt) < 50
      ) {
        return;
      }
      input.blur();
    }
  };

  input.addEventListener("compositionstart", onCompositionStart);
  input.addEventListener("compositionend", onCompositionEnd);
  input.addEventListener("input", onInput);
  input.addEventListener("keydown", onKeyDown);

  return () => {
    input.removeEventListener("compositionstart", onCompositionStart);
    input.removeEventListener("compositionend", onCompositionEnd);
    input.removeEventListener("input", onInput);
    input.removeEventListener("keydown", onKeyDown);
  };
}
