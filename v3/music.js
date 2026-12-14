/* Background music is a device preference. No game state, no game timers. */
(function () {
  'use strict';
  const KEY = 'stellarOutpostIdle_v3_music';
  const LEGACY_SAVE = 'stellarOutpostIdleSave_v1';
  // Modes: the current chapter's song (default), or the four earlier songs in turn.
  // 'playlist' was the old default in v2 and v3, so a saved 'playlist' moves to chapter music.
  const CHAPTER = 'chapter';
  const PLAYLIST = 'classic-playlist';
  // Same files and loop points as the v2 player (shared at ../assets/); ids stay so saved choices carry over.
  const CLASSIC = [
    { id: 'outpost-beyond-orion', title: '残骸带上的星港', src: '../assets/outpost-beyond-orion.mp3?v=2.0.0', loopStart: 0.2, endTrim: 3.7 },
    { id: 'outpost-beyond-orion-2', title: '残骸带·静默航线', src: '../assets/outpost-beyond-orion-2.mp3?v=2.0.0', loopStart: 0.1, endTrim: 2.6 },
    { id: 'signal-at-kestrel-nine', title: '灯塔九号的信号', src: '../assets/signal-at-kestrel-nine.mp3?v=2.0.0', loopStart: 0.7, endTrim: 0 },
    { id: 'signal-at-kestrel-nine-2', title: '灯塔九号·深空回声', src: '../assets/signal-at-kestrel-nine-2.mp3?v=2.0.0', loopStart: 0.7, endTrim: 2 },
  ];
  // One song per main-story chapter. endTrim skips the quiet tail each file ends on.
  const CHAPTERS = [
    { id: 'chapter-1-harbor-light-unlit', chapter: 1, title: '第一章 · 港灯未熄', loopStart: 0, endTrim: 1 },
    { id: 'chapter-2-twin-tower-echo', chapter: 2, title: '第二章 · 双塔回声', loopStart: 0, endTrim: 1.4 },
    { id: 'chapter-3-white-noise-sea', chapter: 3, title: '第三章 · 白噪声海', loopStart: 0.5, endTrim: 0.7 },
    { id: 'chapter-4-names-on-the-list', chapter: 4, title: '第四章 · 名单上的名字', loopStart: 0, endTrim: 1.9 },
    { id: 'chapter-5-section-by-section', chapter: 5, title: '第五章 · 逐段确认', loopStart: 0, endTrim: 1 },
    { id: 'chapter-6-address-for-the-future', chapter: 6, title: '第六章 · 给未来的地址', loopStart: 0, endTrim: 0.6 },
  ].map(t => ({ ...t, src: `../assets/${t.id}.mp3?v=1` }));
  const TRACKS = Object.freeze([...CHAPTERS, ...CLASSIC].map(t => Object.freeze(t)));
  const CLASSIC_IDS = CLASSIC.map(t => t.id);
  const DEFAULTS = Object.freeze({ enabled: true, track: CHAPTER, volume: 0.22, sfx: true });

  function normalize(raw) {
    const track = String(raw?.track ?? '');
    const volume = Number(raw?.volume);
    return {
      enabled: raw?.enabled !== false,
      track: track === CHAPTER || track === PLAYLIST || TRACKS.some(t => t.id === track) ? track : DEFAULTS.track,
      volume: Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : DEFAULTS.volume,
      sfx: raw?.sfx !== false,
    };
  }
  function loadPrefs() {
    try {
      const stored = localStorage.getItem(KEY);
      if (stored !== null) return normalize(JSON.parse(stored));
      // First visit: carry over the v2 player's choice, read-only.
      const legacy = JSON.parse(localStorage.getItem(LEGACY_SAVE) || 'null');
      if (legacy && typeof legacy === 'object')
        return normalize({ enabled: legacy.bgmEnabled, track: legacy.bgmTrackSelection, volume: legacy.bgmVolume, sfx: legacy.sound });
    } catch (_) { /* Corrupt or unavailable storage falls back to defaults. */ }
    return { ...DEFAULTS };
  }
  const prefs = loadPrefs();
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (_) { /* Preference stays in memory. */ }
  }

  // Two players so a song can fade out while the next fades in, like a music app's crossfade.
  // The active one always carries id="music-audio"; the other is idle or fading out.
  function player() {
    const el = new Audio();
    el.preload = 'none';
    el.setAttribute('playsinline', '');
    el.hidden = true;
    document.body.append(el);
    return el;
  }
  let audio = player();
  let spare = player();
  audio.id = 'music-audio';
  spare.id = 'music-audio-next';
  // iOS fixes media volume at 1. There both songs would overlap at full level, so switch directly.
  const canFade = (() => { try { spare.volume = 0.5; const ok = Math.abs(spare.volume - 0.5) < 0.01; spare.volume = 1; return ok; } catch (_) { return false; } })();
  const CROSSFADE_MS = 4000; // song to song in the playlist, or a repeated song looping
  const PICK_FADE_MS = 1500; // a track picked in settings
  let chapter = 1;
  let chapterKnown = false;
  const chapterIndex = () => TRACKS.findIndex(t => t.chapter === chapter);
  const classicIndex = () => TRACKS.findIndex(t => t.id === CLASSIC_IDS[0]);
  let index = prefs.track === CHAPTER ? chapterIndex() : prefs.track === PLAYLIST ? classicIndex() : TRACKS.findIndex(t => t.id === prefs.track);
  let switching = false;
  let unlocked = false;
  let fade = null; // { out, started, ms, timer }
  const current = () => TRACKS[index] || TRACKS[0];

  function stopFade() {
    if (!fade) return;
    clearInterval(fade.timer);
    fade.out.pause();
    fade.out.removeAttribute('src');
    fade.out.load();
    fade = null;
    audio.volume = prefs.volume;
  }
  // Time-based, so a background tab (timers slowed to once a second) still finishes on time.
  function stepFade() {
    if (!fade) return;
    const t = Math.min(1, (performance.now() - fade.started) / fade.ms);
    fade.out.volume = prefs.volume * (1 - t);
    audio.volume = prefs.volume * (fade.fadeIn ? t : 1);
    if (t >= 1) stopFade();
  }
  function startFade(out, ms, fadeIn) {
    stopFade();
    if (!canFade || ms <= 0) { out.pause(); out.removeAttribute('src'); out.load(); return; }
    fade = { out, started: performance.now(), ms, fadeIn, timer: setInterval(stepFade, 50) };
    audio.volume = fadeIn ? 0 : prefs.volume;
  }
  // Hand the active role to the spare player and fade the old song out over ms.
  function crossfade(nextIndex, ms) {
    index = ((Math.trunc(nextIndex) % TRACKS.length) + TRACKS.length) % TRACKS.length;
    const track = current();
    const out = audio;
    stopFade();
    [audio, spare] = [spare, out];
    out.id = 'music-audio-next';
    audio.id = 'music-audio';
    switching = true;
    audio.dataset.trackId = track.id;
    audio.src = track.src;
    audio.load();
    const playing = !out.paused && !out.ended;
    if (playing) startFade(out, ms, true);
    else { out.pause(); out.removeAttribute('src'); out.load(); audio.volume = prefs.volume; }
  }
  function load(nextIndex, { restart = false } = {}) {
    index = ((Math.trunc(nextIndex) % TRACKS.length) + TRACKS.length) % TRACKS.length;
    const track = current();
    if (audio.dataset.trackId !== track.id) {
      switching = true;
      audio.pause();
      audio.dataset.trackId = track.id;
      audio.src = track.src;
      audio.load();
    } else if (restart && audio.readyState >= 1) {
      audio.currentTime = track.loopStart;
    }
  }
  function play() {
    if (!prefs.enabled || !unlocked) return;
    if (!audio.dataset.trackId) load(index);
    if (!fade) audio.volume = prefs.volume;
    if (audio.readyState >= 1 && audio.currentTime < current().loopStart) audio.currentTime = current().loopStart;
    if (audio.paused) audio.play().catch(() => { /* Playback can still be blocked; the next gesture retries. */ });
  }
  function nextIndex() {
    if (prefs.track === CHAPTER) return chapterIndex();
    if (prefs.track !== PLAYLIST) return TRACKS.findIndex(t => t.id === prefs.track);
    const at = CLASSIC_IDS.indexOf(current().id);
    return TRACKS.findIndex(t => t.id === CLASSIC_IDS[(at + 1) % CLASSIC_IDS.length]);
  }
  // The index a mode or song choice starts on, without advancing a playlist.
  const startIndex = () => (prefs.track === PLAYLIST ? (CLASSIC_IDS.includes(current().id) ? index : classicIndex()) : nextIndex());
  function advance() {
    if (switching) return;
    crossfade(nextIndex(), CROSSFADE_MS);
    play();
  }
  // Events from the player that is fading out are ignored; only the active song drives the playlist.
  const active = handler => event => { if (event.target === audio) handler(event); };
  for (const el of [audio, spare]) {
    el.addEventListener('loadedmetadata', active(() => {
      switching = false;
      if (audio.currentTime < current().loopStart) audio.currentTime = current().loopStart;
      if (prefs.enabled && unlocked) play();
    }));
    // Start the crossfade early enough that it ends where the song's trimmed ending begins.
    el.addEventListener('timeupdate', active(() => {
      const duration = Number(audio.duration);
      if (!Number.isFinite(duration) || duration <= 0) return;
      const lead = canFade && duration > (CROSSFADE_MS / 1000) * 3 ? CROSSFADE_MS / 1000 : 0;
      const trim = current().endTrim;
      if ((trim > 0 || lead > 0) && audio.currentTime >= duration - trim - lead) advance();
    }));
    el.addEventListener('ended', active(advance));
    el.addEventListener('error', active(() => { switching = false; }));
  }

  function render() {
    const track = current();
    const verb = prefs.enabled ? '暂停' : '播放';
    for (const button of document.querySelectorAll('[data-music="toggle"]')) {
      button.setAttribute('aria-pressed', String(prefs.enabled));
      button.classList.toggle('off', !prefs.enabled);
      button.setAttribute('aria-label', `${verb}背景音乐：${track.title}`);
      button.title = `${verb}背景音乐 · ${track.title}`;
      const label = button.querySelector('[data-music-label]');
      if (label) label.textContent = prefs.enabled ? '音乐开' : '音乐关';
    }
    for (const button of document.querySelectorAll('[data-music="sfx"]')) {
      button.setAttribute('aria-pressed', String(prefs.sfx));
      button.textContent = prefs.sfx ? '音效开' : '音效关';
    }
    for (const select of document.querySelectorAll('[data-music="track"]')) if (select.value !== prefs.track) select.value = prefs.track;
    const percent = Math.round(prefs.volume * 100);
    for (const range of document.querySelectorAll('[data-music="volume"]')) if (Number(range.value) !== percent) range.value = String(percent);
    for (const out of document.querySelectorAll('[data-music="volume-value"]')) out.textContent = `${percent}%`;
    for (const now of document.querySelectorAll('[data-music="now"]'))
      now.textContent = prefs.enabled ? `正在播放：${track.title}` : `已暂停：${track.title}`;
  }
  function toggle() {
    prefs.enabled = !prefs.enabled;
    unlocked = true;
    reveal();
    if (prefs.enabled) play(); else { stopFade(); audio.pause(); }
    persist(); render();
  }
  function select(value) {
    const requested = String(value || '');
    if (requested !== CHAPTER && requested !== PLAYLIST && !TRACKS.some(t => t.id === requested)) return;
    prefs.track = requested;
    const target = startIndex();
    if (target !== index) {
      if (audio.dataset.trackId) crossfade(target, PICK_FADE_MS); else index = target;
    }
    play(); persist(); render();
  }
  // Called by the game on every render. Only a real chapter change switches the song,
  // with the same long crossfade as song to song, so small scenes never cut the music.
  function setChapter(value) {
    const next = Math.min(6, Math.max(1, Math.trunc(Number(value)) || 1));
    if (next === chapter) { chapterKnown = true; return; }
    // The first report after loading a save only says where the player is; a real change chimes.
    if (chapterKnown && next > chapter) cue('chapter', true);
    chapterKnown = true;
    chapter = next;
    if (prefs.track !== CHAPTER || index === chapterIndex()) return;
    // Before the first gesture nothing has loaded; just aim at the right song.
    if (!audio.dataset.trackId) { index = chapterIndex(); render(); return; }
    crossfade(chapterIndex(), CROSSFADE_MS);
    play(); render();
  }
  function setVolume(percent, save) {
    const value = Number(percent);
    if (!Number.isFinite(value)) return;
    prefs.volume = Math.min(1, Math.max(0, value / 100));
    if (fade) stepFade(); else audio.volume = prefs.volume;
    if (save) persist();
    render();
  }
  function panel() {
    const option = ([id, title]) => `<option value="${id}">${title}</option>`;
    const options = [[CHAPTER, '跟随章节'], [PLAYLIST, '旧曲轮播']].map(option).join('')
      + `<optgroup label="章节曲">${CHAPTERS.map(t => option([t.id, t.title])).join('')}</optgroup>`
      + `<optgroup label="旧曲">${CLASSIC.map(t => option([t.id, t.title])).join('')}</optgroup>`;
    return `<fieldset class="reading-settings music-settings"><legend>背景音乐</legend>
      <div><button class="outline" type="button" data-music="toggle" aria-pressed="${prefs.enabled}"><span aria-hidden="true">♫</span> <span data-music-label>${prefs.enabled ? '音乐开' : '音乐关'}</span></button>
        <button class="outline" type="button" data-music="sfx" aria-pressed="${prefs.sfx}">${prefs.sfx ? '音效开' : '音效关'}</button></div>
      <label for="music-track">曲目</label><select id="music-track" data-music="track">${options}</select>
      <label for="music-volume">音量（音乐与音效） <output data-music="volume-value" for="music-volume">${Math.round(prefs.volume * 100)}%</output></label>
      <input id="music-volume" data-music="volume" type="range" min="0" max="100" step="1" value="${Math.round(prefs.volume * 100)}">
      <p data-music="now"></p><p>只保存在这台设备；首次点击页面后开始播放。</p></fieldset>`;
  }

  // Button tones, synthesised like the v2 station's (no audio files). Created on first click only.
  let tones = null;
  function tone(frequency, duration = 0.032, volume = 0.011, delay = 0, wave = 'triangle') {
    if (!prefs.sfx || prefs.volume <= 0) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      tones ||= new Ctx();
      if (tones.state === 'suspended') tones.resume().catch(() => {});
      const osc = tones.createOscillator(), gain = tones.createGain(), now = tones.currentTime + delay;
      // Scaled by the shared volume slider; at the default 22% this equals the v2 level.
      const level = Math.max(0.0002, volume * (prefs.volume / DEFAULTS.volume));
      osc.type = wave;
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(level, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain); gain.connect(tones.destination);
      osc.start(now); osc.stop(now + duration);
    } catch (_) { /* Sound is optional. */ }
  }
  // Key moments get a short synthesised motif on top of the button tone; same switch and volume.
  const CUES = Object.freeze({
    departure: [392, 523],
    arrival: [659, 523],
    return: [659, 523],
    research: [587, 784],
    build: [440, 554, 659],
    discovery: [523, 659, 784],
    honor: [523, 659, 784, 1047],
    jump: [262, 392, 523, 784],
    chapter: [392, 494, 587, 784],
  });
  const QUIET_UNLESS_IMPORTANT = new Set(['build']);
  let lastCue = 0;
  function cue(kind, important = false) {
    const notes = CUES[kind];
    if (!notes || document.hidden || (QUIET_UNLESS_IMPORTANT.has(kind) && !important)) return false;
    // Nothing sounds before the player has touched the page (browsers block it anyway).
    if (!unlocked || !prefs.sfx || prefs.volume <= 0) return false;
    const now = Date.now();
    const busy = now - lastCue < 400;
    if (busy && kind !== 'chapter') return false;
    lastCue = now;
    const start = busy ? 0.45 : 0.03;
    const step = kind === 'chapter' ? 0.16 : kind === 'jump' ? 0.07 : 0.1;
    const wave = kind === 'chapter' ? 'sine' : 'triangle';
    notes.forEach((frequency, i) => tone(frequency, kind === 'chapter' ? 0.5 : 0.22, 0.016, start + i * step, wave));
    return true;
  }
  function buttonTone(button) {
    if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') return;
    let frequency = 340;
    if (button.closest('#navigation')) frequency = 430;
    if (button.classList.contains('primary')) frequency = 520;
    tone(frequency);
  }
  function toggleSfx() {
    prefs.sfx = !prefs.sfx;
    persist(); render();
    if (prefs.sfx) tone(520, 0.08, 0.02);
  }
  document.addEventListener('click', event => {
    if (event.target.closest?.('[data-music="toggle"]')) toggle();
    if (event.target.closest?.('[data-music="sfx"]')) { toggleSfx(); return; }
    buttonTone(event.target.closest?.('button'));
  });
  document.addEventListener('change', event => {
    const el = event.target;
    if (el?.dataset?.music === 'track') select(el.value);
    else if (el?.dataset?.music === 'volume') setVolume(el.value, true);
  });
  document.addEventListener('input', event => {
    if (event.target?.dataset?.music === 'volume') setVolume(event.target.value, false);
  });
  // Browsers only allow media playback after a user gesture.
  // The first screen keeps its three controls; the topbar toggle appears once music can play.
  function reveal() {
    const button = document.getElementById('music-button');
    if (button) button.hidden = false;
  }
  const unlock = event => {
    if (event.target?.closest?.('[data-music="toggle"]')) return; // the toggle decides
    unlocked = true; reveal(); play();
  };
  document.addEventListener('pointerdown', unlock, { once: true, capture: true });
  document.addEventListener('keydown', unlock, { once: true, capture: true });

  render();
  window.SalvageMusic = Object.freeze({
    panel, render, toggle, select, tone, cue, setChapter,
    tracks: TRACKS, prefs: () => ({ ...prefs }),
    state: () => ({ trackId: audio.dataset.trackId || null, paused: audio.paused, volume: audio.volume, src: audio.getAttribute('src'), fading: Boolean(fade), chapter }),
  });
})();
