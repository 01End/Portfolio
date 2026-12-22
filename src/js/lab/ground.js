// A closed track: heights sampled along its length, joined with straight lines.
export function groundFrom(heights, length) {
  const n = heights.length;
  return (x) => {
    let u = (x / length) % 1; if (u < 0) u += 1;
    const f = u * n, i = Math.min(n - 1, f | 0);
    return heights[i] + (heights[i + 1 === n ? 0 : i + 1] - heights[i]) * (f - i);
  };
}
