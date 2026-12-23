// Shared Build Stamp (single source of truth for Portal & standalone games)

export const BUILD_TIMESTAMP = '2026-12-23 15:34';

export function mountBuildStamp() {
  try {
    if (window.self !== window.top) return; // Rendered once by Portal host when embedded
  } catch {
    return;
  }
  if (!document.body || document.getElementById('cabinet-build-stamp')) return;

  const el = document.createElement('div');
  el.id = 'cabinet-build-stamp';
  el.setAttribute('aria-hidden', 'true');
  el.textContent = `BUILD ${BUILD_TIMESTAMP}`;
  el.style.cssText =
    'position:fixed;' +
    'top:calc(10px + env(safe-area-inset-top, 0px));' +
    'right:calc(14px + env(safe-area-inset-right, 0px));' +
    'z-index:58;' +
    'pointer-events:none;' +
    'user-select:none;' +
    'font-family:ui-monospace,"Cascadia Mono","Consolas","Courier New",monospace;' +
    'font-size:9px;' +
    'font-weight:600;' +
    'letter-spacing:0.1em;' +
    'color:rgba(185,205,235,0.38);' +
    'text-shadow:0 1px 2px rgba(0,0,0,0.75);' +
    'white-space:nowrap;';
  document.body.appendChild(el);
}
