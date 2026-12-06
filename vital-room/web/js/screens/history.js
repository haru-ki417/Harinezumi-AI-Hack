import { h, icon, fmt, store, confirmDialog, toast, lineChart } from '../ui.js';
import { measureTrend, trendChange } from '../trend.js';
import { summaryView } from './measure.js';
import { roomReportView } from './room.js';
import { feedbackView } from './ai.js';

export const name = 'history';

const TYPE = {
  measure: { label: '計測', icon: 'pulse' },
  room: { label: 'ルーム', icon: 'people' },
  ai: { label: 'AI面接', icon: 'bot' },
};

function headline(e) {
  if (e.type === 'measure') return `平均 ${fmt.bpm(e.summary?.bpmAvg)} BPM ・ ${fmt.time(e.summary?.duration || 0)}`;
  if (e.type === 'room') return `${fmt.time(e.report?.duration || 0)} ・ 話題 ${new Set((e.report?.topics || []).map((t) => t.topic)).size} 件`;
  if (e.type === 'ai') return `回答 ${(e.transcript || []).filter((t) => t.role === 'candidate').length} 件 ・ ${fmt.time(e.duration || 0)}`;
  return '';
}

function detail(e) {
  if (e.type === 'measure') {
    const samples = (e.samples || []).map(([t, bpm, stress]) => ({ t, bpm, stress }));
    return summaryView(e.summary, samples);
  }
  if (e.type === 'room') return roomReportView(e.report);
  if (e.type === 'ai') return feedbackView({ feedback: e.feedback, vitalsByQ: e.vitalsByQ, transcript: e.transcript });
  return h('p', null, '表示できない記録です。');
}

// 「ひとりで計測」を 2 回以上保存したら、回ごとの平均心拍とストレス指標の移り変わりを見せる
function trendView(list) {
  const pts = measureTrend(list);
  if (pts.length < 2) return null;
  const n = pts.length, opts = { tMin: 1, tMax: n, xLabels: ['1回目', `${n}回目`], dots: true, gap: Infinity };
  const bpmChart = h('canvas', { class: 'chart', height: 120 });
  const stressChart = h('canvas', { class: 'chart', height: 100 });
  const stressPts = pts.filter((p) => p.stress != null);
  const sign = (v, d = 0) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toFixed(d)}`;
  const b = trendChange(pts, 'bpm'), st = trendChange(pts, 'stress');
  const notes = [];
  if (b) notes.push(`平均心拍 ${Math.round(b.from)} → ${Math.round(b.to)} BPM（${sign(Math.round(b.to) - Math.round(b.from))}）`);
  if (st) notes.push(`ストレス指標 ${Math.round(st.from)} → ${Math.round(st.to)}（${sign(Math.round(st.to) - Math.round(st.from))}）`);
  const el = h('div', { class: 'card trend' },
    h('h2', null, '計測の移り変わり'),
    h('p', { class: 'trend-note' }, `保存した「ひとりで計測」${n} 回分を、古い順に並べました。${b ? `最初（${fmt.date(b.fromAt)}）と最新を比べると、${notes.join('、')}です。` : ''}`),
    h('h3', { class: 'chart-title' }, '平均心拍 ', h('small', null, 'BPM')), bpmChart,
    stressPts.length >= 2 ? h('h3', { class: 'chart-title' }, 'ストレス指標の平均 ', h('small', null, '0〜100')) : null,
    stressPts.length >= 2 ? stressChart : null,
    h('p', { class: 'trend-note small' }, '値は照明・姿勢・時間帯で変わる参考値です。同じ場所・同じ時間帯で測ると比べやすくなります。'));
  requestAnimationFrame(() => {
    lineChart(bpmChart, [{ points: pts.map((p) => [p.n, p.bpm]), color: '#ff5c7a' }], opts);
    if (stressPts.length >= 2) lineChart(stressChart, [{ points: stressPts.map((p) => [p.n, p.stress]), color: '#94e4bb' }], { ...opts, min: 0, max: 100 });
  });
  return el;
}

export function mount(root) {
  function render() {
    const list = store.history();
    root.replaceChildren(
      h('div', { class: 'page-head row' },
        h('div', null, h('h1', null, '記録'), h('p', null, '保存した結果は、このブラウザーの中にだけ残っています（最大50件）。')),
        list.length ? h('button', { class: 'btn ghost sm', onclick: async () => {
          if (await confirmDialog({ title: 'すべての記録を削除しますか？', body: '元に戻せません。', ok: 'すべて削除', danger: true })) { store.clearHistory(); render(); toast('記録を削除しました。'); }
        } }, icon('trash', 16), 'すべて削除') : null),
      trendView(list),
      list.length ? h('div', { class: 'history' }, list.map((e) => {
        const t = TYPE[e.type] || { label: '記録', icon: 'info' };
        const body = h('div', { class: 'hist-body' });
        const item = h('details', { class: 'hist-item' },
          h('summary', null,
            h('span', { class: `hist-icon ${e.type}` }, icon(t.icon, 18)),
            h('span', { class: 'hist-main' }, h('b', null, e.title || t.label), h('small', null, headline(e))),
            h('time', null, fmt.date(e.at))),
          body,
          h('div', { class: 'row end' }, h('button', { class: 'btn ghost sm danger-text', onclick: async () => {
            if (await confirmDialog({ title: 'この記録を削除しますか？', ok: '削除', danger: true })) { store.removeHistory(e.id); render(); }
          } }, icon('trash', 16), '削除')));
        item.addEventListener('toggle', () => { if (item.open && !body.firstChild) body.append(detail(e)); });
        return item;
      })) : h('div', { class: 'card empty-state' },
        icon('history', 30),
        h('h2', null, 'まだ記録はありません'),
        h('p', null, '計測・ルーム練習・AI面接のあとに「記録に保存」を押すと、ここで見返せます。'),
        h('div', { class: 'row center wrap' },
          h('a', { class: 'btn primary', href: '#/measure' }, '計測をはじめる'),
          h('a', { class: 'btn ghost', href: '#/ai' }, 'AI面接練習'))));
  }
  render();
}
