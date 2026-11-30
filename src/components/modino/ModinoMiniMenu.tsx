import React, { useEffect, useRef, useState } from 'react';
import {
  MODINO_CLOSET_META,
  MODINO_MINI_MENU_LABELS,
  MODINO_SNACKS,
  type ModinoClosetAccessory,
  type ModinoSnackId,
} from './modinoTypes';

interface ModinoMiniMenuProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  xp: number;
  crownUnlocked: boolean;
  manualCloset: ModinoClosetAccessory;
  isCatchStarsActive: boolean;
  isMicBounceOn: boolean;
  avatarRef: React.RefObject<HTMLElement | null>;
  onFeedSnack: (snackId: ModinoSnackId) => void;
  onCycleCloset: () => void;
  onStartCatchStars: () => void;
  onTriggerSelfie: () => void;
  onBalloonRide: () => void;
  onToggleMicBounce: () => void;
}

interface DraggingSnackState {
  id: ModinoSnackId;
  emoji: string;
  x: number;
  y: number;
  startX: number;
  startY: number;
  moved: boolean;
}

export const ModinoMiniMenu: React.FC<ModinoMiniMenuProps> = ({
  isOpen,
  onToggleOpen,
  onClose,
  xp,
  crownUnlocked,
  manualCloset,
  isCatchStarsActive,
  isMicBounceOn,
  avatarRef,
  onFeedSnack,
  onCycleCloset,
  onStartCatchStars,
  onTriggerSelfie,
  onBalloonRide,
  onToggleMicBounce,
}) => {
  const [showSnackTray, setShowSnackTray] = useState(false);
  const [draggingSnack, setDraggingSnack] = useState<DraggingSnackState | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  // Reset snack sub-tray whenever menu closes
  useEffect(() => {
    if (!isOpen) {
      setShowSnackTray(false);
      setDraggingSnack(null);
    }
  }, [isOpen]);

  // Auto-collapse on outside tap
  useEffect(() => {
    if (!isOpen) return;
    const handleOutsidePointerDown = (e: PointerEvent) => {
      if (!rootRef.current) return;
      if (rootRef.current.contains(e.target as Node)) return;
      onClose();
    };
    window.addEventListener('pointerdown', handleOutsidePointerDown, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleOutsidePointerDown);
    };
  }, [isOpen, onClose]);

  const handleSnackPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    snackId: ModinoSnackId,
    emoji: string,
  ) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture error
    }
    setDraggingSnack({
      id: snackId,
      emoji,
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    });
  };

  const handleSnackPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingSnack) return;
    e.stopPropagation();
    const dist = Math.hypot(e.clientX - draggingSnack.startX, e.clientY - draggingSnack.startY);
    setDraggingSnack((prev) =>
      prev
        ? {
            ...prev,
            x: e.clientX,
            y: e.clientY,
            moved: prev.moved || dist >= 8,
          }
        : null,
    );
  };

  const handleSnackPointerUp = (e: React.PointerEvent<HTMLButtonElement>, snackId: ModinoSnackId) => {
    e.stopPropagation();
    const active = draggingSnack;
    setDraggingSnack(null);

    if (!active || !active.moved) {
      // Tap feed
      onFeedSnack(snackId);
      setShowSnackTray(false);
      onClose();
      return;
    }

    // Drag drop check: generous 36px halo around Modino avatar
    const el = avatarRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const pad = 36;
      const droppedOnModino =
        e.clientX >= rect.left - pad &&
        e.clientX <= rect.right + pad &&
        e.clientY >= rect.top - pad &&
        e.clientY <= rect.bottom + pad;
      if (droppedOnModino) {
        onFeedSnack(snackId);
        setShowSnackTray(false);
        onClose();
      }
    }
  };

  const closetMeta = MODINO_CLOSET_META[manualCloset];

  return (
    <div ref={rootRef} className="relative flex items-center">
      {/* Compact ✨ Mini-Menu Toggle Button */}
      <button
        type="button"
        data-testid="modino-mini-menu-btn"
        aria-expanded={isOpen}
        aria-label={isOpen ? MODINO_MINI_MENU_LABELS.toggleCloseAria : MODINO_MINI_MENU_LABELS.toggleAria}
        onClick={(e) => {
          e.stopPropagation();
          onToggleOpen();
        }}
        className={`flex h-6 min-w-6 cursor-pointer items-center justify-center rounded-full border px-1.5 text-[11px] font-bold shadow-[0_3px_10px_rgba(92,52,72,0.16)] backdrop-blur-md transition-all duration-150 hover:scale-105 active:scale-95 ${
          isOpen
            ? 'border-rose-300 bg-rose-500 text-white'
            : 'border-rose-200/90 bg-white/94 text-rose-500 hover:bg-rose-50'
        }`}
      >
        <span aria-hidden="true">{isOpen ? '✕' : '✨'}</span>
      </button>

      {/* Collapsible Sleek Mini-Dock Panel (auto-clamped inside viewport, zero clutter) */}
      {isOpen && (
        <div
          data-testid="modino-mini-menu-panel"
          role="region"
          aria-label="Modino toys and friendship panel"
          onClick={(e) => e.stopPropagation()}
          className="animate-modino-bubble absolute bottom-[calc(100%+10px)] left-0 z-50 w-[236px] max-w-[calc(100vw-24px)] rounded-2xl border border-rose-200/90 bg-gradient-to-br from-[#FFFDFB]/97 via-[#FFF6FA]/97 to-[#FFF2F6]/97 p-2.5 shadow-[0_14px_34px_rgba(92,52,72,0.22)] backdrop-blur-xl"
        >
          {/* Slim Pastel Friendship XP Meter (#20) */}
          <div data-testid="modino-xp-bar-wrap" className="mb-2">
            <div className="mb-1 flex items-center justify-between text-[10.5px] font-bold tracking-tight text-[#5C3448]">
              <span>
                {crownUnlocked
                  ? `${MODINO_MINI_MENU_LABELS.bestiesPrefix} · ${xp}% 👑`
                  : `${MODINO_MINI_MENU_LABELS.friendshipPrefix} · ${xp}% ✨`}
              </span>
              <span className="text-[10px] font-semibold text-rose-500">
                {closetMeta.emoji} {closetMeta.label}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-rose-100/90">
              <div
                data-testid="modino-xp-bar-fill"
                className="h-full rounded-full bg-gradient-to-r from-rose-400 via-pink-400 to-amber-400 transition-all duration-300"
                style={{ width: `${Math.max(4, xp)}%` }}
              />
            </div>
          </div>

          {/* 6 Compact Tool Buttons (NO Fortune Teller / Crystal Ball) */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              data-testid="modino-menu-feed-btn"
              onClick={() => setShowSnackTray((prev) => !prev)}
              className={`flex min-h-[38px] cursor-pointer flex-col items-center justify-center rounded-xl border px-1 py-1 text-[10px] font-bold transition-transform duration-150 active:scale-95 ${
                showSnackTray
                  ? 'border-rose-300 bg-rose-100/90 text-rose-700'
                  : 'border-rose-100 bg-white/90 text-[#5C3448] hover:bg-rose-50/80'
              }`}
            >
              <span className="text-[14px] leading-none" aria-hidden="true">
                🍰
              </span>
              <span className="mt-0.5 leading-none">{MODINO_MINI_MENU_LABELS.feed}</span>
            </button>

            <button
              type="button"
              data-testid="modino-menu-closet-btn"
              onClick={onCycleCloset}
              className="flex min-h-[38px] cursor-pointer flex-col items-center justify-center rounded-xl border border-rose-100 bg-white/90 px-1 py-1 text-[10px] font-bold text-[#5C3448] transition-transform duration-150 hover:bg-rose-50/80 active:scale-95"
            >
              <span className="text-[14px] leading-none" aria-hidden="true">
                🎀
              </span>
              <span className="mt-0.5 leading-none">{MODINO_MINI_MENU_LABELS.closet}</span>
            </button>

            <button
              type="button"
              data-testid="modino-menu-stars-btn"
              onClick={() => {
                onStartCatchStars();
                onClose();
              }}
              className={`flex min-h-[38px] cursor-pointer flex-col items-center justify-center rounded-xl border px-1 py-1 text-[10px] font-bold transition-transform duration-150 active:scale-95 ${
                isCatchStarsActive
                  ? 'border-amber-300 bg-amber-100/90 text-amber-800'
                  : 'border-rose-100 bg-white/90 text-[#5C3448] hover:bg-amber-50/80'
              }`}
            >
              <span className="text-[14px] leading-none" aria-hidden="true">
                ⭐
              </span>
              <span className="mt-0.5 leading-none">{MODINO_MINI_MENU_LABELS.stars}</span>
            </button>

            <button
              type="button"
              data-testid="modino-menu-selfie-btn"
              onClick={() => {
                onTriggerSelfie();
                onClose();
              }}
              className="flex min-h-[38px] cursor-pointer flex-col items-center justify-center rounded-xl border border-rose-100 bg-white/90 px-1 py-1 text-[10px] font-bold text-[#5C3448] transition-transform duration-150 hover:bg-rose-50/80 active:scale-95"
            >
              <span className="text-[14px] leading-none" aria-hidden="true">
                📸
              </span>
              <span className="mt-0.5 leading-none">{MODINO_MINI_MENU_LABELS.selfie}</span>
            </button>

            <button
              type="button"
              data-testid="modino-menu-balloon-btn"
              onClick={() => {
                onBalloonRide();
                onClose();
              }}
              className="flex min-h-[38px] cursor-pointer flex-col items-center justify-center rounded-xl border border-rose-100 bg-white/90 px-1 py-1 text-[10px] font-bold text-[#5C3448] transition-transform duration-150 hover:bg-rose-50/80 active:scale-95"
            >
              <span className="text-[14px] leading-none" aria-hidden="true">
                🎈
              </span>
              <span className="mt-0.5 leading-none">{MODINO_MINI_MENU_LABELS.topRide}</span>
            </button>

            <button
              type="button"
              data-testid="modino-menu-mic-btn"
              aria-pressed={isMicBounceOn}
              onClick={onToggleMicBounce}
              className={`flex min-h-[38px] cursor-pointer flex-col items-center justify-center rounded-xl border px-1 py-1 text-[10px] font-bold transition-transform duration-150 active:scale-95 ${
                isMicBounceOn
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                  : 'border-rose-100 bg-white/90 text-[#5C3448] hover:bg-rose-50/80'
              }`}
            >
              <span className="text-[14px] leading-none" aria-hidden="true">
                🎤
              </span>
              <span className="mt-0.5 leading-none">
                {isMicBounceOn ? 'On' : MODINO_MINI_MENU_LABELS.bounce}
              </span>
            </button>
          </div>

          {/* Inline 3-Snack Tray (supports both Tap and Drag onto Modino!) */}
          {showSnackTray && (
            <div
              data-testid="modino-snack-tray"
              className="mt-2 rounded-xl border border-rose-200/80 bg-white/95 p-1.5"
            >
              <p className="mb-1 text-center text-[9.5px] font-semibold text-rose-500">
                {MODINO_MINI_MENU_LABELS.snackHint}
              </p>
              <div className="grid grid-cols-3 gap-1">
                {MODINO_SNACKS.map((snack) => (
                  <button
                    key={snack.id}
                    type="button"
                    data-testid={`modino-snack-${snack.id}`}
                    onPointerDown={(e) => handleSnackPointerDown(e, snack.id, snack.emoji)}
                    onPointerMove={handleSnackPointerMove}
                    onPointerUp={(e) => handleSnackPointerUp(e, snack.id)}
                    onPointerCancel={() => setDraggingSnack(null)}
                    className="flex min-h-[36px] touch-none cursor-grab flex-col items-center justify-center rounded-lg border border-rose-100 bg-rose-50/60 px-1 py-1 text-[10px] font-bold text-[#5C3448] transition-transform duration-150 hover:bg-rose-100/70 active:scale-95"
                  >
                    <span className="text-[16px] leading-none" aria-hidden="true">
                      {snack.emoji}
                    </span>
                    <span className="mt-0.5 leading-none">{snack.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Dragging Snack Ghost */}
      {draggingSnack && draggingSnack.moved && (
        <span
          aria-hidden="true"
          className="pointer-events-none fixed left-0 top-0 z-[90] select-none text-2xl drop-shadow-md"
          style={{
            transform: `translate3d(${draggingSnack.x - 14}px, ${draggingSnack.y - 14}px, 0) scale(1.22)`,
          }}
        >
          {draggingSnack.emoji}
        </span>
      )}
    </div>
  );
};
