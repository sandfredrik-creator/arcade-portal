// Shared Cabinet Portal <-> Embedded Game Bridge (works both inside Portal iframe AND standalone!)

import {
  applyCabinetCrtClass,
  getSavedCrt,
  setSavedCrt,
  setSavedMusicMuted,
  setSavedMuted,
} from '../audio/cabinetAudio.js';
import { mountBuildStamp } from '../buildInfo.js';

export function isEmbedded() {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function returnToArcade() {
  if (isEmbedded()) {
    window.parent?.postMessage({ type: 'RETURN_TO_ARCADE' }, '*');
  } else {
    window.location.href = '../../index.html';
  }
}

export function notifyMusicSync(muted) {
  setSavedMusicMuted(Boolean(muted));
  if (isEmbedded()) {
    window.parent?.postMessage({ type: 'CABINET_MUSIC_SYNC', muted: Boolean(muted) }, '*');
  }
}

export function notifyMuteSync(muted) {
  setSavedMuted(Boolean(muted));
  if (isEmbedded()) {
    window.parent?.postMessage({ type: 'CABINET_MUTE_SYNC', muted: Boolean(muted) }, '*');
  }
}

export function initCabinetBridge({ onMusicChange } = {}) {
  const embedded = isEmbedded();
  document.body.classList.toggle('is-embedded', embedded);
  mountBuildStamp();

  let crtEnabled = getSavedCrt();
  const btnCrt = document.getElementById('btn-crt');

  const syncCrtUi = () => {
    // When embedded inside the Portal, the Portal itself renders the single master CRT bezel/scanlines!
    applyCabinetCrtClass(!embedded && crtEnabled);
    if (btnCrt) {
      btnCrt.textContent = crtEnabled ? 'CRT ON' : 'CRT OFF';
      btnCrt.classList.toggle('active', crtEnabled);
    }
  };

  const toggleCrt = () => {
    crtEnabled = !crtEnabled;
    setSavedCrt(crtEnabled);
    if (embedded) {
      window.parent?.postMessage({ type: 'CABINET_CRT_TOGGLE' }, '*');
    }
    syncCrtUi();
  };

  syncCrtUi();

  btnCrt?.addEventListener('click', (e) => {
    e.currentTarget.blur();
    toggleCrt();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'g' && !e.repeat) {
      toggleCrt();
    }
  });

  window.addEventListener('message', (e) => {
    if (!e.data) return;
    if (e.data.type === 'CABINET_CRT') {
      crtEnabled = Boolean(e.data.enabled);
      syncCrtUi();
    } else if (e.data.type === 'CABINET_MUSIC') {
      const m = Boolean(e.data.muted);
      setSavedMusicMuted(m);
      onMusicChange?.(m);
    }
  });

  return { embedded, toggleCrt };
}
