// iPhone screens in portrait: CSS size and pixel ratio. iPhone picks a launch image only when
// its media query matches the screen exactly, so each size needs its own image.
export const LAUNCH_SCREENS = [
  { width: 440, height: 956, ratio: 3 }, // 16 Pro Max, 17 Pro Max
  { width: 430, height: 932, ratio: 3 }, // 14 Pro Max, 15 Plus and Pro Max, 16 Plus
  { width: 428, height: 926, ratio: 3 }, // 12 and 13 Pro Max, 14 Plus
  { width: 420, height: 912, ratio: 3 }, // Air
  { width: 414, height: 896, ratio: 3 }, // XS Max, 11 Pro Max
  { width: 414, height: 896, ratio: 2 }, // XR, 11
  { width: 402, height: 874, ratio: 3 }, // 16 Pro, 17, 17 Pro
  { width: 393, height: 852, ratio: 3 }, // 14 Pro, 15, 15 Pro, 16
  { width: 390, height: 844, ratio: 3 }, // 12, 13, 14, 12 and 13 Pro, 16e
  { width: 375, height: 812, ratio: 3 }, // X, XS, 11 Pro, 12 and 13 mini
  { width: 375, height: 667, ratio: 2 }, // 8, SE 2nd and 3rd gen
] as const;

export const startupImages = LAUNCH_SCREENS.map((s) => ({
  url: `/launch/${s.width * s.ratio}x${s.height * s.ratio}.png`,
  media:
    `(device-width: ${s.width}px) and (device-height: ${s.height}px) and ` +
    `(-webkit-device-pixel-ratio: ${s.ratio}) and (orientation: portrait)`,
}));
