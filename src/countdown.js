// 1 Jan 2027, 00:00 Malaysia time (GMT+8)
export const TARGET = Date.parse('2027-01-01T00:00:00+08:00');

// ms left -> {d,h,m,s}, or null once the moment has come
export function parts(ms) {
  if (ms <= 0) return null;
  const t = Math.floor(ms / 1000);
  return { d: Math.floor(t / 86400), h: Math.floor((t % 86400) / 3600), m: Math.floor((t % 3600) / 60), s: t % 60 };
}
