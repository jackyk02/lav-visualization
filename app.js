/* RewardScope — merged front page for robotics + terminal-bench trajectories.
   Pure React.createElement (no JSX / babel needed). */
const { useState, useEffect, useRef } = React;
const h = React.createElement;

/* ════════════════════════════════════════════════════════════════════
   Manifest loading — robotics pairs + terminal-bench task pairs
   ════════════════════════════════════════════════════════════════════ */
async function scanRobotics() {
  const res = await fetch('viewer_files/manifest.json', { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching viewer_files/manifest.json`);
  const bases = await res.json();
  const pairs = bases.map(base => ({
    kind: 'robotics', name: base,
    mp4: `viewer_files/${base}.mp4`, json: `viewer_files/${base}.json`,
  }));
  return Promise.all(pairs.map(async p => {
    try {
      const d = await (await fetch(p.json, { cache: 'no-store' })).json();
      return { ...p, instruction: d.instruction || null,
        hasTopreward: !!d.topreward, toprewardModel: d.topreward?.model || null,
        hasGvl: !!d.gvl, gvlModel: d.gvl?.model || null,
        hasBruteforce: !!d.bruteforce_vlm, bruteforceModel: d.bruteforce_vlm?.model || null,
        hasRobometer: !!d.robometer, robometerModel: d.robometer?.model || null,
        hasLlmVerifier: !!d.llm_verifier, llmVerifierModel: d.llm_verifier?.model || null,
        hasLlmVerifierCausal: !!d.llm_verifier_causal, llmVerifierCausalModel: d.llm_verifier_causal?.model || null,
        hasRoboreward: !!d.roboreward, roborewardModel: d.roboreward?.model || null,
        hasRobodopamine: !!d.robodopamine, robodopamineModel: d.robodopamine?.model || null };
    } catch { return p; }
  }));
}

async function scanTb() {
  const res = await fetch('tb_viewer_files/manifest.json', { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching tb_viewer_files/manifest.json`);
  const bases = await res.json();
  const metas = await Promise.all(bases.map(async base => {
    try {
      const d = await (await fetch(`tb_viewer_files/${base}.json`, { cache: 'no-store' })).json();
      return { base, rank: d.rank, task: d.task, run: d.run, outcome: d.outcome,
        gap: d.gap, instruction: d.instruction, num_steps: d.num_steps };
    } catch { return { base }; }
  }));
  const byTask = {};
  metas.forEach(m => {
    if (!m.task) return;
    const k = `${m.rank}_${m.task}`;
    (byTask[k] = byTask[k] || { kind: 'tb', rank: m.rank, task: m.task, run: m.run,
      gap: m.gap, instruction: m.instruction })[m.outcome === 'SUCCESS' ? 'succ' : 'fail'] = m;
  });
  return Object.values(byTask).sort((a, b) => a.rank - b.rank);
}

/* ════════════════════════════════════════════════════════════════════
   Robotics viewer — video synced to multi-reward chart
   ════════════════════════════════════════════════════════════════════ */
const vLinePlugin = {
  id: 'vLine',
  afterDraw(chart) {
    const t = chart._videoT;
    if (t == null || !isFinite(t) || t <= 0) return;
    const ca = chart.chartArea; if (!ca) return;
    const { ctx } = chart; const { top, bottom, left, right } = ca;
    const x = left + t * (right - left);
    ctx.save();
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
    ctx.stroke(); ctx.setLineDash([]);
    const pct = Math.round(t * 100);
    ctx.fillStyle = 'rgba(190,190,230,0.65)'; ctx.font = 'bold 11px system-ui';
    const isRight = x > (left + right) / 2;
    ctx.textAlign = isRight ? 'right' : 'left';
    ctx.fillText(pct + '%', x + (isRight ? -5 : 5), top + 13);
    ctx.restore();
  },
};

function buildRoboticsChart(canvas, data) {
  const makePoints = arr => {
    const N = arr.length;
    if (N === 0) return [];
    // Anchor the first point to 0, scale so the peak is 1 (flat series → all 0).
    const base = arr[0], hi = Math.max(...arr), span = hi - base;
    const norm = y => (span > 0 ? Math.max(0, (y - base) / span) : 0);
    if (N === 1) return [{ x: 0, y: 0 }];
    return arr.map((y, i) => ({ x: i / (N - 1), y: norm(y) }));
  };
  const datasets = [];
  const add = (cond, label, pts, color, bg, opts = {}) => {
    if (!cond) return;
    datasets.push({ label, _full: makePoints(pts), data: [], yAxisID: 'y',
      borderColor: color, backgroundColor: bg, borderWidth: opts.bw || 2,
      pointRadius: 4, pointHoverRadius: 6, pointBackgroundColor: color,
      borderDash: opts.dash || undefined, tension: 0, fill: opts.fill !== false, spanGaps: false });
  };
  // Robotics viewer shows only the LLM-as-a-Verifier curve.
  add(data.llm_verifier, 'LLM-as-a-Verifier', data.llm_verifier?.progress_scores, '#14B8A6', 'rgba(20,184,166,0.12)', { bw: 2.5 });

  const titleText = data.instruction ? `"${data.instruction}"` : null;
  return new Chart(canvas, {
    type: 'line', plugins: [vLinePlugin], data: { datasets },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false, parsing: false, normalized: true,
      scales: {
        x: { type: 'linear', min: 0, max: 1,
          title: { display: true, text: 'Normalised Time', color: '#7777a0', font: { size: 12 } },
          ticks: { color: '#6666a0', stepSize: 0.1, maxRotation: 0 },
          grid: { color: 'rgba(255,255,255,0.05)' }, border: { color: 'rgba(255,255,255,0.10)' } },
        y: { type: 'linear', min: 0, max: 1,
          title: { display: true, text: 'Progress Score (0–1)', color: '#7777a0', font: { size: 12 } },
          ticks: { color: '#6666a0', stepSize: 0.1 },
          grid: { color: 'rgba(255,255,255,0.05)' }, border: { color: 'rgba(255,255,255,0.10)' } },
      },
      plugins: {
        legend: { labels: { color: '#c0c0e0', font: { size: 13 }, usePointStyle: true, padding: 16 } },
        title: titleText
          ? { display: true, text: titleText, color: '#8888b0', font: { size: 13, style: 'italic' }, padding: { top: 2, bottom: 6 } }
          : { display: false },
        tooltip: { mode: 'index', intersect: false, backgroundColor: 'rgba(10,10,28,0.92)',
          titleColor: '#c0c0e8', bodyColor: '#9090c0', borderColor: 'rgba(255,255,255,0.08)', borderWidth: 1,
          callbacks: { label: ctx => ` ${ctx.dataset.label}: ${ctx.parsed.y.toFixed(3)}` } },
      },
      interaction: { mode: 'index', intersect: false },
    },
  });
}

function RoboticsViewer({ entry, onBack }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const chartRef = useRef(null);
  const rafRef = useRef(null);
  const dataRef = useRef(null);
  dataRef.current = data;

  useEffect(() => {
    fetch(entry.json, { cache: 'no-store' })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then(setData)
      .catch(e => setError(`Failed to load ${entry.name}: ${e.message}`));
  }, [entry]);

  useEffect(() => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const PLAYBACK_RATE = 0.25;
    const play = () => { video.playbackRate = PLAYBACK_RATE; video.play().catch(() => {}); };
    video.playbackRate = PLAYBACK_RATE;
    video.addEventListener('canplay', play, { once: true });
    return () => video.removeEventListener('canplay', play);
  }, [data]);

  useEffect(() => {
    if (!data || !canvasRef.current) return;
    if (chartRef.current) { chartRef.current.destroy(); chartRef.current = null; }
    chartRef.current = buildRoboticsChart(canvasRef.current, data);
    return () => { if (chartRef.current) { chartRef.current.destroy(); chartRef.current = null; } };
  }, [data]);

  useEffect(() => {
    let lastT = -1;
    const tick = () => {
      const chart = chartRef.current, video = videoRef.current, d = dataRef.current;
      if (chart && video && d) {
        const dur = video.duration;
        const t = isFinite(dur) && dur > 0 ? video.currentTime / dur : 0;
        if (t !== lastT) {
          lastT = t; chart._videoT = t;
          chart.data.datasets.forEach(ds => {
            if (!ds._full || ds._full.length === 0) return;
            const full = ds._full, N = full.length;
            if (N === 1) { ds.data = [full[0]]; return; }
            const tScaled = t * (N - 1);
            const idx = Math.min(Math.floor(tScaled), N - 1);
            const frac = tScaled - idx;
            const visible = full.slice(0, idx + 1);
            if (idx < N - 1 && frac > 0.001) {
              const p0 = full[idx], p1 = full[idx + 1];
              visible.push({ x: p0.x + frac * (p1.x - p0.x), y: p0.y + frac * (p1.y - p0.y) });
            }
            ds.data = visible;
          });
          chart.update('none');
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, []);

  if (error)
    return h('div', { className: 'center-panel' }, h('div', { className: 'error-box' }, error),
      h('button', { className: 'back-btn-top', onClick: onBack }, '← Back to list'));

  return h('div', { className: 'main-view' },
    h('div', { className: 'viewer-topbar' },
      h('button', { className: 'back-btn-top', onClick: onBack }, '← Back to list'),
      h('span', { className: 'viewer-topbar-name' }, entry.name)),
    h('div', { className: 'video-section' },
      h('video', { ref: videoRef, src: entry.mp4, controls: true })),
    h('div', { className: 'chart-section' },
      h('div', { className: 'chart-wrapper' }, h('canvas', { ref: canvasRef }))),
    h('button', { className: 'back-btn', onClick: onBack }, '← Back'));
}

/* ════════════════════════════════════════════════════════════════════
   Terminal-bench viewer — SUCCESS vs FAILED dual progress
   ════════════════════════════════════════════════════════════════════ */
const headPlugin = {
  id: 'heads',
  afterDraw(chart) {
    const ca = chart.chartArea; if (!ca) return;
    const { ctx } = chart; const { top, bottom, left, right } = ca;
    const marks = (arr, col, y) => (arr || []).forEach(mx => {
      const x = left + mx * (right - left);
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 2 * Math.PI);
      ctx.fillStyle = col; ctx.fill(); ctx.restore();
    });
    marks(chart._critS, 'rgba(63,174,90,0.95)', top + 5);
    marks(chart._critF, 'rgba(214,69,58,0.95)', bottom - 5);
    const t = chart._head;
    if (t != null && isFinite(t)) {
      const x = left + t * (right - left);
      ctx.save(); ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2; ctx.setLineDash([5, 3]);
      ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(220,220,250,0.8)'; ctx.font = 'bold 11px system-ui';
      ctx.textAlign = x > (left + right) / 2 ? 'right' : 'left';
      ctx.fillText(Math.round(t * 100) + '%', x + (x > (left + right) / 2 ? -6 : 6), top + 12);
      ctx.restore();
    }
  }
};

function buildDualChart(canvas, succ, fail) {
  // Min-max normalization: the global min maps to 0 and the global max to 1.
  // Both the baseline and denominator are SHARED across the two curves so the
  // SUCCESS-vs-FAILED contrast is preserved.
  const ys = [...(succ ? succ.progress : []), ...(fail ? fail.progress : [])].map(p => p.y);
  const lo = ys.length ? Math.min(...ys) : 0;
  const span = ys.length ? Math.max(...ys) - lo : 0;
  const mk = d => {
    if (!d || !d.progress.length) return [];
    return d.progress.map(p => ({ x: p.x, y: span > 0 ? (p.y - lo) / span : 0 }));
  };
  const datasets = [];
  if (succ) datasets.push({ label: 'SUCCESS', _full: mk(succ), data: [], yAxisID: 'y',
    borderColor: '#3fae5a', backgroundColor: 'rgba(63,174,90,0.10)', borderWidth: 2.5,
    pointRadius: 3, pointHoverRadius: 6, pointBackgroundColor: '#3fae5a', tension: 0, fill: true });
  if (fail) datasets.push({ label: 'FAILED', _full: mk(fail), data: [], yAxisID: 'y',
    borderColor: '#d6453a', backgroundColor: 'rgba(214,69,58,0.08)', borderWidth: 2.5,
    pointRadius: 3, pointHoverRadius: 6, pointBackgroundColor: '#d6453a', borderDash: [5, 3], tension: 0, fill: true });
  return new Chart(canvas, {
    type: 'line', plugins: [headPlugin], data: { datasets },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false, parsing: false, normalized: true,
      scales: {
        x: { type: 'linear', min: 0, max: 1,
          title: { display: true, text: 'Trajectory progress (step, normalized)', color: '#7777a0', font: { size: 12 } },
          ticks: { color: '#6666a0', stepSize: 0.1, maxRotation: 0 },
          grid: { color: 'rgba(255,255,255,0.05)' }, border: { color: 'rgba(255,255,255,0.10)' } },
        y: { type: 'linear', min: 0, max: 1,
          title: { display: true, text: 'Verifier progress score (0–1)', color: '#7777a0', font: { size: 12 } },
          ticks: { color: '#6666a0', stepSize: 0.1 },
          grid: { color: 'rgba(255,255,255,0.05)' }, border: { color: 'rgba(255,255,255,0.10)' } }
      },
      plugins: {
        legend: { labels: { color: '#c0c0e0', font: { size: 12 }, usePointStyle: true, padding: 16 } },
        tooltip: { mode: 'index', intersect: false, backgroundColor: 'rgba(10,10,28,0.92)',
          titleColor: '#c0c0e8', bodyColor: '#9090c0',
          callbacks: { label: ctx => ` ${ctx.dataset.label}: ${ctx.parsed.y.toFixed(3)}` } }
      },
      interaction: { mode: 'index', intersect: false }
    }
  });
}

function Column({ data, bin, showRaw }) {
  const rawRef = useRef(null);
  useEffect(() => { if (rawRef.current) rawRef.current.scrollTop = 0; }, [bin && bin.b]);
  if (!data) return h('div', { className: 'col' },
    h('div', { className: 'col-head' }, h('span', { style: { color: '#6a6a98', fontSize: 12 } }, 'n/a')));
  const isSucc = data.outcome === 'SUCCESS';
  const crit = bin && bin.is_critical;
  const summary = bin && bin.summary ? bin.summary : '(no step in this interval)';
  const rawLines = ((bin && bin.raw) || '').split('\n').map((ln, i) =>
    h('div', { key: i, className: ln.startsWith('$ ') ? 'cmd' : (ln.startsWith('=== Step') ? 'stephdr' : '') }, ln || ' '));
  return h('div', { className: 'col' + (showRaw ? '' : ' no-raw') },
    h('div', { className: 'col-head' },
      h('span', { className: 'badge-outcome ' + (isSucc ? 'chip-success' : 'chip-failed') }, data.outcome),
      h('span', { className: 'col-sub' },
        `steps ${bin ? bin.step_range : '—'} · ${bin ? bin.n : 0} of ${data.num_steps} · ρ=${(data.spearman ?? 0).toFixed(2)}`)),
    h('div', { className: 'caption-bar' + (crit ? ' critical' : '') },
      crit && h('span', { className: 'crit-flag' }, '★'),
      h('span', { className: 'caption-text caption-text-sm' }, summary),
      crit && bin.critical_label && h('span', { className: 'crit-label' }, `— ${bin.critical_label}`)),
    h('div', { className: 'raw-text', ref: rawRef }, rawLines));
}

function TbViewer({ entry, onBack }) {
  const [succ, setSucc] = useState(null);
  const [fail, setFail] = useState(null);
  const [error, setError] = useState('');
  const [bin, setBin] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [showRaw, setShowRaw] = useState(true);
  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    const load = m => m ? fetch(`tb_viewer_files/${m.base}.json`, { cache: 'no-store' }).then(r => r.json()) : Promise.resolve(null);
    Promise.all([load(entry.succ), load(entry.fail)])
      .then(([s, f]) => { setSucc(s); setFail(f); setBin(1); setPlaying(true); })
      .catch(e => setError(`Failed to load ${entry.task}: ${e.message}`));
  }, [entry]);

  useEffect(() => {
    if (!canvasRef.current || (!succ && !fail)) return;
    if (chartRef.current) chartRef.current.destroy();
    const chart = buildDualChart(canvasRef.current, succ, fail);
    const cx = d => d ? d.steps.filter(s => s.is_critical).map(s => d.num_steps > 1 ? (s.k - 1) / (d.num_steps - 1) : 0) : [];
    chart._critS = cx(succ); chart._critF = cx(fail);
    chartRef.current = chart;
    return () => { if (chartRef.current) { chartRef.current.destroy(); chartRef.current = null; } };
  }, [succ, fail]);

  useEffect(() => {
    const chart = chartRef.current; if (!chart) return;
    const t = bin / 10;
    chart._head = t;
    chart.data.datasets.forEach(ds => { ds.data = ds._full.filter(p => p.x <= t + 1e-6); });
    chart.update('none');
  }, [bin, succ, fail]);

  useEffect(() => {
    if (!playing) return;
    if (bin >= 10) { setPlaying(false); return; }
    const id = setTimeout(() => setBin(b => Math.min(b + 1, 10)), 1200);
    return () => clearTimeout(id);
  }, [playing, bin]);

  if (error)
    return h('div', { className: 'center-panel' }, h('div', { className: 'error-box' }, error),
      h('button', { className: 'back-btn-top', onClick: onBack }, '← Back to list'));
  if (!succ && !fail)
    return h('div', { className: 'center-panel' }, h('div', { className: 'spinner' }));

  const binOf = d => d && d.bins ? d.bins[bin - 1] : null;
  const ts = (succ || fail).task_summary;
  const ticks = [];
  for (let i = 1; i <= 10; i++) ticks.push(h('span', { key: i,
    className: 'tick' + (i === bin ? ' on' : ''), onClick: () => { setPlaying(false); setBin(i); } }, (i / 10).toFixed(1)));

  return h('div', { className: 'main-view' },
    h('div', { className: 'viewer-topbar' },
      h('button', { className: 'back-btn-top', onClick: onBack }, '← Back to list'),
      h('span', { className: 'viewer-topbar-name' }, `#${entry.rank} ${entry.task}`),
      h('span', { style: { fontSize: 11, color: '#6a6a98' } },
        `${entry.run} · Gemini 2.5 Flash K=32 · gap ${(((succ || fail).gap) != null ? (succ || fail).gap.toFixed(2) : '?')}`)),
    ts && h('div', { className: 'task-summary' },
      h('span', { className: 'ts-label' }, 'TASK'), h('span', { className: 'ts-text' }, ts)),
    h('div', { className: 'dual' + (showRaw ? '' : ' collapsed') },
      h(Column, { data: succ, bin: binOf(succ), showRaw }),
      h(Column, { data: fail, bin: binOf(fail), showRaw })),
    h('div', { className: 'shared-controls' },
      h('button', { className: 'play-btn', onClick: () => setPlaying(p => !p) }, playing ? '❚❚' : '▶'),
      h('div', { className: 'slider-wrap' },
        h('input', { className: 'scrubber', type: 'range', min: 1, max: 10, step: 1, value: bin,
          onChange: e => { setPlaying(false); setBin(+e.target.value); } }),
        h('div', { className: 'ticks' }, ticks)),
      h('span', { className: 'norm-readout' }, `${(bin / 10).toFixed(1)}`),
      h('button', { className: 'toggle-btn', onClick: () => setShowRaw(s => !s) },
        showRaw ? 'Hide raw ▾' : 'Show raw ▸')),
    h('div', { className: 'chart-section' },
      h('div', { className: 'chart-wrapper' }, h('canvas', { ref: canvasRef }))));
}

/* ════════════════════════════════════════════════════════════════════
   Front page cards
   ════════════════════════════════════════════════════════════════════ */
function RoboticsCard({ entry, onOpen }) {
  return h('div', { className: 'pair-card', onClick: () => onOpen(entry) },
    h('div', { className: 'pair-name' }, entry.name),
    entry.instruction && h('div', { className: 'pair-instruction' }, `"${entry.instruction}"`),
    h('div', { className: 'pair-meta' },
      entry.hasLlmVerifier && h('span', { className: 'pair-chip teal' }, 'LLM-as-a-Verifier')));
}

function TbCard({ entry, onOpen }) {
  return h('div', { className: 'pair-card', onClick: () => onOpen(entry) },
    h('div', { className: 'pair-rank' }, `#${entry.rank} · gap ${entry.gap != null ? entry.gap.toFixed(2) : '?'}`),
    h('div', { className: 'pair-name' }, entry.task),
    entry.instruction && h('div', { className: 'pair-instruction' }, `"${entry.instruction}"`),
    h('div', { className: 'pair-meta' },
      entry.succ && h('span', { className: 'pair-chip chip-success' }, `SUCCESS ${entry.succ.num_steps}`),
      entry.fail && h('span', { className: 'pair-chip chip-failed' }, `FAILED ${entry.fail.num_steps}`),
      h('span', { className: 'chip-run' }, (entry.run || '').replace('__Terminus2', '').replace('__MiniSWE', ''))));
}

/* ════════════════════════════════════════════════════════════════════
   App
   ════════════════════════════════════════════════════════════════════ */
function App() {
  const [phase, setPhase] = useState('loading');   // loading | select | viewer | error
  const [robotics, setRobotics] = useState([]);
  const [tb, setTb] = useState([]);
  const [active, setActive] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([scanRobotics(), scanTb()])
      .then(([rob, tbTasks]) => {
        setRobotics(rob); setTb(tbTasks);
        if (!rob.length && !tbTasks.length) { setError('No trajectories found.'); setPhase('error'); }
        else setPhase('select');
      })
      .catch(e => { setError(e.message); setPhase('error'); });
  }, []);

  const open = entry => { setActive(entry); setPhase('viewer'); };
  const goBack = () => { setActive(null); setPhase('select'); };

  const header = h('div', { className: 'header' },
    h('h1', null, 'RewardScope'),
    h('span', { className: 'header-badge' }, 'Trajectory Viewer'),
    active && active.instruction && h('span', { className: 'header-sub' }, `"${active.instruction}"`));

  if (phase === 'loading')
    return h(React.Fragment, null, header,
      h('div', { className: 'center-panel' }, h('div', { className: 'spinner' }),
        h('p', { className: 'panel-title', style: { fontSize: 15 } }, 'Loading trajectories…')));

  if (phase === 'error')
    return h(React.Fragment, null, header,
      h('div', { className: 'center-panel' }, h('div', { className: 'error-box' }, '⚠ ' + error)));

  if (phase === 'viewer' && active)
    return h(React.Fragment, null, header,
      active.kind === 'robotics'
        ? h(RoboticsViewer, { entry: active, onBack: goBack })
        : h(TbViewer, { entry: active, onBack: goBack }));

  // select
  return h(React.Fragment, null, header,
    h('div', { className: 'center-panel' },
      robotics.length > 0 && h('div', { className: 'section' },
        h('div', { className: 'section-head' },
          h('h2', null, '🤖 Robotics'),
          h('span', { className: 'section-tag' }, `${robotics.length} trajectories`)),
        h('div', { className: 'pairs-grid' },
          robotics.map(e => h(RoboticsCard, { key: e.name, entry: e, onOpen: open })))),
      tb.length > 0 && h('div', { className: 'section', style: { marginTop: 10 } },
        h('div', { className: 'section-head' },
          h('h2', null, '💻 Terminal-Bench'),
          h('span', { className: 'section-tag' }, `${tb.length} tasks · SUCCESS vs FAILED`)),
        h('div', { className: 'pairs-grid' },
          tb.map(e => h(TbCard, { key: e.rank, entry: e, onOpen: open }))))));
}

ReactDOM.createRoot(document.getElementById('root')).render(h(App, null));
