import { icon } from "../utils/icons.js";

let activeOverlay;
let escapeHandler;

export function closeModal() {
  if (!activeOverlay) return;
  activeOverlay.remove();
  document.removeEventListener("keydown", escapeHandler);
  activeOverlay = undefined;
  escapeHandler = undefined;
}

export function showModal(title, content, { wide = false } = {}) {
  closeModal();
  const overlay = document.createElement("div");
  overlay.className = "modal-backdrop";
  overlay.innerHTML = `
    <section class="modal${wide ? " modal-wide" : ""}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <header class="modal-header">
        <h2 id="modal-title">${title}</h2>
        <button class="modal-close" type="button" aria-label="Fechar janela">${icon("close", 18)}</button>
      </header>
      <div class="modal-body">${content}</div>
    </section>
  `;
  document.body.append(overlay);
  activeOverlay = overlay;
  overlay.querySelector(".modal-close").addEventListener("click", closeModal);
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) closeModal();
  });
  escapeHandler = (event) => {
    if (event.key === "Escape") closeModal();
  };
  document.addEventListener("keydown", escapeHandler);
  overlay.querySelector("input, select, button")?.focus();
  return overlay;
}
