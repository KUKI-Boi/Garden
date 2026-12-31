// Keep a manual override for embedded browsers that omit memory hints.
const preference = new URLSearchParams(location.search).get("quality");
export const touchDevice = matchMedia("(pointer: coarse)").matches;
export const light =
  preference === "low" ||
  (preference !== "high" &&
    (navigator.deviceMemory <= 4 ||
      navigator.hardwareConcurrency <= 4 ||
      (touchDevice && devicePixelRatio >= 2)));

// Phone displays often have two or three physical pixels per CSS pixel.
// A fractional DPR below one upscales the entire canvas and looks blurry
// on these displays. Keep near-native detail with a bounded pixel buffer
// so large tablets don't allocate an excessively large multisample target.
export function mobilePixelRatio(width, height, nativeRatio) {
  const pixelBudget = 2_500_000;
  return Math.max(
    1,
    Math.min(nativeRatio, 2.5, Math.sqrt(pixelBudget / (width * height))),
  );
}
