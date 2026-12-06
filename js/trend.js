// 保存した「ひとりで計測」の結果を、古い順に並べて回ごとの推移にする（画面には依存しない）。
// 値は照明・姿勢・時間帯などで変わる参考値なので、ここでは並べて差を出すだけにする。

const num = (v) => (Number.isFinite(v) ? v : null);

/** history: 記録の配列（新しい順でも古い順でもよい） → [{ n, at, bpm, stress, rmssd }]（古い順、n は 1 から） */
export function measureTrend(history) {
  return (history || [])
    .filter((e) => e && e.type === 'measure' && e.summary && num(e.summary.bpmAvg) > 0)
    .sort((a, b) => (a.at || 0) - (b.at || 0))
    .map((e, i) => ({ n: i + 1, at: e.at, bpm: e.summary.bpmAvg, stress: num(e.summary.stressAvg), rmssd: num(e.summary.rmssdAvg) }));
}

/** 最初の回と最新の回の差（どちらかの値がなければ null） */
export function trendChange(points, key) {
  if (!points || points.length < 2) return null;
  const first = points.find((p) => p[key] != null), last = [...points].reverse().find((p) => p[key] != null);
  if (!first || !last || first === last) return null;
  return { from: first[key], to: last[key], diff: last[key] - first[key], fromAt: first.at };
}
