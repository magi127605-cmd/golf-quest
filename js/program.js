/* 自分メニュー：個人の目標・制約・種目で週プログラムを組む（科学的な型＋手動＋AI取り込み） */
(function () {
  'use strict';
  const G = window.GQ;
  const DOW = ['日', '月', '火', '水', '木', '金', '土'];
  const r25 = x => Math.round(x / 2.5) * 2.5;
  const e1rm = (w, r) => (!w || !r) ? null : (r === 1 ? w : w * (1 + r / 30)); // Epley
  const isLower = ex => /スクワット|デッド|squat|dead|レッグ|脚/i.test(ex || '');

  // 慣らし種目（2026-11-08 本人要望）：ケガが治って重くし始めた時に筋肉痛でつぶれないよう、軽い重さで体を慣らしておく
  // 一度軽く刺激すると次の筋肉痛が大きく減る（反復効果。軽い負荷でも起きる）。重さを伸ばすのが目的ではないので
  // ①「あと5回できる」（きつさ5以下）で全セット2回続いた時だけ上げる ②上限＝最大の5割の目安で止める ③きつさ8以上が1回でも出たら下げる
  // 上限は最大が分からないので体重から置く（デッド＝体重×1.25、スクワット＝体重×1.0 を最大の目安とし、その5割）。画面で直せる
  const NARA_EX = {
    'デッドリフト': { k: 1.25, inc: 5, note: 'あと5回できる所で止める。床から引く時に腰を丸めない' },
    'スクワット': { k: 1.0, inc: 2.5, note: 'あと5回できる所で止める。箱に座る高さまで・かかとに板。足首が痛んだらその日は中止。翌々日まで違和感が残ったら次は浅く' },
  };
  const naraInc = ex => (NARA_EX[ex] || {}).inc || 2.5;
  function naraCap(ex) {
    const k = (NARA_EX[ex] || {}).k || 1.0, bw = Number(((G.member() || {}).lifts || {}).bw);
    return Math.max(20, r25((bw > 0 ? bw : 60) * k * 0.5));
  }
  const naraRow = ex => ({ ex, sets: 3, reps: 5, weight: 20, rest: 90, nara: true, cap: naraCap(ex), note: (NARA_EX[ex] || {}).note || 'あと5回できる所で止める' });
  // 速さの種目（ハイプル）：重さより速さ（yamada教材の核）。記録は「速さ1〜5」。元気なうちに1番目にやる（NSCAの順番の原則）
  // 上げ方：2回続けて全レップ速さ4以上→+2.5kg（上限まで）。2回続けて速さ2以下が出たら1段下げる。
  // 上限の初期値20kg＝足首の診察でOKが出るまでバーだけ（2026-11-08 本人決定・かかと接地）
  const speedRow = () => ({ ex: 'ハイプル', sets: 5, reps: 5, weight: 20, rest: 90, mode: 'speed', inc: 2.5, cap: 20, note: 'かかとを床につけたまま（つま先立ちしない）・膝上から胸の高さまで全力で引く。キャッチしない。遅くなったらそこで終了' });
  // ノルウェー式4×4（自転車）：4分きつく×4本・間3分ゆっくり（NTNU）。最大心拍の85〜95%（30歳の目安≒165〜180拍）。足首があるので走らない
  const cardioRow = () => ({ ex: 'ノルウェー式4×4（自転車）', sets: 4, reps: 4, weight: null, rest: 180, mode: 'interval', cardio: true, note: '準備5分は軽く漕ぐ。4分は「しゃべれない・4分がぎりぎり」。時間が押したら3本で切る' });
  const kindOf = r => r.nara ? 'nara' : r.mode === 'speed' ? 'speed' : r.cardio || r.mode === 'interval' ? 'cardio' : 'main';
  const KIND_HEAD = {
    nara: '<span class="tag">慣らし</span> <span class="muted" style="font-size:12px">あと5回できる重さ・上限で止める</span>',
    speed: '<span class="tag">速さ</span> <span class="muted" style="font-size:12px">記録は速さ1〜5。全レップ4以上が2回続いたら+2.5kg</span>',
    cardio: '<span class="tag">心肺</span> <span class="muted" style="font-size:12px">セット＝本数、回数＝分。4分の合図タイマー付き</span>',
  };
  // おまけ枠（2026-11-08 本人決定）：決まった予定がない休日（火・水）に、台もジムも要らない心肺を「週1回まで・やれたらやる」
  // 主役の種目は置かない（不定期の日に置くと飛ぶ→習慣が崩れ、重さの判定も止まる）。週の達成率には数えない
  const bonusOf = prog => (prog && prog.spec.bonus && (prog.spec.bonus.rows || []).length) ? prog.spec.bonus : null;
  const isBonusDay = (prog, dk) => { const b = bonusOf(prog); return !!b && (b.days || []).includes(dk) && !((prog.spec.plan || {})[dk] || []).length; };
  const isBonusWorkout = (prog, w) => !!prog && w.kind === 'custom' && w.program_id === prog.id && isBonusDay(prog, w.day_key);
  function bonusDoneThisWeek(d, prog) { const wk = G.weekKey(); return d.workouts.filter(w => isBonusWorkout(prog, w) && G.weekKey(w.done_at) === wk).length; }
  const dayTag = rows => ((rows || []).find(r => r.tag) || {}).tag || '';

  // 筋力の型（波状：重い日／軽い日／強い日）。Rhea 2002・Grgic 2018：週2〜3回・強度を日ごとに変える方が線形より伸びる
  // 休憩：ジムの台は20分しか使えない。準備運動（約5分）込みで収めるため重い日・強い日も2.5分。
  // 筋力には2分以上あれば足り、2.5分と3〜3.5分の差は小さい（Grgic 2017・Schoenfeld 2016）
  const STRENGTH_DAYS = [
    { key: 'heavy', nm: '重い日', sets: 5, reps: 5, pct: 0.82, rest: 150, note: '' },
    { key: 'light', nm: '軽い日', sets: 4, reps: 8, pct: 0.72, rest: 120, note: '胸（最下点）で1秒止めてから押す' },
    { key: 'strong', nm: '強い日', sets: 5, reps: 3, pct: 0.88, rest: 150, note: '' },
  ];
  const CROWDED = 6; // 土曜はジムが混む → 強い日（一番大事な日）を置かない
  // 土曜が強い日なら、軽い日（なければ重い日）の曜日と入れ替える。入れ替えたら true
  function avoidCrowded(plan) {
    const tagOf = d => plan[d] && plan[d][0] && plan[d][0].tag;
    if (tagOf(CROWDED) !== '強い日') return false;
    const ds = Object.keys(plan).map(Number).filter(d => d !== CROWDED);
    const to = ds.find(d => tagOf(d) === '軽い日') ?? ds.find(d => tagOf(d) === '重い日');
    if (to == null) return false;
    [plan[CROWDED], plan[to]] = [plan[to], plan[CROWDED]];
    return true;
  }
  function generate(spec) {
    const g = spec.goal, max = e1rm(Number(g.current_w), Number(g.current_r)) || Number(g.target) * 0.7;
    const days = (spec.days || []).slice().sort((a, b) => (a + 6) % 7 - (b + 6) % 7); // 月始まり
    const order = days.length >= 3 ? ['heavy', 'light', 'strong', 'light', 'heavy', 'light', 'strong'] : days.length === 2 ? ['heavy', 'strong'] : ['heavy'];
    const plan = {};
    days.forEach((d, i) => {
      const t = STRENGTH_DAYS.find(x => x.key === order[i % order.length]);
      plan[d] = [{ ex: g.ex, sets: t.sets, reps: t.reps, weight: r25(max * t.pct), rest: t.rest, note: t.note, tag: t.nm }];
    });
    avoidCrowded(plan);
    return plan;
  }
  // AIが出した文を取り込む。行の形：「月: ベンチプレス 5x5 62.5kg 休憩3分」
  function parseImport(text) {
    const plan = {}; let n = 0;
    String(text || '').split(/\n/).forEach(line => {
      const m = line.match(/^[\s\-・*]*([日月火水木金土])(?:曜日?)?\s*[:：]\s*(.+)$/);
      if (!m) return;
      const d = DOW.indexOf(m[1]);
      m[2].split(/[、,／\/]/).forEach(part => {
        const p = part.trim().match(/^(.+?)\s+(\d+)\s*[x×X＊*]\s*(\d+)\s*(?:回)?\s*(?:@?\s*(\d+(?:\.\d+)?)\s*kg)?(?:.*?休憩\s*(\d+)\s*分)?/);
        if (!p) return;
        (plan[d] = plan[d] || []).push({ ex: p[1].trim(), sets: Number(p[2]), reps: Number(p[3]), weight: p[4] ? Number(p[4]) : null, rest: p[5] ? Number(p[5]) * 60 : 150, note: '' });
        n++;
      });
    });
    return n ? plan : null;
  }
  function active(d) { const p = (d.programs || []).find(p => p.active) || null; if (p) upgrade(p); return p; }
  // 2026-10-10以前に作ったメニューを今の型に直す（休憩3〜3.5分→2.5分、土曜の強い日を入れ替え）。1回だけ保存
  const upgraded = new Set();
  function upgrade(prog) {
    if (upgraded.has(prog.id)) return; upgraded.add(prog.id);
    const plan = (prog.spec || {}).plan; if (!plan) return;
    let msg = [];
    Object.values(plan).flat().forEach(r => { if ((r.tag === '重い日' || r.tag === '強い日') && r.rest > 150) { r.rest = 150; if (!msg[0]) msg[0] = '休憩を2.5分に短縮'; } });
    if (prog.spec.type === 'strength' && avoidCrowded(plan)) msg.push('土曜の強い日を平日へ移動');
    if (!msg.length) return;
    G.write('gq_save_program', { p: { id: prog.id, name: prog.name, spec: prog.spec, active: true } })
      .then(() => G.toast('メニューを直しました：' + msg.filter(Boolean).join('・'))).catch(() => upgraded.delete(prog.id));
  }
  // 本命の種目の「達成」：全セットで回数クリア＋最後のセットのきつさが入っていて9以下（あと1回はいけた）。
  // きつさ10（もう無理）や未入力は「上げない」（未達にも数えない＝据え置き）。2026-12-18 本人決定。
  // それまでは未入力を「余裕あり」と数えていて、ぎりぎりで上げた日でも上がっていた
  function mainHit(p, r) {
    if (p.length < r.sets || !p.every(s => s.reps >= r.reps)) return false;
    const last = p[p.length - 1];
    return last.rpe != null && last.rpe <= 9;
  }
  // 記録画面で最後のセットのきつさを聞く種目（重さが決まっている本命の種目。慣らし・速さ・心肺は別の決まり）
  const asksRpe = x => x.mode === 'rpe' && !x.nara && !x.cardio && x.w !== '' && x.w != null;
  function todayKey() { return G.jst().getUTCDay(); }
  function weekNo(prog, at) { const s = new Date((prog.spec.started || prog.created_at.slice(0, 10)) + 'T00:00:00+09:00').getTime(); return Math.floor(((at ? new Date(at).getTime() : Date.now()) - s) / (7 * G.DAY)) + 1; }
  // 軽く週は2026-12-03に廃止（本人要望 #19）。疲れの逃がし弁は「2回続けて未達で-10%」が担う。
  // 廃止前に軽く週で付けた記録（重量-15%・セット半分）だけは、今後も重量判定に数えない（#15 の事故を戻さないため）
  const DELOAD_END = new Date('2026-12-04T00:00:00+09:00').getTime();
  function wasDeload(prog, at) { if (new Date(at).getTime() >= DELOAD_END) return false; const e = Number(prog.spec.deload_every) || 4; return weekNo(prog, at) % (e + 1) === 0; }
  // 今日のメニュー
  function menuFor(prog, day) {
    const rows = (prog.spec.plan || {})[day] || (isBonusDay(prog, day) ? bonusOf(prog).rows : []);
    return rows.map(r => ({ ex: r.ex, sets: r.sets, reps: r.reps, rest: r.rest || 150, weight: true, inc: r.inc || (isLower(r.ex) ? 5 : 2.5),
      w: r.weight != null ? r.weight : '', note: r.note || '', tag: r.tag || '', nara: !!r.nara, cap: r.cap || null,
      mode: kindOf(r) === 'speed' ? 'speed' : kindOf(r) === 'cardio' ? 'interval' : 'rpe', cardio: kindOf(r) === 'cardio' }));
  }
  // 1行の見せ方（カード・一覧で共通）
  function rowText(x) {
    if (x.cardio) return `${x.ex} ${x.reps}分×${x.sets}本`;
    return `${x.ex} ${x.sets}×${x.reps}${x.w !== '' && x.w != null ? ' ' + x.w + 'kg' : ''}`;
  }
  // 次回の重量提案（自分で決めたメニュー・取り込んだメニュー＝同じ曜日の直近2回、全セット達成かつRPE8以下 → 上げる。2回連続未達 → -10%）
  // 波状（重い日・軽い日・強い日）は3日を連動させる：曜日を問わず直近2回の記録で判定し、3日まとめて上げ下げする
  // （2026-10-12 本人要望。曜日ごとだと軽い日が先に上がって比率が崩れ、ラックが使えず休んだ曜日はそこで止まっていた）
  function linkedProgression(d, prog) {
    const plan = prog.spec.plan || {};
    const tagged = Object.keys(plan).map(Number).map(dk => ({ dk, r: (plan[dk] || []).find(r => r.tag && r.weight != null && kindOf(r) === 'main') })).filter(x => x.r);
    // 記録がどの日のメニューかは「重さ」で決める（曜日の入れ替え・休んだ曜日があっても数える）
    // 重量を書き換えた後（weights_at）の記録だけを数え、古い重さの記録は飛ばす
    // （2026-10-16 事故：月曜を60→62.5に上げた直後、10/10と10/15に強い日65kgを2回達成したのに、間に挟まった月曜60kgの記録で判定が止まっていた）
    const since = prog.spec.weights_at || '';
    const rowFor = w => {
      const ws = (w.sets || []);
      const hits = tagged.filter(x => ws.some(s => s.ex === x.r.ex && Number(s.weight) === Number(x.r.weight)));
      return (hits.find(x => x.dk === w.day_key) || hits[0] || {}).r;
    };
    // 軽く週の記録は判定に数えない（2026-10-31 事故：軽く週の木曜 70→60kg×3回 が土曜の軽い日60kg×8回の「未達」と見なされ、-10%が出た）
    const ss = d.workouts.filter(w => w.kind === 'custom' && w.program_id === prog.id && (!since || w.done_at > since) && !wasDeload(prog, w.done_at) && rowFor(w)).slice(-2);
    if (ss.length < 2) return [];
    const res = ss.map(w => {
      const r = rowFor(w), p = (w.sets || []).filter(s => s.ex === r.ex && Number(s.weight) === Number(r.weight));
      return { hit: mainHit(p, r), fail: p.some(s => s.reps < r.reps) };
    });
    const rows = tagged.slice().sort((a, b) => (a.dk + 6) % 7 - (b.dk + 6) % 7);
    const ex = rows[0].r.ex, inc = rows[0].r.inc || (isLower(ex) ? 5 : 2.5);
    const mk = (f, head) => rows.map((x, i) => ({ ex: x.r.ex, day: x.dk, from: x.r.weight, to: f(Number(x.r.weight)),
      msg: i ? '' : head + rows.map(y => `${DOW[y.dk]}（${y.r.tag}）${y.r.weight}→${f(Number(y.r.weight))}kg`).join('・') }));
    if (res.every(x => x.hit)) return mk(w => w + inc, `${ex}：2回続けて全セット達成（余力あり）。${rows.length}日まとめて +${inc}kg：`);
    if (res.every(x => x.fail)) return mk(w => r25(w * 0.9), `${ex}：2回続けて未達。${rows.length}日まとめて -10%：`);
    return [];
  }
  // 慣らし種目の上げ下げ（曜日を問わず、その種目のその重さの直近2回で判定。本命の種目の判定とは別に数える）
  function naraProgression(d, prog) {
    const plan = prog.spec.plan || {}, out = [], seen = new Set();
    Object.keys(plan).map(Number).forEach(dk => (plan[dk] || []).forEach(r => {
      if (!r.nara || r.weight == null || seen.has(r.ex)) return; seen.add(r.ex);
      const since = (prog.spec.nara_at || {})[r.ex] || '', w = Number(r.weight), inc = naraInc(r.ex), cap = Number(r.cap) || null;
      const ss = d.workouts.filter(x => x.kind === 'custom' && x.program_id === prog.id && (!since || x.done_at > since) && !wasDeload(prog, x.done_at))
        .map(x => (x.sets || []).filter(s => s.ex === r.ex && Number(s.weight) === w)).filter(p => p.length).slice(-2);
      if (!ss.length) return;
      if (ss[ss.length - 1].some(s => (s.rpe || 0) >= 8)) {
        const to = Math.max(20, w - inc);
        if (to < w) out.push({ ex: r.ex, day: dk, from: w, to, nara: true, kind: 'nara', msg: `${r.ex}（慣らし）：きつさ8以上が出た。慣らしなので次回は ${to}kg に下げる` });
        return;
      }
      if (ss.length < 2 || (cap && w >= cap)) return;
      const easy = ss.every(p => p.length >= r.sets && p.every(s => s.reps >= r.reps && s.rpe != null && s.rpe <= 5));
      if (!easy) return;
      const to = cap ? Math.min(cap, w + inc) : w + inc;
      out.push({ ex: r.ex, day: dk, from: w, to, nara: true, kind: 'nara', msg: `${r.ex}（慣らし）：2回続けて「あと5回できる」で全セット達成。次回 +${G.n1(to - w)}kg → ${to}kg${cap && to >= cap ? '（上限。完治まではここで止める）' : ''}` });
    }));
    return out;
  }
  // 速さの種目（ハイプル）の上げ下げ。慣らしと同じく種目ごとに別で数える（本命のベンチの判定とは混ぜない）
  function speedProgression(d, prog) {
    const plan = prog.spec.plan || {}, out = [], seen = new Set();
    Object.keys(plan).map(Number).forEach(dk => (plan[dk] || []).forEach(r => {
      if (kindOf(r) !== 'speed' || r.weight == null || seen.has(r.ex)) return; seen.add(r.ex);
      const since = (prog.spec.nara_at || {})[r.ex] || '', w = Number(r.weight), inc = Number(r.inc) || 2.5, cap = Number(r.cap) || null;
      const ss = d.workouts.filter(x => x.kind === 'custom' && x.program_id === prog.id && (!since || x.done_at > since) && !wasDeload(prog, x.done_at))
        .map(x => (x.sets || []).filter(s => s.ex === r.ex && Number(s.weight) === w)).filter(p => p.length).slice(-2);
      if (ss.length < 2) return;
      if (ss.every(p => p.some(s => s.speed != null && s.speed <= 2))) {
        const to = Math.max(20, w - inc);
        if (to < w) out.push({ ex: r.ex, day: dk, from: w, to, kind: 'speed', msg: `${r.ex}：2回続けて速さ2以下が出た。重すぎ。次回は ${to}kg に下げる` });
        return;
      }
      if (cap && w >= cap) return;
      const fast = ss.every(p => p.length >= r.sets && p.every(s => s.reps >= r.reps && s.speed != null && s.speed >= 4));
      if (!fast) return;
      const to = cap ? Math.min(cap, w + inc) : w + inc;
      out.push({ ex: r.ex, day: dk, from: w, to, kind: 'speed', msg: `${r.ex}：2回続けて全レップ速い（速さ4以上）。次回 +${G.n1(to - w)}kg → ${to}kg${cap && to >= cap ? '（上限）' : ''}` });
    }));
    return out;
  }
  // 波状メニューに足した「ほかの本命種目」（スクワット・デッドの本番など。重い日／強い日のタグが無い行）の上げ下げ。
  // 2026-12-18 本人決定：スクワット・デッドを慣らしから本番へ。種目ごとに別で数え、ベンチの判定とは混ぜない。
  // 曜日を問わずその種目の直近2回（今の重さの記録）で判定し、その種目が入っている全曜日をまとめて上げ下げする
  // （例：金4セット＋月2セット。セット数・回数はその曜日の行で見る）。達成の条件はベンチと同じ（mainHit）
  const isSubRow = r => kindOf(r) === 'main' && !r.tag && r.weight != null && !!r.ex;
  // 波状メニュー（タグつきの行がある）の時だけ、タグなしの本命行を「ほかの本命種目」として別に数える
  const isSubRowIn = (spec, r) => spec.type === 'strength' && Object.values(spec.plan || {}).flat().some(x => x.tag) && isSubRow(r);
  function subProgression(d, prog) {
    const plan = prog.spec.plan || {}, out = [], byEx = {};
    if (prog.spec.type !== 'strength' || !Object.values(plan).flat().some(r => r.tag)) return [];
    Object.keys(plan).map(Number).forEach(dk => (plan[dk] || []).forEach(r => { if (isSubRow(r)) (byEx[r.ex] = byEx[r.ex] || []).push({ dk, r }); }));
    Object.keys(byEx).forEach(ex => {
      const rows = byEx[ex].slice().sort((a, b) => (a.dk + 6) % 7 - (b.dk + 6) % 7), since = (prog.spec.nara_at || {})[ex] || '';
      const rowOf = w => (rows.find(x => x.dk === w.day_key) || rows[0]).r;
      const recs = d.workouts.filter(w => w.kind === 'custom' && w.program_id === prog.id && (!since || w.done_at > since) && !wasDeload(prog, w.done_at))
        .map(w => { const r = rowOf(w); return { r, p: (w.sets || []).filter(s => s.ex === ex && Number(s.weight) === Number(r.weight)) }; }).filter(x => x.p.length).slice(-2);
      if (recs.length < 2) return;
      const inc = rows[0].r.inc || (isLower(ex) ? 5 : 2.5);
      const mk = (f, head) => rows.forEach((x, i) => out.push({ ex, day: x.dk, from: x.r.weight, to: f(Number(x.r.weight)), kind: 'sub',
        msg: i ? '' : head + rows.map(y => `${DOW[y.dk]} ${y.r.weight}→${f(Number(y.r.weight))}kg`).join('・') }));
      if (recs.every(x => mainHit(x.p, x.r))) mk(w => w + inc, `${ex}：2回続けて全セット達成（余力あり）。+${inc}kg：`);
      else if (recs.every(x => x.p.some(s => s.reps < x.r.reps))) mk(w => r25(w * 0.9), `${ex}：2回続けて未達。-10%：`);
    });
    return out;
  }
  function progression(d, prog, day) {
    return mainProgression(d, prog, day).concat(subProgression(d, prog), naraProgression(d, prog), speedProgression(d, prog));
  }
  function mainProgression(d, prog, day) {
    if (prog.spec.type === 'strength' && Object.values(prog.spec.plan || {}).flat().some(r => r.tag)) return linkedProgression(d, prog);
    const ss = d.workouts.filter(w => w.kind === 'custom' && w.program_id === prog.id && w.day_key === day && !wasDeload(prog, w.done_at)).slice(-2);
    if (ss.length < 2) return [];
    const out = [];
    ((prog.spec.plan || {})[day] || []).filter(row => kindOf(row) === 'main' && row.weight != null).forEach(row => {
      const per = ss.map(w => (w.sets || []).filter(s => s.ex === row.ex && Number(s.weight) === Number(row.weight)));
      if (per.some(p => p.length === 0)) return;
      const inc = row.inc || (isLower(row.ex) ? 5 : 2.5);
      const hit = per.every(p => mainHit(p, row));
      const fail = per.every(p => p.some(s => s.reps < row.reps));
      if (hit) out.push({ ex: row.ex, day, from: row.weight, to: Number(row.weight) + inc, msg: `${DOW[day]}曜の${row.ex}：2回連続で全セット達成（余力あり）。次回は +${inc}kg → ${Number(row.weight) + inc}kg` });
      else if (fail) out.push({ ex: row.ex, day, from: row.weight, to: r25(Number(row.weight) * 0.9), msg: `${DOW[day]}曜の${row.ex}：2回連続で未達。次回は -10% → ${r25(Number(row.weight) * 0.9)}kg（1週だけ）` });
    });
    return out;
  }
  async function applyProgression(d, prog, items) {
    const spec = JSON.parse(JSON.stringify(prog.spec));
    const now = new Date().toISOString();
    const kOf = it => it.kind || (it.nara ? 'nara' : 'main');
    items.forEach(it => {
      const k = kOf(it), days = (k === 'main' || k === 'sub') ? [it.day] : Object.keys(spec.plan); // 慣らし・速さは同じ種目を全曜日まとめて
      const same = r => k === 'sub' ? isSubRow(r) : k === 'main' ? (kindOf(r) === 'main' && !isSubRowIn(spec, r)) : kindOf(r) === k;
      days.forEach(dk => (spec.plan[dk] || []).forEach(r => { if (r.ex === it.ex && same(r) && Number(r.weight) === Number(it.from)) r.weight = it.to; }));
    });
    // これより前の記録は次の判定に数えない。慣らし・速さの重さを変えても本命（ベンチ等）の判定はやり直さない
    if (items.some(it => kOf(it) === 'main')) spec.weights_at = now;
    items.filter(it => kOf(it) !== 'main').forEach(it => { spec.nara_at = Object.assign({}, spec.nara_at, { [it.ex]: now }); });
    await G.write('gq_save_program', { p: { id: prog.id, name: prog.name, spec, active: true } });
  }
  // 目標への進み具合（推定1RM）
  function goalStatus(d, prog) {
    const g = prog.spec.goal || {}; if (!g.ex) return null;
    const pts = d.workouts.filter(w => w.kind === 'custom' && w.program_id === prog.id).map(w => {
      const best = Math.max(0, ...(w.sets || []).filter(s => s.ex === g.ex && s.weight && s.reps).map(s => e1rm(Number(s.weight), Number(s.reps))));
      return best ? { t: w.done_at, v: Math.round(best * 10) / 10 } : null;
    }).filter(Boolean);
    const start = e1rm(Number(g.current_w), Number(g.current_r));
    const cur = pts.length ? Math.max(...pts.slice(-3).map(p => p.v)) : start; // 軽い日で下がって見えないよう直近3回の最高
    const heavy = Object.values(prog.spec.plan || {}).flat().filter(r => r.ex === g.ex && r.weight).reduce((a, r) => Math.max(a, Number(r.weight)), 0);
    const inc = isLower(g.ex) ? 5 : 2.5;
    // 2週に1段で見積もる（3日連動で速く上がる時期もあるが、続くほど失敗が増えるので控えめに）
    const weeks = heavy && Number(g.target) > heavy ? Math.ceil((Number(g.target) - heavy) / inc * 2) : 0;
    return { start, cur, target: Number(g.target), pts, weeks, eta: weeks ? new Date(Date.now() + weeks * 7 * G.DAY) : null, heavy };
  }
  function chart(pts, target) {
    if (pts.length < 2) return '';
    const W = 600, H = 160, P = 24, v = pts.map(p => p.v), min = Math.min(...v), max = Math.max(...v, target || 0), span = (max - min) || 1;
    const d = v.map((y, i) => [P + i * (W - 2 * P) / (v.length - 1), H - P - (y - min) / span * (H - 2 * P)]);
    const ty = target ? H - P - (target - min) / span * (H - 2 * P) : null;
    return `<svg class="chart" viewBox="0 0 ${W} ${H}">${ty != null ? `<line x1="${P}" x2="${W - P}" y1="${ty}" y2="${ty}" stroke="var(--shu)" stroke-dasharray="6 4"/>` : ''}<polyline fill="none" stroke="var(--ai)" stroke-width="2.5" points="${d.map(p => p.join(',')).join(' ')}"/>${d.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="var(--ai)"/>`).join('')}</svg>`;
  }
  function aiPrompt(spec) {
    const g = spec.goal || {};
    return `筋トレの1週間プログラムを組んでください。条件：
・目標：${g.ex || '（種目）'} ${g.target || '?'}kg（現在 ${g.current_w || '?'}kg×${g.current_r || '?'}回）${g.deadline ? '、期限 ' + g.deadline : ''}
・行ける曜日：${(spec.days || []).map(d => DOW[d]).join('・') || '未定'}
・制約：${spec.constraints || 'なし'}
・科学的根拠のある方法で（週2〜3回、強度を日ごとに変える波状、2回連続達成で重量アップ、4〜5週に1回は軽く）
・補助種目は本人が希望した場合のみ

出力は必ず次の形式の行だけにしてください（アプリに取り込みます）：
月: ベンチプレス 5x5 62.5kg 休憩3分
木: ベンチプレス 4x8 55kg 休憩2分
土: ベンチプレス 5x3 67.5kg 休憩3分`;
  }

  // ---------- 画面：作る／編集 ----------
  G.routes.program = function () {
    const d = G.data(), prog = active(d);
    const spec = prog ? JSON.parse(JSON.stringify(prog.spec)) : { goal: {}, days: [1, 4, 6], type: 'strength', constraints: '', plan: null, deload_every: 4 };
    let plan = spec.plan;
    const render = () => {
      G.view.innerHTML = `
        <h1>自分メニュー</h1>
        <p class="muted">ゴルフのためだけにジムに行く人はいない。目標・ケガ・行ける曜日は人で違う。ここで自分用に組む。yamadaの段位クエストとは別に進み具合を見せる。</p>
        <div class="card">
          <label class="f">メニューの名前</label><input id="p_name" value="${G.esc(prog ? prog.name : '')}" placeholder="例：ベンチ100kg計画">
          <h3>目標</h3>
          <div class="grid2">
            <div><label class="f">種目</label><input id="g_ex" value="${G.esc(spec.goal.ex || '')}" placeholder="例：ベンチプレス"></div>
            <div><label class="f">目標重量 kg</label><input id="g_target" type="number" step="2.5" value="${spec.goal.target ?? ''}"></div>
            <div><label class="f">今できる重量 kg</label><input id="g_w" type="number" step="2.5" value="${spec.goal.current_w ?? ''}"></div>
            <div><label class="f">その回数</label><input id="g_r" type="number" value="${spec.goal.current_r ?? ''}"></div>
            <div><label class="f">期限（任意）</label><input id="g_dl" type="date" value="${spec.goal.deadline || ''}"></div>
          </div>
          <h3>行ける曜日</h3>
          <div class="chips" id="days">${[1, 2, 3, 4, 5, 6, 0].map(x => `<button class="chip ${(spec.days || []).includes(x) ? 'on' : ''}" data-d="${x}">${DOW[x]}</button>`).join('')}</div>
          <h3>組み方</h3>
          <div class="chips" id="type">${[['strength', '筋力（波状・科学の型）'], ['manual', '自分で決める']].map(([k, l]) => `<button class="chip ${spec.type === k ? 'on' : ''}" data-t="${k}">${l}</button>`).join('')}</div>
          <label class="f">制約（ケガ・使えない部位・やりたくない事）</label><textarea id="cons" placeholder="例：左足首ケガ中でレッグドライブ不可。補助種目なし。">${G.esc(spec.constraints || '')}</textarea>
          <div class="row" style="margin-top:8px"><button class="btn primary" id="gen">この条件で組む</button><button class="btn" id="ai">AIに組ませる</button></div>
          <div id="aiBox" hidden><p class="muted">下の質問文で${G.aiName()}に組ませ、返ってきた「月: 種目 5x5 62.5kg 休憩3分」の行を貼り付けて取り込む。</p>${G.aiButtons(aiPrompt(spec))}<textarea id="imp" placeholder="月: ベンチプレス 5x5 62.5kg 休憩3分"></textarea><button class="btn small" id="doImp">取り込む</button></div>
        </div>
        <div id="planBox">${planHtml()}</div>
        <button class="btn primary wide" id="save" ${plan ? '' : 'disabled'}>保存する</button>
        ${prog ? '<button class="btn wide ghost" id="stopP">このメニューをやめる</button>' : ''}
        <p class="muted">休憩は重い日・強い日も2.5分（台を使える20分に準備運動込みで収まる）。土曜は混むので強い日は入れない。</p>
        <p class="muted">上げ方：筋力（波状）の型は、曜日を問わず2回続けて「全セット達成・最後のセットがあと1回はいけた」なら重い日・軽い日・強い日を<b>まとめて</b>+2.5kg（脚は+5kg）。最後のセットが「もう無理」だった回は上げずに据え置き。2回続けて未達ならまとめて-10%。休んだ曜日があっても止まらない。自分で決めたメニューは同じ曜日の2回で判定。最後のセットのきつさは記録画面で1タップで聞く（入れないと上がらない）。波状のメニューに足したほかの種目（スクワット・デッドの本番など）は、種目ごとに別で数える：その種目の直近2回が同じ条件を満たしたら、入っている曜日をまとめて+5kg（上半身は+2.5kg）。</p>
        <p class="muted">慣らし（デッド・スクワット等）：ケガが治って重くし始めた時に筋肉痛でつぶれないための準備。バー（20kg）から始め、2回続けて全セット「きつさ5以下（あと5回できる）」なら+5kg（スクワットは+2.5kg）。上限（最大の5割の目安＝体重から推定）で止まる。きつさ8以上が1回でも出たら1段下げる。慣らしの重さを変えても本命の判定はやり直さない。推定MAXには数えない。</p>
        <p class="muted">ハイプル（速さ）：その日の1番目。記録は重さではなく「速さ1〜5」。2回続けて全レップ4以上なら+2.5kg（上限まで）、2回続けて2以下が出たら1段下げる。yamadaの爆発トレの回数にも数える。ノルウェー式4×4：4分きつく×4本・間3分ゆっくり。開始ボタンで4分の合図、終わると自動で休憩3分。</p>`;
      bind();
    };
    const planHtml = () => {
      if (!plan) return '';
      return `<div class="card"><h3 style="margin-top:0">週のメニュー（数字は直せる）</h3>
        ${Object.keys(plan).map(Number).sort((a, b) => (a + 6) % 7 - (b + 6) % 7).map(dk => `<div class="item"><div class="ttl">${DOW[dk]}曜 ${dayTag(plan[dk]) ? '<span class="tag">' + G.esc(dayTag(plan[dk])) + '</span>' : ''}</div>
          ${plan[dk].map((r, i) => { const k = kindOf(r); return `<div class="grid3" data-row="${dk}:${i}" style="margin:6px 0">${KIND_HEAD[k] ? `<div style="grid-column:span 3">${KIND_HEAD[k]}</div>` : ''}<input class="r-ex" value="${G.esc(r.ex)}" placeholder="種目" style="grid-column:span 3"><input class="r-sets" type="number" value="${r.sets}" placeholder="${k === 'cardio' ? '本数' : 'セット'}"><input class="r-reps" type="number" value="${r.reps}" placeholder="${k === 'cardio' ? '分' : '回数'}">${k === 'cardio' ? '<span class="muted" style="align-self:center;font-size:13px">本数 × 分</span>' : `<input class="r-w" type="number" step="2.5" value="${r.weight ?? ''}" placeholder="kg">`}${k === 'nara' || k === 'speed' ? `<label class="muted" style="grid-column:span 2;align-self:center;font-size:13px">${k === 'nara' ? '上限 kg（最大の5割の目安）' : '上限 kg（診察OKまで20＝バーだけ。空欄で上限なし）'}</label><input class="r-cap" type="number" step="2.5" value="${r.cap ?? ''}" placeholder="上限kg">` : ''}<input class="r-note" value="${G.esc(r.note || '')}" placeholder="メモ" style="grid-column:span 2"><button class="btn small ghost r-del">削除</button></div>`; }).join('')}
          <div class="row"><button class="btn small" data-add="${dk}">＋種目を足す</button>${Object.keys(NARA_EX).map(ex => `<button class="btn small ghost" data-nara="${dk}:${ex}">＋慣らし：${ex}</button>`).join('')}<button class="btn small ghost" data-special="${dk}:speed">＋ハイプル（速さ）</button><button class="btn small ghost" data-special="${dk}:cardio">＋ノルウェー式4×4</button></div></div>`).join('')}
          <label class="row" style="margin-top:10px;gap:8px;align-items:center"><input type="checkbox" id="bonusOn" ${spec.bonus ? 'checked' : ''} style="width:auto"> <span>おまけ枠：火・水のどちらか1回、ノルウェー式4×4（やれたらやる・週の達成率に数えない）</span></label>
          <div class="row" style="margin-top:8px"><span class="muted grow">曜日を足す：</span>${[1, 2, 3, 4, 5, 6, 0].filter(x => !plan[x]).map(x => `<button class="btn small ghost" data-addday="${x}">${DOW[x]}</button>`).join('')}</div></div>`;
    };
    const readForm = () => {
      spec.goal = { ex: G.$('#g_ex').value.trim(), target: G.$('#g_target').value, current_w: G.$('#g_w').value, current_r: G.$('#g_r').value, deadline: G.$('#g_dl').value };
      spec.days = [...G.view.querySelectorAll('#days .chip.on')].map(b => Number(b.dataset.d));
      spec.type = (G.view.querySelector('#type .chip.on') || {}).dataset ? G.view.querySelector('#type .chip.on').dataset.t : 'strength';
      spec.constraints = G.$('#cons').value;
    };
    const readPlan = () => {
      if (!plan) return;
      G.view.querySelectorAll('[data-row]').forEach(row => {
        const [dk, i] = row.dataset.row.split(':').map(Number); const r = plan[dk][i]; if (!r) return;
        r.ex = row.querySelector('.r-ex').value.trim(); r.sets = Number(row.querySelector('.r-sets').value) || 1; r.reps = Number(row.querySelector('.r-reps').value) || 1;
        const wi = row.querySelector('.r-w'); if (wi) r.weight = wi.value === '' ? null : Number(wi.value); r.note = row.querySelector('.r-note').value;
        const c = row.querySelector('.r-cap'); if (c) r.cap = c.value === '' ? null : Number(c.value);
      });
    };
    const bind = () => {
      G.view.querySelectorAll('#days .chip').forEach(b => b.onclick = () => b.classList.toggle('on'));
      G.view.querySelectorAll('#type .chip').forEach(b => b.onclick = () => G.view.querySelectorAll('#type .chip').forEach(x => x.classList.toggle('on', x === b)));
      G.$('#gen').onclick = () => {
        readForm();
        if (!spec.goal.ex) { G.toast('目標の種目を入れてください'); return; }
        if (!spec.days.length) { G.toast('行ける曜日を選んでください'); return; }
        if (spec.type === 'strength') { if (!spec.goal.current_w || !spec.goal.current_r) { G.toast('今できる重量と回数を入れてください'); return; } plan = generate(spec); }
        else { plan = {}; spec.days.forEach(dk => plan[dk] = [{ ex: spec.goal.ex, sets: 5, reps: 5, weight: Number(spec.goal.current_w) || null, rest: 180, note: '' }]); }
        render();
      };
      G.$('#ai').onclick = () => { readForm(); G.$('#aiBox').hidden = !G.$('#aiBox').hidden; };
      const imp = G.$('#doImp'); if (imp) imp.onclick = () => { const p = parseImport(G.$('#imp').value); if (!p) { G.toast('読み取れる行がありません（月: 種目 5x5 60kg の形）'); return; } readForm(); spec.type = 'imported'; plan = p; spec.days = Object.keys(p).map(Number); render(); };
      G.view.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { readForm(); readPlan(); plan[b.dataset.add].push({ ex: '', sets: 3, reps: 8, weight: null, rest: 120, note: '' }); render(); });
      G.view.querySelectorAll('[data-nara]').forEach(b => b.onclick = () => {
        readForm(); readPlan(); const [dk, ex] = b.dataset.nara.split(':');
        if (Object.values(plan).flat().some(r => r.nara && r.ex === ex) && !G.confirmBox(`${ex}の慣らしは別の曜日にもう入っています。週2回にしますか？（慣らしは週1回で足りる）`)) return;
        plan[dk].push(naraRow(ex)); render();
      });
      G.view.querySelectorAll('[data-special]').forEach(b => b.onclick = () => {
        readForm(); readPlan(); const [dk, k] = b.dataset.special.split(':');
        const row = k === 'speed' ? speedRow() : cardioRow();
        // 速さの種目は元気なうちに1番目（NSCAの順番の原則）。心肺はその日の最後
        if (k === 'speed') plan[dk].unshift(row); else plan[dk].push(row);
        render();
      });
      G.view.querySelectorAll('[data-addday]').forEach(b => b.onclick = () => { readForm(); readPlan(); plan[b.dataset.addday] = []; render(); });
      G.view.querySelectorAll('.r-del').forEach(b => b.onclick = () => { readForm(); readPlan(); const [dk, i] = b.closest('[data-row]').dataset.row.split(':').map(Number); plan[dk].splice(i, 1); if (!plan[dk].length) delete plan[dk]; render(); });
      G.$('#save').onclick = async () => {
        readForm(); readPlan();
        if (plan) Object.keys(plan).forEach(k => { if (!plan[k].length) delete plan[k]; });
        if (!plan || !Object.keys(plan).length) { G.toast('先にメニューを組んでください'); return; }
        const bo = G.$('#bonusOn'); if (bo) { if (bo.checked && !spec.bonus) spec.bonus = { days: [2, 3], max: 1, rows: [cardioRow()] }; if (!bo.checked) delete spec.bonus; }
        spec.plan = plan; spec.days = Object.keys(plan).map(Number); if (!spec.started) spec.started = G.todayKey();
        const name = G.$('#p_name').value.trim() || (spec.goal.ex ? `${spec.goal.ex}${spec.goal.target ? spec.goal.target + 'kg' : ''}計画` : '自分メニュー');
        G.$('#save').disabled = true;
        try { await G.write('gq_save_program', { p: { id: prog ? prog.id : '', name, spec, active: true } }); G.toast('保存しました'); location.hash = '#train'; G.route(); } catch (e) { G.toast(e.message); G.$('#save').disabled = false; }
      };
      const st = G.$('#stopP'); if (st) st.onclick = async () => { if (!G.confirmBox('このメニューをやめますか？（記録は残ります）')) return; try { await G.write('gq_save_program', { p: { id: prog.id, name: prog.name, spec: prog.spec, active: false } }); location.hash = '#train'; G.route(); } catch (e) { G.toast(e.message); } };
    };
    render();
  };

  // 筋トレタブに出すカード
  function card(d) {
    const prog = active(d);
    if (!prog) return `<div class="card"><h3 style="margin-top:0">自分メニュー</h3><p class="muted">目標（例：ベンチ100kg）・ケガ・行ける曜日から、自分用の週プログラムを組む。AIに組ませて取り込むこともできる。</p><a class="btn wide" href="#program">自分メニューを作る</a></div>`;
    const day = todayKey(), menu = menuFor(prog, day), gs = goalStatus(d, prog);
    const days = Object.keys(prog.spec.plan || {}).map(Number);
    const next = [1, 2, 3, 4, 5, 6, 7].map(i => (day + i) % 7).find(x => days.includes(x));
    const doneToday = d.workouts.some(w => w.kind === 'custom' && w.program_id === prog.id && G.dayKey(w.done_at) === G.todayKey());
    const wk = G.weekKey(), doneWk = d.workouts.filter(w => w.kind === 'custom' && w.program_id === prog.id && G.weekKey(w.done_at) === wk).length;
    return `<div class="card">
      <div class="row between"><h3 style="margin:0">${G.esc(prog.name)} <span class="tag">自分メニュー</span></h3><a class="btn small ghost" href="#program">編集</a></div>
      ${gs ? `<div class="muted">推定1RM ${G.n1(gs.cur)}kg → 目標 ${gs.target}kg${gs.weeks ? `（今の上げ幅なら約${gs.weeks}週・${gs.eta.getFullYear()}年${gs.eta.getMonth() + 1}月ごろ）` : ''}</div>${G.meter(Math.max(0, gs.cur - gs.start), Math.max(1, gs.target - gs.start), gs.cur >= gs.target)}${chart(gs.pts, gs.target)}` : ''}
      <p class="muted">第${weekNo(prog)}週 ／ 今週 ${doneWk}/${days.length}回</p>
      ${menu.length ? `${menu.map(x => `<div class="item"><div class="ttl">${G.esc(x.ex)} ${x.cardio ? `${x.reps}分 × ${x.sets}本` : `${x.reps}回 × ${x.sets}セット ${x.w !== '' ? x.w + 'kg' : ''}`} ${x.tag ? '<span class="tag">' + G.esc(x.tag) + '</span>' : ''}${x.mode === 'speed' ? '<span class="tag">速さ</span>' : ''}${x.nara ? '<span class="tag">慣らし</span>' : ''}</div><div class="sub">休憩${Math.round(x.rest / 60 * 10) / 10}分 ${G.esc(x.note)}</div></div>`).join('')}
        ${doneToday ? '<div class="note ok">今日の分は記録済み。</div>' : ''}<button class="btn primary wide big" id="startCustom">今日のメニューを開始</button>`
      : `<p class="muted">今日（${DOW[day]}）は休み。次は${DOW[next]}曜。</p>`}
      ${progHtml(d, prog, day)}
    </div>`;
  }

  // 重量アップ（ダウン）の知らせ＋その場で書き換えるボタン（記録の直後に断った・見逃した時もここから直せる）
  function progHtml(d, prog, day) {
    const items = progression(d, prog, day); if (!items.length) return '';
    return items.filter(p => p.msg).map(p => `<div class="note ok">${G.esc(p.msg)}</div>`).join('') + '<button class="btn small primary" data-prog-apply>メニューの重量を書き換える</button>';
  }
  function bindApply(root, d, prog, day) {
    root.querySelectorAll('[data-prog-apply]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { await applyProgression(d, prog, progression(d, prog, day)); G.toast('重量を更新しました'); G.route(); } catch (e) { G.toast(e.message); b.disabled = false; }
    });
  }
  G.program = { asksRpe, bonusOf, isBonusDay, isBonusWorkout, bonusDoneThisWeek, cardioRow, active, progHtml, bindApply, todayKey, menuFor, rowText, dayTag, progression, applyProgression, goalStatus, card, e1rm, DOW };
})();
