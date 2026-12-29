// sonido.js — efectos de 8 bits generados con WebAudio (sin archivos de audio: todo es original).
// El audio solo arranca tras la primera pulsación del jugador (regla de los navegadores).
(function () {
  let ac = null;
  let silencio = localStorage.getItem("togosasy.silencio") === "1";

  function iniciar() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ac = new AC();
    }
    if (ac && ac.state === "suspended") ac.resume();
  }

  function tono(f1, f2, dur, tipo, vol, retardo) {
    if (!ac || silencio) return;
    const t0 = ac.currentTime + (retardo || 0);
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = tipo || "square";
    o.frequency.setValueAtTime(f1, t0);
    if (f2 && f2 !== f1) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    g.gain.setValueAtTime(vol || 0.08, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(ac.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  // ruido filtrado (trueno, ráfagas de viento)
  function ruido(dur, vol, f1, f2, retardo) {
    if (!ac || silencio) return;
    const n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const t0 = ac.currentTime + (retardo || 0);
    const s = ac.createBufferSource(); s.buffer = buf;
    const f = ac.createBiquadFilter(); f.type = "lowpass";
    f.frequency.setValueAtTime(f1, t0); f.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(ac.destination); s.start(t0);
  }

  // viento de fondo continuo: nivel 0..1 (0 = silencio). Se llama cada fotograma.
  let vNodo = null;
  function viento(nivel) {
    if (!ac) return;
    if (!vNodo) {
      if (nivel <= 0) return;
      const n = ac.sampleRate * 2, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const s = ac.createBufferSource(); s.buffer = buf; s.loop = true;
      const f = ac.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 400; f.Q.value = 0.6;
      const g = ac.createGain(); g.gain.value = 0;
      s.connect(f).connect(g).connect(ac.destination); s.start();
      vNodo = { g, f };
    }
    const objetivo = silencio ? 0 : Math.min(1, Math.max(0, nivel)) * 0.16;
    vNodo.g.gain.setTargetAtTime(objetivo, ac.currentTime, 0.25);
    vNodo.f.frequency.setTargetAtTime(300 + Math.max(0, nivel) * 700, ac.currentTime, 0.3);
  }

  const efectos = {
    cabezazo: () => { tono(180, 70, 0.14, "sawtooth", 0.1); },
    mordida: () => { tono(520, 300, 0.08, "square", 0.07); },
    impacto: () => { tono(140, 60, 0.12, "square", 0.1); },
    herido: () => { tono(330, 110, 0.25, "sawtooth", 0.1); },
    recoger: () => { tono(660, 990, 0.09, "square", 0.07); tono(990, 1320, 0.1, "square", 0.07, 0.09); },
    esconder: () => { tono(400, 220, 0.12, "triangle", 0.1); },
    comer: () => { tono(300, 500, 0.06, "square", 0.07); tono(300, 500, 0.06, "square", 0.07, 0.09); },
    roca: () => { tono(90, 60, 0.22, "triangle", 0.14); },
    palanca: () => { tono(200, 120, 0.08, "square", 0.09); tono(500, 800, 0.12, "square", 0.08, 0.1); },
    puerta: () => { tono(120, 240, 0.35, "sawtooth", 0.07); },
    cambiar: () => { tono(440, 660, 0.07, "triangle", 0.07); },
    romper: () => { tono(110, 40, 0.3, "sawtooth", 0.12); tono(80, 40, 0.3, "square", 0.08, 0.05); },
    ian: () => { tono(110, 55, 0.6, "sawtooth", 0.1); tono(82, 41, 0.7, "square", 0.07, 0.1); },
    aviso: () => { tono(700, 700, 0.1, "square", 0.05); },
    victoria: () => { [523, 659, 784, 1047].forEach((f, i) => tono(f, f, 0.18, "square", 0.08, i * 0.14)); },
    muerte: () => { [330, 262, 196, 147].forEach((f, i) => tono(f, f * 0.9, 0.22, "triangle", 0.1, i * 0.18)); },
    dialogo: () => { tono(520, 520, 0.03, "square", 0.04); },
    caida: () => { tono(620, 70, 0.9, "sawtooth", 0.09); ruido(0.5, 0.06, 2500, 300, 0.1); },
    trueno: () => { ruido(1.6, 0.32, 1000, 50); tono(60, 32, 1.0, "sawtooth", 0.08); },
    rafaga: () => { ruido(0.45, 0.07, 3200, 500); },
    cuenta: () => { tono(440, 440, 0.12, "square", 0.07); },
    ya: () => { tono(880, 880, 0.4, "square", 0.08); tono(1320, 1320, 0.3, "square", 0.05, 0.05); },
    canasta: () => { tono(110, 96, 0.7, "sawtooth", 0.05); ruido(0.6, 0.05, 2200, 400); },
  };

  window.SONIDO = {
    iniciar, viento,
    sfx(n) { if (efectos[n]) efectos[n](); },
    alternar() { silencio = !silencio; localStorage.setItem("togosasy.silencio", silencio ? "1" : "0"); return silencio; },
    get silencio() { return silencio; },
  };
})();
