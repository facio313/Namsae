export function randomSource(seed = 1) {
  let value = Math.imul((Number(seed) || 1) | 0, 0x9e3779b1);
  return () => {
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    return (value >>> 0) / 4294967296;
  };
}
