/**
 * audio/synth —— 声音全是算出来的，一个音频文件都没有。
 *
 * 用 Web Audio 现场合成：踏板/链条/风的持续音、光球入袋的叮、跳跃与落地的摩擦、
 * 还有 NPC 说话的提示音。整套只有一个 AudioContext，节点按需搭、用完拆。
 *
 * 两个容易踩的点：
 *   - 浏览器要求第一次发声必须在用户手势里（点 PLAY 那一下），否则 context 是 suspended，
 *     表现是"进游戏后完全没声音，但代码没报错"。
 *   - 静音状态存在 localStorage 的 `nightrider-muted`（"1" = 静音），刷新后保持。
 *
 * 音高用 MIDI 号表示（69 = A4 = 440 Hz），转频率就是 xc()。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 18744–19028 行（已把 three 的压缩名还原）。
 */


var bc = [0, -1],
  xc = (e) => 440 * 2 ** ((e - 69) / 12),
  Sc = [
    [38, 57, 61, 64, 66],
    [35, 54, 57, 62, 64],
    [31, 54, 59, 62, 66],
    [33, 52, 57, 61, 66],
  ],
  Cc = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86];

function wc() {
  let e = null,
    t,
    n,
    r,
    i,
    a,
    o,
    s = !1;
  try {
    s = localStorage.getItem(`nightrider-muted`) === `1`;
  } catch {}
  let c = 0,
    l = 0,
    u = 0,
    d = 0,
    f = null;
  function p(t) {
    let n = Math.floor(e.sampleRate * t),
      r = e.createBuffer(2, n, e.sampleRate);
    for (let e = 0; e < 2; e++) {
      let t = r.getChannelData(e);
      for (let e = 0; e < n; e++) {
        let r = e / n;
        t[e] = (Math.random() * 2 - 1) * (1 - r) ** 2.6 * (1 - Math.exp(-e / 400));
      }
    }
    return r;
  }
  function m() {
    if (e) {
      e.state === `suspended` && e.resume();
      return;
    }
    let c = window.AudioContext || window.webkitAudioContext;
    if (!c) return;
    (e = new c()), (t = e.createGain()), (t.gain.value = s ? 0 : 0.9);
    let d = e.createDynamicsCompressor();
    (d.threshold.value = -16), (d.ratio.value = 3), t.connect(d).connect(e.destination);
    let m = e.createConvolver();
    (m.buffer = p(3.6)),
      (n = e.createGain()),
      (n.gain.value = 0.55),
      (r = e.createGain()),
      (r.gain.value = 0.75),
      n.connect(m).connect(t),
      r.connect(t),
      (i = e.createBiquadFilter()),
      (i.type = `lowpass`),
      (i.frequency.value = 1300),
      (i.Q.value = 0.3),
      i.connect(n),
      i.connect(r),
      (f = e.createBuffer(1, e.sampleRate * 2, e.sampleRate));
    let h = f.getChannelData(0),
      g = 0;
    for (let e = 0; e < h.length; e++) (g = g * 0.96 + (Math.random() * 2 - 1) * 0.2), (h[e] = g);
    let _ = e.createBufferSource();
    (_.buffer = f),
      (_.loop = !0),
      (o = e.createBiquadFilter()),
      (o.type = `bandpass`),
      (o.frequency.value = 500),
      (o.Q.value = 0.7),
      (a = e.createGain()),
      (a.gain.value = 0),
      _.connect(o).connect(a).connect(r),
      a.connect(n),
      _.start(),
      (l = e.currentTime + 0.1),
      (u = e.currentTime + 2.5);
  }
  function h(t, n, r, a, o = `sine`, s = i, c = 2.2) {
    let l = e.createOscillator(),
      u = e.createGain();
    (l.type = o),
      (l.frequency.value = t),
      (l.detune.value = (Math.random() - 0.5) * 9),
      u.gain.setValueAtTime(1e-4, n),
      u.gain.exponentialRampToValueAtTime(a, n + c),
      u.gain.setValueAtTime(a, n + Math.max(c, r - 3.2)),
      u.gain.exponentialRampToValueAtTime(1e-4, n + r),
      l.connect(u).connect(s),
      l.start(n),
      l.stop(n + r + 0.1);
  }
  function g(t, i = 0.05, a = 0) {
    if (!e) return;
    let o = e.currentTime + a,
      s = e.createStereoPanner ? e.createStereoPanner() : null,
      c = e.createGain();
    (c.gain.value = 1),
      s
        ? ((s.pan.value = Math.random() * 1.6 - 0.8), c.connect(s), s.connect(n), s.connect(r))
        : (c.connect(n), c.connect(r));
    for (let [n, r, a] of [
      [1, 1, 2.6],
      [2.76, 0.28, 1.2],
      [5.4, 0.1, 0.5],
    ]) {
      let s = e.createOscillator(),
        l = e.createGain();
      (s.frequency.value = xc(t) * n),
        l.gain.setValueAtTime(1e-4, o),
        l.gain.exponentialRampToValueAtTime(i * r, o + 0.008),
        l.gain.exponentialRampToValueAtTime(1e-4, o + a),
        s.connect(l).connect(c),
        s.start(o),
        s.stop(o + a + 0.05);
    }
  }
  function _(t) {
    if (!e) return;
    let n = e.currentTime,
      i = e.createOscillator(),
      a = e.createGain();
    i.frequency.setValueAtTime(110, n),
      i.frequency.exponentialRampToValueAtTime(42, n + 0.16),
      a.gain.setValueAtTime(Math.min(0.5, 0.12 + t * 0.03), n),
      a.gain.exponentialRampToValueAtTime(1e-4, n + 0.22),
      i.connect(a).connect(r),
      i.start(n),
      i.stop(n + 0.25);
  }
  function v(t) {
    let n = e.currentTime,
      i = e.createBufferSource(),
      a = e.createBiquadFilter(),
      o = e.createGain();
    (i.buffer = f),
      (i.playbackRate.value = 6),
      (a.type = `highpass`),
      (a.frequency.value = 2600),
      o.gain.setValueAtTime(t, n),
      o.gain.exponentialRampToValueAtTime(1e-4, n + 0.02),
      i.connect(a).connect(o).connect(r),
      i.start(n, Math.random(), 0.03);
  }
  return {
    start: m,
    get muted() {
      return s;
    },
    toggle() {
      s = !s;
      try {
        localStorage.setItem(`nightrider-muted`, s ? `1` : `0`);
      } catch {}
      return e && t.gain.setTargetAtTime(s ? 0 : 0.9, e.currentTime, 0.08), s;
    },
    update(t, n) {
      if (!e || e.state !== `running`) return;
      let r = e.currentTime;
      r >= l &&
        (Sc[c % Sc.length].forEach((e, t) => {
          h(xc(e), r, 12.5, t === 0 ? 0.055 : 0.028, t === 0 ? `sine` : `triangle`),
            t > 0 && h(xc(e + 12), r + 0.4, 11.5, 0.007, `sine`);
        }),
        c++,
        (l = r + 9)),
        r >= u &&
          (g(Cc[Math.floor(Math.random() * Cc.length)], 0.028 + Math.random() * 0.02),
          Math.random() < 0.35 &&
            g(Cc[Math.floor(Math.random() * Cc.length)], 0.02, 0.22 + Math.random() * 0.3),
          (u = r + 1.4 + Math.random() * 3.4));
      let i = t.speed,
        s = Math.min(0.045, i * i * 16e-5) * n + (t.grounded ? 0 : 0.01);
      a.gain.setTargetAtTime(s, r, 0.25),
        o.frequency.setTargetAtTime(380 + i * 42, r, 0.3),
        t.grounded && !t.walking && i > 1.2 && r >= d && (v(0.016), (d = r + 1 / (i * 1.9)));
    },
    orb(e) {
      g(Cc[Math.min(Cc.length - 1, (e - 1) % 10)] + (e > 10 ? 12 : 0), 0.085);
    },
    star() {
      g(78, 0.11), g(85, 0.08, 0.09), g(90, 0.06, 0.2);
    },
    arrive() {
      e &&
        ([50, 57, 62].forEach((t, i) => {
          let a = e.currentTime + i * 0.42;
          for (let [i, o, s] of [
            [1, 0.22, 5.5],
            [2, 0.12, 4],
            [2.76, 0.07, 2.6],
            [5.4, 0.03, 1.4],
          ]) {
            let c = e.createOscillator(),
              l = e.createGain();
            (c.frequency.value = xc(t) * i),
              l.gain.setValueAtTime(1e-4, a),
              l.gain.exponentialRampToValueAtTime(o, a + 0.012),
              l.gain.exponentialRampToValueAtTime(1e-4, a + s),
              c.connect(l),
              l.connect(n),
              l.connect(r),
              c.start(a),
              c.stop(a + s + 0.1);
          }
        }),
        [74, 78, 81, 86, 90, 93].forEach((e, t) => g(e, 0.07, 1.2 + t * 0.11)));
    },
    wings() {
      [62, 66, 69, 74, 78, 81, 86, 90, 93, 98].forEach((e, t) => g(e, 0.075, t * 0.07));
    },
    fold() {
      [86, 81, 78, 74, 69, 66].forEach((e, t) => g(e, 0.045, t * 0.055));
    },
    flapSound() {
      if (!e) return;
      let t = e.currentTime,
        n = e.createBufferSource(),
        i = e.createBiquadFilter(),
        a = e.createGain();
      (n.buffer = f),
        (n.playbackRate.value = 0.9),
        (i.type = `bandpass`),
        i.frequency.setValueAtTime(260, t),
        i.frequency.exponentialRampToValueAtTime(700, t + 0.22),
        (i.Q.value = 0.6),
        a.gain.setValueAtTime(1e-4, t),
        a.gain.exponentialRampToValueAtTime(0.16, t + 0.07),
        a.gain.exponentialRampToValueAtTime(1e-4, t + 0.3),
        n.connect(i).connect(a).connect(r),
        n.start(t, Math.random(), 0.34);
    },
    trick(e) {
      let t = Math.min(7, 2 + Math.floor(e / 220));
      for (let e = 0; e < t; e++) g(Cc[Math.min(Cc.length - 1, 3 + e)], 0.07, e * 0.055);
    },
    bail() {
      _(9), g(50, 0.05), g(51, 0.05, 0.05);
    },
    prism() {
      [78, 83, 86, 90, 95].forEach((e, t) => g(e, 0.075, t * 0.035));
    },
    deliver() {
      [62, 66, 69, 74, 78, 81, 86].forEach((e, t) => g(e, 0.08, 0.5 + t * 0.09));
    },
    hyper() {
      if (!e) return;
      let t = e.currentTime,
        a = e.createBufferSource(),
        o = e.createBiquadFilter(),
        s = e.createGain();
      (a.buffer = f),
        (a.loop = !0),
        (a.playbackRate.value = 1.6),
        (o.type = `bandpass`),
        (o.Q.value = 1.1),
        o.frequency.setValueAtTime(180, t),
        o.frequency.exponentialRampToValueAtTime(3200, t + 0.9),
        s.gain.setValueAtTime(1e-4, t),
        s.gain.exponentialRampToValueAtTime(0.5, t + 0.5),
        s.gain.exponentialRampToValueAtTime(1e-4, t + 1.6),
        a.connect(o).connect(s),
        s.connect(r),
        s.connect(n),
        a.start(t),
        a.stop(t + 1.7),
        [50, 57, 62, 66, 69, 74].forEach((e, n) =>
          h(xc(e + 12), t + n * 0.05, 3.4, 0.05, `sawtooth`, i, 0.25),
        ),
        [86, 90, 93, 98].forEach((e, t) => g(e, 0.07, 0.45 + t * 0.07));
    },
    land(e) {
      e > 3 && _(e);
    },
    bump(e) {
      e > 3.5 && _(e * 0.5);
    },
    jump() {
      e && g(57, 0.03);
    },
  };
}

export { bc, xc, Sc, Cc, wc };
