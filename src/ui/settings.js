/**
 * 设置。声音和结算动画的偏好存在本地，下次打开还沿用。
 */
const KEY = "linfang-settings";

export const defaults = { sound: true, fast: false };

function box() {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function readSettings() {
  const keep = box();
  const out = { ...defaults };
  if (!keep) return out;
  try {
    const raw = keep.getItem(KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (typeof data.sound === "boolean") out.sound = data.sound;
      if (typeof data.fast === "boolean") out.fast = data.fast;
    } else if (typeof sessionStorage !== "undefined" && sessionStorage.getItem("linfang-fast") === "1") {
      out.fast = true;
    }
  } catch {
    /* 读不出来就用默认值 */
  }
  return out;
}

export function writeSettings(settings) {
  const keep = box();
  if (!keep) return;
  try {
    keep.setItem(KEY, JSON.stringify({ sound: !!settings.sound, fast: !!settings.fast }));
  } catch {
    /* 存不进也不该挡住游戏 */
  }
}
