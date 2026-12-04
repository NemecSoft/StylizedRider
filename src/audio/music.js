/**
 * 背景音乐：主界面用 starry-night，进场后轮播三首。
 * 浏览器/WebView2 不允许无手势自动播放，所以第一次点击/按键时才真正开始。
 */
const TRACKS = [
  // 开始游戏先放 starry-night；进入骑行后它也排在轮播第一首。
  { file: "assets/bgm/starry-night.mp3", title: "Starry Night", mode: "both" },
  { file: "assets/bgm/song-of-elune.mp3", title: "Song of Elune", mode: "ride" },
  { file: "assets/bgm/shadowglen.mp3", title: "Shadowglen", mode: "ride" },
];

let audio = null;
let mode = "title";
let started = false;
let unlocked = false;
let index = 0;
let volume = 0.55;
let muted = false;
let wantPlay = true;

function ensure() {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = "auto";
  audio.loop = false;
  audio.volume = muted ? 0 : volume;
  audio.addEventListener("ended", () => {
    next();
  });
  audio.addEventListener("error", () => {
    // 单个文件缺失不应该拖死整张原声带，跳到下一首。
    if (started) setTimeout(next, 1200);
  });
  return audio;
}

function playlist() {
  if (mode === "ride") return TRACKS.filter((t) => t.mode === "ride" || t.mode === "both");
  return TRACKS.filter((t) => t.mode === "title" || t.mode === "both");
}

function loadTrack(i) {
  const list = playlist();
  index = ((i % list.length) + list.length) % list.length;
  const a = ensure();
  a.src = list[index].file;
  a.load();
  if (started && wantPlay) play();
}

function play() {
  const a = ensure();
  if (!unlocked || muted) return;
  const p = a.play();
  if (p?.catch) p.catch(() => {});
}

export function unlockMusic() {
  unlocked = true;
  started = true;
  if (!audio) {
    const a = ensure();
    a.src = playlist()[index]?.file || TRACKS[0].file;
  }
  if (wantPlay) play();
}

export function setMusicMode(next) {
  if (next !== "title" && next !== "ride") return;
  if (mode === next && started) return;
  mode = next;
  index = 0;
  const a = ensure();
  a.src = playlist()[0].file;
  a.load();
  if (started) play();
}

export function next() {
  const list = playlist();
  if (!list.length) return;
  loadTrack(index + 1);
}

export function setVolume(value) {
  volume = Math.max(0, Math.min(1, Number(value) || 0));
  if (audio) audio.volume = muted ? 0 : volume;
}

export function setMuted(value) {
  muted = !!value;
  if (audio) audio.volume = muted ? 0 : volume;
  if (!muted && started && wantPlay && audio?.paused) play();
}

export function suspend() {
  wantPlay = false;
  try { audio?.pause(); } catch {}
}

export function resume() {
  wantPlay = true;
  if (started) play();
}

export function isMuted() {
  return muted;
}

export function trackTitle() {
  return playlist()[index]?.title || "";
}
