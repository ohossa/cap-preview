import "@fontsource/manrope/500.css";
import "@fontsource/manrope/700.css";
import "@fontsource/manrope/800.css";
import "@fontsource/aref-ruqaa/400.css";
import "@fontsource/aref-ruqaa/700.css";
import "@fontsource/rakkas/400.css";
import "./style.css";

import {
  bindNameInput,
  dismissLoader,
  getUiElements,
  hideRotateHint,
  setLoaderProgress,
  showLoaderError
} from "./ui";
import { createCapViewer } from "./viewer";

async function boot(): Promise<void> {
  const ui = getUiElements();

  try {
    const viewer = await createCapViewer(ui.stage, ui.debugHud, {
      onProgress: (pct, phase) => setLoaderProgress(ui, pct, phase),
      onUserInteraction: () => hideRotateHint(ui),
      onNameChanged: (sanitized) => {
        if (ui.nameInput.value !== sanitized) {
          ui.nameInput.value = sanitized;
        }
        ui.nameInput
          .closest(".input-capsule")
          ?.classList.toggle("has-value", sanitized.trim().length > 0);
      }
    });

    bindNameInput(ui.nameInput, (sanitized) => {
      viewer.setName(sanitized);
    });

    // Apply any initial input value (e.g., restored state) or blank transparent state
    viewer.setName(ui.nameInput.value);

    dismissLoader(ui);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    showLoaderError(ui, `Unable to load 3D cap model (${detail}).`, () => {
      window.location.reload();
    });
  }
}

void boot();
