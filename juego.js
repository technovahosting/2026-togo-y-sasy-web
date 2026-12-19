// Togo y Sasy — versión 1 (Mundo 1: Bosque de las Moras).
// Juego de acción y rol 2D visto desde arriba. Sin librerías: HTML5 canvas + JavaScript.
// Arte y sonido originales (assets/sprites y sonido.js).
(function () {
  "use strict";

  const TS = 16, VW = 320, VH = 180;
  const TEST = location.search.includes("test");
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  canvas.width = VW; canvas.height = VH;
  ctx.imageSmoothingEnabled = false;

  // ------------------------------------------------------------------ utilidades
  let semilla = 12345;
  function rnd() { // mulberry32: aleatorio repetible (las pruebas automáticas lo necesitan)
    semilla |= 0; semilla = (semilla + 0x6D2B79F5) | 0;
    let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const celda = (tx, ty) => ({ x: (tx + 0.5) * TS, y: (ty + 0.5) * TS });

  // ------------------------------------------------------------------ imágenes
  const NOMBRES = ["togo_abajo", "togo_arriba", "togo_lado", "sasy_abajo", "sasy_arriba", "sasy_lado", "togo_roca", "ian",
    "hueso", "monticulo", "palanca_off", "palanca_on", "placa_off", "placa_on", "puerta", "valla", "hueco", "roca_rompible",
    "corazon", "corazon_vacio", "corazon_oro", "limo", "tile_pasto", "tile_agua", "tile_camino", "tile_arbol"];
  const IMG = {};
  function cargar() {
    return Promise.all(NOMBRES.map(n => new Promise((ok, mal) => {
      const im = new Image();
      im.onload = () => { IMG[n] = im; ok(); };
      im.onerror = () => mal(new Error("No se pudo cargar " + n));
      im.src = (window.RUTA_ASSETS || "assets/sprites/") + n + ".png";
    })));
  }

  // ------------------------------------------------------------------ mapa del Mundo 1
  const MW = 56, MH = 34;
  const mapa = [];
  function construirMapa() {
    mapa.length = 0;
    for (let y = 0; y < MH; y++) mapa.push(Array(MW).fill("T"));          // todo bosque...
    const rect = (x1, y1, x2, y2, c) => { for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) mapa[y][x] = c; };
    rect(3, 20, 18, 30, ".");        // A: prado de inicio
    rect(19, 24, 26, 26, ",");       // camino A -> B (con rocas en la entrada)
    rect(27, 12, 39, 28, ".");       // B: claro de la valla
    rect(41, 12, 52, 28, ".");       // C: orilla este
    rect(46, 10, 48, 11, ".");       // pasillo a la arena
    rect(41, 3, 52, 9, ".");         // D: arena de Ian
    rect(27, 20, 39, 20, ","); rect(41, 20, 52, 20, ","); rect(4, 26, 18, 26, ",");
    rect(40, 12, 40, 28, "F");       // la valla que separa B de C
    rect(40, 14, 40, 15, "D");       // la puerta (se abre con la placa o la palanca)
    rect(32, 23, 37, 27, "F"); rect(33, 24, 36, 26, "."); mapa[25][32] = "G";   // corral secreto: solo pasa Sasy
    rect(19, 24, 19, 26, "R");       // rocas que Togo rompe con el cabezazo
    mapa[14][37] = "P";              // placa de peso
    rect(11, 25, 12, 26, "w"); rect(29, 17, 30, 18, "w"); rect(44, 23, 46, 24, "w");   // charcos
    for (const [x, y] of [[8, 23], [16, 21], [14, 29], [30, 26], [36, 18], [42, 16], [51, 26], [47, 19], [43, 5], [51, 8]]) mapa[y][x] = "T";
  }
  const PLACA = { x: 37, y: 14 };
  const solido = (tx, ty, quien) => {
    if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return true;
    const c = mapa[ty][tx];
    if (c === "T" || c === "w" || c === "F" || c === "R") return true;
    if (c === "G") return quien !== "sasy";
    if (c === "D") return !G.puertaAbierta;
    return false;
  };
  function choca(x, y, hw, hh, quien) {
    const x1 = Math.floor((x - hw) / TS), x2 = Math.floor((x + hw - 0.01) / TS);
    const y1 = Math.floor((y - hh) / TS), y2 = Math.floor((y + hh - 0.01) / TS);
    for (let ty = y1; ty <= y2; ty++) for (let tx = x1; tx <= x2; tx++) if (solido(tx, ty, quien)) return true;
    return false;
  }
  // mueve por ejes; devuelve si pudo avanzar en x e y
  function mover(e, dx, dy, quien, hw = 5, hh = 3) {
    let ox = false, oy = false;
    if (dx && !choca(e.x + dx, e.y, hw, hh, quien)) { e.x += dx; ox = true; }
    if (dy && !choca(e.x, e.y + dy, hw, hh, quien)) { e.y += dy; oy = true; }
    return { ox, oy };
  }

  // ------------------------------------------------------------------ estado
  const CHECK_INICIO = celda(5, 25), CHECK_LADO = celda(44, 14), CHECK_ARENA = celda(47, 11);
  let G;
  function nuevoPerro(nombre, p) {
    return { nombre, x: p.x, y: p.y, facing: { x: 1, y: 0 }, kx: 0, ky: 0, kt: 0, dash: 0, dashDir: { x: 1, y: 0 },
      mordida: 0, cd: 0, roca: false, moviendo: false, hit: new Set(), olfateando: 0 };
  }
  function nuevoJuego() {
    construirMapa(); semilla = 12345;
    const limosPos = [[12, 23], [15, 28], [30, 20], [34, 16], [37, 21], [44, 20], [49, 25], [50, 15]];
    const huesosPos = [[6, 22], [14, 22], [10, 28], [16, 26], [29, 26], [38, 22], [30, 14], [44, 26], [50, 16], [43, 14]];
    G = {
      estado: "titulo", t: 0, tiempo: 0, pausa: false,
      corazones: 5, maxCorazones: 5, energia: 100, huesos: 0, inv: 0, shake: 0,
      activo: "togo", puertaAbierta: false, palanca: false, placa: false, vistaPlaca: false,
      perros: { togo: nuevoPerro("togo", { x: CHECK_INICIO.x, y: CHECK_INICIO.y }), sasy: nuevoPerro("sasy", { x: CHECK_INICIO.x - 14, y: CHECK_INICIO.y + 4 }) },
      historial: [],
      limos: limosPos.map(([x, y], i) => ({ ...celda(x, y), hp: 3, inv: 0, kx: 0, ky: 0, kt: 0, t: rnd() * 2, dir: { x: 0, y: 0 }, id: i })),
      items: [
        ...huesosPos.map(([x, y]) => ({ ...celda(x, y), tipo: "hueso", secreto: false, hecho: false })),
        { ...celda(34, 25), tipo: "hueso", secreto: true, hecho: false }, { ...celda(35, 25), tipo: "hueso", secreto: true, hecho: false },
        { ...celda(36, 24), tipo: "corazon_oro", secreto: true, hecho: false },
      ],
      stashes: [], particulas: [], textos: [], dialogo: null, olfato: false,
      ian: { x: 46.5 * TS, y: 5.5 * TS, hp: 8, max: 8, estado: "oculto", t: 0, dir: { x: 0, y: 1 }, vul: false, inv: 0, fase2: false, visto: false },
      portal: null,
      palancaPos: celda(47, 14),
      checkpoint: { ...CHECK_INICIO }, cam: { x: 0, y: 0 }, dichos: {},
      stats: { robadas: 0, escondidos: 0, limos: 0, muertes: 0 },
      cola: [],
    };
    G.cam.x = clamp(G.perros.togo.x - VW / 2, 0, MW * TS - VW);
    G.cam.y = clamp(G.perros.togo.y - VH / 2, 0, MH * TS - VH);
  }

  // ------------------------------------------------------------------ entrada
  const abajo = new Set(), pulsada = new Set();
  const TECLAS_BLOQ = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"];
  window.addEventListener("keydown", e => {
    if (TECLAS_BLOQ.includes(e.code)) e.preventDefault();
    SONIDO.iniciar();
    if (!e.repeat) pulsada.add(e.code);
    abajo.add(e.code);
  });
  window.addEventListener("keyup", e => abajo.delete(e.code));
  window.addEventListener("blur", () => abajo.clear());
  const mantiene = (...cs) => cs.some(c => abajo.has(c));
  const pres = (...cs) => cs.some(c => pulsada.has(c));
  // pantalla táctil
  document.querySelectorAll("#tactil button").forEach(b => {
    const k = b.dataset.k;
    const dn = e => { e.preventDefault(); SONIDO.iniciar(); abajo.add(k); pulsada.add(k); };
    const up = e => { e.preventDefault(); abajo.delete(k); };
    b.addEventListener("pointerdown", dn); b.addEventListener("pointerup", up);
    b.addEventListener("pointercancel", up); b.addEventListener("pointerleave", up);
  });
  canvas.addEventListener("pointerdown", () => { SONIDO.iniciar(); pulsada.add("Enter"); });

  // ------------------------------------------------------------------ efectos auxiliares
  function toast(texto, x, y, color) { G.textos.push({ texto, x, y, t: 1.3, color: color || "#fff" }); }
  function chispas(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.283, v = 20 + rnd() * 50;
      G.particulas.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 15, t: 0.35 + rnd() * 0.3, c: color });
    }
  }
  function decir(lineas, alTerminar) { G.dialogo = { lineas, i: 0, cn: 0, fin: alTerminar || null }; }
  const una = (clave, f) => { if (!G.dichos[clave]) { G.dichos[clave] = true; f(); } };

  // ------------------------------------------------------------------ jugadores
  const lider = () => G.perros[G.activo];
  const otro = () => G.perros[G.activo === "togo" ? "sasy" : "togo"];
  function ponerCheckpoint(p) {
    G.checkpoint = { x: p.x, y: p.y };
  }
  function herirPerro(p, n, fuente) {
    if (p.roca) { SONIDO.sfx("impacto"); chispas(p.x, p.y - 6, "#b7b3cc", 6); return false; }
    if (G.inv > 0) return false;
    G.corazones -= n; G.inv = 1.0; G.shake = 0.18;
    SONIDO.sfx("herido"); chispas(p.x, p.y - 6, "#ff7b82", 8);
    const d = Math.max(1, dist(p, fuente));
    p.kx = (p.x - fuente.x) / d * 110; p.ky = (p.y - fuente.y) / d * 110; p.kt = 0.14;
    if (G.corazones <= 0) { G.corazones = 0; G.estado = "muerte"; G.stats.muertes++; SONIDO.sfx("muerte"); }
    return true;
  }
  function comerStash(s, quien) {
    G.stashes.splice(G.stashes.indexOf(s), 1);
    if (quien === "sasy") {
      G.huesos++; SONIDO.sfx("recoger"); toast("+1 hueso", s.x, s.y - 14, "#ffe9a8");
    } else {
      G.stats.robadas++; SONIDO.sfx("comer");
      G.corazones = Math.min(G.maxCorazones, G.corazones + 1); G.energia = Math.min(100, G.energia + 30);
      toast("¡Togo se la comió!", s.x, s.y - 16, "#ffd36b");
      G.cola.push({ t: 0.7, f: () => toast("¡Esa era mía!", G.perros.sasy.x, G.perros.sasy.y - 22, "#ff9ec5") });
      una("robo", () => decir([{ q: "Sasy", t: "¡Togo! ¡Era mi provisión secreta!" }, { q: "Togo", t: "Lo siento. Mi nariz siempre las encuentra." }]));
    }
  }
  function atacar(p) {
    if (p.cd > 0 || p.roca || p.dash > 0 || p.mordida > 0) return;
    p.hit = new Set();
    if (p.nombre === "togo") { p.dash = 0.2; p.dashDir = { ...p.facing }; p.cd = 0.6; SONIDO.sfx("cabezazo"); }
    else { p.mordida = 0.14; p.cd = 0.32; SONIDO.sfx("mordida"); }
  }
  function rectAtaque(p) {
    const f = p.nombre === "togo" ? p.dashDir : p.facing;
    return { x: p.x + f.x * 10, y: p.y + f.y * 10 - 2, hw: p.nombre === "togo" ? 9 : 8, hh: p.nombre === "togo" ? 9 : 8 };
  }
  const solapa = (r, e, rad) => Math.abs(e.x - r.x) < r.hw + rad && Math.abs(e.y - r.y) < r.hh + rad;
  function golpeaAtaque(p) {
    const dmg = p.nombre === "togo" ? 2 : 1, r = rectAtaque(p);
    for (const l of G.limos) {
      if (l.hp <= 0 || p.hit.has(l)) continue;
      if (solapa(r, l, 5)) {
        p.hit.add(l); l.hp -= dmg; l.inv = 0.2;
        const d = Math.max(1, dist(l, p)); l.kx = (l.x - p.x) / d * 120; l.ky = (l.y - p.y) / d * 120; l.kt = 0.2;
        SONIDO.sfx("impacto"); chispas(l.x, l.y - 6, "#e9d8ff", 6);
        if (l.hp <= 0) { G.stats.limos++; chispas(l.x, l.y - 6, "#8e5bd6", 12); if (l.id % 2 === 0) G.items.push({ x: l.x, y: l.y, tipo: "hueso", secreto: false, hecho: false }); }
      }
    }
    const ian = G.ian;
    if (ian.estado !== "oculto" && ian.estado !== "derrotado" && !p.hit.has(ian) && solapa(r, ian, 8)) {
      p.hit.add(ian);
      if (ian.vul) { dañarIan(dmg); } else { SONIDO.sfx("impacto"); toast("¡Ian esquiva!", ian.x, ian.y - 26, "#bbb"); }
    }
  }
  function dañarIan(n) {
    const ian = G.ian;
    ian.hp -= n; ian.inv = 0.3; SONIDO.sfx("impacto"); chispas(ian.x, ian.y - 10, "#ffe14d", 10); toast("-" + n, ian.x, ian.y - 28, "#ffe14d");
    if (ian.hp <= 0) {
      ian.estado = "derrotado"; ian.vul = false; SONIDO.sfx("ian");
      G.portal = { x: 46.5 * TS, y: 6 * TS };
      for (const l of G.limos) l.hp = Math.min(l.hp, 0);
      decir([{ q: "Ian", t: "Esto no ha terminado... hay más mundos que cruzar." }, { q: "Sasy", t: "¡Un portal! Ale tiene que estar al otro lado." }, { q: "Togo", t: "¡Vamos!" }]);
    }
  }

  // ------------------------------------------------------------------ actualización
  function controlar(p, dt) {
    if (p.kt > 0) { p.kt -= dt; mover(p, p.kx * dt, p.ky * dt, p.nombre); }
    let mx = (mantiene("ArrowRight", "KeyD") ? 1 : 0) - (mantiene("ArrowLeft", "KeyA") ? 1 : 0);
    let my = (mantiene("ArrowDown", "KeyS") ? 1 : 0) - (mantiene("ArrowUp", "KeyW") ? 1 : 0);
    p.moviendo = false;
    if (p.roca) {
      if (pres("KeyK")) quitarRoca(p);
      return;
    }
    if (p.dash > 0) {
      p.dash -= dt;
      const paso = 230 * dt, d = p.dashDir;
      const r = mover(p, d.x * paso, d.y * paso, "togo");
      const frente = { x: p.x + d.x * 9, y: p.y + d.y * 9 };
      const tx = Math.floor(frente.x / TS), ty = Math.floor(frente.y / TS);
      if (mapa[ty] && mapa[ty][tx] === "R") { romperRoca(tx, ty); p.dash = 0; }
      else if (!r.ox && !r.oy) p.dash = 0;
      golpeaAtaque(p);
      return;
    }
    if (p.mordida > 0) { p.mordida -= dt; golpeaAtaque(p); }
    if (mx || my) {
      const n = Math.hypot(mx, my), v = (p.nombre === "togo" ? 62 : 72) * dt;
      mover(p, mx / n * v, my / n * v, p.nombre);
      p.moviendo = true;
      if (Math.abs(mx) >= Math.abs(my) && mx) p.facing = { x: Math.sign(mx), y: 0 }; else if (my) p.facing = { x: 0, y: Math.sign(my) };
    }
    if (pres("KeyJ", "Space")) atacar(p);
    if (pres("KeyK")) especial(p);
    G.olfato = p.nombre === "togo" && mantiene("KeyF");
  }
  function especial(p) {
    if (p.nombre === "togo") {
      if (G.energia < 20) { toast("Poca energía", p.x, p.y - 20, "#ff9"); return; }
      p.roca = true; SONIDO.sfx("roca"); chispas(p.x, p.y - 6, "#8f8aa8", 10);
    } else {
      if (G.huesos <= 0) { toast("No tienes huesos", p.x, p.y - 20, "#ff9"); return; }
      if (G.stashes.some(s => dist(s, p) < 14)) return;
      G.huesos--; G.stats.escondidos++; G.stashes.push({ x: p.x, y: p.y, t: 0 });
      SONIDO.sfx("esconder"); toast("Escondido", p.x, p.y - 20, "#ffe9a8");
    }
  }
  function quitarRoca(p) { p.roca = false; SONIDO.sfx("cambiar"); chispas(p.x, p.y - 6, "#8f8aa8", 6); }
  function romperRoca(tx, ty) {
    mapa[ty][tx] = "."; SONIDO.sfx("romper"); G.shake = 0.2;
    chispas((tx + 0.5) * TS, (ty + 0.5) * TS, "#b7b3cc", 14);
    toast("¡Crac!", (tx + 0.5) * TS, ty * TS - 4, "#fff");
  }
  function seguir(p, dt) {
    p.moviendo = false;
    if (p.kt > 0) { p.kt -= dt; mover(p, p.kx * dt, p.ky * dt, p.nombre); }
    if (p.roca) return;
    const l = lider(), d = dist(p, l);
    if (d > 160) { p.x = l.x - 8; p.y = l.y + 2; return; }
    if (d > 26) {
      const v = (p.nombre === "togo" ? 62 : 72) * dt * 1.05, dx = (l.x - p.x) / d, dy = (l.y - p.y) / d;
      const r = mover(p, dx * v, dy * v, p.nombre);
      if (!r.ox && !r.oy) { mover(p, Math.sign(dx) * v, 0, p.nombre); mover(p, 0, Math.sign(dy) * v, p.nombre); }
      p.moviendo = true;
      if (Math.abs(dx) > Math.abs(dy)) p.facing = { x: Math.sign(dx), y: 0 }; else p.facing = { x: 0, y: Math.sign(dy) };
    }
  }
  function masCercano(e) {
    const a = G.perros.togo, b = G.perros.sasy;
    return dist(e, a) <= dist(e, b) ? a : b;
  }
  function actualizarLimos(dt) {
    for (const l of G.limos) {
      if (l.hp <= 0) continue;
      l.inv = Math.max(0, l.inv - dt);
      if (l.kt > 0) { l.kt -= dt; mover(l, l.kx * dt, l.ky * dt, "limo"); continue; }
      const o = masCercano(l), d = dist(l, o);
      let vx, vy, v;
      if (d < 70) { vx = (o.x - l.x) / d; vy = (o.y - l.y) / d; v = 30; }
      else {
        l.t -= dt;
        if (l.t <= 0) { l.t = 1 + rnd() * 1.5; const a = rnd() * 6.283, quieto = rnd() < 0.4; l.dir = { x: quieto ? 0 : Math.cos(a), y: quieto ? 0 : Math.sin(a) }; }
        vx = l.dir.x; vy = l.dir.y; v = 12;
      }
      const r = mover(l, vx * v * dt, vy * v * dt, "limo");
      if (!r.ox && !r.oy && d >= 70) l.t = 0;
      for (const p of [G.perros.togo, G.perros.sasy]) {
        const dd = dist(l, p);
        if (dd < 9) {
          if (p.roca) { l.kx = (l.x - p.x) / Math.max(1, dd) * 90; l.ky = (l.y - p.y) / Math.max(1, dd) * 90; l.kt = 0.25; SONIDO.sfx("impacto"); }
          else herirPerro(p, 1, l);
        }
      }
    }
  }
  function actualizarIan(dt) {
    const ian = G.ian;
    if (ian.estado === "oculto") {
      const l = lider();
      if (l.y < 10 * TS && l.x > 41 * TS) {
        ponerCheckpoint(CHECK_ARENA);
        ian.estado = "entrada";
        const sigue = () => { ian.estado = "acecha"; ian.t = 0; SONIDO.sfx("ian"); };
        if (ian.visto) sigue();
        else {
          ian.visto = true;
          decir([{ q: "Ian", t: "Por fin los encuentro, pequeños kanichi." }, { q: "Togo", t: "¿Dónde está Ale?" },
            { q: "Ian", t: "A salvo... para lo que necesito. Entréguenme el poder de la roca." },
            { q: "Sasy", t: "¡Ni lo sueñes! Togo, ¡cabezazo cuando se canse! Y si embiste, ¡conviértete en roca!" }], sigue);
        }
      }
      return;
    }
    if (ian.estado === "entrada" || ian.estado === "derrotado") return;
    ian.inv = Math.max(0, ian.inv - dt); ian.t += dt;
    if (!ian.fase2 && ian.hp <= 4) {
      ian.fase2 = true;
      for (const [tx, ty] of [[42, 4], [51, 4]]) G.limos.push({ ...celda(tx, ty), hp: 3, inv: 0, kx: 0, ky: 0, kt: 0, t: 0, dir: { x: 0, y: 0 }, id: 100 + tx });
      toast("¡Ian invoca ayudantes!", ian.x, ian.y - 30, "#c9a6ff"); SONIDO.sfx("ian");
    }
    const objetivo = masCercano(ian);
    if (ian.estado === "acecha") {
      ian.vul = false;
      const d = Math.max(1, dist(ian, objetivo));
      mover(ian, (objetivo.x - ian.x) / d * 36 * dt, (objetivo.y - ian.y) / d * 36 * dt, "ian", 8, 4);
      if (d < 70 || ian.t > 2.4) {
        ian.estado = "aviso"; ian.t = 0; SONIDO.sfx("aviso");
        ian.dir = { x: (objetivo.x - ian.x) / d, y: (objetivo.y - ian.y) / d };
      }
    } else if (ian.estado === "aviso") {
      if (Math.floor(ian.t * 20) % 2 === 0 && ian.t < 0.1) SONIDO.sfx("aviso");
      if (ian.t >= (ian.fase2 ? 0.5 : 0.75)) { ian.estado = "embiste"; ian.t = 0; }
    } else if (ian.estado === "embiste") {
      const r = mover(ian, ian.dir.x * 250 * dt, ian.dir.y * 250 * dt, "ian", 8, 4);
      for (const p of [G.perros.togo, G.perros.sasy]) {
        if (dist(ian, p) < 14 && ian.estado === "embiste") {
          if (p.roca) {
            ian.estado = "aturdido"; ian.t = 0; ian.vul = true; G.shake = 0.25;
            toast("¡Ian chocó con la roca!", ian.x, ian.y - 30, "#ffe14d"); dañarIan(1);
          } else if (herirPerro(p, 2, ian)) { ian.estado = "cansado"; ian.t = 0; ian.vul = true; }
        }
      }
      if (ian.estado === "embiste" && (ian.t > 0.55 || (!r.ox && !r.oy))) { ian.estado = "cansado"; ian.t = 0; ian.vul = true; }
    } else if (ian.estado === "cansado") {
      ian.vul = true; if (ian.t > 1.3) { ian.estado = "acecha"; ian.t = 0; ian.vul = false; }
    } else if (ian.estado === "aturdido") {
      ian.vul = true; if (ian.t > 2.4) { ian.estado = "acecha"; ian.t = 0; ian.vul = false; }
    }
  }

  function actualizarMundo(dt) {
    // placa de peso: solo la aprieta Togo convertido en roca
    const togo = G.perros.togo;
    G.placa = togo.roca && Math.floor(togo.x / TS) === PLACA.x && Math.floor(togo.y / TS) === PLACA.y;
    const abierta = G.placa || G.palanca;
    if (abierta !== G.puertaAbierta) {
      G.puertaAbierta = abierta; SONIDO.sfx("puerta");
      toast(abierta ? "¡La puerta se abre!" : "La puerta se cierra", 40 * TS, 13 * TS, "#fff");
    }
    // provisiones escondidas: Togo las encuentra siempre
    for (const s of [...G.stashes]) {
      const cerca = dist(s, togo) < 26;
      s.t = cerca ? s.t + dt : Math.max(0, s.t - dt);
      if (s.t > 1.4) comerStash(s, "togo");
    }
    // objetos del suelo
    const l = lider();
    for (const it of G.items) {
      if (it.hecho) continue;
      for (const p of [l, otro()]) {
        if (dist(it, p) < 10) {
          it.hecho = true;
          if (it.tipo === "hueso") { G.huesos++; SONIDO.sfx("recoger"); toast("+1 hueso", it.x, it.y - 14, "#ffe9a8"); }
          else { G.maxCorazones++; G.corazones = G.maxCorazones; SONIDO.sfx("victoria"); toast("¡Corazón extra!", it.x, it.y - 14, "#ffd36b"); }
          break;
        }
      }
    }
    // portal final
    if (G.portal && dist(l, G.portal) < 12 && !G.dialogo) { G.estado = "fin"; SONIDO.sfx("victoria"); }
    // charla al llegar a la placa
    if (!G.dialogo && Math.abs(l.x / TS - PLACA.x) < 5 && Math.abs(l.y / TS - PLACA.y) < 4 && !G.palanca) {
      una("placa", () => decir([{ q: "Sasy", t: "¡Una placa con una huella! Pesa mucho para mí..." }, { q: "Togo", t: "Yo me convierto en roca con K y nadie me mueve." }, { q: "Sasy", t: "¡Perfecto! Tú aguantas la placa y yo paso la puerta. Cambia de cachorro con C." }]));
    }
    // efectos
    G.inv = Math.max(0, G.inv - dt); G.shake = Math.max(0, G.shake - dt);
    for (const p of G.particulas) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 90 * dt; }
    G.particulas = G.particulas.filter(p => p.t > 0);
    for (const t of G.textos) { t.t -= dt; t.y -= 10 * dt; }
    G.textos = G.textos.filter(t => t.t > 0);
    for (const c of G.cola) c.t -= dt;
    for (const c of G.cola.filter(c => c.t <= 0)) c.f();
    G.cola = G.cola.filter(c => c.t > 0);
  }

  function interactuar() {
    const p = lider();
    // palanca
    if (!G.palanca && dist(p, G.palancaPos) < 20) {
      G.palanca = true; SONIDO.sfx("palanca"); ponerCheckpoint(CHECK_LADO);
      decir([{ q: "Sasy", t: "¡Palanca! La puerta queda abierta para siempre. ¡Togo, ya puedes dejar de ser roca!" }]);
      return;
    }
    // escondites
    const s = G.stashes.find(s => dist(s, p) < 16);
    if (s) comerStash(s, p.nombre);
  }
  function comer() {
    if (G.huesos <= 0 || G.corazones >= G.maxCorazones) return;
    G.huesos--; G.corazones++; G.energia = Math.min(100, G.energia + 30); SONIDO.sfx("comer");
    toast("¡Ñam!", lider().x, lider().y - 20, "#ffe9a8");
  }
  function respawn() {
    const c = G.checkpoint;
    G.corazones = G.maxCorazones; G.inv = 1.5; G.energia = 100;
    G.perros.togo.x = c.x; G.perros.togo.y = c.y; G.perros.sasy.x = c.x - 14; G.perros.sasy.y = c.y + 4;
    for (const p of [G.perros.togo, G.perros.sasy]) { p.roca = false; p.dash = 0; p.mordida = 0; p.kt = 0; }
    if (G.ian.estado !== "oculto" && G.ian.estado !== "derrotado") { G.ian.estado = "oculto"; G.ian.hp = G.ian.max; G.ian.fase2 = false; G.ian.vul = false; G.limos = G.limos.filter(l => l.id < 100); }
    G.estado = "juego";
  }

  function actualizar(dt) {
    G.t += dt;
    if (G.estado === "titulo") {
      if (pres("Enter", "Space", "KeyJ", "KeyE")) {
        G.estado = "juego"; SONIDO.sfx("cambiar");
        decir([{ q: "", t: "Togo y Sasy son cachorros kanichi. Ian los persigue de mundo en mundo." },
          { q: "", t: "Ian se llevó a Ale, su hermana mayor. Hay que encontrarla y salvarla." },
          { q: "Sasy", t: "Tengo hambre... Guardaré unos huesos en un escondite secreto." },
          { q: "Togo", t: "Siempre sé dónde los escondes, Sasy." },
          { q: "Sasy", t: "¡Eso no es verdad! Bueno... casi siempre." }]);
      }
      return;
    }
    if (G.estado === "fin") { if (pres("Enter", "Space")) { nuevoJuego(); } return; }
    if (G.estado === "muerte") { if (pres("Enter", "Space", "KeyJ")) respawn(); return; }
    if (pres("KeyM")) { SONIDO.alternar(); }
    if (G.dialogo) {
      const d = G.dialogo, linea = d.lineas[d.i];
      const antes = Math.floor(d.cn);
      d.cn += dt * 45;
      if (Math.floor(d.cn) > antes && Math.floor(d.cn) % 3 === 0) SONIDO.sfx("dialogo");
      if (pres("Enter", "Space", "KeyE", "KeyJ")) {
        if (d.cn < linea.t.length) d.cn = linea.t.length;
        else { d.i++; d.cn = 0; if (d.i >= d.lineas.length) { const f = d.fin; G.dialogo = null; if (f) f(); } }
      }
      actualizarCamara(dt);
      return;
    }
    if (pres("KeyP", "Escape")) G.pausa = !G.pausa;
    if (G.pausa) return;
    G.tiempo += dt;
    if (pres("KeyC", "Tab")) { G.activo = G.activo === "togo" ? "sasy" : "togo"; SONIDO.sfx("cambiar"); }
    const a = lider(), b = otro();
    // energía del Modo Roca
    if (G.perros.togo.roca) { G.energia -= 14 * dt; if (G.energia <= 0) { G.energia = 0; quitarRoca(G.perros.togo); toast("Sin energía", G.perros.togo.x, G.perros.togo.y - 20, "#ff9"); } }
    else G.energia = Math.min(100, G.energia + 9 * dt);
    for (const p of [a, b]) p.cd = Math.max(0, p.cd - dt);
    controlar(a, dt);
    seguir(b, dt);
    if (pres("KeyE")) interactuar();
    if (pres("KeyQ")) comer();
    if (G.activo !== "togo") G.olfato = false;
    actualizarLimos(dt);
    actualizarIan(dt);
    actualizarMundo(dt);
    actualizarCamara(dt);
  }
  function actualizarCamara(dt) {
    const l = lider();
    const tx = clamp(l.x - VW / 2, 0, MW * TS - VW), ty = clamp(l.y - 8 - VH / 2, 0, MH * TS - VH);
    const k = Math.min(1, dt * 7);
    G.cam.x += (tx - G.cam.x) * k; G.cam.y += (ty - G.cam.y) * k;
  }

  // ------------------------------------------------------------------ dibujo
  function texto(s, x, y, color, tam, alinea) {
    ctx.font = (tam || 8) + "px monospace"; ctx.textBaseline = "top"; ctx.textAlign = alinea || "left";
    ctx.fillStyle = "#000"; ctx.fillText(s, x + 1, y + 1);
    ctx.fillStyle = color || "#fff"; ctx.fillText(s, x, y);
  }
  function envolver(s, ancho) {
    ctx.font = "8px monospace";
    const out = []; let linea = "";
    for (const palabra of s.split(" ")) {
      const prueba = linea ? linea + " " + palabra : palabra;
      if (ctx.measureText(prueba).width > ancho && linea) { out.push(linea); linea = palabra; } else linea = prueba;
    }
    if (linea) out.push(linea);
    return out;
  }
  function dibujarTiles(cx, cy) {
    const x1 = Math.max(0, Math.floor(cx / TS)), x2 = Math.min(MW - 1, Math.floor((cx + VW) / TS));
    const y1 = Math.max(0, Math.floor(cy / TS)), y2 = Math.min(MH - 1, Math.floor((cy + VH) / TS));
    for (let ty = y1; ty <= y2; ty++) for (let tx = x1; tx <= x2; tx++) {
      const c = mapa[ty][tx];
      let n = "tile_pasto";
      if (c === ",") n = "tile_camino"; else if (c === "T") n = "tile_arbol"; else if (c === "w") n = "tile_agua";
      else if (c === "F") n = "valla"; else if (c === "G") n = "hueco"; else if (c === "R") n = "roca_rompible";
      else if (c === "D") n = G.puertaAbierta ? "tile_pasto" : "puerta";
      else if (c === "P") n = G.placa ? "placa_on" : "placa_off";
      ctx.drawImage(IMG[n], tx * TS - cx, ty * TS - cy);
    }
  }
  function sombra(sx, sy, rx) {
    ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.beginPath(); ctx.ellipse(sx, sy, rx, 2.2, 0, 0, 6.283); ctx.fill();
  }
  function dibujarPerro(p, cx, cy) {
    const f = p.nombre === "togo" && p.dash > 0 ? p.dashDir : p.facing;
    let vista = "abajo", voltear = false;
    if (f.x !== 0) { vista = "lado"; voltear = f.x < 0; } else if (f.y < 0) vista = "arriba";
    const img = p.roca ? IMG.togo_roca : IMG[p.nombre + "_" + vista];
    const bob = p.moviendo && !p.roca && Math.floor(G.t * 10) % 2 ? 1 : 0;
    const sx = Math.round(p.x - cx), sy = Math.round(p.y - cy);
    sombra(sx, sy + 1, 6);
    if (G.inv > 0 && Math.floor(G.t * 20) % 2) ctx.globalAlpha = 0.4;
    if (voltear) { ctx.save(); ctx.translate(sx, 0); ctx.scale(-1, 1); ctx.drawImage(img, -8, sy - 14 - bob); ctx.restore(); }
    else ctx.drawImage(img, sx - 8, sy - 14 - bob);
    ctx.globalAlpha = 1;
    if (p.nombre === "togo" && p.dash > 0) { ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(sx + (f.x > 0 ? 8 : f.x < 0 ? -12 : -2), sy - 8 + (f.y > 0 ? 8 : f.y < 0 ? -10 : 0), f.x ? 4 : 4, 4); }
    if (p.mordida > 0) { ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.fillRect(sx + f.x * 11 - 2, sy - 8 + f.y * 9, 5, 5); }
    if (G.activo === p.nombre) {
      const by = sy - 22 + Math.round(Math.sin(G.t * 6) * 1.5);
      ctx.fillStyle = "#ffe14d"; ctx.beginPath(); ctx.moveTo(sx - 3, by); ctx.lineTo(sx + 3, by); ctx.lineTo(sx, by + 4); ctx.fill();
    }
    // Togo olfateando a escondidas: barra de "me la voy a comer"
  }
  function dibujarMundo() {
    const sh = G.shake > 0 ? { x: Math.round((rnd() - 0.5) * 3), y: Math.round((rnd() - 0.5) * 3) } : { x: 0, y: 0 };
    const cx = Math.round(G.cam.x) + sh.x, cy = Math.round(G.cam.y) + sh.y;
    dibujarTiles(cx, cy);
    // palanca
    ctx.drawImage(IMG[G.palanca ? "palanca_on" : "palanca_off"], Math.round(G.palancaPos.x - cx - 8), Math.round(G.palancaPos.y - cy - 8));
    // escondites
    for (const s of G.stashes) {
      const sx = Math.round(s.x - cx), sy = Math.round(s.y - cy);
      ctx.drawImage(IMG.monticulo, sx - 8, sy - 10);
      if (s.t > 0) { ctx.fillStyle = "#000"; ctx.fillRect(sx - 6, sy - 15, 12, 3); ctx.fillStyle = "#ffd36b"; ctx.fillRect(sx - 5, sy - 14, Math.round(10 * Math.min(1, s.t / 1.4)), 1); }
    }
    // objetos
    const verSecretos = G.olfato;
    for (const it of G.items) {
      if (it.hecho) continue;
      const cerca = dist(it, G.perros.togo) < 34 || dist(it, G.perros.sasy) < 34;
      if (it.secreto && !verSecretos && !cerca) continue;
      const sx = Math.round(it.x - cx), sy = Math.round(it.y - cy + Math.sin(G.t * 4 + it.x) * 1.2);
      ctx.drawImage(IMG[it.tipo === "hueso" ? "hueso" : "corazon_oro"], sx - 8, sy - 12);
      if (it.secreto) { ctx.fillStyle = "rgba(255,255,160," + (0.4 + Math.sin(G.t * 8) * 0.3) + ")"; ctx.fillRect(sx - 1, sy - 14, 2, 2); }
    }
    // portal
    if (G.portal) {
      const px = Math.round(G.portal.x - cx), py = Math.round(G.portal.y - cy);
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = i % 2 ? "#7ee7ff" : "#b98af0"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(px, py - 6, 12 - i * 2.4 + Math.sin(G.t * 5 + i) * 1.2, 15 - i * 3, 0, 0, 6.283); ctx.stroke();
      }
    }
    // entidades ordenadas por y
    const ents = [];
    for (const l of G.limos) if (l.hp > 0) ents.push({ y: l.y, f: () => {
      const sx = Math.round(l.x - cx), sy = Math.round(l.y - cy);
      sombra(sx, sy + 1, 6);
      if (l.inv > 0) ctx.globalAlpha = 0.5;
      ctx.drawImage(IMG.limo, sx - 8, sy - 14 + (Math.floor(G.t * 4 + l.id) % 2 ? 1 : 0));
      ctx.globalAlpha = 1;
      if (l.hp < 3) { ctx.fillStyle = "#000"; ctx.fillRect(sx - 6, sy - 17, 12, 3); ctx.fillStyle = "#d9363e"; ctx.fillRect(sx - 5, sy - 16, Math.round(10 * l.hp / 3), 1); }
    } });
    ents.push({ y: G.perros.togo.y, f: () => dibujarPerro(G.perros.togo, cx, cy) });
    ents.push({ y: G.perros.sasy.y, f: () => dibujarPerro(G.perros.sasy, cx, cy) });
    const ian = G.ian;
    if (ian.estado !== "oculto" && ian.estado !== "entrada" && ian.estado !== "derrotado") ents.push({ y: ian.y, f: () => {
      const sx = Math.round(ian.x - cx), sy = Math.round(ian.y - cy);
      sombra(sx, sy + 2, 10);
      if (ian.estado === "aviso") {
        ctx.fillStyle = "rgba(255,60,60," + (0.25 + 0.2 * Math.sin(G.t * 30)) + ")";
        for (let i = 1; i < 12; i++) ctx.fillRect(Math.round(sx + ian.dir.x * i * 9 - 3), Math.round(sy - 8 + ian.dir.y * i * 9 - 3), 6, 6);
        texto("!", sx - 2, sy - 40, "#ff4d4d", 12);
      }
      if (ian.inv > 0 && Math.floor(G.t * 30) % 2) ctx.globalAlpha = 0.45;
      ctx.drawImage(IMG.ian, sx - 12, sy - 26 + Math.round(Math.sin(G.t * 3) * 1.5), 24, 24);
      ctx.globalAlpha = 1;
      if (ian.vul) texto("...", sx - 5, sy - 34, "#ffe14d");
    } });
    ents.sort((a, b) => a.y - b.y).forEach(e => e.f());
    // chispas y textos
    for (const p of G.particulas) { ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x - cx), Math.round(p.y - cy), 2, 2); }
    for (const t of G.textos) texto(t.texto, Math.round(t.x - cx), Math.round(t.y - cy), t.color, 8, "center");
    return { cx, cy };
  }
  function pistaActual() {
    const l = lider(), tx = l.x / TS;
    if (G.ian.estado !== "oculto" && G.ian.estado !== "derrotado" && G.ian.estado !== "entrada") return "Cabezazo cuando Ian se cansa. ¡Roca (K) si embiste!";
    if (G.portal) return "¡Entra al portal!";
    if (tx < 19 && mapa[25][19] === "R") return "J: cabezazo de Togo. Rompe la roca del camino.";
    if (!G.palanca && tx > 24 && tx < 41) return G.puertaAbierta ? "Sasy (C): pasa la puerta y tira la palanca (E)." : "Togo en Roca (K) sobre la placa. F: olfato.";
    if (tx > 41 && G.ian.estado === "oculto") return "Sasy: K esconde un hueso. Togo: F huele secretos.";
    return "";
  }
  function dibujarHud() {
    // corazones
    for (let i = 0; i < G.maxCorazones; i++) ctx.drawImage(IMG[i < G.corazones ? (i >= 5 ? "corazon_oro" : "corazon") : "corazon_vacio"], 3 + i * 11, 2, 13, 13);
    // energía
    ctx.fillStyle = "#000"; ctx.fillRect(4, 17, 52, 6); ctx.fillStyle = "#2a2740"; ctx.fillRect(5, 18, 50, 4);
    ctx.fillStyle = G.perros.togo.roca ? "#b7b3cc" : "#4cc9f0"; ctx.fillRect(5, 18, Math.round(50 * G.energia / 100), 4);
    texto("ENERGÍA", 60, 15, "#cfe", 7);
    ctx.drawImage(IMG.hueso, 0, 22, 14, 14); texto("x" + G.huesos, 14, 26, "#ffe9a8", 8);
    // retratos
    for (const [i, n] of ["togo", "sasy"].entries()) {
      const x = VW - 40 + i * 20, act = G.activo === n;
      ctx.fillStyle = act ? "rgba(255,225,77,.85)" : "rgba(0,0,0,.45)"; ctx.fillRect(x - 1, 3, 18, 18);
      ctx.fillStyle = "#1d1b2b"; ctx.fillRect(x, 4, 16, 16);
      ctx.drawImage(IMG[(n === "togo" && G.perros.togo.roca) ? "togo_roca" : n + "_abajo"], x, 4);
    }
    if (G.ian.estado !== "oculto" && G.ian.estado !== "entrada" && G.ian.estado !== "derrotado") {
      ctx.fillStyle = "#000"; ctx.fillRect(100, 3, 120, 8); ctx.fillStyle = "#3a2a5c"; ctx.fillRect(101, 4, 118, 6);
      ctx.fillStyle = G.ian.vul ? "#ffe14d" : "#a06be0"; ctx.fillRect(101, 4, Math.round(118 * Math.max(0, G.ian.hp) / G.ian.max), 6);
      texto("IAN", 80, 2, "#d8c4ff", 8);
    }
    const pista = pistaActual();
    if (pista && !G.dialogo) {
      const lineas = envolver(pista, 290), h = lineas.length * 9 + 4, y = VH - h - 2;
      ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(14, y, 292, h);
      lineas.forEach((s, i) => texto(s, 160, y + 2 + i * 9, "#fff", 8, "center"));
    }
    if (SONIDO.silencio) texto("🔇", VW - 14, 24, "#fff", 8);
  }
  function dibujarDialogo() {
    const d = G.dialogo, linea = d.lineas[d.i];
    ctx.fillStyle = "rgba(10,8,22,.92)"; ctx.fillRect(8, 116, 304, 58);
    ctx.strokeStyle = "#8fa5ff"; ctx.lineWidth = 1; ctx.strokeRect(8.5, 116.5, 303, 57);
    const col = { Togo: "#ffcf8a", Sasy: "#ff9ec5", Ian: "#c9a6ff" }[linea.q] || "#bcd";
    if (linea.q) texto(linea.q, 16, 120, col, 9);
    const s = linea.t.slice(0, Math.floor(d.cn));
    const total = envolver(linea.t, 288);
    let usado = 0;
    total.forEach((ln, i) => { const parte = s.slice(usado, usado + ln.length); usado += ln.length + 1; texto(parte, 16, 133 + i * 10, "#fff", 8); });
    if (d.cn >= linea.t.length && Math.floor(G.t * 3) % 2) texto("▼", 298, 162, "#8fa5ff", 8);
  }
  function dibujarTitulo() {
    const g = ctx.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, "#1b2a49"); g.addColorStop(1, "#2f5d3a");
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    for (let i = 0; i < 40; i++) { ctx.fillStyle = "rgba(255,255,255," + (0.3 + ((i * 37) % 7) / 12) + ")"; ctx.fillRect((i * 83) % VW, (i * 41) % 90, 1, 1); }
    for (let x = 0; x < VW; x += 16) ctx.drawImage(IMG.tile_arbol, x, 128), ctx.drawImage(IMG.tile_arbol, x - 8, 142);
    for (let x = 0; x < VW; x += 16) ctx.drawImage(IMG.tile_pasto, x, 158);
    texto("TOGO Y SASY", 160, 22, "#ffd36b", 26, "center");
    texto("Una aventura kanichi · versión 1", 160, 54, "#cfe", 9, "center");
    const by = Math.round(Math.sin(G.t * 4) * 2);
    ctx.drawImage(IMG.togo_lado, 118, 100 + by, 32, 32); ctx.drawImage(IMG.sasy_lado, 160, 100 - by, 32, 32);
    if (Math.floor(G.t * 2) % 2) texto("Pulsa Enter o toca la pantalla", 160, 72, "#fff", 9, "center");
    texto("Mover: flechas/WASD · J: atacar · K: poder · C: cambiar de cachorro", 160, 160, "#fff", 7, "center");
    texto("E: acción · F: olfato · Q: comer · P: pausa · M: sonido", 160, 169, "#fff", 7, "center");
  }
  function dibujarFin() {
    ctx.fillStyle = "#14101f"; ctx.fillRect(0, 0, VW, VH);
    texto("¡Fin de la versión 1!", 160, 16, "#ffd36b", 16, "center");
    texto("Ian huyó y el portal los lleva al Mundo 2: Cañón de Piedra.", 160, 42, "#cfe", 8, "center");
    texto("Continuará...", 160, 54, "#fff", 9, "center");
    const m = Math.floor(G.tiempo / 60), s = Math.floor(G.tiempo % 60);
    const filas = [["Tiempo", m + " min " + s + " s"], ["Limos vencidos", G.stats.limos + " de " + G.limos.filter(l => l.id < 100).length], ["Huesos escondidos por Sasy", G.stats.escondidos],
      ["Provisiones que Togo se comió", G.stats.robadas], ["Corazones", G.maxCorazones], ["Veces que se rindieron", G.stats.muertes]];
    filas.forEach(([a, b], i) => { texto(a, 60, 76 + i * 12, "#fff", 8); texto(String(b), 260, 76 + i * 12, "#ffe9a8", 8, "right"); });
    ctx.drawImage(IMG.togo_abajo, 130, 152, 24, 24); ctx.drawImage(IMG.sasy_abajo, 166, 152, 24, 24);
    if (Math.floor(G.t * 2) % 2) texto("Enter: volver a empezar", 160, 142, "#8fa5ff", 8, "center");
  }
  function dibujar() {
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, VW, VH);
    if (G.estado === "titulo") { dibujarTitulo(); return; }
    if (G.estado === "fin") { dibujarFin(); return; }
    dibujarMundo(); dibujarHud();
    if (G.dialogo) dibujarDialogo();
    if (G.pausa) { ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(0, 0, VW, VH); texto("PAUSA", 160, 80, "#fff", 16, "center"); texto("P para seguir", 160, 100, "#cfe", 8, "center"); }
    if (G.estado === "muerte") {
      ctx.fillStyle = "rgba(20,0,10,.75)"; ctx.fillRect(0, 0, VW, VH);
      texto("Se acabaron los corazones", 160, 66, "#ff9ec5", 12, "center");
      texto("Enter: intentarlo otra vez desde el último punto", 160, 90, "#fff", 8, "center");
    }
  }

  // ------------------------------------------------------------------ escala de pantalla y bucle
  function ajustar() {
    const w = window.innerWidth, h = window.innerHeight;
    let s = Math.floor(Math.min(w / VW, h / VH));
    if (s < 1) s = Math.min(w / VW, h / VH);
    canvas.style.width = Math.round(VW * s) + "px"; canvas.style.height = Math.round(VH * s) + "px";
  }
  window.addEventListener("resize", ajustar); ajustar();

  let ultimo = 0;
  function bucle(ts) {
    const dt = Math.min(0.05, (ts - ultimo) / 1000 || 0); ultimo = ts;
    actualizar(dt); dibujar(); pulsada.clear();
    requestAnimationFrame(bucle);
  }

  nuevoJuego();
  window.JUEGO = {
    get G() { return G; }, mapa, TS, MW, MH, PLACA, solido, actualizar, dibujar, nuevoJuego, celda, dist,
    teclas: { abajo, pulsada }, imagenes: IMG,
    paso(n, dt) { for (let i = 0; i < n; i++) { actualizar(dt || 1 / 60); pulsada.clear(); } },
  };
  cargar().then(() => {
    window.JUEGO.listo = true;
    if (!TEST) requestAnimationFrame(bucle);
    document.dispatchEvent(new Event("juego-listo"));
  }).catch(e => { document.body.insertAdjacentHTML("beforeend", "<p style='color:#fff;position:fixed;top:8px;left:8px'>" + e.message + "</p>"); });
})();
