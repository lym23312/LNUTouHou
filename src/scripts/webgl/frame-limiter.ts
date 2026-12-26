const frameMs = 1000 / 60;

export function createFrameLimiter() {
  let next = -Infinity;
  return (nowMs: number) => {
    // GSAP 以整毫秒计时。按计划时刻推进，保留高刷新率下的余量，长时间停顿后重新计时。
    if (nowMs + 1 < next) return false;
    next = (nowMs - next >= frameMs ? nowMs : next) + frameMs;
    return true;
  };
}
