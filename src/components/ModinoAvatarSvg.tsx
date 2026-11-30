import { useId, type ReactNode } from 'react';
import type { ModinoMood } from '../utils/modinoReactions';
import type { ModinoBlushLevel, ModinoPoseOverride } from '../utils/modinoPhysics';
import type { ModinoEarTwitch, ModinoSpecialEyes } from './modino/modinoTypes';

interface ModinoAvatarSvgProps {
  mood: ModinoMood;
  tapRippleKey: number;
  paused?: boolean;
  blushLevel?: ModinoBlushLevel;
  poseOverride?: ModinoPoseOverride;
  eyeOffset?: { x: number; y: number };
  specialEyes?: ModinoSpecialEyes;
  earTwitch?: ModinoEarTwitch;
  soundBounceLevel?: number;
  isMusicBouncing?: boolean;
  isPurring?: boolean;
  isDizzyWobble?: boolean;
  isBackflipping?: boolean;
  isChomping?: boolean;
  isBalloonRide?: boolean;
  hideDefaultBow?: boolean;
  accessoriesNode?: ReactNode;
}

export function ModinoAvatarSvg({
  mood,
  tapRippleKey,
  paused = false,
  blushLevel = 'normal',
  poseOverride = 'none',
  eyeOffset,
  specialEyes = 'none',
  earTwitch = 'none',
  soundBounceLevel = 0,
  isMusicBouncing = false,
  isPurring = false,
  isDizzyWobble = false,
  isBackflipping = false,
  isChomping = false,
  isBalloonRide = false,
  hideDefaultBow = false,
  accessoriesNode,
}: ModinoAvatarSvgProps) {
  const uid = useId().replace(/:/g, '');
  const bodyGradId = `modino-body-${uid}`;
  const earGradId = `modino-ear-${uid}`;
  const bellyGradId = `modino-belly-${uid}`;
  const bowGradId = `modino-bow-${uid}`;
  const blushGlowId = `modino-blush-glow-${uid}`;

  const isDragged = poseOverride === 'dragged';
  const isSnapLand = poseOverride === 'snap_land';
  const isTwirl = poseOverride === 'twirl';
  const isCheerWave = poseOverride === 'cheer_wave';
  const isTripleHop = poseOverride === 'triple_hop';
  const isMiniHop = poseOverride === 'mini_hop';
  const isEarWiggle = poseOverride === 'ear_wiggle';
  const isHeadTilt = poseOverride === 'head_tilt';
  const isHappyWiggle = poseOverride === 'happy_wiggle';

  const isSleep = mood === 'sleepy_zzz' && !isDragged;
  const isJump = mood === 'jump';
  const isGreeting = mood === 'greeting';
  const isHappy = mood === 'happy_smile';
  const isLaugh = mood === 'laugh' || isTripleHop;
  const isSurprised = mood === 'surprised' || isDragged;
  const isShy = mood === 'shy_blush';
  const isKiss = mood === 'kiss';
  const isEw = mood === 'ew_cringe';
  const isIdle = mood === 'idle';

  const effectiveBlush: ModinoBlushLevel =
    blushLevel === 'super'
      ? 'super'
      : blushLevel === 'blush' || isShy || isKiss || isSnapLand
        ? 'blush'
        : 'normal';

  const bodyAnimClass = paused
    ? ''
    : isBackflipping
      ? 'animate-modino-victory-backflip'
      : isBalloonRide
        ? 'animate-modino-balloon-float'
        : isDizzyWobble
          ? 'animate-modino-dizzy-wobble'
          : isPurring
            ? 'animate-modino-purr-squish'
            : isChomping
              ? 'animate-modino-chomp'
              : isDragged
                ? 'animate-modino-drag-wiggle'
                : isTripleHop
                  ? 'animate-modino-triple-hop'
                  : isTwirl
                    ? 'animate-modino-twirl'
                    : isCheerWave
                      ? 'animate-modino-cheer-wave'
                      : isSnapLand
                        ? 'animate-modino-land-squash'
                        : isMiniHop
                          ? 'animate-modino-mini-hop'
                          : isHeadTilt
                            ? 'animate-modino-head-tilt'
                            : isHappyWiggle
                              ? 'animate-modino-happy-wiggle'
                              : isSleep
                                ? 'animate-modino-sleep'
                                : isJump
                                  ? 'animate-modino-jump'
                                  : isGreeting
                                    ? 'animate-modino-greeting'
                                    : isHappy
                                      ? 'animate-modino-happy'
                                      : isSurprised
                                        ? 'animate-modino-surprised'
                                        : isLaugh
                                          ? 'animate-modino-laugh'
                                          : isShy
                                            ? 'animate-modino-shy'
                                            : isKiss
                                              ? 'animate-modino-kiss'
                                              : isEw
                                                ? 'animate-modino-ew'
                                                : isMusicBouncing
                                                  ? 'animate-modino-music-bob'
                                                  : 'animate-modino-idle';

  const shadowAnimClass = paused
    ? ''
    : isDragged || isBalloonRide
      ? 'opacity-0 transition-opacity duration-150'
      : isJump || isGreeting || isSurprised || isTripleHop || isMiniHop || isBackflipping
        ? 'animate-modino-shadow-jump'
        : isSleep
          ? 'animate-modino-shadow-sleep'
          : 'animate-modino-shadow-idle';

  const leftEarClass = paused
    ? ''
    : earTwitch === 'left'
      ? 'animate-modino-ear-twitch-left'
      : isDragged || isEarWiggle
        ? 'animate-modino-ear-left-wiggle'
        : isSleep
          ? 'modino-ear-left-sleep'
          : isSurprised || soundBounceLevel > 0.16
            ? 'modino-ear-left-perk'
            : isJump || isGreeting || isTripleHop || isMiniHop || isBackflipping
              ? 'animate-modino-ear-left-flop'
              : 'animate-modino-ear-left-idle';

  const rightEarClass = paused
    ? ''
    : earTwitch === 'right'
      ? 'animate-modino-ear-twitch-right'
      : isDragged || isEarWiggle
        ? 'animate-modino-ear-right-wiggle'
        : isSleep
          ? 'modino-ear-right-sleep'
          : isSurprised || soundBounceLevel > 0.16
            ? 'modino-ear-right-perk'
            : isJump || isGreeting || isTripleHop || isMiniHop || isBackflipping
              ? 'animate-modino-ear-right-flop'
              : 'animate-modino-ear-right-idle';

  const leftArmClass = paused
    ? ''
    : isDragged
      ? 'animate-modino-arm-flail-left'
      : isShy || effectiveBlush === 'super'
        ? 'modino-arm-left-shy'
        : isJump || isLaugh || isTwirl || isBackflipping || specialEyes === 'wink_selfie'
          ? 'modino-arm-left-cheer'
          : '';

  const rightArmClass = paused
    ? ''
    : isDragged
      ? 'animate-modino-arm-flail-right'
      : isGreeting || isKiss || isCheerWave || specialEyes === 'wink_selfie'
        ? 'animate-modino-arm-wave'
        : isShy || effectiveBlush === 'super'
          ? 'modino-arm-right-shy'
          : isJump || isLaugh || isTwirl || isBackflipping
            ? 'modino-arm-right-cheer'
            : '';

  const hasSpecialEyes = specialEyes !== 'none';
  const showNormalEyes = !hasSpecialEyes && !isDragged && !isTripleHop && (isIdle || isJump);
  const showHappyEyes = !hasSpecialEyes && !isDragged && !isTripleHop && (isHappy || isGreeting || isTwirl || isCheerWave);
  const showLaughEyes = !hasSpecialEyes && !isDragged && isLaugh;
  const showSurprisedEyes = !hasSpecialEyes && isSurprised;
  const showShyEyes = !hasSpecialEyes && !isDragged && !isTripleHop && isShy;
  const showKissEyes = !hasSpecialEyes && !isDragged && !isTripleHop && isKiss;
  const showEwEyes = !hasSpecialEyes && !isDragged && !isTripleHop && isEw;
  const showSleepEyes = !hasSpecialEyes && isSleep;

  const showSmileMouth =
    specialEyes === 'purr' ||
    specialEyes === 'wink_selfie' ||
    (!isDragged && !isTripleHop && specialEyes !== 'dizzy' && (isIdle || isGreeting || isHappy || isShy || isJump || isTwirl || isCheerWave));
  const showLaughMouth = !isDragged && isLaugh && specialEyes === 'none';
  const showSurprisedMouth = isSurprised && specialEyes === 'none';
  const showKissMouth = !isDragged && !isTripleHop && isKiss && specialEyes === 'none';
  const showEwMouth = (!isDragged && !isTripleHop && isEw) || specialEyes === 'dizzy';
  const showSleepMouth = isSleep && specialEyes === 'none';

  const safeEyeX = eyeOffset ? Math.max(-2.5, Math.min(2.5, eyeOffset.x)) : 0;
  const safeEyeY = eyeOffset ? Math.max(-2.5, Math.min(2.5, eyeOffset.y)) : 0;
  const micBounceLiftPx = soundBounceLevel > 0.04 ? -(soundBounceLevel * 7) : 0;
  const micBounceScaleY = soundBounceLevel > 0.04 ? 1 + soundBounceLevel * 0.07 : 1;

  const blushFill =
    effectiveBlush === 'super'
      ? 'rgba(236, 72, 134, 0.92)'
      : effectiveBlush === 'blush'
        ? 'rgba(235, 92, 145, 0.82)'
        : 'rgba(240, 128, 168, 0.42)';
  const blushRx = effectiveBlush === 'super' ? 10.6 : effectiveBlush === 'blush' ? 9.4 : 7.4;
  const blushRy = effectiveBlush === 'super' ? 6.4 : effectiveBlush === 'blush' ? 5.7 : 4.2;

  return (
    <svg
      viewBox="0 0 120 120"
      preserveAspectRatio="xMidYMid meet"
      overflow="visible"
      aria-hidden="true"
      className="block h-full w-full overflow-visible select-none"
    >
      <defs>
        <linearGradient id={bodyGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFDF9" />
          <stop offset="68%" stopColor="#FFF4F8" />
          <stop offset="100%" stopColor="#FFEBF3" />
        </linearGradient>
        <linearGradient id={earGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#E6DCFA" />
          <stop offset="100%" stopColor="#D1C1F2" />
        </linearGradient>
        <radialGradient id={bellyGradId} cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#FFF9F0" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#FFF0E4" stopOpacity="0.15" />
        </radialGradient>
        <linearGradient id={bowGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF1C2" />
          <stop offset="52%" stopColor="#FCE5A6" />
          <stop offset="100%" stopColor="#E6B85C" />
        </linearGradient>
        <radialGradient id={blushGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FF7AA8" stopOpacity="0.82" />
          <stop offset="62%" stopColor="#FF9EC0" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#FF9EC0" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Layer 10: Subtle tap ripple ring & soft warm mood aura behind Modino */}
      {(isKiss || isShy || isHappy || isGreeting || effectiveBlush !== 'normal' || isTwirl) && !paused && (
        <circle
          cx="60"
          cy="68"
          r={effectiveBlush === 'super' ? 42 : 38}
          fill={
            effectiveBlush === 'super'
              ? 'rgba(249, 152, 190, 0.34)'
              : 'rgba(249, 194, 214, 0.22)'
          }
          className="transition-opacity duration-300"
        />
      )}
      {tapRippleKey > 0 && !paused && (
        <circle
          key={tapRippleKey}
          cx="60"
          cy="68"
          r="34"
          fill="none"
          stroke="rgba(217, 75, 125, 0.42)"
          strokeWidth="2.5"
          className="animate-modino-tap-ripple"
          style={{ transformOrigin: '60px 68px' }}
        />
      )}

      {/* Layer 1: Soft rose ground shadow (shrinks on jump) */}
      <ellipse
        data-layer="groundShadow"
        cx="60"
        cy="107"
        rx="28"
        ry="6.5"
        fill="rgba(166, 58, 98, 0.16)"
        className={shadowAnimClass}
        style={{ transformOrigin: '60px 107px' }}
      />

      {/* Main animated character rig pivoted cleanly at bottom-center (60px 104px) */}
      <g
        style={
          micBounceLiftPx !== 0
            ? {
                transform: `translate3d(0, ${micBounceLiftPx}px, 0) scale(1, ${micBounceScaleY})`,
                transformOrigin: '60px 104px',
                transition: 'transform 60ms ease-out',
              }
            : undefined
        }
      >
      <g
        data-layer="characterRig"
        className={bodyAnimClass}
        style={{ transformOrigin: '60px 104px' }}
      >
        {/* Layer 2: Floppy Pastel Lilac Ears pivoted at ear roots */}
        <g data-layer="backEars">
          <g className={leftEarClass} style={{ transformOrigin: '42px 39px' }}>
            <ellipse
              cx="34"
              cy="25"
              rx="11.5"
              ry="20"
              transform="rotate(-22 34 25)"
              fill={`url(#${earGradId})`}
            />
            <ellipse
              cx="34.5"
              cy="26"
              rx="6"
              ry="12.5"
              transform="rotate(-22 34.5 26)"
              fill="#F9C6DA"
              opacity="0.88"
            />
          </g>

          <g className={rightEarClass} style={{ transformOrigin: '78px 39px' }}>
            <ellipse
              cx="86"
              cy="25"
              rx="11.5"
              ry="20"
              transform="rotate(22 86 25)"
              fill={`url(#${earGradId})`}
            />
            <ellipse
              cx="85.5"
              cy="26"
              rx="6"
              ry="12.5"
              transform="rotate(22 85.5 26)"
              fill="#F9C6DA"
              opacity="0.88"
            />
          </g>
        </g>

        {/* Layer 3: Squishy Marshmallow Teardrop Torso + Soft Peach Belly Highlight */}
        <g data-layer="squishBody">
          <path
            d="M60 32 C84 32 96 50 96 74 C96 95 82 104 60 104 C38 104 24 95 24 74 C24 50 36 32 60 32 Z"
            fill={`url(#${bodyGradId})`}
            stroke="rgba(217, 75, 125, 0.14)"
            strokeWidth="1"
          />
          {/* Subtle top-head rim shine */}
          <ellipse cx="52" cy="41" rx="14" ry="5.5" fill="#FFFFFF" opacity="0.72" />
          {/* Soft peach belly patch */}
          <ellipse cx="60" cy="87" rx="20" ry="13" fill={`url(#${bellyGradId})`} />

          {/* Mini Buttercream-Gold Bow / Sparkle Pin perched gently near right ear */}
          {!hideDefaultBow && (
            <g transform="translate(77 35) rotate(14)">
              <ellipse cx="-6.5" cy="0" rx="6.2" ry="4.4" fill={`url(#${bowGradId})`} />
              <ellipse cx="6.5" cy="0" rx="6.2" ry="4.4" fill={`url(#${bowGradId})`} />
              <circle cx="0" cy="0" r="3.4" fill="#F2C86B" />
              <circle cx="-1" cy="-1" r="1.1" fill="#FFFDF9" opacity="0.9" />
            </g>
          )}
        </g>

        {/* Layer 4: Stubby Rounded Paws pivoted at shoulders */}
        <g
          data-layer="leftArm"
          className={leftArmClass}
          style={{ transformOrigin: '31px 76px' }}
        >
          <ellipse
            cx="26"
            cy="79"
            rx="8.5"
            ry="6.2"
            transform="rotate(24 26 79)"
            fill="#FFF3F8"
          />
          <ellipse
            cx="25"
            cy="78"
            rx="4.2"
            ry="2.6"
            transform="rotate(24 25 78)"
            fill="#FFFFFF"
            opacity="0.65"
          />
        </g>

        <g
          data-layer="rightArm"
          className={rightArmClass}
          style={{ transformOrigin: '89px 76px' }}
        >
          <ellipse
            cx="94"
            cy="79"
            rx="8.5"
            ry="6.2"
            transform="rotate(-24 94 79)"
            fill="#FFF3F8"
          />
          <ellipse
            cx="95"
            cy="78"
            rx="4.2"
            ry="2.6"
            transform="rotate(-24 95 78)"
            fill="#FFFFFF"
            opacity="0.65"
          />
        </g>

        {/* Layer 5: Dual Petal Rose Blush Cheeks + Glowing Blush Halo + Optional Shy Lines (///) */}
        <g data-layer="blushCheeks" className="transition-opacity duration-200">
          {effectiveBlush !== 'normal' && (
            <>
              <ellipse
                cx="38"
                cy="73"
                rx={effectiveBlush === 'super' ? 14.5 : 12.2}
                ry={effectiveBlush === 'super' ? 9.4 : 7.8}
                fill={`url(#${blushGlowId})`}
              />
              <ellipse
                cx="82"
                cy="73"
                rx={effectiveBlush === 'super' ? 14.5 : 12.2}
                ry={effectiveBlush === 'super' ? 9.4 : 7.8}
                fill={`url(#${blushGlowId})`}
              />
            </>
          )}
          <ellipse cx="38" cy="73" rx={blushRx} ry={blushRy} fill={blushFill} />
          <ellipse cx="82" cy="73" rx={blushRx} ry={blushRy} fill={blushFill} />

          <g
            stroke="rgba(217, 75, 125, 0.78)"
            strokeWidth="1.35"
            strokeLinecap="round"
            opacity={effectiveBlush !== 'normal' ? 1 : 0}
            className="transition-opacity duration-200"
          >
            <line x1="33.5" y1="75" x2="36" y2="71.2" />
            <line x1="37" y1="75.2" x2="39.5" y2="71.4" />
            <line x1="40.5" y1="75" x2="43" y2="71.2" />

            <line x1="77" y1="75" x2="79.5" y2="71.2" />
            <line x1="80.5" y1="75.2" x2="83" y2="71.4" />
            <line x1="84" y1="75" x2="86.5" y2="71.2" />
          </g>
        </g>

        {/* Layer 6: 8 Crisp Eye Groups + Modino 3.0 Special Eyes (Purr, Dizzy, Wink Selfie) */}
        <g data-layer="eyeLayer">
          {/* eyes_normal (with periodic 3.8s blink + +-2.5px tap eye-tracking) */}
          <g
            opacity={showNormalEyes ? 1 : 0}
            className={showNormalEyes && !paused ? 'animate-modino-blink' : ''}
            style={{ transformOrigin: '60px 63px' }}
          >
            <g
              style={{
                transform: `translate3d(${safeEyeX}px, ${safeEyeY}px, 0)`,
                transition: 'transform 180ms ease-out',
              }}
            >
              <ellipse cx="46" cy="63" rx="4.4" ry="5.2" fill="#3A1233" />
              <circle cx="47.4" cy="61.2" r="1.5" fill="#FFFFFF" />
              <circle cx="44.8" cy="64.6" r="0.8" fill="#FFFFFF" opacity="0.7" />

              <ellipse cx="74" cy="63" rx="4.4" ry="5.2" fill="#3A1233" />
              <circle cx="75.4" cy="61.2" r="1.5" fill="#FFFFFF" />
              <circle cx="72.8" cy="64.6" r="0.8" fill="#FFFFFF" opacity="0.7" />
            </g>
          </g>

          {/* eyes_happy (^ ^) */}
          <g
            opacity={showHappyEyes ? 1 : 0}
            fill="none"
            stroke="#3A1233"
            strokeWidth="2.6"
            strokeLinecap="round"
          >
            <path d="M40.5 64.5 Q46 57.5 51.5 64.5" />
            <path d="M68.5 64.5 Q74 57.5 79.5 64.5" />
          </g>

          {/* eyes_laugh (> <) */}
          <g
            opacity={showLaughEyes ? 1 : 0}
            fill="none"
            stroke="#3A1233"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M40.5 59.5 L49.5 63.5 L40.5 67.5" />
            <path d="M79.5 59.5 L70.5 63.5 L79.5 67.5" />
          </g>

          {/* eyes_surprised (wide sparkling O O) */}
          <g opacity={showSurprisedEyes ? 1 : 0}>
            <circle cx="46" cy="62.5" r="5.6" fill="#3A1233" />
            <circle cx="47.8" cy="60.5" r="1.8" fill="#FFFFFF" />
            <circle cx="44.3" cy="64.4" r="1" fill="#FCE5A6" />

            <circle cx="74" cy="62.5" r="5.6" fill="#3A1233" />
            <circle cx="75.8" cy="60.5" r="1.8" fill="#FFFFFF" />
            <circle cx="72.3" cy="64.4" r="1" fill="#FCE5A6" />
          </g>

          {/* eyes_shy (averted glossy puppy eyes) */}
          <g opacity={showShyEyes ? 1 : 0}>
            <ellipse cx="47.5" cy="64" rx="4.4" ry="4.9" fill="#3A1233" />
            <circle cx="49" cy="62.5" r="1.6" fill="#FFFFFF" />
            <circle cx="46.2" cy="65.6" r="0.9" fill="#FFFFFF" opacity="0.8" />

            <ellipse cx="75.5" cy="64" rx="4.4" ry="4.9" fill="#3A1233" />
            <circle cx="77" cy="62.5" r="1.6" fill="#FFFFFF" />
            <circle cx="74.2" cy="65.6" r="0.9" fill="#FFFFFF" opacity="0.8" />
          </g>

          {/* eyes_kiss (playful wink: curved ^ + bright sparkly eye) */}
          <g opacity={showKissEyes ? 1 : 0}>
            <path
              d="M40.5 64 Q46 58 51.5 64"
              fill="none"
              stroke="#3A1233"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <ellipse cx="74" cy="63" rx="4.6" ry="5.3" fill="#3A1233" />
            <circle cx="75.5" cy="61.2" r="1.7" fill="#FFFFFF" />
            <circle cx="72.6" cy="64.8" r="0.9" fill="#FCE5A6" />
          </g>

          {/* eyes_ew (scrunched unimpressed/cringe eyes) */}
          <g
            opacity={showEwEyes ? 1 : 0}
            fill="none"
            stroke="#3A1233"
            strokeWidth="2.5"
            strokeLinecap="round"
          >
            <path d="M40.5 61 L51 64.5" />
            <path d="M41.5 66.5 L50.5 64.5" />
            <path d="M79.5 61 L69 64.5" />
            <path d="M78.5 66.5 L69.5 64.5" />
          </g>

          {/* eyes_sleep (peaceful downward u u) */}
          <g
            opacity={showSleepEyes ? 1 : 0}
            fill="none"
            stroke="#593353"
            strokeWidth="2.3"
            strokeLinecap="round"
          >
            <path d="M41 64 Q46 68.8 51 64" />
            <path d="M69 64 Q74 68.8 79 64" />
          </g>

          {/* eyes_purr (^ ^ cozy bliss during Head Pats) */}
          <g
            data-testid="modino-eyes-purr"
            opacity={specialEyes === 'purr' ? 1 : 0}
            fill="none"
            stroke="#3A1233"
            strokeWidth="2.7"
            strokeLinecap="round"
          >
            <path d="M40 64 Q46 56.5 52 64" />
            <path d="M68 64 Q74 56.5 80 64" />
          </g>

          {/* eyes_dizzy (@ @ swirl after Fling or Earthquake Shake) */}
          <g
            data-testid="modino-eyes-dizzy"
            opacity={specialEyes === 'dizzy' ? 1 : 0}
            fill="none"
            stroke="#3A1233"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M46 63 m-4.5 0 a4.5 4.5 0 1 1 8.5 1.6 a3 3 0 1 1 -5.8 -1 a1.5 1.5 0 1 1 2.8 0.4" />
            <path d="M74 63 m-4.5 0 a4.5 4.5 0 1 1 8.5 1.6 a3 3 0 1 1 -5.8 -1 a1.5 1.5 0 1 1 2.8 0.4" />
          </g>

          {/* eyes_wink_selfie (cute wink + bright sparkly eye for Selfie Pose) */}
          <g data-testid="modino-eyes-selfie" opacity={specialEyes === 'wink_selfie' ? 1 : 0}>
            <ellipse cx="46" cy="63" rx="4.7" ry="5.4" fill="#3A1233" />
            <circle cx="47.6" cy="61" r="1.8" fill="#FFFFFF" />
            <circle cx="44.5" cy="64.8" r="1" fill="#FDE047" />
            <path
              d="M68.5 63.5 Q74 58 79.5 63.5"
              fill="none"
              stroke="#3A1233"
              strokeWidth="2.7"
              strokeLinecap="round"
            />
          </g>
        </g>

        {/* Layer 7: 6 Clean Mouth Expressions synced to mood */}
        <g data-layer="mouthLayer">
          {/* mouth_smile (cute tiny w cat-smile) */}
          <path
            d="M54.5 72 Q57.2 75.5 60 72.6 Q62.8 75.5 65.5 72"
            fill="none"
            stroke="#3A1233"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={showSmileMouth ? 1 : 0}
          />

          {/* mouth_open_laugh (happy open D grin with soft rose tongue tint) */}
          <g opacity={showLaughMouth ? 1 : 0}>
            <path
              d="M53.5 71 Q60 82.5 66.5 71 Z"
              fill="#3A1233"
              stroke="#3A1233"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <ellipse cx="60" cy="76.5" rx="3.4" ry="2.2" fill="#F28BB1" />
          </g>

          {/* mouth_o_surprise (tiny cute round o) */}
          <ellipse
            cx="60"
            cy="74"
            rx="3.3"
            ry="4"
            fill="#F4A0BD"
            stroke="#3A1233"
            strokeWidth="1.8"
            opacity={showSurprisedMouth ? 1 : 0}
          />

          {/* mouth_kiss (cute tiny 3 pucker mouth) */}
          <path
            d="M58 70.5 Q62.5 72 59.5 74 Q62.5 76 58 77.5"
            fill="none"
            stroke="#C93B6B"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={showKissMouth ? 1 : 0}
          />

          {/* mouth_ew (wavy squiggle cringe mouth) */}
          <path
            d="M53 74.5 Q55.5 71.5 58 74.5 Q60.5 77.5 63 74.5 Q65.5 71.5 67.5 74.5"
            fill="none"
            stroke="#3A1233"
            strokeWidth="2.1"
            strokeLinecap="round"
            opacity={showEwMouth ? 1 : 0}
          />

          {/* mouth_sleep (tiny peaceful resting dot / soft breathing o) */}
          <ellipse
            cx="60"
            cy="74"
            rx="2.3"
            ry="1.8"
            fill="#9E6287"
            opacity={showSleepMouth ? 0.85 : 0}
          />
        </g>

        {/* Layer 7.5: Modino 3.0 Layered SVG Accessories (moves & squashes seamlessly with rig) */}
        {accessoriesNode}
      </g>
      </g>

      {/* Layer 8: Mood-driven floating SVG prop particles */}
      <g data-layer="propParticles">
        {/* kiss mode: 2 pastel blush-rose kiss hearts + soft sparkle puff angled inward (rightward) */}
        {isKiss && !paused && (
          <g>
            <path
              d="M104 60 C104 57.5 101 56.5 99.5 58.5 C98 56.5 95 57.5 95 60 C95 63 99.5 66 99.5 66 C99.5 66 104 63 104 60 Z"
              fill="#EA6594"
              className="animate-modino-kiss-heart-a"
            />
            <path
              d="M111 49 C111 47.2 108.8 46.5 107.7 48 C106.6 46.5 104.4 47.2 104.4 49 C104.4 51.2 107.7 53.4 107.7 53.4 C107.7 53.4 111 51.2 111 49 Z"
              fill="#F7A7C4"
              className="animate-modino-kiss-heart-b"
            />
            <circle cx="91" cy="53" r="2.2" fill="#FCE5A6" className="animate-modino-sparkle" />
          </g>
        )}

        {/* surprised mode: crisp rose-berry & gold ! + ? pop badge */}
        {isSurprised && (
          <g className={paused ? '' : 'animate-modino-badge-pop'} style={{ transformOrigin: '96px 26px' }}>
            <text
              x="92"
              y="28"
              fill="#D94B7D"
              fontSize="16"
              fontWeight="800"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              !
            </text>
            <text
              x="100"
              y="22"
              fill="#E6B85C"
              fontSize="13"
              fontWeight="800"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              ?
            </text>
          </g>
        )}

        {/* happy / greeting / jump mode: 3 delicate champagne-gold 4-point sparkles */}
        {(isHappy || isGreeting || isJump) && !paused && (
          <g>
            <path
              d="M16 32 L17.6 36 L21.6 37.6 L17.6 39.2 L16 43.2 L14.4 39.2 L10.4 37.6 L14.4 36 Z"
              fill="#E6B85C"
              className="animate-modino-sparkle"
            />
            <path
              d="M104 30 L105.4 33.4 L108.8 34.8 L105.4 36.2 L104 39.6 L102.6 36.2 L99.2 34.8 L102.6 33.4 Z"
              fill="#F08CB0"
              className="animate-modino-sparkle-delay"
            />
            <path
              d="M60 8 L61.3 11.2 L64.5 12.5 L61.3 13.8 L60 17 L58.7 13.8 L55.5 12.5 L58.7 11.2 Z"
              fill="#FCE5A6"
              className="animate-modino-sparkle"
            />
          </g>
        )}

        {/* sleepy_zzz mode: 3 staggered floating pastel lilac/plum z Z z letters */}
        {isSleep && (
          <g
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="700"
            fill="#8D6AA8"
          >
            <text
              x="84"
              y="38"
              fontSize="11"
              className={paused ? '' : 'animate-modino-zzz-1'}
            >
              z
            </text>
            <text
              x="94"
              y="26"
              fontSize="14"
              fill="#6D4B8C"
              className={paused ? '' : 'animate-modino-zzz-2'}
            >
              Z
            </text>
            <text
              x="104"
              y="14"
              fontSize="11"
              className={paused ? '' : 'animate-modino-zzz-3'}
            >
              z
            </text>
          </g>
        )}

        {/* ew_cringe mode: tiny comic pastel sweat-drop gliding gently down temple */}
        {isEw && (
          <path
            d="M84 48 C84 48 88 54 88 57 C88 59.3 86.2 61 84 61 C81.8 61 80 59.3 80 57 C80 54 84 48 84 48 Z"
            fill="#BEE4F7"
            className={paused ? '' : 'animate-modino-sweat'}
          />
        )}
      </g>
    </svg>
  );
}
