/**
 * Pure, testable PWA automatic update & safe-reload state machine.
 *
 * Guarantees:
 * 1. First-time visitors (no initial SW controller) NEVER trigger an unexpected reload.
 * 2. Installed / repeat visitors reload cleanly ONCE when a new SW activates,
 *    ONLY if the user is not in a sensitive flow (Stage 2 video, Stage 3 Origin Story,
 *    or actively recording/uploading a Voice Note).
 * 3. When busy, defers gracefully and exposes a zero-dash pastel pill:
 *    "Fresh Update Ready · Tap to Refresh ✨"
 */

export type PwaBusySource =
  | 'stage2_intro_video'
  | 'stage3_origin_story'
  | 'voice_note_recording';

export type ControllerChangeAction = 'ignore' | 'reload_now' | 'defer_with_pill';

export const PWA_UPDATE_PILL_LABEL = 'Fresh Update Ready · Tap to Refresh ✨';

export interface PwaUpdateController {
  setBusy: (source: PwaBusySource, busy: boolean) => void;
  isBusy: () => boolean;
  isUpdatePending: () => boolean;
  handleControllerChange: () => ControllerChangeAction;
  markReloadStarted: () => boolean;
  resetForTest: (hadInitialController: boolean) => void;
}

export function createPwaUpdateController(hadInitialController: boolean): PwaUpdateController {
  let initialControllerPresent = hadInitialController;
  let hasReloaded = false;
  let updatePending = false;
  const activeBusySources = new Set<PwaBusySource>();

  const setBusy = (source: PwaBusySource, busy: boolean) => {
    if (busy) {
      activeBusySources.add(source);
    } else {
      activeBusySources.delete(source);
    }
  };

  const isBusy = (): boolean => activeBusySources.size > 0;

  const isUpdatePending = (): boolean => updatePending;

  const handleControllerChange = (): ControllerChangeAction => {
    // First-ever SW claim on initial visit: never reload the page
    if (!initialControllerPresent) {
      initialControllerPresent = true;
      return 'ignore';
    }

    if (hasReloaded) {
      return 'ignore';
    }

    if (isBusy()) {
      updatePending = true;
      return 'defer_with_pill';
    }

    hasReloaded = true;
    updatePending = false;
    return 'reload_now';
  };

  const markReloadStarted = (): boolean => {
    if (hasReloaded) return false;
    hasReloaded = true;
    updatePending = false;
    return true;
  };

  const resetForTest = (nextHadInitialController: boolean) => {
    initialControllerPresent = nextHadInitialController;
    hasReloaded = false;
    updatePending = false;
    activeBusySources.clear();
  };

  return {
    setBusy,
    isBusy,
    isUpdatePending,
    handleControllerChange,
    markReloadStarted,
    resetForTest,
  };
}

/**
 * Pure check deciding whether we should invoke `registration.update()` right now.
 */
export function shouldCheckForSwUpdate(params: {
  isOnline: boolean;
  isDocumentHidden: boolean;
  nowMs: number;
  lastCheckMs: number;
  minIntervalMs?: number;
}): boolean {
  const { isOnline, isDocumentHidden, nowMs, lastCheckMs, minIntervalMs = 15_000 } = params;
  if (!isOnline || isDocumentHidden) return false;
  return nowMs - lastCheckMs >= minIntervalMs;
}
