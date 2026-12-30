let nextToastId = 0;

export function showToast(message, { error = false, duration = 4200 } = {}) {
  const region = document.querySelector("#toast-region");
  if (!region) return;

  const toast = document.createElement("div");
  toast.className = `toast${error ? " error" : ""}`;
  toast.setAttribute("role", error ? "alert" : "status");
  toast.textContent = message;
  const id = ++nextToastId;
  toast.dataset.toastId = String(id);
  region.append(toast);
  window.setTimeout(() => {
    region.querySelector(`[data-toast-id="${id}"]`)?.remove();
  }, duration);
}
