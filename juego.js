// Togo y Sasy — versión 3 (Mundo 1: Bosque de las Moras · Mundo 2: Pico Tormenta, en montana.js).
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
  const NOMBRES = ["togo_abajo", "togo_arriba", "togo_lado", "togo_rapado_abajo", "togo_rapado_arriba", "togo_rapado_lado",
    "sasy_abajo", "sasy_arriba", "sasy_lado", "sasy_rapado_abajo", "sasy_rapado_arriba", "sasy_rapado_lado",
    "togo_roca", "ian", "topo", "robot", "ale_abajo", "ale_lado",
    "hueso", "monticulo", "palanca_off", "palanca_on", "placa_off", "placa_on", "puerta", "valla", "hueco", "roca_rompible",
    "corazon", "corazon_vacio", "corazon_oro", "limo", "tile_pasto", "tile_agua", "tile_camino", "tile_arbol",
    "laska_abajo", "laska_arriba", "laska_lado",
    "togo_atras_a", "togo_atras_b", "sasy_atras_a", "sasy_atras_b", "laska_atras_a", "laska_atras_b"];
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
    rect(41, 3, 52, 9, ".");         // D: arena del topo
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
  const ARENA = { x1: 42 * TS, x2: 52 * TS, y1: 4 * TS, y2: 9 * TS };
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
  const CHECK_INICIO = celda(5, 25), CHECK_LADO = celda(44, 14), CHECK_ARENA = celda(47, 11), CHECK_ESCAPE = celda(45, 26);
  let G;
  function nuevoPerro(nombre, p) {
    return { nombre, x: p.x, y: p.y, facing: { x: 1, y: 0 }, kx: 0, ky: 0, kt: 0, dash: 0, dashDir: { x: 1, y: 0 },
      mordida: 0, cd: 0, roca: false, moviendo: false, hit: new Set(), rapado: 0 };
  }
  function nuevoTopo() {
    return { x: 46.5 * TS, y: 6.5 * TS, hp: 10, max: 10, estado: "oculto", t: 0, vul: false, inv: 0, fase: 1,
      tiempo2: 0, visto: false, vx: 0, vy: 0, dest: { x: 0, y: 0 } };
  }
  function nuevoJuego() {
    construirMapa(); semilla = 12345; SONIDO.viento(0);
    const limosPos = [[12, 23], [15, 28], [30, 20], [34, 16], [37, 21], [44, 20], [49, 25], [50, 15]];
    const huesosPos = [[6, 22], [14, 22], [10, 28], [16, 26], [29, 26], [38, 22], [30, 14], [44, 26], [50, 16], [43, 14]];
    G = {
      estado: "titulo", fase: "mundo", t: 0, tiempo: 0, pausa: false,
      corazones: 5, maxCorazones: 5, energia: 100, huesos: 0, inv: 0, shake: 0, flash: 0, destruccion: 0, noche: 0, fundido: 0, barras: 0,
      activo: "togo", puertaAbierta: false, palanca: false, placa: false,
      perros: { togo: nuevoPerro("togo", { x: CHECK_INICIO.x, y: CHECK_INICIO.y }), sasy: nuevoPerro("sasy", { x: CHECK_INICIO.x - 14, y: CHECK_INICIO.y + 4 }) },
      limos: limosPos.map(([x, y], i) => ({ ...celda(x, y), hp: 3, inv: 0, kx: 0, ky: 0, kt: 0, t: rnd() * 2, dir: { x: 0, y: 0 }, id: i })),
      items: [
        ...huesosPos.map(([x, y]) => ({ ...celda(x, y), tipo: "hueso", secreto: false, hecho: false })),
        { ...celda(34, 25), tipo: "hueso", secreto: true, hecho: false }, { ...celda(35, 25), tipo: "hueso", secreto: true, hecho: false },
        { ...celda(36, 24), tipo: "corazon_oro", secreto: true, hecho: false },
      ],
      stashes: [], particulas: [], textos: [], dialogo: null, olfato: false,
      topo: nuevoTopo(), cameo: null,
      ian: { x: 46.5 * TS, y: 4.5 * TS, alpha: 0, visible: false },
      ale: null, robot: null, cine: null, escape: null, camFija: null, ocultaPerros: false,
      palancaPos: celda(47, 14), msgMuerte: "",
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
  const CAM = window.crearCamara();                 // control por cámara (camara.js): suma teclas virtuales a las del teclado
  const mantiene = (...cs) => cs.some(c => abajo.has(c) || CAM.abajo.has(c));
  const pres = (...cs) => cs.some(c => pulsada.has(c) || CAM.pulsada.has(c));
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
  function toast(texto, x, y, color) { G.textos.push({ texto, x, y, t: 1.4, color: color || "#fff" }); }
  function chispas(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.283, v = 20 + rnd() * 50;
      G.particulas.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 15, t: 0.35 + rnd() * 0.3, c: color });
    }
  }
  function pelusa(p) { chispas(p.x, p.y - 8, "#fbf7ef", 14); chispas(p.x, p.y - 8, "#d9d3ea", 6); }
  function decir(lineas, alTerminar) { G.dialogo = { lineas, i: 0, cn: 0, fin: alTerminar || null }; }
  const una = (clave, f) => { if (!G.dichos[clave]) { G.dichos[clave] = true; f(); } };

  // ------------------------------------------------------------------ jugadores
  const lider = () => G.perros[G.activo];
  const otro = () => G.perros[G.activo === "togo" ? "sasy" : "togo"];
  function ponerCheckpoint(p) { G.checkpoint = { x: p.x, y: p.y }; }
  function herirPerro(p, n, fuente) {
    if (p.roca) { SONIDO.sfx("impacto"); chispas(p.x, p.y - 6, "#b7b3cc", 6); return false; }
    if (G.inv > 0) return false;
    G.corazones -= n; G.inv = 1.0; G.shake = 0.18;
    SONIDO.sfx("herido"); chispas(p.x, p.y - 6, "#ff7b82", 8);
    const d = Math.max(1, dist(p, fuente));
    p.kx = (p.x - fuente.x) / d * 110; p.ky = (p.y - fuente.y) / d * 110; p.kt = 0.14;
    // contra el topo recuperado no se puede perder: justo antes de caer llega Ale
    if (G.corazones <= 1 && G.fase === "topo" && G.topo.fase === 2) { G.corazones = 1; iniciarCineAle(); return true; }
    if (G.corazones <= 0) { G.corazones = 0; G.estado = "muerte"; G.msgMuerte = ""; G.stats.muertes++; SONIDO.sfx("muerte"); }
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
  // al usar su súper poder, el pelo largo se les cae: quedan «peluqueados bajito» unos segundos
  function usarPoder(p) { if (!(p.rapado > 0)) pelusa(p); p.rapado = 8; }
  function atacar(p) {
    if (p.cd > 0 || p.roca || p.dash > 0 || p.mordida > 0) return;
    p.hit = new Set();
    if (p.nombre === "togo") { p.dash = 0.2; p.dashDir = { ...p.facing }; p.cd = 0.6; usarPoder(p); SONIDO.sfx("cabezazo"); }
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
    const tp = G.topo;
    if (G.fase === "topo" && !p.hit.has(tp) && solapa(r, tp, 8)) {
      p.hit.add(tp);
      if (tp.vul) dañarTopo(dmg); else { SONIDO.sfx("impacto"); if (tp.estado !== "enterrado") toast("¡Esquiva!", tp.x, tp.y - 26, "#bbb"); }
    }
  }
  // el topo nunca llega a perder: cuando queda poco, se recupera
  function dañarTopo(n) {
    const tp = G.topo;
    tp.hp = Math.max(1, tp.hp - n); tp.inv = 0.3; SONIDO.sfx("impacto"); chispas(tp.x, tp.y - 10, "#d9a05b", 10); toast("-" + n, tp.x, tp.y - 28, "#ffe14d");
    if (tp.hp <= 3) {
      tp.estado = "recupera"; tp.t = 0; tp.vul = false;
      una("recupera1", () => decir([{ q: "Topo", t: "¿Creyeron que me vencieron? ¡Jijiji!" }, { q: "Topo", t: "Un par de gusanos y estoy como nuevo... ¡y más enojado!" }, { q: "Togo", t: "¡No puede ser!" }]));
    }
  }

  // ------------------------------------------------------------------ actualización
  function controlar(p, dt) {
    if (p.kt > 0) { p.kt -= dt; mover(p, p.kx * dt, p.ky * dt, p.nombre); }
    const mx = (mantiene("ArrowRight", "KeyD") ? 1 : 0) - (mantiene("ArrowLeft", "KeyA") ? 1 : 0);
    const my = (mantiene("ArrowDown", "KeyS") ? 1 : 0) - (mantiene("ArrowUp", "KeyW") ? 1 : 0);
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
      p.roca = true; usarPoder(p); SONIDO.sfx("roca"); chispas(p.x, p.y - 6, "#8f8aa8", 10);
    } else {
      if (G.huesos <= 0) { toast("No tienes huesos", p.x, p.y - 20, "#ff9"); return; }
      if (G.stashes.some(s => dist(s, p) < 14)) return;
      G.huesos--; G.stats.escondidos++; G.stashes.push({ x: p.x, y: p.y, t: 0 });
      usarPoder(p); SONIDO.sfx("esconder"); toast("Escondido", p.x, p.y - 20, "#ffe9a8");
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

  // ------------------------------------------------------------------ el topo (jefe que molesta)
  // Cameo: en la orilla este el topo se asoma, se burla y se lleva un hueso.
  function actualizarCameo(dt) {
    const l = lider();
    if (!G.cameo && !G.dichos.cameo && l.x > 42 * TS && l.y > 12 * TS && l.y < 24 * TS && !G.dialogo) {
      G.dichos.cameo = true;
      G.cameo = { ...celda(45, 17), t: 0, sale: false };
      SONIDO.sfx("aviso");
      decir([{ q: "Topo", t: "¡Jijiji! ¡Hola, cachorros! ¡Qué huesos tan sabrosos tienen!" }], () => {
        if (G.huesos > 0) { G.huesos--; toast("¡El topo les robó un hueso!", G.cameo.x, G.cameo.y - 26, "#ff9ec5"); }
        else toast("¡Jijiji!", G.cameo.x, G.cameo.y - 26, "#ffd36b");
        G.cameo.sale = true; G.cameo.t = 0; SONIDO.sfx("esconder");
      });
    }
    if (G.cameo && G.cameo.sale) { G.cameo.t += dt; if (G.cameo.t > 0.8) G.cameo = null; }
  }
  function actualizarTopo(dt) {
    const tp = G.topo, l = lider();
    if (G.fase === "mundo") {
      if (l.y < 10 * TS && l.x > 41 * TS) {
        ponerCheckpoint(CHECK_ARENA); G.fase = "topo";
        tp.estado = "entrada"; tp.x = 46.5 * TS; tp.y = 6.5 * TS;
        const sigue = () => { tp.estado = "enterrado"; tp.t = 0; SONIDO.sfx("aviso"); };
        if (tp.visto) sigue();
        else {
          tp.visto = true;
          decir([{ q: "Topo", t: "¡Alto ahí, cachorros pesados! ¡Este jardín es mío!" }, { q: "Togo", t: "¿Un topo?" },
            { q: "Sasy", t: "¡Es el que nos molestó todo el camino!" },
            { q: "Topo", t: "¡Jijiji! ¡Nadie pisa mi tierra sin pagar! ¡Cuidado cuando salga!" }], sigue);
        }
      }
      return;
    }
    if (G.fase !== "topo" || tp.estado === "entrada") return;
    tp.inv = Math.max(0, tp.inv - dt); tp.t += dt;
    const f2 = tp.fase === 2;
    if (f2) tp.tiempo2 += dt;
    // «a punto de perder»: queda un corazón o pasó mucho rato
    if (f2 && (G.corazones <= 1 || tp.tiempo2 > 40)) { iniciarCineAle(); return; }
    const o = masCercano(tp);
    if (tp.estado === "enterrado") {
      tp.vul = false;
      const d = Math.max(1, dist(tp, o)), v = f2 ? 85 : 58;
      tp.x = clamp(tp.x + (o.x - tp.x) / d * v * dt, ARENA.x1, ARENA.x2); tp.y = clamp(tp.y + (o.y - tp.y) / d * v * dt, ARENA.y1, ARENA.y2);
      if (rnd() < 0.5) G.particulas.push({ x: tp.x + (rnd() - 0.5) * 8, y: tp.y, vx: 0, vy: -20, t: 0.3, c: "#8b5a2b" });
      if (tp.t > (f2 ? 1.2 : 1.9) || d < 14) {
        tp.estado = "aviso"; tp.t = 0; SONIDO.sfx("aviso");
        tp.dest = { x: clamp(o.x, ARENA.x1, ARENA.x2), y: clamp(o.y, ARENA.y1, ARENA.y2) }; tp.x = tp.dest.x; tp.y = tp.dest.y;
      }
    } else if (tp.estado === "aviso") {
      if (tp.t >= (f2 ? 0.55 : 0.8)) {
        tp.estado = "expuesto"; tp.t = 0; tp.vul = true; SONIDO.sfx("romper"); G.shake = 0.15; chispas(tp.x, tp.y, "#8b5a2b", 16);
        for (const p of [G.perros.togo, G.perros.sasy]) if (dist(p, tp) < 20) herirPerro(p, 1, tp);
      }
    } else if (tp.estado === "expuesto") {
      tp.vul = true;
      if (tp.t > (f2 ? 1.1 : 1.7)) { tp.estado = "enterrado"; tp.t = 0; tp.vul = false; }
    } else if (tp.estado === "recupera") {
      tp.vul = false;
      if (tp.t > 2) {
        tp.hp = tp.max; tp.fase = 2; tp.estado = "enterrado"; tp.t = 0;
        toast("¡El topo se recuperó!", tp.x, tp.y - 28, "#9be37a"); SONIDO.sfx("ian"); chispas(tp.x, tp.y - 10, "#9be37a", 14);
      } else if (rnd() < 0.3) chispas(tp.x, tp.y - 10, "#ff9ec5", 1);
    }
  }

  // ------------------------------------------------------------------ escenas: introducción, Ale, Ian y la huida
  function entrarCine(id, cam) {
    G.fase = "cine"; G.cine = { id, paso: 0, t: 0 }; G.camFija = cam;
    for (const p of [G.perros.togo, G.perros.sasy]) { if (p.roca) quitarRoca(p); p.dash = 0; p.mordida = 0; p.moviendo = false; }
  }
  function iniciarIntro() {
    G.estado = "juego"; SONIDO.sfx("cambiar");
    entrarCine("intro", celda(9, 24));
    G.noche = 0.5; G.fundido = 1;
    G.perros.togo.x = celda(6, 25).x; G.perros.togo.y = celda(6, 25).y; G.perros.togo.facing = { x: 1, y: 0 };
    G.perros.sasy.x = celda(5, 26).x; G.perros.sasy.y = celda(5, 26).y; G.perros.sasy.facing = { x: 1, y: 0 };
    G.ale = { x: celda(15, 24).x, y: celda(15, 24).y, dir: -1, vis: true };
    G.ian = { x: celda(15, 24).x, y: celda(15, 24).y, alpha: 0, visible: false };
  }
  function terminarIntro() {
    G.dialogo = null; G.cine = null; G.camFija = null; G.fase = "mundo"; G.noche = 0; G.fundido = 0; G.flash = 0;
    G.ale = null; G.ian = { x: 46.5 * TS, y: 4.5 * TS, alpha: 0, visible: false };
    G.perros.togo.x = CHECK_INICIO.x; G.perros.togo.y = CHECK_INICIO.y; G.perros.sasy.x = CHECK_INICIO.x - 14; G.perros.sasy.y = CHECK_INICIO.y + 4;
    G.cam.x = clamp(G.perros.togo.x - VW / 2, 0, MW * TS - VW); G.cam.y = clamp(G.perros.togo.y - VH / 2, 0, MH * TS - VH);
    G.dichos.intro = true;
  }
  function iniciarCineAle() {
    entrarCine("ale", { x: 48 * TS, y: 6 * TS });
    G.topo.estado = "congelado"; G.topo.vul = false;
    for (const p of [G.perros.togo, G.perros.sasy]) p.facing = { x: -1, y: 0 };
    G.perros.togo.x = 49.5 * TS; G.perros.togo.y = 9.4 * TS; G.perros.sasy.x = 51.5 * TS; G.perros.sasy.y = 9.4 * TS;
    G.topo.x = 44.5 * TS; G.topo.y = 9 * TS;
    G.ian.x = 47 * TS; G.ian.y = 6 * TS;
    G.robot = { x: 47 * TS, y: -50, paso: 0 };
    SONIDO.sfx("robot");
  }
  function iniciarEscape() {
    G.fase = "escape"; G.cine = null; G.camFija = null; G.destruccion = 1;
    G.ian.visible = false; G.topo.estado = "fuera";
    G.limos.forEach(l => { l.hp = Math.min(l.hp, 0); });
    G.robot = { x: 46.5 * TS, y: 5.5 * TS, paso: 0 };
    G.escape = { t: 0, limite: 30, rocas: [], sig: 0 };
    ponerCheckpoint(CHECK_ESCAPE);
    G.perros.togo.x = CHECK_ESCAPE.x; G.perros.togo.y = CHECK_ESCAPE.y; G.perros.sasy.x = CHECK_ESCAPE.x - 12; G.perros.sasy.y = CHECK_ESCAPE.y + 3;
    G.activo = "togo"; G.energia = 100; G.corazones = G.maxCorazones; G.inv = 1;
    decir([{ q: "Ale", t: "¡El planeta se desmorona! ¡Corran al robot, los espero arriba!" }, { q: "Togo", t: "¡Vamos, Sasy! ¡Sin detenerse!" },
      { q: "Sasy", t: "¡Mis huesos escondidos...! Está bien, ¡vamos!" }]);
  }
  function reiniciarEscape() {
    const e = G.escape; e.t = 0; e.rocas = []; e.sig = 0;
    G.perros.togo.x = CHECK_ESCAPE.x; G.perros.togo.y = CHECK_ESCAPE.y; G.perros.sasy.x = CHECK_ESCAPE.x - 12; G.perros.sasy.y = CHECK_ESCAPE.y + 3;
    G.estado = "juego";
  }
  function actualizarCine(dt) {
    const c = G.cine, tp = G.topo, rb = G.robot;
    c.t += dt;
    if (c.id === "intro") {
      const al = G.ale;
      if (c.paso === 0) {                                   // amanece... es de noche, Ale llega caminando
        G.fundido = Math.max(0, 1 - c.t / 1.6);
        if (c.t > 1.2 && al.x > celda(9, 24).x) { al.x -= 34 * dt; al.moviendo = true; } else al.moviendo = false;
        if (c.t > 4.2) { c.paso = 1; c.t = 0; decir([{ q: "Ale", t: "Duerman tranquilos, hermanitos. Yo vigilo esta noche." }, { q: "Ale", t: "Mañana saldremos de este bosque... juntos." }], () => { c.paso = 2; c.t = 0; }); }
      } else if (c.paso === 2) {                            // sombra detrás de ella
        G.ian.visible = true; G.ian.x = celda(14, 24).x; G.ian.y = celda(14, 24).y; G.ian.alpha = Math.min(1, c.t / 1.6);
        G.noche = 0.5 + 0.15 * Math.min(1, c.t / 1.6);
        if (c.t >= 0.1 && !c.sono) { c.sono = true; SONIDO.sfx("ian"); }
        if (c.t >= 2) { c.paso = 3; c.t = 0; al.dir = 1;
          decir([{ q: "Ian", t: "Qué familia tan tierna. Y qué poder tan valioso duerme ahí." },
            { q: "Ale", t: "¡No te acerques a mis hermanitos, Ian!" },
            { q: "Ian", t: "Tú vendrás conmigo, kanichi. Ellos... ya me encargaré de ellos." },
            { q: "Ale", t: "¡Togo! ¡Sasy! ¡Corran!" }], () => { c.paso = 4; c.t = 0; G.flash = 1; SONIDO.sfx("explosion"); }); }
      } else if (c.paso === 4) {                            // Ian se lleva a Ale
        G.shake = 0.3;
        if (c.t > 0.3) { al.vis = false; G.ian.visible = false; }
        if (c.t > 1.8) { c.paso = 5; c.t = 0; G.noche = 0.5;
          decir([{ q: "Sasy", t: "¿Qué fue ese ruido? ¡Togo, despierta!" }, { q: "Togo", t: "¡Ale no está! ¡Y huele a Ian!" },
            { q: "Sasy", t: "Tenemos que encontrarla. ¡Vamos!" },
            { q: "", t: "Con su súper poder el pelo se les cae, y quedan como recién peluqueados. ¡Pero vuelve a crecer!" }], () => terminarIntro()); }
      }
    } else if (c.id === "ale") {
      if (c.paso === 0) {                                   // el robot de Ale baja del cielo
        rb.y = -50 + (9.2 * TS + 50) * Math.min(1, c.t / 2.2); G.shake = Math.max(G.shake, 0.12);
        if (c.t >= 2.2) {
          c.paso = 1; c.t = 0; G.shake = 0.4; SONIDO.sfx("impacto"); chispas(rb.x, rb.y, "#b7b3cc", 24);
          decir([{ q: "Ale", t: "¡Aguanten, hermanitos! ¡Ya llegué!" }, { q: "Sasy", t: "¡Ale! ¡Y trae un robot gigante!" },
            { q: "Ale", t: "¡Nadie molesta a mi familia! ¡Toma esto, topo!" }], () => { c.paso = 2; c.t = 0; });
        }
      } else if (c.paso === 2) {                            // el puñetazo
        if (c.t > 0.5 && tp.estado !== "volando") { tp.estado = "volando"; tp.vx = -150; tp.vy = -170; G.flash = 0.8; G.shake = 0.5; SONIDO.sfx("romper"); chispas(tp.x, tp.y, "#fff", 24); }
        if (tp.estado === "volando") { tp.x += tp.vx * dt; tp.y += tp.vy * dt; tp.vy += 60 * dt; }
        if (c.t > 2.2) {
          c.paso = 3; c.t = 0; tp.estado = "fuera";
          decir([{ q: "Topo", t: "¡Noooo! ¡Volveré, cachorros! ¡Volveré!" }, { q: "Togo", t: "¡Ale! ¡Estás bien!" },
            { q: "Ale", t: "Los busqué por todos los mundos, hermanitos." }], () => { c.paso = 4; c.t = 0; G.ian.x = 44.5 * TS; G.ian.y = 9 * TS; G.ian.visible = true; G.ian.alpha = 0; SONIDO.sfx("ian"); });
        }
      } else if (c.paso === 4) {                            // aparece Ian
        G.ian.alpha = Math.min(1, c.t / 1.5); G.destruccion = Math.max(G.destruccion, 0.1 * c.t);
        if (c.t >= 1.7) {
          c.paso = 5; c.t = 0;
          decir([{ q: "Ian", t: "Qué escena tan conmovedora. Una familia reunida y un topo ridículo." },
            { q: "Ian", t: "Durante años perseguí el poder de los kanichi. Y hoy comprendí algo." },
            { q: "Ian", t: "Si no puedo tenerlo... ¡nadie lo tendrá!" }, { q: "Ale", t: "¡Ian, no lo hagas!" },
            { q: "Ian", t: "Despídanse de este mundo. Tic... tac... tic... tac..." }], () => { c.paso = 6; c.t = 0; SONIDO.sfx("explosion"); G.flash = 1; });
        }
      } else if (c.paso === 6) {                            // el planeta se destruye
        G.shake = 0.6; G.destruccion = Math.min(1, 0.3 + c.t * 0.3); G.ian.alpha = Math.max(0, 1 - c.t / 1.2);
        if (rnd() < 0.8) chispas(ARENA.x1 + rnd() * (ARENA.x2 - ARENA.x1), ARENA.y1 + rnd() * (ARENA.y2 - ARENA.y1), rnd() < 0.5 ? "#ff7b3a" : "#b7b3cc", 3);
        if (c.t > 3.2) iniciarEscape();
      }
    } else if (c.id === "final") {
      if (c.paso === 1) {                                   // el robot despega con los tres
        G.shake = Math.max(G.shake, 0.2); rb.y -= (40 + c.t * 120) * dt;
        G.camFija = { x: rb.x, y: Math.max(rb.y, 4 * TS) };
        if (c.t > 0.5) G.ocultaPerros = true;
        if (rnd() < 0.5) chispas(rb.x + (rnd() - 0.5) * 16, rb.y + 4, "#ffd36b", 2);
        if (c.t > 3.2) { c.paso = 2; c.t = 0; G.flash = 1; SONIDO.sfx("explosion"); }
      } else if (c.paso === 2 && c.t > 0.1 && !G.dialogo) {
        c.paso = 3;
        decir([{ q: "Ale", t: "Estamos a salvo, hermanitos." }, { q: "Togo", t: "Ian no se rendirá. Lo sé." },
          { q: "Sasy", t: "Dejé mis huesos escondidos allá abajo..." }, { q: "Togo", t: "Tranquila. Los encontré todos antes, ¿recuerdas?" },
          { q: "Sasy", t: "¡TOGO!" }, { q: "Ale", t: "Hay muchos mundos por cruzar. Juntos." }], () => { G.estado = "fin"; SONIDO.sfx("victoria"); });
      }
    }
  }
  function actualizarEscape(dt) {
    const e = G.escape, l = lider();
    e.t += dt; G.shake = Math.max(G.shake, 0.06);
    e.sig -= dt;
    if (e.sig <= 0) {                                       // cae una roca cerca del que va delante
      e.sig = 0.55;
      e.rocas.push({ x: clamp(l.x + (rnd() - 0.5) * 80, TS * 2, (MW - 2) * TS), y: clamp(l.y - 20 + (rnd() - 0.6) * 70, TS * 2, (MH - 2) * TS), t: 0.9 });
    }
    for (const r of e.rocas) {
      r.t -= dt;
      if (r.t <= 0 && !r.cayo) {
        r.cayo = true; r.post = 0.25; SONIDO.sfx("impacto"); G.shake = Math.max(G.shake, 0.12); chispas(r.x, r.y, "#8f8aa8", 8);
        for (const p of [G.perros.togo, G.perros.sasy]) if (dist(p, r) < 14) herirPerro(p, 1, r);
      }
      if (r.cayo) r.post -= dt;
    }
    e.rocas = e.rocas.filter(r => !r.cayo || r.post > 0);
    if (dist(l, G.robot) < 26) {
      G.fase = "cine"; G.cine = { id: "final", paso: 0, t: 0 }; G.destruccion = 1;
      G.perros.togo.x = G.robot.x - 14; G.perros.sasy.x = G.robot.x + 14; G.perros.togo.y = G.perros.sasy.y = G.robot.y + 6;
      decir([{ q: "Ale", t: "¡Adentro! ¡Agárrense fuerte!" }], () => { G.cine.paso = 1; G.cine.t = 0; SONIDO.sfx("robot"); });
      return;
    }
    if (e.t > e.limite && G.estado === "juego") { G.corazones = 0; G.estado = "muerte"; G.msgMuerte = "El planeta se desmoronó"; G.stats.muertes++; SONIDO.sfx("muerte"); }
  }

  function actualizarEfectos(dt) {
    G.inv = Math.max(0, G.inv - dt); G.shake = Math.max(0, G.shake - dt); G.flash = Math.max(0, G.flash - dt * 1.2);
    for (const p of G.particulas) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 90 * dt; }
    G.particulas = G.particulas.filter(p => p.t > 0);
    for (const t of G.textos) { t.t -= dt; t.y -= 10 * dt; }
    G.textos = G.textos.filter(t => t.t > 0);
    for (const c of G.cola) c.t -= dt;
    for (const c of G.cola.filter(c => c.t <= 0)) c.f();
    G.cola = G.cola.filter(c => c.t > 0);
    for (const p of [G.perros.togo, G.perros.sasy]) {      // el pelo vuelve a crecer
      if (p.rapado > 0) { p.rapado -= dt; if (p.rapado <= 0) { p.rapado = 0; pelusa(p); toast("¡Les creció el pelo!", p.x, p.y - 22, "#fbf7ef"); } }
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
    // charla al llegar a la placa
    if (!G.dialogo && G.fase === "mundo" && Math.abs(l.x / TS - PLACA.x) < 5 && Math.abs(l.y / TS - PLACA.y) < 4 && !G.palanca) {
      una("placa", () => decir([{ q: "Sasy", t: "¡Una placa con una huella! Pesa mucho para mí..." }, { q: "Togo", t: "Yo me convierto en roca con K y nadie me mueve." }, { q: "Sasy", t: "¡Perfecto! Tú aguantas la placa y yo paso la puerta. Cambia de cachorro con C." }]));
    }
  }

  function interactuar() {
    const p = lider();
    if (!G.palanca && dist(p, G.palancaPos) < 20) {
      G.palanca = true; SONIDO.sfx("palanca"); ponerCheckpoint(CHECK_LADO);
      decir([{ q: "Sasy", t: "¡Palanca! La puerta queda abierta para siempre. ¡Togo, ya puedes dejar de ser roca!" }]);
      return;
    }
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
    for (const p of [G.perros.togo, G.perros.sasy]) { p.roca = false; p.dash = 0; p.mordida = 0; p.kt = 0; }
    if (G.fase === "escape") { reiniciarEscape(); return; }
    G.perros.togo.x = c.x; G.perros.togo.y = c.y; G.perros.sasy.x = c.x - 14; G.perros.sasy.y = c.y + 4;
    if (G.fase === "topo") { G.topo = Object.assign(nuevoTopo(), { visto: true }); G.fase = "mundo"; }
    G.estado = "juego";
  }

  function actualizar(dt) {
    G.t += dt;
    // barras de cine: suben y bajan suavemente
    G.barras += ((G.fase === "cine" && G.estado === "juego" ? 1 : 0) - G.barras) * Math.min(1, dt * 5);
    if (G.estado === "titulo") {
      if (pres("Digit2", "Numpad2")) { iniciarMontana(); return; }       // atajo al Mundo 2
      if (pres("Digit3", "Numpad3")) { G.estado = "camara"; G.t = 0; CAM.activar(); return; }   // Mundo 2 con cámara
      if (pres("Enter", "Space", "KeyJ", "KeyE")) iniciarIntro();
      return;
    }
    if (G.estado === "camara") {                                         // calibración: mostrar los dos objetos rojos
      CAM.actualizar(dt);
      if (pres("Escape", "KeyT")) { CAM.apagar(); nuevoJuego(); return; }
      if (CAM.estado === "error") { if (pres("Enter", "Space")) { CAM.apagar(); iniciarMontana(); } return; }
      if (CAM.listoSeg >= 1.4 || (CAM.estado === "buscando" && pres("Enter", "Space"))) iniciarMontana(true);
      return;
    }
    if (G.estado === "fin") {
      if (pres("KeyT")) { CAM.apagar(); nuevoJuego(); }                  // volver al título
      else if (pres("Enter", "Space", "KeyR")) iniciarMontana(CAM.activa);         // Mundo 1 → Mundo 2; tras la montaña: revancha con Laska
      return;
    }
    if (G.estado === "muerte") { if (pres("Enter", "Space", "KeyJ")) respawn(); return; }
    if (pres("KeyM")) { SONIDO.alternar(); }
    if (G.fase === "cine" && G.cine && G.cine.id === "intro" && pres("Escape")) { terminarIntro(); return; }   // saltar la introducción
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
    if (G.fase === "montana") { CAM.actualizar(dt); MONT.actualizar(dt); return; }
    if (G.fase === "cine") { actualizarCine(dt); actualizarEfectos(dt); actualizarCamara(dt); return; }
    if (pres("KeyC", "Tab")) { G.activo = G.activo === "togo" ? "sasy" : "togo"; SONIDO.sfx("cambiar"); }
    const a = lider(), b = otro();
    if (G.perros.togo.roca) { G.energia -= 14 * dt; if (G.energia <= 0) { G.energia = 0; quitarRoca(G.perros.togo); toast("Sin energía", G.perros.togo.x, G.perros.togo.y - 20, "#ff9"); } }
    else G.energia = Math.min(100, G.energia + 9 * dt);
    for (const p of [a, b]) p.cd = Math.max(0, p.cd - dt);
    controlar(a, dt);
    seguir(b, dt);
    if (pres("KeyE")) interactuar();
    if (pres("KeyQ")) comer();
    if (G.activo !== "togo") G.olfato = false;
    actualizarLimos(dt);
    if (G.fase === "mundo" || G.fase === "topo") { actualizarCameo(dt); actualizarTopo(dt); }
    if (G.fase === "escape") actualizarEscape(dt);
    actualizarMundo(dt);
    actualizarEfectos(dt);
    actualizarCamara(dt);
  }
  function actualizarCamara(dt) {
    const l = lider();
    const f = G.camFija, ox = f ? f.x : l.x, oy = f ? f.y : l.y - 8;
    const tx = clamp(ox - VW / 2, 0, MW * TS - VW), ty = clamp(oy - VH / 2, 0, MH * TS - VH);
    const k = Math.min(1, dt * 7);
    G.cam.x += (tx - G.cam.x) * k; G.cam.y += (ty - G.cam.y) * k;
  }

  // ------------------------------------------------------------------ dibujo
  // Letras: tamaño base 10 (antes 8) para que se lean bien también en pantallas pequeñas.
  function texto(s, x, y, color, tam, alinea) {
    ctx.font = (tam || 10) + "px monospace"; ctx.textBaseline = "top"; ctx.textAlign = alinea || "left";
    ctx.fillStyle = "#000"; ctx.fillText(s, x + 1, y + 1); ctx.fillText(s, x + 1, y); ctx.fillText(s, x, y + 1);
    ctx.fillStyle = color || "#fff"; ctx.fillText(s, x, y);
  }
  function envolver(s, ancho, tam) {
    ctx.font = (tam || 10) + "px monospace";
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
    if (G.ocultaPerros) return;
    const f = p.nombre === "togo" && p.dash > 0 ? p.dashDir : p.facing;
    let vista = "abajo", voltear = false;
    if (f.x !== 0) { vista = "lado"; voltear = f.x < 0; } else if (f.y < 0) vista = "arriba";
    const img = p.roca ? IMG.togo_roca : IMG[p.nombre + (p.rapado > 0 ? "_rapado" : "") + "_" + vista];
    const bob = p.moviendo && !p.roca && Math.floor(G.t * 10) % 2 ? 1 : 0;
    const sx = Math.round(p.x - cx), sy = Math.round(p.y - cy);
    sombra(sx, sy + 1, 6);
    if (G.inv > 0 && Math.floor(G.t * 20) % 2) ctx.globalAlpha = 0.4;
    if (voltear) { ctx.save(); ctx.translate(sx, 0); ctx.scale(-1, 1); ctx.drawImage(img, -8, sy - 14 - bob); ctx.restore(); }
    else ctx.drawImage(img, sx - 8, sy - 14 - bob);
    ctx.globalAlpha = 1;
    if (p.nombre === "togo" && p.dash > 0) { ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(sx + (f.x > 0 ? 8 : f.x < 0 ? -12 : -2), sy - 8 + (f.y > 0 ? 8 : f.y < 0 ? -10 : 0), 4, 4); }
    if (p.mordida > 0) { ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.fillRect(sx + f.x * 11 - 2, sy - 8 + f.y * 9, 5, 5); }
    if (G.activo === p.nombre && G.fase !== "cine") {
      const by = sy - 22 + Math.round(Math.sin(G.t * 6) * 1.5);
      ctx.fillStyle = "#ffe14d"; ctx.beginPath(); ctx.moveTo(sx - 3, by); ctx.lineTo(sx + 3, by); ctx.lineTo(sx, by + 4); ctx.fill();
    }
  }
  function dibujarTopo(tp, cx, cy) {
    const sx = Math.round(tp.x - cx), sy = Math.round(tp.y - cy);
    if (tp.estado === "enterrado") {
      ctx.drawImage(IMG.monticulo, sx - 8, sy - 10 + (Math.floor(G.t * 8) % 2));
      ctx.strokeStyle = "rgba(139,90,43,.6)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(sx, sy, 8 + (G.t * 12) % 6, 3, 0, 0, 6.283); ctx.stroke();
    } else if (tp.estado === "aviso") {
      const k = Math.min(1, tp.t / (tp.fase === 2 ? 0.55 : 0.8));
      ctx.fillStyle = "rgba(90,50,20," + (0.25 + 0.25 * Math.sin(G.t * 30)) + ")"; ctx.beginPath(); ctx.ellipse(sx, sy, 20 * k + 4, 9 * k + 2, 0, 0, 6.283); ctx.fill();
      ctx.strokeStyle = "#ff4d4d"; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(sx, sy, 20, 9, 0, 0, 6.283); ctx.stroke();
      texto("!", sx, sy - 24, "#ff4d4d", 14, "center");
    } else if (tp.estado === "expuesto" || tp.estado === "recupera" || tp.estado === "congelado" || tp.estado === "entrada" || tp.estado === "volando") {
      sombra(sx, sy + 2, 10);
      if (tp.inv > 0 && Math.floor(G.t * 30) % 2) ctx.globalAlpha = 0.45;
      if (tp.estado === "volando") { ctx.save(); ctx.translate(sx, sy - 8); ctx.rotate(G.t * 12); ctx.drawImage(IMG.topo, -12, -12, 24, 24); ctx.restore(); }
      else ctx.drawImage(IMG.topo, sx - 12, sy - 20 + Math.round(Math.sin(G.t * 5)), 24, 24);
      ctx.globalAlpha = 1;
      if (tp.estado === "recupera") texto("ñam ñam", sx, sy - 34, "#9be37a", 10, "center");
      if (tp.fase === 2 && tp.estado === "expuesto") { ctx.fillStyle = "rgba(255,60,60,.8)"; ctx.fillRect(sx - 9, sy - 15, 3, 2); ctx.fillRect(sx + 6, sy - 15, 3, 2); }
    }
  }
  function dibujarRobot(cx, cy) {
    const rb = G.robot;
    if (!rb) return;
    const sx = Math.round(rb.x - cx), sy = Math.round(rb.y - cy);
    sombra(sx, Math.round((G.fase === "cine" && G.cine.id === "final" ? rb.y + 40 : rb.y) - cy) + 2, 16);
    const bob = G.fase === "escape" ? Math.round(Math.sin(G.t * 4) * 1.5) : 0;
    ctx.drawImage(IMG.robot, sx - 24, sy - 46 + bob, 48, 48);
    if (G.fase === "escape") texto("Ale", sx, sy - 60, "#7ee7ff", 10, "center");
  }
  function dibujarMundo() {
    const sh = G.shake > 0 ? { x: Math.round((rnd() - 0.5) * 3 * Math.min(1, G.shake * 4)), y: Math.round((rnd() - 0.5) * 3 * Math.min(1, G.shake * 4)) } : { x: 0, y: 0 };
    const cx = Math.round(G.cam.x) + sh.x, cy = Math.round(G.cam.y) + sh.y;
    dibujarTiles(cx, cy);
    ctx.drawImage(IMG[G.palanca ? "palanca_on" : "palanca_off"], Math.round(G.palancaPos.x - cx - 8), Math.round(G.palancaPos.y - cy - 8));
    for (const s of G.stashes) {
      const sx = Math.round(s.x - cx), sy = Math.round(s.y - cy);
      ctx.drawImage(IMG.monticulo, sx - 8, sy - 10);
      if (s.t > 0) { ctx.fillStyle = "#000"; ctx.fillRect(sx - 6, sy - 15, 12, 3); ctx.fillStyle = "#ffd36b"; ctx.fillRect(sx - 5, sy - 14, Math.round(10 * Math.min(1, s.t / 1.4)), 1); }
    }
    const verSecretos = G.olfato;
    for (const it of G.items) {
      if (it.hecho) continue;
      const cerca = dist(it, G.perros.togo) < 34 || dist(it, G.perros.sasy) < 34;
      if (it.secreto && !verSecretos && !cerca) continue;
      const sx = Math.round(it.x - cx), sy = Math.round(it.y - cy + Math.sin(G.t * 4 + it.x) * 1.2);
      ctx.drawImage(IMG[it.tipo === "hueso" ? "hueso" : "corazon_oro"], sx - 8, sy - 12);
      if (it.secreto) { ctx.fillStyle = "rgba(255,255,160," + (0.4 + Math.sin(G.t * 8) * 0.3) + ")"; ctx.fillRect(sx - 1, sy - 14, 2, 2); }
    }
    // rocas que caen durante la huida
    if (G.escape) for (const r of G.escape.rocas) {
      const sx = Math.round(r.x - cx), sy = Math.round(r.y - cy);
      if (!r.cayo) {
        const k = 1 - Math.max(0, r.t) / 0.9;
        ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(sx, sy, 4 + 9 * k, 2 + 4 * k, 0, 0, 6.283); ctx.fill();
        ctx.strokeStyle = "#ff4d4d"; ctx.beginPath(); ctx.ellipse(sx, sy, 13, 6, 0, 0, 6.283); ctx.stroke();
        const caida = (1 - k) * 90;
        ctx.fillStyle = "#8f8aa8"; ctx.beginPath(); ctx.arc(sx, sy - caida, 6, 0, 6.283); ctx.fill();
        ctx.fillStyle = "#b7b3cc"; ctx.fillRect(sx - 3, sy - caida - 3, 3, 2);
      } else { ctx.fillStyle = "#4a4764"; ctx.beginPath(); ctx.ellipse(sx, sy, 8, 4, 0, 0, 6.283); ctx.fill(); }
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
    if (G.cameo) {
      const c = G.cameo, sx = Math.round(c.x - cx), sy = Math.round(c.y - cy), k = c.sale ? Math.max(0, 1 - c.t / 0.8) : 1;
      ents.push({ y: c.y, f: () => { ctx.drawImage(IMG.monticulo, sx - 8, sy - 10); ctx.save(); ctx.beginPath(); ctx.rect(sx - 14, sy - 30, 28, 30); ctx.clip();
        ctx.drawImage(IMG.topo, sx - 12, sy - 20 + Math.round((1 - k) * 16), 24, 24); ctx.restore(); } });
    }
    ents.push({ y: G.perros.togo.y, f: () => dibujarPerro(G.perros.togo, cx, cy) });
    ents.push({ y: G.perros.sasy.y, f: () => dibujarPerro(G.perros.sasy, cx, cy) });
    if (G.ale && G.ale.vis) ents.push({ y: G.ale.y, f: () => {
      const a = G.ale, sx = Math.round(a.x - cx), sy = Math.round(a.y - cy), paso = a.moviendo && Math.floor(G.t * 10) % 2 ? 1 : 0;
      sombra(sx, sy + 1, 6);
      ctx.save(); ctx.translate(sx, 0); ctx.scale(a.dir < 0 ? -1 : 1, 1); ctx.drawImage(IMG.ale_lado, -8, sy - 14 - paso); ctx.restore();
    } });
    if ((G.fase === "topo" || (G.fase === "cine" && G.topo.estado !== "fuera")) && G.topo.estado !== "oculto") ents.push({ y: G.topo.y, f: () => dibujarTopo(G.topo, cx, cy) });
    if (G.robot) ents.push({ y: G.robot.y + 1, f: () => dibujarRobot(cx, cy) });
    if (G.ian.visible) ents.push({ y: G.ian.y, f: () => {
      const sx = Math.round(G.ian.x - cx), sy = Math.round(G.ian.y - cy);
      ctx.globalAlpha = G.ian.alpha; sombra(sx, sy + 2, 10);
      ctx.drawImage(IMG.ian, sx - 12, sy - 26 + Math.round(Math.sin(G.t * 3) * 1.5), 24, 24); ctx.globalAlpha = 1;
    } });
    ents.sort((a, b) => a.y - b.y).forEach(e => e.f());
    for (const p of G.particulas) { ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x - cx), Math.round(p.y - cy), 2, 2); }
    for (const t of G.textos) texto(t.texto, Math.round(t.x - cx), Math.round(t.y - cy), t.color, 9, "center");
  }
  function pistaActual() {
    const l = lider(), tx = l.x / TS;
    if (G.fase === "escape") return "¡Corran al robot de Ale, al norte! Esquiven las rocas.";
    if (G.fase === "topo") return G.topo.fase === 2 ? "¡El topo es muy resistente! ¡Aguanten!" : "Cabezazo al topo cuando salga. K: Roca si te va a golpear.";
    if (tx < 19 && mapa[25][19] === "R") return "J: cabezazo de Togo. Rompe la roca del camino.";
    if (!G.palanca && tx > 24 && tx < 41) return G.puertaAbierta ? "Sasy (C): pasa la puerta y tira la palanca (E)." : "Togo en Roca (K) sobre la placa. F: olfato.";
    if (tx > 41) return "Sasy: K esconde un hueso. Togo: F huele secretos.";
    return "";
  }
  function dibujarHud() {
    for (let i = 0; i < G.maxCorazones; i++) ctx.drawImage(IMG[i < G.corazones ? (i >= 5 ? "corazon_oro" : "corazon") : "corazon_vacio"], 3 + i * 12, 2, 14, 14);
    ctx.fillStyle = "#000"; ctx.fillRect(4, 18, 52, 6); ctx.fillStyle = "#2a2740"; ctx.fillRect(5, 19, 50, 4);
    ctx.fillStyle = G.perros.togo.roca ? "#b7b3cc" : "#4cc9f0"; ctx.fillRect(5, 19, Math.round(50 * G.energia / 100), 4);
    texto("ENERGÍA", 60, 17, "#cfe", 9);
    ctx.drawImage(IMG.hueso, 0, 25, 14, 14); texto("x" + G.huesos, 15, 27, "#ffe9a8", 10);
    for (const [i, n] of ["togo", "sasy"].entries()) {
      const x = VW - 40 + i * 20, act = G.activo === n, p = G.perros[n];
      ctx.fillStyle = act ? "rgba(255,225,77,.85)" : "rgba(0,0,0,.45)"; ctx.fillRect(x - 1, 3, 18, 18);
      ctx.fillStyle = "#1d1b2b"; ctx.fillRect(x, 4, 16, 16);
      ctx.drawImage(IMG[(n === "togo" && p.roca) ? "togo_roca" : n + (p.rapado > 0 ? "_rapado" : "") + "_abajo"], x, 4);
    }
    const tp = G.topo;
    if (G.fase === "topo" && tp.estado !== "entrada" && tp.estado !== "congelado") {
      ctx.fillStyle = "#000"; ctx.fillRect(122, 3, 100, 9); ctx.fillStyle = "#3b2a1c"; ctx.fillRect(123, 4, 98, 7);
      ctx.fillStyle = tp.vul ? "#ffe14d" : "#c98d50"; ctx.fillRect(123, 4, Math.round(98 * tp.hp / tp.max), 7);
      texto("TOPO", 118, 2, "#e8c9a0", 10, "right");
    }
    if (G.fase === "escape" && G.escape) {
      const resto = Math.max(0, Math.ceil(G.escape.limite - G.escape.t));
      texto("¡HUYAN!  " + resto + " s", 160, 24, resto <= 8 && Math.floor(G.t * 4) % 2 ? "#fff" : "#ff5d5d", 14, "center");
      const rb = G.robot, l = lider(), a = Math.atan2(rb.y - l.y, rb.x - l.x);   // flecha hacia el robot
      const ax = 160 + Math.cos(a) * 60, ay = 90 + Math.sin(a) * 46;
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(a); ctx.fillStyle = "#7ee7ff"; ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-4, -5); ctx.lineTo(-4, 5); ctx.fill(); ctx.restore();
    }
    const pista = pistaActual();
    if (pista && !G.dialogo) {
      const lineas = envolver(pista, 292, 10), h = lineas.length * 12 + 4, y = VH - h - 2;
      ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(10, y, 300, h);
      lineas.forEach((s, i) => texto(s, 160, y + 2 + i * 12, "#fff", 10, "center"));
    }
    if (SONIDO.silencio) texto("🔇", VW - 14, 26, "#fff", 10);
  }
  function dibujarEfectosPantalla() {
    if (G.noche > 0) { ctx.fillStyle = "rgba(12,16,60," + G.noche + ")"; ctx.fillRect(0, 0, VW, VH); }
    if (G.destruccion > 0) {
      ctx.fillStyle = "rgba(150,30,0," + (0.12 + 0.12 * G.destruccion) + ")"; ctx.fillRect(0, 0, VW, VH);
      ctx.strokeStyle = "rgba(20,0,0," + (0.5 * G.destruccion) + ")"; ctx.lineWidth = 1;
      for (let i = 0; i < 7; i++) {                          // grietas del planeta
        let x = (i * 53) % VW, y = (i * 29) % VH;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 6 * G.destruccion + 1; k++) { x += ((i + k) % 3 - 1) * 14; y += 9 + ((i * 7 + k) % 5) * 3; ctx.lineTo(x, y); }
        ctx.stroke();
      }
    }
    if (G.flash > 0) { ctx.fillStyle = "rgba(255,255,255," + Math.min(1, G.flash) + ")"; ctx.fillRect(0, 0, VW, VH); }
    if (G.fundido > 0) { ctx.fillStyle = "rgba(0,0,0," + G.fundido + ")"; ctx.fillRect(0, 0, VW, VH); }
    if (G.barras > 0.01) {                                   // barras negras de cine
      const h = Math.round(22 * G.barras);
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, VW, h); ctx.fillRect(0, VH - h, VW, h);
      if (G.cine && G.cine.id === "intro" && !G.dialogo) texto("Esc: saltar", VW - 6, 6, "#9ab", 9, "right");
    }
  }
  function dibujarDialogo() {
    const d = G.dialogo, linea = d.lineas[d.i];
    const y0 = (G.cine && G.cine.id === "ale") || (G.fase === "montana" && MONT.M && MONT.M.sub === "refugio") ? 24 : 108;   // en la escena de Ale la acción queda abajo: el cuadro sube
    ctx.fillStyle = "rgba(10,8,22,.94)"; ctx.fillRect(6, y0, 308, 68);
    ctx.strokeStyle = "#8fa5ff"; ctx.lineWidth = 1; ctx.strokeRect(6.5, y0 + 0.5, 307, 67);
    const col = { Togo: "#ffcf8a", Sasy: "#ff9ec5", Ian: "#c9a6ff", Ale: "#7ee7ff", Topo: "#d9a05b", Laska: "#9fd8ff" }[linea.q] || "#bcd";
    if (linea.q) texto(linea.q, 14, y0 + 3, col, 11);
    const s = linea.t.slice(0, Math.floor(d.cn));
    const total = envolver(linea.t, 290, 10);
    let usado = 0;
    total.forEach((ln, i) => { const parte = s.slice(usado, usado + ln.length); usado += ln.length + 1; texto(parte, 14, y0 + 18 + i * 12, "#fff", 10); });
    if (d.cn >= linea.t.length && Math.floor(G.t * 3) % 2) texto("▼", 302, y0 + 54, "#8fa5ff", 10);
  }
  function dibujarTitulo() {
    const g = ctx.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, "#1b2a49"); g.addColorStop(1, "#2f5d3a");
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    for (let i = 0; i < 40; i++) { ctx.fillStyle = "rgba(255,255,255," + (0.3 + ((i * 37) % 7) / 12) + ")"; ctx.fillRect((i * 83) % VW, (i * 41) % 90, 1, 1); }
    for (let x = 0; x < VW; x += 16) ctx.drawImage(IMG.tile_arbol, x, 128), ctx.drawImage(IMG.tile_arbol, x - 8, 142);
    for (let x = 0; x < VW; x += 16) ctx.drawImage(IMG.tile_pasto, x, 158);
    texto("TOGO Y SASY", 160, 14, "#ffd36b", 28, "center");
    texto("Una aventura kanichi", 160, 46, "#cfe", 11, "center");
    const by = Math.round(Math.sin(G.t * 4) * 2);
    ctx.drawImage(IMG.togo_lado, 118, 92 + by, 32, 32); ctx.drawImage(IMG.sasy_lado, 160, 92 - by, 32, 32);
    if (Math.floor(G.t * 2) % 2) texto("Pulsa Enter o toca la pantalla", 160, 64, "#fff", 11, "center");
    texto("Mover: flechas/WASD · J: atacar · K: poder", 160, 131, "#fff", 9, "center");
    texto("C: cambiar · E: acción · F: olfato · Q: comer", 160, 142, "#fff", 9, "center");
    texto("P: pausa · M: sonido · 2: Mundo 2 (montaña)", 160, 153, "#fff", 9, "center");
    texto("3: Mundo 2 con cámara (objetos rojos)", 160, 164, "#ffe9a8", 9, "center");
  }
  // pantalla previa del control por cámara
  function dibujarCalibracion() {
    const g = ctx.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, "#161c1a"); g.addColorStop(1, "#262c26"); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    texto("JUGAR CON LA CÁMARA", 160, 5, "#ffe9a8", 14, "center");
    texto("Sostén un objeto ROJO en cada mano", 160, 22, "#fff", 10, "center");
    CAM.dibujarVista(ctx, 8, 38, 144, 108);
    const x0 = 164;
    texto("Sube y baja las manos", x0, 40, "#9eff9e", 9); texto("como si corrieras: avanzas", x0, 50, "#cfe", 9);
    texto("Inclínalas a un lado", x0, 66, "#9eff9e", 9); texto("para ir a un lado u otro", x0, 76, "#cfe", 9);
    texto("Las dos manos arriba", x0, 92, "#9eff9e", 9); texto("= poder (tecla K)", x0, 102, "#cfe", 9);
    texto("La imagen no sale de tu equipo", x0, 118, "#8aa", 8);
    let msg, col = "#ffe9a8";
    if (CAM.estado === "error") { msg = CAM.msg; col = "#ff9e9e"; }
    else if (CAM.estado === "pidiendo") msg = "Permite el acceso a la cámara...";
    else if (CAM.manos.length >= 2) { msg = "¡Listo! Empezando..."; col = "#7dff9a"; }
    else if (CAM.manos.length === 1) msg = "Veo un objeto rojo, falta otro";
    else msg = "No veo objetos rojos: acércalos a la cámara";
    texto(msg, 160, 153, col, 9, "center");
    const pie = CAM.estado === "error" ? "Enter: jugar con teclado · Esc: volver" : "Enter: empezar ya · Esc: volver";
    texto(pie, 160, 166, "#9ab", 8, "center");
  }
  // vista pequeña de la cámara mientras corres
  function dibujarCamaraJuego() {
    CAM.dibujarVista(ctx, 140, 15, 40, 30);
    ctx.fillStyle = "#000"; ctx.fillRect(140, 47, 40, 4); ctx.fillStyle = CAM.avanza > 0 ? "#7dff9a" : "#667"; ctx.fillRect(141, 48, Math.round(38 * CAM.ritmo), 2);
    if (CAM.sinManos > 1 && !G.dialogo) texto("¡Muestra tus objetos rojos!", 160, 56, "#ffb3b3", 9, "center");
  }
  function dibujarFinMontana() {
    const f = G.finMontana;
    ctx.fillStyle = "#0f1224"; ctx.fillRect(0, 0, VW, VH);
    for (let i = 0; i < 40; i++) { ctx.fillStyle = "rgba(255,255,255," + (0.2 + ((i * 37) % 7) / 12) + ")"; ctx.fillRect((i * 83) % VW, (i * 41) % 70, 1, 1); }
    texto("¡Fin de la versión 3!", 160, 8, "#ffd36b", 18, "center");
    texto(f.gano ? "¡Ganaron la carrera y la mejor cama junto al fuego!" : "Laska ganó esta vez... pero pasaron la noche a salvo.", 160, 32, f.gano ? "#9eff9e" : "#ffb0b0", 9, "center");
    const seg = n => (n == null ? "—" : n.toFixed(1) + " s");
    const dif = f.tJug != null && f.tLas != null ? Math.abs(f.tJug - f.tLas) : null;
    const filas = [["Carrera", f.gano ? "Ganada" : "Perdida"], ["Tu tiempo a la cima", seg(f.tJug)], ["Tiempo de Laska", seg(f.tLas)],
      [f.gano ? "Ventaja sobre Laska" : "Laska te sacó", seg(dif)], ["Golpes (rocas y ramas)", f.golpes], ["Caídas al precipicio", f.caidas || 0], ["Huesos recogidos", f.huesos + " de 14"]];
    filas.forEach(([a, b], i) => { texto(a, 40, 46 + i * 11, "#fff", 10); texto(String(b), 280, 46 + i * 11, "#ffe9a8", 10, "right"); });
    ctx.drawImage(IMG.togo_abajo, 100, 150, 24, 24); ctx.drawImage(IMG.laska_abajo, 148, 150, 24, 24); ctx.drawImage(IMG.sasy_abajo, 196, 150, 24, 24);
    if (Math.floor(G.t * 2) % 2) texto("Enter: revancha con Laska", 160, 128, "#8fa5ff", 10, "center");
    texto("T: volver al título", 160, 139, "#aab", 9, "center");
  }
  function dibujarFin() {
    if (G.finMontana) { dibujarFinMontana(); return; }
    ctx.fillStyle = "#14101f"; ctx.fillRect(0, 0, VW, VH);
    texto("¡Fin de la versión 2!", 160, 8, "#ffd36b", 18, "center");
    texto("Ale los salvó y escaparon del planeta destruido por Ian.", 160, 32, "#cfe", 9, "center");
    texto("Siguen los mundos: la montaña Pico Tormenta los espera.", 160, 44, "#fff", 9, "center");
    const m = Math.floor(G.tiempo / 60), s = Math.floor(G.tiempo % 60);
    const filas = [["Tiempo", m + " min " + s + " s"], ["Limos vencidos", G.stats.limos + " de " + G.limos.filter(l => l.id < 100).length], ["Huesos escondidos por Sasy", G.stats.escondidos],
      ["Provisiones que Togo se comió", G.stats.robadas], ["Corazones", G.maxCorazones], ["Veces que se rindieron", G.stats.muertes]];
    filas.forEach(([a, b], i) => { texto(a, 40, 64 + i * 13, "#fff", 10); texto(String(b), 280, 64 + i * 13, "#ffe9a8", 10, "right"); });
    ctx.drawImage(IMG.togo_abajo, 118, 150, 24, 24); ctx.drawImage(IMG.ale_abajo, 148, 150, 24, 24); ctx.drawImage(IMG.sasy_abajo, 178, 150, 24, 24);
    if (Math.floor(G.t * 2) % 2) texto("Enter: Mundo 2 (la montaña)", 160, 138, "#8fa5ff", 10, "center");
    texto("T: volver al título", 160, 128, "#aab", 9, "center");
  }
  function dibujar() {
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, VW, VH);
    if (G.estado === "titulo") { dibujarTitulo(); return; }
    if (G.estado === "fin") { dibujarFin(); return; }
    if (G.estado === "camara") { dibujarCalibracion(); return; }
    if (G.fase === "montana") { MONT.dibujar(); if (CAM.activa) dibujarCamaraJuego(); }
    else { dibujarMundo(); dibujarEfectosPantalla(); if (G.fase !== "cine") dibujarHud(); }
    if (G.dialogo) dibujarDialogo();
    if (G.pausa) { ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(0, 0, VW, VH); texto("PAUSA", 160, 76, "#fff", 18, "center"); texto("P para seguir", 160, 100, "#cfe", 10, "center"); }
    if (G.estado === "muerte") {
      ctx.fillStyle = "rgba(20,0,10,.75)"; ctx.fillRect(0, 0, VW, VH);
      texto(G.msgMuerte || "Se acabaron los corazones", 160, 64, "#ff9ec5", 14, "center");
      texto("Enter: intentarlo otra vez", 160, 90, "#fff", 10, "center");
      texto("desde el último punto", 160, 103, "#fff", 10, "center");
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
    actualizar(dt); dibujar(); pulsada.clear(); CAM.pulsada.clear();
    requestAnimationFrame(bucle);
  }

  // Mundo 2 (montana.js): se le pasa lo que necesita del juego
  const MONT = window.crearMontana({
    ctx, VW, VH, IMG, texto, SONIDO, pres, mantiene, decir, clamp, getG: () => G,
    terminar(res) { SONIDO.viento(0); G.finMontana = res; G.estado = "fin"; G.t = 0; SONIDO.sfx("victoria"); },
  });
  function iniciarMontana(conCamara) {
    nuevoJuego(); if (!conCamara) CAM.apagar();
    G.estado = "juego"; G.fase = "montana"; G.t = 0;
    MONT.iniciar();
  }

  nuevoJuego();
  window.JUEGO = {
    iniciarMontana, get MONT() { return MONT; }, CAM,
    get G() { return G; }, mapa, TS, MW, MH, PLACA, ARENA, solido, actualizar, dibujar, nuevoJuego, celda, dist,
    teclas: { abajo, pulsada }, imagenes: IMG,
    paso(n, dt) { for (let i = 0; i < n; i++) { actualizar(dt || 1 / 60); pulsada.clear(); CAM.pulsada.clear(); } },
  };
  cargar().then(() => {
    window.JUEGO.listo = true;
    if (!TEST) requestAnimationFrame(bucle);
    document.dispatchEvent(new Event("juego-listo"));
  }).catch(e => { document.body.insertAdjacentHTML("beforeend", "<p style='color:#fff;position:fixed;top:8px;left:8px'>" + e.message + "</p>"); });
})();
