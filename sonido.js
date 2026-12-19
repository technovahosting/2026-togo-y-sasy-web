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
  };

  window.SONIDO = {
    iniciar,
    sfx(n) { if (efectos[n]) efectos[n](); },
    alternar() { silencio = !silencio; localStorage.setItem("togosasy.silencio", silencio ? "1" : "0"); return silencio; },
    get silencio() { return silencio; },
  };
})();
