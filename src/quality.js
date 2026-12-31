// Keep a manual override for embedded browsers that omit memory hints.
const preference = new URLSearchParams(location.search).get("quality");
export const light =
  preference === "low" ||
  (preference !== "high" &&
    (navigator.deviceMemory <= 4 ||
      navigator.hardwareConcurrency <= 4 ||
      (matchMedia("(pointer: coarse)").matches && devicePixelRatio >= 2)));
