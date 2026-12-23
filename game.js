"use strict";

(() => {
  const defaults = {
    probability: 50,
    symbolDuration: 250,
    keywords: ["次日达", "自动化", "黑灯工厂", "行业首创", "三位一体", "微米精度", "12种物流", "365天不停"]
  };
  const storageKey = "ezhou-treasure-settings-v1";
  const reels = Array.from(document.querySelectorAll(".reel"));
  const playButton = document.querySelector("#play-button");
  const buttonLabel = document.querySelector("#button-label");
  const message = document.querySelector("#game-message");
  const stepLabel = document.querySelector("#step-label");
  const dialog = document.querySelector("#settings-dialog");
  const form = document.querySelector("#settings-form");
  const probabilityInput = document.querySelector("#probability");
  const durationInput = document.querySelector("#roll-duration");
  const keywordsInput = document.querySelector("#keywords");
  const settingsError = document.querySelector("#settings-error");
  const settingsButton = document.querySelector("#open-settings");
  const soundButton = document.querySelector("#sound-toggle");
  const themeToggle = document.querySelector("#theme-toggle");
  const themeOptions = Array.from(document.querySelectorAll("[data-theme-option]"));
  const themeMeta = document.querySelector("#theme-color-meta");
  const machine = document.querySelector("#slot-machine");
  const prizeCards = Array.from(document.querySelectorAll(".prize[data-prize-count]"));
  const soundStatus = document.querySelector("#sound-status");
  const celebration = document.querySelector("#celebration");
  const themeStorageKey = "ezhou-treasure-theme-v2";
  const masterGainValue = 0.9;
  const sfxGainValue = 0.34;
  const winGainValue = 0.86;
  let settings = { ...defaults, keywords: [...defaults.keywords] };
  let results = [];
  let spinning = false;
  let animationFrame;
  let soundTimer;
  let displayedResult;
  let soundEnabled = true;
  let soundFailed = false;
  let audioContext;
  let audioOutput;
  let sfxBus;
  let winBus;
  const noiseBuffers = {};
  const activeTones = new Set();
  const activeAudios = new Set();
  const activeTimers = new Set();

  function applyTheme(theme) {
    const nextTheme = theme === "light" ? "light" : "dark";
    const isLight = nextTheme === "light";
    document.documentElement.dataset.theme = nextTheme;
    if (themeMeta) themeMeta.setAttribute("content", isLight ? "#edf3fb" : "#040917");
    themeOptions.forEach(option => {
      option.setAttribute("aria-pressed", String(option.dataset.themeOption === nextTheme));
    });
    if (themeToggle) {
      themeToggle.setAttribute(
        "aria-label",
        isLight ? "当前为浅色界面，点击深色切换回深色" : "当前为深色界面，点击浅色切换为浅色"
      );
    }
  }

  applyTheme(document.documentElement.dataset.theme || "light");
  themeOptions.forEach(option => {
    option.addEventListener("click", () => {
      const nextTheme = option.dataset.themeOption === "light" ? "light" : "dark";
      applyTheme(nextTheme);
      try {
        localStorage.setItem(themeStorageKey, nextTheme);
      } catch (error) {
        console.warn("无法保存界面主题设置：", error);
      }
    });
  });

  function validSettings(value) {
    return value && typeof value.probability === "number" && Number.isFinite(value.probability)
      && value.probability >= 0 && value.probability <= 100
      && (value.symbolDuration === undefined || (
        Number.isInteger(value.symbolDuration) && value.symbolDuration >= 100
        && value.symbolDuration <= 2000 && value.symbolDuration % 50 === 0
      ))
      && Array.isArray(value.keywords) && value.keywords.length > 0
      && value.keywords.every(keyword => typeof keyword === "string" && keyword.trim().length > 0);
  }

  try {
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (!validSettings(parsed)) throw new Error("保存的设置格式无效");
      settings = {
        ...parsed,
        symbolDuration: parsed.symbolDuration ?? defaults.symbolDuration,
        keywords: [...new Set(parsed.keywords.map(keyword => keyword.trim()))]
      };
    }
  } catch (error) {
    console.error("无法读取游戏设置：", error);
    message.replaceChildren(makeText("strong", "设置读取失败"), makeText("span", "已使用默认设置，请检查浏览器存储。"));
  }

  function makeText(tag, text) {
    const element = document.createElement(tag);
    element.textContent = text;
    return element;
  }

  function setMessage(title, detail) {
    message.replaceChildren(makeText("strong", title), makeText("span", detail));
  }

  function setReelBadge(reel, text) {
    const badge = reel.querySelector(".reel-badge");
    if (badge) badge.textContent = text;
  }

  function showCelebration(prizeCount) {
    celebration.replaceChildren();
    const won = Boolean(prizeCount);
    const level = typeof prizeCount === "number" ? prizeCount : (won ? 1 : 0);
    const shapes = won
      ? ["coin", "ribbon", "🌸", "coin", "star", "ingot", "ribbon", "🌼", "coin", "flower", "ribbon", "🌟", "ingot", "star", "flower", "ribbon"]
      : ["✨", "🌟", "💫", "☁️", "😄", "✨", "⭐", "💭"];
    const ribbonColors = [
      ["#f472b6", "#fb7185"], ["#38bdf8", "#22d3ee"], ["#fbbf24", "#fb923c"],
      ["#a78bfa", "#818cf8"], ["#34d399", "#a3e635"], ["#fde047", "#f59e0b"]
    ];
    const pieceCount = won ? 124 + level * 22 : 48;

    for (let i = 0; i < pieceCount; i++) {
      const piece = document.createElement("span");
      const shape = shapes[i % shapes.length];
      if (shape === "coin") {
        piece.className = "coin";
        piece.textContent = "★";
      } else if (shape === "ingot") {
        piece.className = "ingot";
        const image = document.createElement("img");
        image.src = "gold-ingot.svg";
        image.alt = "";
        piece.appendChild(image);
      } else if (shape === "flower") {
        piece.className = "flower";
        const image = document.createElement("img");
        image.src = "flower.svg";
        image.alt = "";
        piece.appendChild(image);
      } else if (shape === "ribbon") {
        piece.className = "ribbon";
        const colors = ribbonColors[i % ribbonColors.length];
        piece.style.setProperty("--ribbon-a", colors[0]);
        piece.style.setProperty("--ribbon-b", colors[1]);
      } else if (shape === "star") {
        piece.className = "star";
        piece.textContent = "✦";
      } else {
        piece.textContent = shape;
      }
      const baseSize = shape === "ingot" ? 34 + (i % 3) * 7
        : shape === "coin" ? 22 + (i % 4) * 5
        : shape === "ribbon" ? 16 + (i % 4) * 4
        : shape === "star" ? 18 + (i % 3) * 6
        : 20 + (i % 4) * 5;
      piece.style.setProperty("--x", `${(i * 37 + 3) % 98}%`);
      piece.style.setProperty("--delay", `${(i % 16) * (won ? 85 : 130)}ms`);
      piece.style.setProperty("--duration", `${(won ? 2900 : 2500) + (i % 6) * 260}ms`);
      piece.style.setProperty("--size", `${baseSize}px`);
      piece.style.setProperty("--drift", `${((i * 23) % 140) - 70}px`);
      piece.style.setProperty(
        "--spin",
        `${(i % 2 ? -1 : 1) * (shape === "ingot" || shape === "star" ? 25 : shape === "ribbon" ? 520 + (i % 3) * 180 : 360 + (i % 3) * 120)}deg`
      );
      piece.style.setProperty("--depth-start", `${-180 + (i % 4) * 45}px`);
      piece.style.setProperty("--depth-end", `${-80 + (i % 5) * 55}px`);
      piece.style.setProperty("--tilt-x", `${shape === "coin" ? 180 : 35 + (i % 3) * 15}deg`);
      piece.style.setProperty("--tilt-y", `${shape === "coin" ? 540 : 45 + (i % 4) * 20}deg`);
      piece.style.setProperty("--flower-hue", `${((i % 4) - 1.5) * 18}deg`);
      piece.addEventListener("animationend", () => piece.remove(), { once: true });
      celebration.appendChild(piece);
    }

    if (won) {
      const sparkColors = ["#fbbf24", "#38bdf8", "#f472b6", "#34d399", "#fde047", "#fb923c", "#e879f9"];
      const burstCount = 3 + level * 2;
      for (let b = 0; b < burstCount; b++) {
        const cx = 12 + ((b * 29 + 11) % 76);
        const cy = 14 + ((b * 23 + 9) % 42);
        const color = sparkColors[b % sparkColors.length];
        const baseDelay = 140 + b * (level >= 3 ? 210 : 270);
        const flash = document.createElement("span");
        flash.className = "firework-flash";
        flash.style.setProperty("--x", `${cx}%`);
        flash.style.setProperty("--y", `${cy}%`);
        flash.style.setProperty("--delay", `${baseDelay}ms`);
        flash.style.setProperty("--spark-color", color);
        flash.addEventListener("animationend", () => flash.remove(), { once: true });
        celebration.appendChild(flash);
        const sparkCount = 16;
        for (let s = 0; s < sparkCount; s++) {
          const spark = document.createElement("span");
          const rad = (s / sparkCount) * Math.PI * 2 + b * 0.4;
          const dist = 64 + (s % 3) * 38;
          spark.className = "firework-spark";
          spark.style.setProperty("--x", `${cx}%`);
          spark.style.setProperty("--y", `${cy}%`);
          spark.style.setProperty("--delay", `${baseDelay + (s % 4) * 22}ms`);
          spark.style.setProperty("--spark-color", color);
          spark.style.setProperty("--burst-x", `${Math.round(Math.cos(rad) * dist)}px`);
          spark.style.setProperty("--burst-y", `${Math.round(Math.sin(rad) * dist)}px`);
          spark.addEventListener("animationend", () => spark.remove(), { once: true });
          celebration.appendChild(spark);
        }
      }
    }
  }

  function reportSoundError(error) {
    console.error("游戏音效播放失败：", error);
    soundFailed = true;
    soundStatus.textContent = "音效不可用，请检查浏览器和电脑音频设置。";
  }

  function prepareAudio() {
    if (!soundEnabled || soundFailed) return false;
    try {
      if (!audioContext) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) throw new Error("浏览器不支持 Web Audio");
        const context = new AudioContext();
        const master = context.createGain();
        master.gain.value = masterGainValue;
        let tail = master;
        if (typeof context.createDynamicsCompressor === "function") {
          const limiter = context.createDynamicsCompressor();
          limiter.threshold.setValueAtTime(-10, context.currentTime);
          limiter.knee.setValueAtTime(10, context.currentTime);
          limiter.ratio.setValueAtTime(5, context.currentTime);
          limiter.attack.setValueAtTime(0.003, context.currentTime);
          limiter.release.setValueAtTime(0.24, context.currentTime);
          master.connect(limiter);
          tail = limiter;
        }
        tail.connect(context.destination);
        const sfx = context.createGain();
        sfx.gain.value = sfxGainValue;
        sfx.connect(master);
        const win = context.createGain();
        win.gain.value = winGainValue;
        win.connect(master);
        audioContext = context;
        audioOutput = master;
        sfxBus = sfx;
        winBus = win;
      }
      if (audioContext.state === "suspended") {
        audioContext.resume().catch(reportSoundError);
      }
      soundStatus.textContent = "";
      return true;
    } catch (error) {
      reportSoundError(error);
      return false;
    }
  }

  function registerSource(source, nodes, start, stopAt, offset = 0) {
    source.addEventListener("ended", () => {
      activeTones.delete(source);
      nodes.forEach(node => {
        try {
          node.disconnect();
        } catch {}
      });
    }, { once: true });
    if (offset) source.start(start, offset);
    else source.start(start);
    source.stop(stopAt);
    activeTones.add(source);
  }

  function connectWithPan(node, target, pan) {
    if (pan && typeof audioContext.createStereoPanner === "function") {
      const panner = audioContext.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), audioContext.currentTime);
      node.connect(panner);
      panner.connect(target);
      return panner;
    }
    node.connect(target);
    return null;
  }

  function tone(frequency, start, duration, volume, type = "sine", target = sfxBus, pan = 0) {
    const oscillator = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    const nodes = [oscillator, envelope];
    const length = Math.max(duration, 0.04);
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(volume, 0.0003), start + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + length);
    oscillator.connect(envelope);
    const panner = connectWithPan(envelope, target, pan);
    if (panner) nodes.push(panner);
    registerSource(oscillator, nodes, start, start + length + 0.02);
  }

  function sweep(start, duration, fromFreq, toFreq, volume, type = "sine", target = winBus, pan = 0) {
    const oscillator = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    const nodes = [oscillator, envelope];
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(fromFreq, 24), start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(toFreq, 20), start + duration * 0.82);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(volume, 0.0003), start + 0.006);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope);
    const panner = connectWithPan(envelope, target, pan);
    if (panner) nodes.push(panner);
    registerSource(oscillator, nodes, start, start + duration + 0.02);
  }

  function getNoiseBuffer(kind) {
    if (noiseBuffers[kind]) return noiseBuffers[kind];
    const sampleRate = audioContext.sampleRate || 44100;
    if (kind === "crackle") {
      const length = Math.floor(sampleRate * 1.5);
      const buffer = audioContext.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      let cursor = 0;
      while (cursor < length) {
        cursor += Math.floor(sampleRate * (0.004 + Math.random() * 0.018));
        const popLength = Math.floor(sampleRate * (0.003 + Math.random() * 0.009));
        const amp = 0.35 + Math.random() * 0.65;
        for (let i = 0; i < popLength && cursor + i < length; i++) {
          data[cursor + i] += (Math.random() * 2 - 1) * amp * Math.exp(-i / (popLength * 0.34));
        }
        cursor += popLength;
      }
      noiseBuffers[kind] = buffer;
    } else {
      const length = Math.floor(sampleRate * 3);
      const buffer = audioContext.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      noiseBuffers[kind] = buffer;
    }
    return noiseBuffers[kind];
  }

  function noiseBurst(start, duration, volume, options = {}) {
    const {
      filterType = "bandpass", freq = 1200, freqEnd, q = 0.7,
      pan = 0, target = winBus, buffer = "white", attack = 0.006, offset = 0
    } = options;
    const source = audioContext.createBufferSource();
    const envelope = audioContext.createGain();
    const nodes = [source, envelope];
    source.buffer = getNoiseBuffer(buffer);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(volume, 0.0003), start + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    let last = source;
    if (typeof audioContext.createBiquadFilter === "function") {
      const filter = audioContext.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freq, start);
      if (freqEnd) filter.frequency.exponentialRampToValueAtTime(Math.max(freqEnd, 20), start + duration);
      filter.Q.setValueAtTime(q, start);
      last.connect(filter);
      last = filter;
      nodes.push(filter);
    }
    last.connect(envelope);
    const panner = connectWithPan(envelope, target, pan);
    if (panner) nodes.push(panner);
    registerSource(source, nodes, start, start + duration + 0.06, offset);
  }

  function launchWhistle(t, pan) {
    const oscillator = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    const nodes = [oscillator, envelope];
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(520, t);
    oscillator.frequency.exponentialRampToValueAtTime(2150, t + 0.3);
    envelope.gain.setValueAtTime(0.0001, t);
    envelope.gain.exponentialRampToValueAtTime(0.052, t + 0.22);
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    oscillator.connect(envelope);
    const panner = connectWithPan(envelope, winBus, pan * 0.6);
    if (panner) nodes.push(panner);
    registerSource(oscillator, nodes, t, t + 0.36);
  }

  function fireworkBurst(t, size, pan) {
    // 低音礼花弹：下潜的低频 + 空气冲击
    sweep(t, 0.62, 150, 42, 0.6 * size, "sine", winBus, pan * 0.3);
    sweep(t, 0.46, 240, 68, 0.18 * size, "triangle", winBus, pan * 0.3);
    noiseBurst(t, 0.52, 0.46 * size, { filterType: "lowpass", freq: 900, freqEnd: 150, q: 0.6, pan: pan * 0.3 });
    // 爆裂声与高频嘶鸣
    noiseBurst(t, 0.58, 0.34 * size, { filterType: "bandpass", freq: 1200, freqEnd: 420, q: 0.55, pan });
    noiseBurst(t + 0.01, 1.0, 0.18 * size, { filterType: "highpass", freq: 3000, freqEnd: 5400, q: 0.5, pan });
    // 噼里啪啦的尾音
    noiseBurst(t + 0.07, 1.15, 0.36 * size, {
      buffer: "crackle", filterType: "highpass", freq: 1500, q: 0.5, pan,
      attack: 0.03, offset: Math.random() * 0.3
    });
    // 四散的火星亮响
    const pings = 3 + Math.round(size * 3);
    for (let i = 0; i < pings; i++) {
      tone(
        2400 + Math.random() * 3200,
        t + 0.06 + Math.random() * 0.62,
        0.08 + Math.random() * 0.06,
        0.03 + Math.random() * 0.03,
        "sine", winBus, pan + (Math.random() - 0.5) * 0.5
      );
    }
  }

  function cymbalCrash(t, volume = 0.3) {
    noiseBurst(t, 1.5, volume, { filterType: "highpass", freq: 4800, freqEnd: 7200, q: 0.5, pan: 0.1, attack: 0.004 });
    noiseBurst(t, 1.1, volume * 0.6, { filterType: "bandpass", freq: 3600, q: 0.5, pan: -0.15, attack: 0.004 });
  }

  function drumHit(t, volume = 0.5) {
    sweep(t, 0.34, 128, 46, volume, "sine", winBus);
    noiseBurst(t, 0.16, volume * 0.42, { filterType: "lowpass", freq: 320, freqEnd: 120, q: 0.5 });
  }

  function playCrowdRoar(start, tier) {
    if (typeof audioContext.createBufferSource !== "function") return;
    const duration = 3.4 + tier * 0.55;
    const layers = [
      { filterType: "bandpass", freq: 850, q: 0.45, peak: 0.085 + tier * 0.02, lfoRate: 4.6 + tier * 0.4, pan: -0.25 },
      { filterType: "highpass", freq: 2600, q: 0.6, peak: 0.038 + tier * 0.012, lfoRate: 6.4 + tier * 0.5, pan: 0.3 }
    ];
    layers.forEach((layer, index) => {
      const source = audioContext.createBufferSource();
      source.buffer = getNoiseBuffer("white");
      source.loop = true;
      const filter = audioContext.createBiquadFilter();
      filter.type = layer.filterType;
      filter.frequency.setValueAtTime(layer.freq, start);
      filter.Q.setValueAtTime(layer.q, start);
      if (index === 0) {
        filter.frequency.linearRampToValueAtTime(layer.freq * 1.5, start + 0.8);
        filter.frequency.linearRampToValueAtTime(layer.freq * 1.1, start + duration);
      }
      const envelope = audioContext.createGain();
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.linearRampToValueAtTime(layer.peak, start + 0.55);
      envelope.gain.setValueAtTime(layer.peak, start + Math.max(duration - 1.3, 0.8));
      envelope.gain.linearRampToValueAtTime(0.0001, start + duration);
      const lfo = audioContext.createOscillator();
      lfo.frequency.setValueAtTime(layer.lfoRate, start);
      const lfoGain = audioContext.createGain();
      lfoGain.gain.setValueAtTime(layer.peak * 0.3, start);
      lfo.connect(lfoGain);
      lfoGain.connect(envelope.gain);
      source.connect(filter);
      filter.connect(envelope);
      const panner = connectWithPan(envelope, winBus, layer.pan);
      const nodes = [source, filter, envelope, lfo, lfoGain];
      if (panner) nodes.push(panner);
      lfo.start(start);
      lfo.stop(start + duration + 0.1);
      registerSource(source, nodes, start, start + duration + 0.1);
    });
  }

  function playCheerWhistles(start, tier) {
    const count = 1 + tier * 2;
    for (let i = 0; i < count; i++) {
      const t = start + 0.2 + i * (0.28 + Math.random() * 0.34) + Math.random() * 0.12;
      const base = 920 + Math.random() * 520;
      const peak = base * (1.75 + Math.random() * 0.45);
      const duration = 0.34 + Math.random() * 0.2;
      const pan = Math.random() * 1.6 - 0.8;
      const oscillator = audioContext.createOscillator();
      const envelope = audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(base, t);
      oscillator.frequency.exponentialRampToValueAtTime(peak, t + duration * 0.5);
      oscillator.frequency.exponentialRampToValueAtTime(peak * 0.84, t + duration);
      envelope.gain.setValueAtTime(0.0001, t);
      envelope.gain.exponentialRampToValueAtTime(0.08, t + 0.045);
      envelope.gain.setValueAtTime(0.08, t + duration * 0.55);
      envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      const lfo = audioContext.createOscillator();
      lfo.frequency.setValueAtTime(7.5, t);
      const lfoGain = audioContext.createGain();
      lfoGain.gain.setValueAtTime(24, t);
      lfo.connect(lfoGain);
      lfoGain.connect(oscillator.frequency);
      oscillator.connect(envelope);
      const panner = connectWithPan(envelope, winBus, pan);
      const nodes = [oscillator, envelope, lfo, lfoGain];
      if (panner) nodes.push(panner);
      lfo.start(t);
      lfo.stop(t + duration + 0.02);
      registerSource(oscillator, nodes, t, t + duration + 0.02);
    }
  }

  function playFireworkShow(start, tier, finaleTime) {
    const count = { 1: 4, 2: 6, 3: 9 }[tier] || 4;
    const pans = [-0.55, 0.5, -0.15, 0.3, -0.42, 0.6, 0, -0.28, 0.22];
    const spacing = tier === 3 ? 0.34 : 0.42;
    for (let i = 0; i < count; i++) {
      const t = start + 0.02 + i * spacing + (i > 0 ? Math.random() * 0.08 : 0);
      const pan = pans[i % pans.length];
      const size = i === 0 ? 1.15 : 0.72 + Math.random() * 0.34;
      if (i > 0) launchWhistle(t - 0.3, pan);
      fireworkBurst(t, size, pan);
    }
    // 终章齐鸣
    launchWhistle(Math.max(finaleTime - 0.3, start), 0);
    fireworkBurst(finaleTime, 1.3, 0);
    fireworkBurst(finaleTime + 0.13, 1.1, -0.48);
    fireworkBurst(finaleTime + 0.26, 1.05, 0.48);
  }

  function playFanfare(tier, start) {
    const melodies = [
      { notes: [440, 523.25, 659.25, 523.25, 587.33, 698.46, 659.25, 783.99, 698.46, 880], interval: 0.24, volume: 0.36, chord: [440, 523.25, 659.25, 880], sustain: 0.9 },
      { notes: [523.25, 659.25, 783.99, 880, 783.99, 987.77, 880, 1046.5, 987.77, 783.99, 987.77, 1174.66], interval: 0.205, volume: 0.42, chord: [523.25, 659.25, 783.99, 1046.5], sustain: 1.05 },
      { notes: [659.25, 830.61, 987.77, 1046.5, 987.77, 1174.66, 1046.5, 1318.51, 1174.66, 1396.91, 1318.51, 1174.66, 1396.91, 1567.98], interval: 0.18, volume: 0.48, chord: [659.25, 783.99, 1046.5, 1318.51], sustain: 1.35 }
    ];
    const melody = melodies[tier - 1];
    const bus = winBus;
    const lead = melody.volume;
    const chordTime = start + melody.notes.length * melody.interval;
    melody.notes.forEach((frequency, index) => {
      const t = start + index * melody.interval;
      const noteLength = Math.min(0.36, melody.interval * 1.55);
      tone(frequency, t, noteLength, lead, "triangle", bus, -0.1);
      tone(frequency, t, noteLength * 0.9, lead * 0.22, "sawtooth", bus, 0.12);
      if (index % 2 === 0) tone(frequency * 0.5, t, 0.3, lead * 0.4, "sine", bus);
      if (index % 2 === 1) tone(frequency * 0.75, t, 0.26, lead * 0.2, "triangle", bus, 0.08);
    });
    melody.chord.forEach((frequency, index) => {
      const t = chordTime + index * 0.035;
      tone(frequency, t, melody.sustain, lead * 0.5, "triangle", bus, (index - 1.5) * 0.24);
      tone(frequency * 0.5, t, melody.sustain, lead * 0.22, "sine", bus, (index - 1.5) * 0.12);
      tone(frequency, t, melody.sustain * 0.85, lead * 0.12, "sawtooth", bus, (1.5 - index) * 0.2);
    });
    cymbalCrash(start, 0.26);
    cymbalCrash(chordTime, 0.3);
    drumHit(start, 0.48);
    drumHit(start + melody.interval * 2, 0.3);
    drumHit(chordTime, 0.55);
    drumHit(chordTime + melody.interval * 2, 0.36);
    return chordTime;
  }

  function startCheerTrack(volume) {
    if (!soundEnabled) return;
    const track = new Audio("cheer.mp3?v=festive3");
    track.volume = Math.min(1, Math.max(0, volume));
    activeAudios.add(track);
    track.addEventListener("ended", () => activeAudios.delete(track), { once: true });
    track.play().catch(error => {
      activeAudios.delete(track);
      if (error.name !== "AbortError") reportSoundError(error);
    });
  }

  function launchCheerTrack(volume, delay = 0) {
    if (!soundEnabled) return;
    if (delay <= 0) {
      startCheerTrack(volume);
      return;
    }
    const timerId = setTimeout(() => {
      activeTimers.delete(timerId);
      startCheerTrack(volume);
    }, delay);
    activeTimers.add(timerId);
  }

  function playCelebration(prizeLevel, start) {
    const tier = Math.max(1, Math.min(3, prizeLevel || 1));
    const chordTime = playFanfare(tier, start);
    playFireworkShow(start, tier, chordTime);
    playCrowdRoar(start, tier);
    playCheerWhistles(start, tier);

    // 人群欢呼：主轨 + 错位叠加，营造更密集的现场感；高等级再叠一轮延续气氛
    const mainVolumes = [0.92, 0.98, 1];
    launchCheerTrack(mainVolumes[tier - 1]);
    launchCheerTrack(0.46 + tier * 0.04, 160);
    if (tier >= 2) launchCheerTrack(0.38, 330);
    if (tier === 3) {
      launchCheerTrack(0.36, 500);
      launchCheerTrack(0.42, 680);
    }
    if (tier >= 2) launchCheerTrack(tier === 3 ? 0.9 : 0.66, 3050);
    if (tier === 3) launchCheerTrack(0.55, 3380);
  }

  function stopSounds() {
    for (const timerId of activeTimers) clearTimeout(timerId);
    activeTimers.clear();
    if (audioContext) {
      for (const node of activeTones) {
        try {
          node.stop(audioContext.currentTime);
        } catch {}
      }
    }
    activeTones.clear();
    for (const audio of activeAudios) {
      audio.pause();
      audio.currentTime = 0;
    }
    activeAudios.clear();
  }

  function playSound(kind, prizeLevel = 0) {
    if (!prepareAudio()) return;
    try {
      const start = audioContext.currentTime + 0.02;
      if (kind === "spin") {
        tone(440, start, 0.06, 0.22, "triangle");
      } else if (kind === "win") {
        playCelebration(prizeLevel, start);
      } else if (kind === "no-prize") {
        [523.25, 466.16, 392, 329.63, 392, 440].forEach((frequency, index) => {
          tone(frequency, start + index * 0.26, 0.3, 0.32, "triangle", sfxBus, index % 2 ? 0.12 : -0.12);
        });
      } else if (kind === "keyword") {
        tone(659.25, start, 0.18, 0.36, "triangle");
        tone(987.77, start + 0.09, 0.26, 0.4, "triangle");
      } else {
        tone(293.66, start, 0.15, 0.28, "triangle");
      }
    } catch (error) {
      reportSoundError(error);
    }
  }

  function renderSymbol(display, result) {
    if (result && !result.keyword) {
      const logo = document.createElement("img");
      logo.className = "reel-logo";
      logo.src = "zeiss-logo.png";
      logo.alt = "蔡司 ZEISS 标识";
      display.replaceChildren(logo, makeText("small", "继续探索"));
      return;
    }
    const icon = document.createElement("div");
    icon.className = "reel-icon";
    icon.textContent = result ? "✦" : "✳";
    display.replaceChildren(
      icon,
      makeText("strong", result ? result.text : "?"),
      makeText("small", result ? "发现关键词" : "等待拍停")
    );
  }

  function renderReel(reel, result) {
    renderSymbol(reel.querySelector(".reel-display"), result);
    reel.classList.toggle("is-keyword", Boolean(result && result.keyword));
  }

  function resetGame() {
    stopSounds();
    results = [];
    celebration.replaceChildren();
    message.classList.remove("is-result", "is-win");
    playButton.classList.remove("is-stop");
    if (machine) machine.classList.remove("is-active", "is-jackpot");
    prizeCards.forEach(card => card.classList.remove("is-won"));
    reels.forEach((reel, index) => {
      reel.classList.remove("is-next", "is-spinning", "is-keyword");
      reel.classList.toggle("is-next", index === 0);
      setReelBadge(reel, index === 0 ? "当前待拍" : "待探索");
      renderReel(reel, null);
    });
    stepLabel.textContent = "第 01 / 03 次";
    buttonLabel.textContent = "拍一下，开始滚动";
    playButton.disabled = false;
    setMessage("准备好了吗？", "拍一下开始滚动，再拍一下停下");
  }

  function draw() {
    if (dialog.open || settings.keywords.length < 3) return;
    if (spinning) {
      stopReel();
      return;
    }
    if (results.length === 3) {
      resetGame();
      return;
    }

    const remainingKeywords = settings.keywords.filter(
      word => !results.some(result => result.keyword && result.text === word)
    );
    const reel = reels[results.length];
    const startedAt = performance.now();
    const logo = { keyword: false, text: "ZEISS" };
    const keywordResults = new Map();
    const keywordFraction = settings.probability / 100;
    const phaseOffset = Math.random();
    const display = reel.querySelector(".reel-display");
    const track = document.createElement("div");
    const symbols = Array.from({ length: 5 }, () => {
      const symbol = document.createElement("div");
      symbol.className = "reel-symbol";
      track.appendChild(symbol);
      return symbol;
    });
    const shownResults = Array(5).fill(null);
    track.className = "reel-track";
    display.replaceChildren(track);
    spinning = true;
    settingsButton.disabled = true;
    reel.style.setProperty("--reel-duration", `${settings.symbolDuration}ms`);
    reel.classList.add("is-spinning");
    setReelBadge(reel, "滚动中");
    playButton.classList.add("is-stop");
    if (machine) machine.classList.add("is-active");
    buttonLabel.textContent = "拍一下，停！";
    setMessage("看准时机！", "再拍一下，停在窗口中央的内容");

    function symbolFor(slot) {
      // Distribute keyword slots evenly while preserving the configured long-run ratio.
      const keyword = Math.floor((slot + 1) * keywordFraction + phaseOffset)
        > Math.floor(slot * keywordFraction + phaseOffset);
      if (!keyword) return logo;
      if (!keywordResults.has(slot)) {
        keywordResults.set(slot, {
          keyword: true,
          text: remainingKeywords[Math.floor(Math.random() * remainingKeywords.length)]
        });
      }
      return keywordResults.get(slot);
    }

    function showFrame(now) {
      const elapsed = Math.max(0, now - startedAt);
      const slot = Math.floor(elapsed / settings.symbolDuration);
      const progress = (elapsed % settings.symbolDuration) / settings.symbolDuration;
      const frameResults = Array.from({ length: 5 }, (_, index) => symbolFor(slot + index - 2));
      displayedResult = frameResults[2];
      reel.classList.toggle("is-keyword", displayedResult.keyword);
      const radius = symbols[0].offsetHeight / (2 * Math.tan(Math.PI / 8));
      symbols.forEach((symbol, index) => {
        if (shownResults[index] !== frameResults[index]) {
          renderSymbol(symbol, frameResults[index]);
          symbol.classList.toggle("is-keyword", frameResults[index].keyword);
          shownResults[index] = frameResults[index];
        }
        // Adjacent faces share a cylinder; the selected face changes at the centre line.
        const angle = -(index - 1.5 - progress) * 45;
        symbol.style.transform = `translateZ(${-radius}px) rotateX(${angle}deg) translateZ(${radius}px)`;
        symbol.style.setProperty("--face-shade", String(0.12 + 0.6 * (1 - Math.cos(angle * Math.PI / 180))));
      });
      for (const key of keywordResults.keys()) {
        if (key < slot - 2) keywordResults.delete(key);
      }
    }

    function animate(now) {
      showFrame(now);
      animationFrame = requestAnimationFrame(animate);
    }

    showFrame(startedAt);
    animationFrame = requestAnimationFrame(animate);
    playSound("spin");
    soundTimer = setInterval(() => playSound("spin"), settings.symbolDuration * 0.6);
  }

  function stopReel() {
    cancelAnimationFrame(animationFrame);
    clearInterval(soundTimer);
    const reel = reels[results.length];
    const result = displayedResult;
    reel.classList.remove("is-spinning", "is-next");
    setReelBadge(reel, result.keyword ? "✦ 命中" : "已揭晓");
    renderReel(reel, result);
    results.push(result);
    spinning = false;
    settingsButton.disabled = false;
    playButton.classList.remove("is-stop");
    if (machine) machine.classList.remove("is-active");
    const count = results.filter(item => item.keyword).length;
    playSound(results.length === 3 ? (count ? "win" : "no-prize") : result.keyword ? "keyword" : "stop", count);

    if (results.length < 3) {
      const nextReel = reels[results.length];
      nextReel.classList.add("is-next");
      setReelBadge(nextReel, "当前待拍");
      stepLabel.textContent = `第 0${results.length + 1} / 03 次`;
      setMessage(result.keyword ? "发现关键词！" : "继续探索！", `还剩 ${3 - results.length} 次机会，拍一下开始滚动`);
      buttonLabel.textContent = "拍一下，开始滚动";
    } else {
      const titles = ["😄 这次没中奖！", "🎉 恭喜获得三等奖！", "🎉 恭喜获得二等奖！", "🏆 恭喜获得一等奖！"];
      const details = [
        "关键词忙着躲猫猫，再来一局！",
        "1 个关键词入袋，手气热身成功！请联系现场工作人员兑奖",
        "2 个关键词到手，幸运值正在飙升！请联系现场工作人员兑奖",
        "3 个关键词全中，手速已经起飞！请联系现场工作人员兑奖"
      ];
      stepLabel.textContent = "探索完成";
      setMessage(titles[count], details[count]);
      message.classList.add("is-result");
      message.classList.toggle("is-win", count > 0);
      if (count > 0) {
        if (machine) machine.classList.add("is-jackpot");
        prizeCards.forEach(card => {
          card.classList.toggle("is-won", Number(card.dataset.prizeCount) === count);
        });
      }
      showCelebration(count);
      buttonLabel.textContent = "再玩一次";
    }
  }

  playButton.addEventListener("click", draw);
  soundButton.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    if (soundEnabled) soundFailed = false;
    soundButton.setAttribute("aria-pressed", String(soundEnabled));
    soundButton.setAttribute("aria-label", soundEnabled ? "音效已开启，点击静音" : "音效已关闭，点击开启");
    soundButton.querySelector("span").textContent = soundEnabled ? "音效开" : "音效关";
    if (!soundEnabled) {
      soundStatus.textContent = "";
      stopSounds();
    }
    if (audioOutput) {
      try {
        audioOutput.gain.setValueAtTime(soundEnabled ? masterGainValue : 0, audioContext.currentTime);
      } catch (error) {
        reportSoundError(error);
      }
    }
  });
  document.addEventListener("keydown", event => {
    if (event.code === "Space" && !event.repeat && !dialog.open
      && !["INPUT", "TEXTAREA", "BUTTON"].includes(document.activeElement.tagName)) {
      event.preventDefault();
      draw();
    }
  });

  settingsButton.addEventListener("click", () => {
    probabilityInput.value = String(settings.probability);
    durationInput.value = String(settings.symbolDuration);
    keywordsInput.value = settings.keywords.join("\n");
    settingsError.textContent = settings.keywords.length < 3 ? "请至少填写 3 个不同的关键词，才能开始游戏。" : "";
    dialog.showModal();
  });
  document.querySelector("#close-settings").addEventListener("click", () => dialog.close());
  document.querySelector("#restore-defaults").addEventListener("click", () => {
    probabilityInput.value = String(defaults.probability);
    durationInput.value = String(defaults.symbolDuration);
    keywordsInput.value = defaults.keywords.join("\n");
    settingsError.textContent = "";
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    const newSettings = {
      probability: Number(probabilityInput.value),
      symbolDuration: Number(durationInput.value),
      keywords: [...new Set(keywordsInput.value.split(/\r?\n/).map(keyword => keyword.trim()).filter(Boolean))]
    };
    if (!validSettings(newSettings)) {
      settingsError.textContent = "请填写有效的关键词占比、滚动速度和关键词。";
      return;
    }
    if (newSettings.keywords.length < 3) {
      settingsError.textContent = "请至少填写 3 个不同的关键词，才能保证同一局不重复。";
      return;
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(newSettings));
    } catch (error) {
      console.error("无法保存游戏设置：", error);
      settingsError.textContent = "保存失败，请检查浏览器是否允许本地存储。";
      return;
    }
    settings = newSettings;
    resetGame();
    dialog.close();
  });

  if (settings.keywords.length < 3) {
    playButton.disabled = true;
    setMessage("请先设置关键词", "至少需要 3 个不同的关键词，才能保证同一局不重复");
  }
})();
