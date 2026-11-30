import React from 'react';
import type { ModinoBroadcastAct, ModinoHeadgear } from './modinoTypes';

interface ModinoSvgAccessoriesProps {
  headgear: ModinoHeadgear;
  showHeadphones: boolean;
  broadcastAct: ModinoBroadcastAct;
  isBalloonRide: boolean;
  isTapliCheer: boolean;
}

/**
 * Crisp pastel SVG props rendered inside ModinoAvatarSvg's characterRig (viewBox 0 0 120 120)
 * so accessories track every jump, twirl, squish, and backflip seamlessly.
 */
export const ModinoSvgAccessories: React.FC<ModinoSvgAccessoriesProps> = ({
  headgear,
  showHeadphones,
  broadcastAct,
  isBalloonRide,
  isTapliCheer,
}) => {
  return (
    <g data-testid="modino-svg-accessories" className="pointer-events-none">
      {/* 1. Single-slot headgear (strict priority order, zero clash) */}
      {headgear === 'party_hat' && (
        <g data-testid="modino-gear-party-hat" transform="translate(60, 31) rotate(8)">
          <polygon
            points="0,-24 -12,4 12,4"
            fill="#F9A8D4"
            stroke="#3A2832"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path d="M-7,-7 L7,-7 M-4,-14 L4,-14" stroke="#FEF08A" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="0" cy="-25" r="4.4" fill="#FDE047" stroke="#3A2832" strokeWidth="1.7" />
        </g>
      )}

      {headgear === 'golden_crown' && (
        <g data-testid="modino-gear-golden-crown" transform="translate(60, 29)">
          <path
            d="M-15 6 L-17 -9 L-7 -1 L0 -14 L7 -1 L17 -9 L15 6 Z"
            fill="#FDE047"
            stroke="#92400E"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <circle cx="0" cy="-14.5" r="2.6" fill="#FB7185" />
          <circle cx="-17" cy="-9.5" r="2.2" fill="#F472B6" />
          <circle cx="17" cy="-9.5" r="2.2" fill="#F472B6" />
          <rect x="-13" y="2.5" width="26" height="3.2" rx="1.6" fill="#F59E0B" />
        </g>
      )}

      {headgear === 'pink_bow' && (
        <g data-testid="modino-gear-pink-bow" transform="translate(60, 34)">
          <ellipse
            cx="-11"
            cy="-1"
            rx="10"
            ry="6.8"
            transform="rotate(-14 -11 -1)"
            fill="#F472B6"
            stroke="#3A2832"
            strokeWidth="2"
          />
          <ellipse
            cx="11"
            cy="-1"
            rx="10"
            ry="6.8"
            transform="rotate(14 11 -1)"
            fill="#F472B6"
            stroke="#3A2832"
            strokeWidth="2"
          />
          <circle cx="0" cy="-1" r="4.8" fill="#FCE7F3" stroke="#3A2832" strokeWidth="1.9" />
        </g>
      )}

      {headgear === 'sunglasses' && (
        <g data-testid="modino-gear-sunglasses" transform="translate(60, 62)">
          <rect
            x="-24"
            y="-6.5"
            width="20"
            height="13"
            rx="5.5"
            fill="#1F1622"
            stroke="#3A2832"
            strokeWidth="2"
          />
          <rect
            x="4"
            y="-6.5"
            width="20"
            height="13"
            rx="5.5"
            fill="#1F1622"
            stroke="#3A2832"
            strokeWidth="2"
          />
          <path d="M-4 -1 L4 -1" stroke="#3A2832" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M-20 -3 L-13 3" stroke="#F9A8D4" strokeWidth="1.8" strokeLinecap="round" opacity="0.8" />
          <path d="M8 -3 L15 3" stroke="#F9A8D4" strokeWidth="1.8" strokeLinecap="round" opacity="0.8" />
        </g>
      )}

      {headgear === 'cozy_scarf' && (
        <g data-testid="modino-gear-cozy-scarf" transform="translate(60, 86)">
          <rect
            x="-23"
            y="-6"
            width="46"
            height="11.5"
            rx="5.7"
            fill="#FDA4AF"
            stroke="#3A2832"
            strokeWidth="2"
          />
          <path d="M-14 -5 L-14 5 M-4 -5 L-4 5 M6 -5 L6 5 M15 -5 L15 5" stroke="#FFF1F2" strokeWidth="2" opacity="0.8" />
          <rect
            x="8"
            y="2"
            width="9.5"
            height="15"
            rx="4.2"
            fill="#FB7185"
            stroke="#3A2832"
            strokeWidth="1.9"
          />
        </g>
      )}

      {headgear === 'nightcap' && (
        <g data-testid="modino-gear-nightcap" transform="translate(60, 32)">
          <path
            d="M-18 5 C-16 -14 2 -22 20 -11 C25 -8 28 -2 25 3 C18 -2 10 -4 6 4 Z"
            fill="#C7D2FE"
            stroke="#3A2832"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect
            x="-20"
            y="2"
            width="36"
            height="7"
            rx="3.5"
            fill="#FFFDF9"
            stroke="#3A2832"
            strokeWidth="1.9"
          />
          <circle cx="26" cy="3" r="4.5" fill="#FEF08A" stroke="#3A2832" strokeWidth="1.7" />
        </g>
      )}

      {headgear === 'detective_glasses' && (
        <g data-testid="modino-gear-detective" transform="translate(60, 62)">
          <circle cx="-13.5" cy="0" r="8.2" fill="rgba(255,255,255,0.28)" stroke="#92400E" strokeWidth="2.1" />
          <circle cx="13.5" cy="0" r="8.2" fill="rgba(255,255,255,0.28)" stroke="#92400E" strokeWidth="2.1" />
          <path d="M-5.3 0 L5.3 0" stroke="#92400E" strokeWidth="2.1" />
          {/* Tiny side magnifying lens */}
          <g transform="translate(27, 13) rotate(-25)">
            <circle cx="0" cy="0" r="6.5" fill="#E0F2FE" stroke="#3A2832" strokeWidth="2" />
            <path d="M4.5 4.8 L10 10.5" stroke="#92400E" strokeWidth="2.8" strokeLinecap="round" />
          </g>
        </g>
      )}

      {headgear === 'tapli_helmet' && (
        <g data-testid="modino-gear-helmet" transform="translate(60, 35)">
          <path
            d="M-23 5 C-23 -13 -12 -21 0 -21 C12 -21 23 -13 23 5 Z"
            fill="#FDE68A"
            stroke="#3A2832"
            strokeWidth="2.1"
          />
          <rect x="-25" y="2" width="50" height="5.5" rx="2.75" fill="#F59E0B" stroke="#3A2832" strokeWidth="1.8" />
          <path d="M0 -18 L0 2" stroke="#FFFBEB" strokeWidth="2.6" strokeLinecap="round" opacity="0.85" />
        </g>
      )}

      {headgear === 'time_capsule_envelope' && (
        <g data-testid="modino-gear-envelope" transform="translate(92, 74) rotate(-10)">
          <rect
            x="-12"
            y="-8.5"
            width="24"
            height="17"
            rx="3.2"
            fill="#FFF7ED"
            stroke="#3A2832"
            strokeWidth="1.9"
          />
          <path d="M-11 -7 L0 1.5 L11 -7" fill="none" stroke="#3A2832" strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="0" cy="1.8" r="3.4" fill="#FB7185" />
        </g>
      )}

      {/* 2. Independent Overlay: Pastel Headphones (controlled by manual Headphones toggle) */}
      {showHeadphones && (
        <g data-testid="modino-headphones-overlay">
          <path
            d="M27 56 C27 28 93 28 93 56"
            fill="none"
            stroke="#F472B6"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <rect
            x="19.5"
            y="50"
            width="10.5"
            height="19"
            rx="5.2"
            fill="#FCE7F3"
            stroke="#3A2832"
            strokeWidth="2.1"
          />
          <rect
            x="90"
            y="50"
            width="10.5"
            height="19"
            rx="5.2"
            fill="#FCE7F3"
            stroke="#3A2832"
            strokeWidth="2.1"
          />
        </g>
      )}

      {/* 3. Independent Overlay: Remote Broadcast Megaphone (Cheer / Hype / Confetti) */}
      {broadcastAct === 'megaphone' && (
        <g data-testid="modino-megaphone-overlay" transform="translate(97, 67) rotate(-14)">
          <polygon
            points="-6,-3 10,-11 10,9 -6,3"
            fill="#FDE047"
            stroke="#3A2832"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="-10" y="-3" width="5" height="7" rx="2" fill="#F472B6" stroke="#3A2832" strokeWidth="1.8" />
          <path d="M13 -7 L18 -10 M14 0 L20 0 M13 6 L18 9" stroke="#FB7185" strokeWidth="2.1" strokeLinecap="round" />
        </g>
      )}

      {/* 4. Independent Overlay: Pastel Pink Balloon during Balloon Ride to Top */}
      {isBalloonRide && (
        <g data-testid="modino-balloon-overlay" transform="translate(96, 18)">
          <path d="M0 14 Q-6 34 -14 54" fill="none" stroke="#9D174D" strokeWidth="1.6" strokeLinecap="round" />
          <ellipse cx="0" cy="0" rx="13.5" ry="16" fill="#F9A8D4" stroke="#3A2832" strokeWidth="2" />
          <ellipse cx="-4.5" cy="-5" rx="3.2" ry="5.5" fill="#FFFFFF" opacity="0.58" transform="rotate(-18 -4.5 -5)" />
        </g>
      )}

      {/* 5. Independent Overlay: 10/10 Scorecard Badge during Tapli Cheer */}
      {isTapliCheer && (
        <g data-testid="modino-scorecard-overlay" transform="translate(95, 34) rotate(8)">
          <rect
            x="-17"
            y="-11"
            width="34"
            height="22"
            rx="6"
            fill="#FFFBEB"
            stroke="#D97706"
            strokeWidth="2"
          />
          <text
            x="0"
            y="4"
            textAnchor="middle"
            fontSize="10.5"
            fontWeight="800"
            fill="#92400E"
          >
            10/10
          </text>
        </g>
      )}
    </g>
  );
};

interface ModinoOuterRingsProps {
  isCharging: boolean;
  isHugCharging: boolean;
  showSelfieFlash: boolean;
}

/**
 * Ambient outer aura rings positioned behind/around Modino's avatar button (strictly GPU transform/opacity).
 */
export const ModinoOuterRings: React.FC<ModinoOuterRingsProps> = ({
  isCharging,
  isHugCharging,
  showSelfieFlash,
}) => {
  return (
    <>
      {isCharging && (
        <span
          data-testid="modino-charging-aura"
          aria-hidden="true"
          className="animate-modino-charging-aura pointer-events-none absolute -inset-1.5 rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(251,191,36,0.34) 0%, rgba(253,224,71,0.14) 55%, transparent 74%)',
          }}
        />
      )}

      {isHugCharging && (
        <span
          data-testid="modino-hug-charge-glow"
          aria-hidden="true"
          className="animate-modino-hug-glow pointer-events-none absolute -inset-2.5 rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(244,114,182,0.44) 0%, rgba(251,191,36,0.22) 55%, transparent 76%)',
            boxShadow: '0 0 24px rgba(244,114,182,0.52)',
          }}
        />
      )}

      {showSelfieFlash && (
        <span
          data-testid="modino-selfie-flash-ring"
          aria-hidden="true"
          className="animate-modino-selfie-flash pointer-events-none absolute -inset-4 rounded-full border-4 border-amber-200/90"
          style={{
            background:
              'radial-gradient(circle, rgba(255,255,255,0.88) 0%, rgba(253,230,138,0.42) 48%, transparent 72%)',
          }}
        />
      )}
    </>
  );
};
