import { soundEngine } from '../game/audio';

export type UiSfxActionKind = 'click' | 'confirm' | 'cancel' | 'error' | 'none';

const INTERACTIVE_SELECTOR =
  'button, [role="button"], [role="tab"], [role="menuitem"], a[href], summary, [data-ui-sfx]';

const CANCEL_LABEL_RE =
  /\b(close|cancel|batal|tutup|kembali|back|dismiss|decline|reject|tolak|skip|lewati|delete|hapus|remove|reset|clear|exit|keluar|leave|logout|log\s*out|sign\s*out|disconnect|unequip|nevermind|no)\b|^[×✕✖✗]$/i;

const CONFIRM_LABEL_RE =
  /\b(confirm|konfirmasi|save|simpan|buy|beli|purchase|checkout|pay|bayar|equip|pakai|accept|terima|claim|klaim|apply|terapkan|submit|send|kirim|create|buat|mint|rent|sewa|place|pasang|done|selesai|ok|okay|yes|ya|continue|lanjut|join|gabung|redeem|unlock|upgrade|craft|adopt|publish|post|deposit|withdraw|swap)\b/i;

export interface UiSfxClassificationInput {
  explicitSfx?: string | null;
  hasAudioMuteAttr?: boolean;
  hasPrimaryNavAttr?: boolean;
  ariaLabel?: string | null;
  title?: string | null;
  textContent?: string | null;
}

/**
 * Pure semantic classifier mapping an interactive control's explicit `data-ui-sfx`
 * attribute or accessible label/text to the appropriate organic inZOI-style UI SFX.
 */
export function classifyUiSfxKindFromMetadata(
  meta: UiSfxClassificationInput,
): UiSfxActionKind {
  const explicit = meta.explicitSfx?.trim().toLowerCase();
  if (explicit === 'none' || explicit === 'silent') return 'none';
  if (explicit === 'confirm') return 'confirm';
  if (explicit === 'cancel' || explicit === 'close') return 'cancel';
  if (explicit === 'error') return 'error';
  if (explicit === 'click' || explicit === 'select') return 'click';

  if (meta.hasAudioMuteAttr) return 'none';
  if (meta.hasPrimaryNavAttr) return 'click';

  const aria = (meta.ariaLabel ?? '').trim();
  const title = (meta.title ?? '').trim();
  const rawText = (meta.textContent ?? '').replace(/\s+/g, ' ').trim();
  // Only inspect short button-like labels (ignore huge card paragraphs)
  const shortText = rawText.length <= 42 ? rawText : '';
  const combined = `${aria} ${shortText} ${title}`.trim();

  if (!combined) return 'click';
  if (CANCEL_LABEL_RE.test(aria) || CANCEL_LABEL_RE.test(shortText)) {
    return 'cancel';
  }
  if (CONFIRM_LABEL_RE.test(aria) || CONFIRM_LABEL_RE.test(shortText)) {
    return 'confirm';
  }
  if (CANCEL_LABEL_RE.test(combined)) {
    return 'cancel';
  }
  if (CONFIRM_LABEL_RE.test(combined)) {
    return 'confirm';
  }
  return 'click';
}

export function isInteractiveElementDisabled(el: HTMLElement): boolean {
  if ((el as HTMLButtonElement).disabled === true) return true;
  if (el.getAttribute('aria-disabled') === 'true') return true;
  if (el.closest('[data-ui-sfx-ignore="true"]')) return true;
  return false;
}

export function findInteractiveUiElement(target: EventTarget | null): HTMLElement | null {
  if (!target || typeof Element === 'undefined' || !(target instanceof Element)) {
    return null;
  }
  if (target.tagName === 'CANVAS') return null;
  const el = target.closest(INTERACTIVE_SELECTOR);
  if (!(el instanceof HTMLElement)) return null;
  if (isInteractiveElementDisabled(el)) return null;
  return el;
}

export function classifyUiElementSfx(el: HTMLElement): UiSfxActionKind {
  const explicitHolder = el.closest('[data-ui-sfx]');
  const explicitSfx = explicitHolder?.getAttribute('data-ui-sfx') ?? null;
  const hasAudioMuteAttr =
    el.hasAttribute('data-hud-sound-toggle') ||
    el.hasAttribute('data-mixer-sfx-mute-btn');
  const hasPrimaryNavAttr =
    el.hasAttribute('data-start') ||
    el.hasAttribute('data-landing-login-btn') ||
    el.hasAttribute('data-entry-info-btn');

  return classifyUiSfxKindFromMetadata({
    explicitSfx,
    hasAudioMuteAttr,
    hasPrimaryNavAttr,
    ariaLabel: el.getAttribute('aria-label'),
    title: el.getAttribute('title'),
    textContent: el.textContent,
  });
}

function playUiActionSfx(kind: UiSfxActionKind): void {
  switch (kind) {
    case 'confirm':
      soundEngine.playUiConfirm();
      break;
    case 'cancel':
      soundEngine.playUiCancel();
      break;
    case 'error':
      soundEngine.playUiError();
      break;
    case 'click':
      soundEngine.playUiClick();
      break;
    case 'none':
      break;
  }
}

/**
 * Attaches global, zero-duplicate organic UI SFX bindings for every interactive button,
 * tab, menu item, and link across the entire application, plus first-gesture Web Audio unlock.
 */
export function attachGlobalUiSoundEffects(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  let pendingClick: { kind: UiSfxActionKind; target: EventTarget | null; ts: number } | null = null;

  const onFirstGestureUnlock = () => {
    soundEngine.unlockUiAudio();
  };

  // Capture phase resolves button metadata BEFORE React onClick can unmount the button.
  const onClickCapture = (e: MouseEvent) => {
    soundEngine.unlockUiAudio();
    const interactive = findInteractiveUiElement(e.target);
    if (!interactive) {
      pendingClick = null;
      return;
    }
    pendingClick = {
      kind: classifyUiElementSfx(interactive),
      target: e.target,
      ts: performance.now(),
    };
  };

  // Bubble phase runs right after React onClick handlers: only plays if the component
  // did not already fire an explicit soundEngine.playUi*() call for this click.
  const onClickBubble = (e: MouseEvent) => {
    const pending = pendingClick;
    pendingClick = null;
    if (!pending || pending.kind === 'none') return;
    if (pending.target !== e.target) return;
    const nowMs = performance.now();
    if (nowMs - pending.ts > 120) return;
    if (soundEngine.wasUiActionPlayedRecently(65, nowMs)) return;
    playUiActionSfx(pending.kind);
  };

  window.addEventListener('pointerdown', onFirstGestureUnlock, { capture: true, passive: true });
  window.addEventListener('touchstart', onFirstGestureUnlock, { capture: true, passive: true });
  window.addEventListener('keydown', onFirstGestureUnlock, { capture: true, passive: true });
  document.addEventListener('click', onClickCapture, { capture: true });
  window.addEventListener('click', onClickBubble, { capture: false });

  return () => {
    window.removeEventListener('pointerdown', onFirstGestureUnlock, { capture: true });
    window.removeEventListener('touchstart', onFirstGestureUnlock, { capture: true });
    window.removeEventListener('keydown', onFirstGestureUnlock, { capture: true });
    document.removeEventListener('click', onClickCapture, { capture: true });
    window.removeEventListener('click', onClickBubble, { capture: false });
  };
}
