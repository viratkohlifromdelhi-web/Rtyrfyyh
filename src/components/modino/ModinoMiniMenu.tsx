import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  isHeadphonesOn: boolean;
  isMicBounceOn: boolean;
  avatarRef: React.RefObject<HTMLElement | null>;
  onFeedSnack: (
    snackId: ModinoSnackId,
    meta?: { emoji: string; originX?: number; originY?: number },
  ) => void;
  onCycleCloset: () => void;
  onToggleHeadphones: () => void;
  onTriggerSelfie: () => void;
  onBalloonRide: () => void;
  onToggleMicBounce: () => void;
  hideBalloonRide?: boolean;
  panelPosition?: 'above_dock' | 'below_arena';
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
  isHeadphonesOn,
  isMicBounceOn,
  avatarRef,
  onFeedSnack,
  onCycleCloset,
  onToggleHeadphones,
  onTriggerSelfie,
  onBalloonRide,
  onToggleMicBounce,
  hideBalloonRide = false,
  panelPosition = 'above_dock',
}) => {
  const [showSnackTray, setShowSnackTray] = useState(false);
  const [draggingSnack, setDraggingSnack] = useState<DraggingSnackState | null>(null);
  const [portalAnchor, setPortalAnchor] = useState<{ top: number; centerX: number } | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const portalPanelRef = useRef<HTMLDivElement | null>(null);
  const justDraggedFeedRef = useRef(false);
  const dragCloseTimerRef = useRef<number | null>(null);

  // Compute exact viewport anchor strictly below Modino + label row for portaled `below_arena` panel
  useLayoutEffect(() => {
    if (!isOpen || panelPosition !== 'below_arena') {
      setPortalAnchor(null);
      return;
    }
    const updateAnchor = () => {
      const rowEl = rootRef.current?.parentElement ?? rootRef.current;
      if (!rowEl) return;
      const rowRect = rowEl.getBoundingClientRect();
      const avatarRect = avatarRef.current?.getBoundingClientRect();
      const centerX = avatarRect
        ? avatarRect.left + avatarRect.width / 2
        : rowRect.left + rowRect.width / 2;
      setPortalAnchor({
        top: Math.round(rowRect.bottom + 10),
        centerX: Math.round(centerX),
      });
    };
    updateAnchor();
    window.addEventListener('resize', updateAnchor);
    window.addEventListener('scroll', updateAnchor, { passive: true });
    return () => {
      window.removeEventListener('resize', updateAnchor);
      window.removeEventListener('scroll', updateAnchor);
    };
  }, [avatarRef, isOpen, panelPosition]);

  // Reset snack sub-tray whenever menu closes
  useEffect(() => {
    if (!isOpen) {
      setShowSnackTray(false);
      setDraggingSnack(null);
      justDraggedFeedRef.current = false;
      if (dragCloseTimerRef.current !== null) {
        window.clearTimeout(dragCloseTimerRef.current);
        dragCloseTimerRef.current = null;
      }
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (dragCloseTimerRef.current !== null) {
        window.clearTimeout(dragCloseTimerRef.current);
        dragCloseTimerRef.current = null;
      }
    };
  }, []);

  // Auto-collapse on outside tap (ignoring taps inside the menu panel OR on Modino's avatar)
  useEffect(() => {
    if (!isOpen) return;
    const handleOutsidePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (rootRef.current?.contains(target)) return;
      if (portalPanelRef.current?.contains(target)) return;
      if (avatarRef.current?.contains(target)) return;
      onClose();
    };
    window.addEventListener('pointerdown', handleOutsidePointerDown, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleOutsidePointerDown);
    };
  }, [avatarRef, isOpen, onClose]);

  const stopBubbleOnly = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  const handleSnackPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    snackId: ModinoSnackId,
    emoji: string,
  ) => {
    e.stopPropagation();
    justDraggedFeedRef.current = false;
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

  const handleSnackPointerUp = (
    e: React.PointerEvent<HTMLButtonElement>,
    snackId: ModinoSnackId,
  ) => {
    e.stopPropagation();
    const active = draggingSnack;
    setDraggingSnack(null);

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic pointer capture error
    }

    // Normal taps are handled inside onClick so the panel NEVER unmounts before the
    // browser synthesizes the follow-up click event (preventing click-through to Stage 4).
    if (!active || !active.moved) {
      return;
    }

    // Drag drop check: generous 44px halo around Modino avatar
    const el = avatarRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const pad = 44;
      const droppedOnModino =
        e.clientX >= rect.left - pad &&
        e.clientX <= rect.right + pad &&
        e.clientY >= rect.top - pad &&
        e.clientY <= rect.bottom + pad;
      if (droppedOnModino) {
        justDraggedFeedRef.current = true;
        onFeedSnack(snackId, {
          emoji: active.emoji,
          originX: e.clientX,
          originY: e.clientY,
        });
        if (dragCloseTimerRef.current !== null) {
          window.clearTimeout(dragCloseTimerRef.current);
        }
        dragCloseTimerRef.current = window.setTimeout(() => {
          dragCloseTimerRef.current = null;
          justDraggedFeedRef.current = false;
          setShowSnackTray(false);
          onClose();
        }, 60);
      }
    }
  };

  const handleSnackClick = (
    e: React.MouseEvent<HTMLButtonElement>,
    snackId: ModinoSnackId,
    emoji: string,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (justDraggedFeedRef.current) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    onFeedSnack(snackId, {
      emoji,
      originX: rect.left + rect.width / 2,
      originY: rect.top + rect.height / 2,
    });
    setShowSnackTray(false);
    onClose();
  };

  const closetMeta = MODINO_CLOSET_META[manualCloset];
  const isBelowArena = panelPosition === 'below_arena';

  const panelBody = (
    <div
      ref={portalPanelRef}
      data-testid="modino-mini-menu-panel"
      data-panel-position={panelPosition}
      role="region"
      aria-label="Modino toys and friendship panel"
      onPointerDown={stopBubbleOnly}
      onTouchStart={stopBubbleOnly}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      className={`animate-modino-bubble pointer-events-auto max-w-[calc(100vw-24px)] touch-manipulation rounded-2xl border border-rose-200/90 bg-gradient-to-br from-[#FFFDFB]/97 via-[#FFF6FA]/97 to-[#FFF2F6]/97 shadow-[0_14px_34px_rgba(92,52,72,0.22)] backdrop-blur-xl ${
        isBelowArena ? 'w-[312px] p-2' : 'w-[238px] p-2.5'
      }`}
      style={{
        transformOrigin: isBelowArena ? 'top center' : 'bottom left',
      }}
    >
      {/* Slim Pastel Friendship XP Meter (#20) */}
      <div data-testid="modino-xp-bar-wrap" className={isBelowArena ? 'mb-1.5' : 'mb-2'}>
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

          {/* Compact Tool Buttons (NO Fortune Teller / Crystal Ball) */}
          <div
            className={
              isBelowArena && hideBalloonRide
                ? 'grid grid-cols-5 gap-1'
                : hideBalloonRide
                  ? 'flex flex-wrap justify-center gap-1.5'
                  : 'grid grid-cols-3 gap-1.5'
            }
          >
            <button
              type="button"
              data-testid="modino-menu-feed-btn"
              onPointerDown={stopBubbleOnly}
              onTouchStart={stopBubbleOnly}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setShowSnackTray((prev) => !prev);
              }}
              className={`flex min-h-[38px] cursor-pointer touch-manipulation flex-col items-center justify-center rounded-xl border px-0.5 py-1 text-[9.5px] font-bold transition-transform duration-150 active:scale-95 ${
                hideBalloonRide && !isBelowArena ? 'w-[calc(33.333%-5px)]' : ''
              } ${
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
              onPointerDown={stopBubbleOnly}
              onTouchStart={stopBubbleOnly}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onCycleCloset();
              }}
              className={`flex min-h-[38px] cursor-pointer touch-manipulation flex-col items-center justify-center rounded-xl border border-rose-100 bg-white/90 px-0.5 py-1 text-[9.5px] font-bold text-[#5C3448] transition-transform duration-150 hover:bg-rose-50/80 active:scale-95 ${
                hideBalloonRide && !isBelowArena ? 'w-[calc(33.333%-5px)]' : ''
              }`}
            >
              <span className="text-[14px] leading-none" aria-hidden="true">
                🎀
              </span>
              <span className="mt-0.5 leading-none">{MODINO_MINI_MENU_LABELS.closet}</span>
            </button>

            <button
              type="button"
              data-testid="modino-menu-headphones-btn"
              aria-pressed={isHeadphonesOn}
              aria-label={isHeadphonesOn ? 'Remove Modino headphones' : 'Put on Modino headphones'}
              onPointerDown={stopBubbleOnly}
              onTouchStart={stopBubbleOnly}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleHeadphones();
              }}
              className={`flex min-h-[38px] cursor-pointer touch-manipulation flex-col items-center justify-center rounded-xl border px-0.5 py-1 text-[9.5px] font-bold transition-transform duration-150 active:scale-95 ${
                hideBalloonRide && !isBelowArena ? 'w-[calc(33.333%-5px)]' : ''
              } ${
                isHeadphonesOn
                  ? 'border-pink-300 bg-pink-100/90 text-rose-700 shadow-[0_2px_8px_rgba(244,114,182,0.22)]'
                  : 'border-rose-100 bg-white/90 text-[#5C3448] hover:bg-pink-50/80'
              }`}
            >
              <span className="text-[14px] leading-none" aria-hidden="true">
                🎧
              </span>
              <span
                className={`mt-0.5 leading-none ${
                  isBelowArena && !isHeadphonesOn ? 'text-[8.5px] tracking-[-0.02em]' : ''
                }`}
              >
                {isHeadphonesOn ? MODINO_MINI_MENU_LABELS.headphonesOn : MODINO_MINI_MENU_LABELS.headphones}
              </span>
            </button>

            <button
              type="button"
              data-testid="modino-menu-selfie-btn"
              onPointerDown={stopBubbleOnly}
              onTouchStart={stopBubbleOnly}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onTriggerSelfie();
                onClose();
              }}
              className={`flex min-h-[38px] cursor-pointer touch-manipulation flex-col items-center justify-center rounded-xl border border-rose-100 bg-white/90 px-0.5 py-1 text-[9.5px] font-bold text-[#5C3448] transition-transform duration-150 hover:bg-rose-50/80 active:scale-95 ${
                hideBalloonRide && !isBelowArena ? 'w-[calc(33.333%-5px)]' : ''
              }`}
            >
              <span className="text-[14px] leading-none" aria-hidden="true">
                📸
              </span>
              <span className="mt-0.5 leading-none">{MODINO_MINI_MENU_LABELS.selfie}</span>
            </button>

            {!hideBalloonRide && (
              <button
                type="button"
                data-testid="modino-menu-balloon-btn"
                onPointerDown={stopBubbleOnly}
                onTouchStart={stopBubbleOnly}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onBalloonRide();
                  onClose();
                }}
                className="flex min-h-[38px] cursor-pointer touch-manipulation flex-col items-center justify-center rounded-xl border border-rose-100 bg-white/90 px-1 py-1 text-[10px] font-bold text-[#5C3448] transition-transform duration-150 hover:bg-rose-50/80 active:scale-95"
              >
                <span className="text-[14px] leading-none" aria-hidden="true">
                  🎈
                </span>
                <span className="mt-0.5 leading-none">{MODINO_MINI_MENU_LABELS.topRide}</span>
              </button>
            )}

            <button
              type="button"
              data-testid="modino-menu-mic-btn"
              aria-pressed={isMicBounceOn}
              onPointerDown={stopBubbleOnly}
              onTouchStart={stopBubbleOnly}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleMicBounce();
              }}
              className={`flex min-h-[38px] cursor-pointer touch-manipulation flex-col items-center justify-center rounded-xl border px-0.5 py-1 text-[9.5px] font-bold transition-transform duration-150 active:scale-95 ${
                hideBalloonRide && !isBelowArena ? 'w-[calc(33.333%-5px)]' : ''
              } ${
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
              onPointerDown={stopBubbleOnly}
              onTouchStart={stopBubbleOnly}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              className={`pointer-events-auto touch-manipulation rounded-xl border border-rose-200/80 bg-white/95 ${
                isBelowArena ? 'mt-1.5 p-1' : 'mt-2 p-1.5'
              }`}
            >
              <p
                className={`text-center font-semibold text-rose-500 ${
                  isBelowArena ? 'mb-0.5 text-[9px] leading-tight' : 'mb-1 text-[9.5px]'
                }`}
              >
                {MODINO_MINI_MENU_LABELS.snackHint}
              </p>
              <div className="grid grid-cols-3 gap-1">
                {MODINO_SNACKS.map((snack) => (
                  <button
                    key={snack.id}
                    type="button"
                    data-testid={`modino-snack-${snack.id}`}
                    onTouchStart={stopBubbleOnly}
                    onPointerDown={(e) => handleSnackPointerDown(e, snack.id, snack.emoji)}
                    onPointerMove={handleSnackPointerMove}
                    onPointerUp={(e) => handleSnackPointerUp(e, snack.id)}
                    onPointerCancel={(e) => {
                      e.stopPropagation();
                      setDraggingSnack(null);
                    }}
                    onClick={(e) => handleSnackClick(e, snack.id, snack.emoji)}
                    className={`flex touch-none cursor-grab items-center justify-center rounded-lg border border-rose-100 bg-rose-50/60 font-bold text-[#5C3448] transition-transform duration-150 hover:bg-rose-100/70 active:scale-95 ${
                      isBelowArena
                        ? 'min-h-[28px] flex-row gap-1 px-1 py-0.5 text-[9.5px]'
                        : 'min-h-[36px] flex-col px-1 py-1 text-[10px]'
                    }`}
                  >
                    <span
                      className={isBelowArena ? 'text-[13px] leading-none' : 'text-[16px] leading-none'}
                      aria-hidden="true"
                    >
                      {snack.emoji}
                    </span>
                    <span className={isBelowArena ? 'leading-none' : 'mt-0.5 leading-none'}>
                      {snack.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
    </div>
  );

  const portalWidthPx = 312;
  const clampedPortalLeft =
    portalAnchor && typeof window !== 'undefined'
      ? Math.max(
          12,
          Math.min(
            window.innerWidth - Math.min(portalWidthPx, window.innerWidth - 24) - 12,
            portalAnchor.centerX - Math.min(portalWidthPx, window.innerWidth - 24) / 2,
          ),
        )
      : 12;

  return (
    <div
      ref={rootRef}
      onPointerDown={stopBubbleOnly}
      onTouchStart={stopBubbleOnly}
      onClick={stopBubbleOnly}
      className="pointer-events-auto static flex items-center touch-manipulation"
    >
      {/* Compact ✨ Mini-Menu Toggle Button */}
      <button
        type="button"
        data-testid="modino-mini-menu-btn"
        aria-expanded={isOpen}
        aria-label={isOpen ? MODINO_MINI_MENU_LABELS.toggleCloseAria : MODINO_MINI_MENU_LABELS.toggleAria}
        onPointerDown={stopBubbleOnly}
        onTouchStart={stopBubbleOnly}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onToggleOpen();
        }}
        className={`flex h-6 min-w-6 cursor-pointer touch-manipulation items-center justify-center rounded-full border px-1.5 text-[11px] font-bold shadow-[0_3px_10px_rgba(92,52,72,0.16)] backdrop-blur-md transition-all duration-150 hover:scale-105 active:scale-95 ${
          isOpen
            ? 'border-rose-300 bg-rose-500 text-white'
            : 'border-rose-200/90 bg-white/94 text-rose-500 hover:bg-rose-50'
        }`}
      >
        <span aria-hidden="true">{isOpen ? '✕' : '✨'}</span>
      </button>

      {/* Above-Dock Panel (Stage 4 bottom-left): anchored strictly 14px above Modino's head/ears */}
      {isOpen && !isBelowArena && (
        <div className="pointer-events-none absolute bottom-[calc(100%+14px)] left-0 z-[85]">
          {panelBody}
        </div>
      )}

      {/* Below-Arena Panel (11:57 PreMidnightShow): portaled to body above PreMidnightShow overlay strictly below Modino + label */}
      {isOpen && isBelowArena && portalAnchor && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="pointer-events-none fixed z-[10050]"
              style={{
                top: `${portalAnchor.top}px`,
                left: `${clampedPortalLeft}px`,
              }}
            >
              {panelBody}
            </div>,
            document.body,
          )
        : null}

      {/* Dragging Snack Ghost */}
      {draggingSnack && draggingSnack.moved && typeof document !== 'undefined'
        ? createPortal(
            <span
              aria-hidden="true"
              className="pointer-events-none fixed left-0 top-0 z-[10060] select-none text-2xl drop-shadow-md"
              style={{
                transform: `translate3d(${draggingSnack.x - 14}px, ${draggingSnack.y - 14}px, 0) scale(1.22)`,
              }}
            >
              {draggingSnack.emoji}
            </span>,
            document.body,
          )
        : null}
    </div>
  );
};

