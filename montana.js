// montana.js — Mundo 2: «Pico Tormenta». Carrera de Togo y Sasy contra Laska, la husky, hasta la cima;
// después se lanzan en una canasta por un cable hasta el refugio donde pasan la noche.
// La carrera se ve desde atrás del perro (pseudo-3D de carretera, como los juegos de carreras clásicos):
// una senda angosta sobre una cresta, con bordes rojo y blanco, abismo de nubes, rayos y la meta al fondo.
// Todo el arte es procedural (canvas) salvo los sprites de los perros; sin librerías ni imágenes externas.
// juego.js la crea con  crearMontana({...})  y le pasa lo que necesita (dibujo, teclas, diálogos).
(function () {
  "use strict";

  window.crearMontana = function (api) {
    const { ctx, VW, VH, IMG, texto, SONIDO, pres, mantiene, decir, getG, clamp, terminar } = api;

    // ---------------------------------------------------------------- constantes
    const LARGO = 2400;            // la salida está en y = LARGO y la cima arriba (y decrece al subir)
    const META = 170;              // línea de meta (y)
    const TOPE = 58;               // hasta dónde llega el perro en la meseta (junto a la canasta)
    const FIN = 38;                // fin de la plataforma (más allá, el vacío)
    const CANASTA = { x: 0, y: 50 };
    const VIAJE = 11;              // segundos que dura el viaje en canasta
    // proyección pseudo-3D
    const K = 60;                  // unidades de pista por unidad de juego
    const SEGL = 200;              // largo de un segmento de pista
    const ROADW = 900;             // medio ancho de la senda
    const HALF = 100;              // medio ancho de la senda en unidades de juego (x va de -HALF a HALF)
    const CAMH = 1400, CAMD = 0.84, HOR = 60, NDRAW = 130;
    const PDZ = CAMH * CAMD;       // distancia de la cámara al perro
    const W0 = CAMD / PDZ * ROADW * VW / 2;      // medio ancho de la senda (px) a la altura del perro
    const lerp = (a, b, t) => a + (b - a) * t;
    const suave = t => t * t * (3 - 2 * t);
    const hash = (a, b) => { let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const rgb = (r, g, b) => "rgb(" + (r | 0) + "," + (g | 0) + "," + (b | 0) + ")";
    const mezcla = (c, f, a) => rgb(c[0] + (f[0] - c[0]) * a, c[1] + (f[1] - c[1]) * a, c[2] + (f[2] - c[2]) * a);

    let M = null;                  // estado de la montaña (se crea en iniciar)
    let R = Math.random;           // aleatorio repetible (se reemplaza en iniciar)

    // ---------------------------------------------------------------- pista
    function construirPista(hielos, nieves) {
      const segs = [], total = Math.ceil(LARGO * K / SEGL) + NDRAW + 10;
      for (let i = 0; i <= total; i++) {
        const d = i * SEGL / K, y = LARGO - d, p = clamp(d / (LARGO - META), 0, 1);
        let curve = (Math.sin(i / 27) * 3.6 + Math.sin(i / 11 + 1.3) * 2.0) * (0.6 + 0.9 * p);
        if (y < META + 60) curve *= clamp((y - META) / 60, 0, 1);          // recta final
        if (i < 14) curve *= i / 14;                                       // arranque recto
        const sube = suave(clamp((p - 0.28) / 0.72, 0, 1)) * 13000;           // la cresta sube hacia la cima
        const loma = (Math.sin(i / 20) * 1300 + Math.sin(i / 8 + 2) * 300) * (0.4 + 0.6 * p) * (1 - suave(clamp((p - 0.93) / 0.07, 0, 1)));
        segs.push({ i, z1: i * SEGL, z2: (i + 1) * SEGL, y1: sube + loma, y2: 0, curve, y, plat: y <= META, vacio: y < FIN, parches: [] });
      }
      for (let i = 0; i < total; i++) segs[i].y2 = segs[i + 1].y1;
      segs[total].y2 = segs[total].y1;
      // hielo y nieve honda: franjas elípticas sobre la senda
      const poner = (lista, tipo) => {
        for (const h of lista) {
          const i0 = Math.floor((LARGO - (h.y + h.ry)) * K / SEGL), i1 = Math.ceil((LARGO - (h.y - h.ry)) * K / SEGL);
          for (let i = i0; i <= i1; i++) {
            const sg = segs[i]; if (!sg) continue;
            const f = 1 - ((sg.y - h.y) / h.ry) ** 2; if (f <= 0) continue;
            const a = Math.sqrt(f) * h.rx;
            sg.parches.push({ u0: (h.x - a) / HALF, u1: (h.x + a) / HALF, tipo });
          }
        }
      };
      poner(hielos, "hielo"); poner(nieves, "nieve");
      return segs;
    }
    function segEn(z) { return M.segs[clamp(Math.floor(z / SEGL), 0, M.segs.length - 1)]; }
    function elevEn(z) { const sg = segEn(z); return lerp(sg.y1, sg.y2, clamp((z - sg.z1) / SEGL, 0, 1)); }

    // ---------------------------------------------------------------- creación
    function iniciar() {
      const G = getG();
      let s = 2026; R = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
      G.energia = 100; G.destruccion = 0; G.noche = 0; G.fundido = 0; G.flash = 0; G.shake = 0; G.camFija = null;
      const hielos = [], nieves = [], huesos = [], copos = [], decor = [], esc = [];
      for (let y = LARGO - 300; y > META + 60; y -= 170 + R() * 80) {
        if (R() < 0.7) hielos.push({ x: (R() - 0.5) * 110, y, rx: 34 + R() * 20, ry: 20 + R() * 10 });
        const y2 = y - 95 - R() * 20;
        if (R() < 0.6) nieves.push({ x: (R() - 0.5) * 110, y: y2, rx: 30 + R() * 18, ry: 18 + R() * 8 });
      }
      for (let i = 0; i < 14; i++) {
        const y = LARGO - 150 - i * ((LARGO - META - 320) / 13);
        huesos.push({ x: (R() - 0.5) * 150, y, hecho: false });
      }
      for (let i = 0; i < 160; i++) copos.push({ x: R() * VW, y: R() * VH, s: 0.6 + R() * 0.8 });
      for (let i = 0; i < 60; i++) esc.push({ x: R() * VW, y: R() * VH, s: R() });
      // decorado: banderas rojas, picos de roca y pinos a los lados de la cresta
      for (let d = 30; d < LARGO - 30; d += 22) {
        const y = LARGO - d;
        decor.push({ z: d * K, lat: (Math.floor(d / 22) % 2 ? 1 : -1) * 1.2, tipo: "bandera", y });
        for (let k = 0; k < 2; k++) decor.push({ z: (d + k * 11) * K, lat: (R() < 0.5 ? -1 : 1) * (1.5 + R() * 2.6), tipo: "pico", v: R(), y: y - k * 11 });
      }
      for (let d = 40; d < LARGO * 0.62; d += 17) if (R() < 0.75) decor.push({ z: d * K, lat: (R() < 0.5 ? -1 : 1) * (1.26 + R() * 0.4), tipo: "pino", v: R(), y: LARGO - d });
      decor.sort((a, b) => a.z - b.z);
      const y0 = LARGO - 34;
      M = {
        sub: "previa", t: 0, t0: G.t, segs: construirPista(hielos, nieves), pr: [], bgX: 0,
        j: { x: -18, y: y0, vx: 0, vy: 0, stun: 0, boost: 0, rafaga: 0, cdr: 0, roca: false, moviendo: false },
        par: { x: -34, y: y0 + 16 },
        laska: { x: 22, y: y0 - 2, stun: 0, vx: 0, llego: false },
        rocas: [], huesos, hielos, nieves, copos, esc, brumaX: 0, decor, part: [],
        viento: { estado: "calma", t: 0, sig: 6, dir: 1, w: 0, k: 1 }, caidas: 0,
        rayo: { sig: 9, flash: 0, bolt: null, boltT: 0, trueno: -1 },
        sigRoca: 3, sigTropiezo: 11, cuenta: 3.99, ultimoN: 0,
        shake: 0, aviso: null, vel: 0,
        ganador: null, tJug: null, tLas: null, golpes: 0, nHuesos: 0,
        cine: null, cineHecho: false,
        puedeCanasta: false, dichoCima: false, dichoLaska: false, viaje: null, refugio: null, oscuro: 0, fade: 0,
      };
      M.bolts = [0, 1, 2].map(() => ({ gap: 0.2 + R() * 1.6, dur: 0, pts: null }));
      G.fase = "montana";
      decir([
        { q: "", t: "Mundo 2: Pico Tormenta. Una tormenta enorme está a punto de caer sobre la montaña." },
        { q: "Laska", t: "¡Hola, kanichis! Soy Laska, la husky más rápida del pico. Arriba hay una canasta que cruza el abismo hasta el refugio: ahí pasaremos la noche." },
        { q: "Laska", t: "El que llegue primero a la cima se queda con la mejor cama junto al fuego. ¿Una carrera?" },
        { q: "Togo", t: "¡Acepto! Si el viento sopla fuerte, me vuelvo roca." },
        { q: "Sasy", t: "Yo corro más rápido. Cuidado con las rocas, el hielo y la nieve honda. ¡Y los huesos del camino son energía!" },
        { q: "Laska", t: "¡A sus puestos! Tres... dos... uno..." },
      ], () => { M.sub = "cuenta"; });
    }

    // ---------------------------------------------------------------- terreno
    const sobreElipse = (e, h) => ((e.x - h.x) / h.rx) ** 2 + ((e.y - h.y) / h.ry) ** 2 < 1;
    const enHielo = e => M.hielos.some(h => sobreElipse(e, h));
    const enNieve = e => M.nieves.some(h => sobreElipse(e, h));
    const progreso = () => clamp(1 - (M.j.y - META) / (LARGO - META), 0, 1);   // 0 salida .. 1 cima
    const toast = (s, color, seg) => { M.aviso = { s, color: color || "#fff", t: seg || 1.6 }; };

    // ---------------------------------------------------------------- actualización
    function actualizar(dt) {
      if (!M) iniciar();
      const G = getG();
      M.shake = Math.max(0, M.shake - dt);
      if (M.aviso) { M.aviso.t -= dt; if (M.aviso.t <= 0) M.aviso = null; }
      const sub = M.sub;
      if (sub === "previa") return;
      if (sub === "canasta") { viajeEnCanasta(dt); return; }
      if (sub === "refugio") { actualizarRefugio(dt); return; }
      if (sub === "cuenta") {
        M.cuenta -= dt;
        const n = Math.ceil(M.cuenta);
        if (n !== M.ultimoN && n >= 1) { M.ultimoN = n; SONIDO.sfx("cuenta"); }
        if (M.cuenta <= 0) { M.sub = "carrera"; M.t = 0; SONIDO.sfx("ya"); toast("¡YA!", "#ffe14d", 1.2); }
        clima(dt, false); copos(dt); SONIDO.viento(0.25);
        return;
      }
      // cinemática del último tramo: la carrera se congela unos segundos
      if (M.cine) {
        const antes = M.cine.t; M.cine.t += dt;
        SONIDO.viento(0.9);
        for (const T of [0.2, 1.7, 3.1]) if (antes < T && M.cine.t >= T) lanzarRayo(true);
        const rz = M.rayo; rz.flash = Math.max(0, rz.flash - dt * 2.6); rz.boltT = Math.max(0, rz.boltT - dt);
        if (rz.trueno >= 0) { rz.trueno -= dt; if (rz.trueno < 0) { SONIDO.sfx("trueno"); M.shake = Math.max(M.shake, 0.3); } }
        copos(dt); rayosDeFondo(dt);
        if (M.cine.t > 4.6 || (M.cine.t > 1.2 && pres("Enter", "Space", "KeyE", "KeyJ"))) M.cine = null;
        return;
      }
      // carrera y cima
      M.t += dt;
      const j = M.j;
      if (pres("KeyC", "Tab") && j.stun <= 0) { G.activo = G.activo === "togo" ? "sasy" : "togo"; SONIDO.sfx("cambiar"); j.roca = false; }
      clima(dt, sub === "carrera");
      jugador(dt);
      laska(dt);
      for (const r of M.rocas) {
        r.t -= dt;
        const tipo = r.tipo || "roca";
        if (r.t <= 0 && !r.cayo) {
          r.cayo = true; r.cd = 0; r.cdL = 0;
          if (tipo === "roca") {
            r.post = 0.3; SONIDO.sfx("impacto"); M.shake = Math.max(M.shake, 0.15);
            chispas(r.x, r.y, "#9aa0b4", 9);
            if (dist(j, r) < 15) golpeJugador(r);
            if (dist(M.laska, r) < 15 && M.laska.stun <= 0) { M.laska.stun = 1.1; toast("¡Laska esquivó mal!", "#9fd8ff", 1.2); }
          } else {
            r.post = tipo === "rama" ? 7 : 9; SONIDO.sfx(tipo === "rama" ? "impacto" : "roca"); M.shake = Math.max(M.shake, tipo === "rama" ? 0.15 : 0.3);
            chispas(r.x, r.y, "#8a6a3a", 10);
          }
        }
        if (r.cayo && tipo !== "roca") {                       // ramas y troncos caídos: estorban en la senda
          r.cd = Math.max(0, r.cd - dt); r.cdL = Math.max(0, r.cdL - dt);
          if (r.cd <= 0 && choca(j, r)) golpeObstaculo(r);
          if (r.cdL <= 0 && M.laska.stun <= 0 && !M.laska.llego && choca(M.laska, r)) { M.laska.stun = 0.9; r.cdL = 2; if (Math.abs(M.laska.y - j.y) < 160) toast("¡Laska tropezó!", "#9fd8ff", 1.2); }
        }
        if (r.cayo) r.post -= dt;
      }
      M.rocas = M.rocas.filter(r => !r.cayo || r.post > 0);
      for (const h of M.huesos) {
        if (!h.hecho && dist(j, h) < 11) {
          h.hecho = true; M.nHuesos++; G.energia = Math.min(100, G.energia + 25); j.boost = 2;
          SONIDO.sfx("recoger"); chispas(h.x, h.y, "#ffe9a8", 8);
        }
      }
      for (const p of M.part) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.h += p.vh * dt; p.vh -= 140 * dt; if (p.h < 0) { p.h = 0; p.vh *= -0.3; } }
      M.part = M.part.filter(p => p.t > 0);
      copos(dt);
      // el fondo se desplaza con las curvas
      M.vel = clamp(-j.vy / 54, 0, 2.5);
      M.bgX += segEn((LARGO - j.y) * K).curve * M.vel * dt * 26;
      // el último tramo (10 % final de la subida): cinemática
      if (sub === "carrera" && !M.cineHecho && progreso() >= 0.9) {
        M.cineHecho = true; M.cine = { t: 0 };
        SONIDO.sfx("trueno");
      }
      // llegadas
      if (sub === "carrera" && j.y <= META) llegaJugador();
      if (!M.laska.llego && M.laska.y <= META) llegaLaska();
      // la cima: la canasta
      if (M.sub === "cima" && M.puedeCanasta && pres("KeyE") && dist(j, CANASTA) < 36 && !G.dialogo) iniciarViaje();
      SONIDO.viento(0.3 + 0.55 * progreso() + 0.2 * M.viento.w);
    }

    function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
    function chispas(x, y, color, n) {
      for (let i = 0; i < n; i++) {
        const a = R() * 6.283, v = 15 + R() * 40;
        M.part.push({ x, y, h: 2, vx: Math.cos(a) * v * 0.6, vy: Math.sin(a) * v * 0.3, vh: 30 + R() * 50, t: 0.4 + R() * 0.3, c: color });
      }
    }
    function lanzarRayo(fuerte) {
      const Rz = M.rayo;
      Rz.flash = 1; Rz.boltT = fuerte ? 0.5 : 0.3; Rz.trueno = 0.25 + R() * 0.7;
      const trazo = (x0, y0, yf, dx) => { const pts = [[x0, y0]]; let x = x0, y = y0; while (y < yf) { y += 7 + R() * 9; x += dx + (R() - 0.5) * 22; pts.push([x, y]); } return pts; };
      const bolts = [];
      for (let n = 0; n < (progreso() > 0.5 && R() < 0.5 ? 2 : 1); n++) {
        const main = trazo(30 + R() * (VW - 60), 0, fuerte ? HOR + 14 : 70 + R() * 50, 0); bolts.push(main);
        for (let k = 0; k < 3; k++) { const i = 1 + Math.floor(R() * (main.length - 2)), [x0, y0] = main[i]; bolts.push(trazo(x0, y0, y0 + 25 + R() * 35, (R() < 0.5 ? -1 : 1) * (6 + R() * 6))); }
      }
      Rz.bolt = bolts;
    }

    // rayos de fondo: tres "ranuras" que se encienden y apagan sin parar, para una tormenta que no da respiro
    function rayosDeFondo(dt) {
      const p = progreso();
      M.bolts.forEach((b, i) => {
        if (b.dur > 0) { b.dur -= dt; return; }
        b.gap -= dt * (0.6 + 1.3 * p);
        if (b.gap > 0) return;
        b.gap = 0.5 + R() * 2.2; b.dur = 0.12 + R() * 0.32;
        const trazo = (x0, y0, yf, dx) => { const pts = [[x0, y0]]; let x = x0, y = y0; while (y < yf) { y += 6 + R() * 8; x += dx + (R() - 0.5) * 20; pts.push([x, y]); } return pts; };
        const main = trazo(20 + i * 100 + R() * 80, 0, HOR - 6 + R() * 30, 0), l = [main];
        for (let k = 0; k < 4; k++) { const j = 1 + Math.floor(R() * (main.length - 2)), [x0, y0] = main[j]; l.push(trazo(x0, y0, y0 + 14 + R() * 30, (R() < 0.5 ? -1 : 1) * (5 + R() * 6))); }
        b.pts = l;
      });
    }
    // viento, rayos y rocas que caen
    function clima(dt, peligros) {
      const p = progreso(), V = M.viento, Rz = M.rayo;
      rayosDeFondo(dt);
      V.sig -= dt; V.t -= dt;
      if (peligros) {
        if (V.estado === "calma" && V.sig <= 0) { V.estado = "aviso"; V.t = lerp(1.3, 0.8, p); V.k = 0.85 + R() * 0.4; V.dir = R() < 0.5 ? -1 : 1; SONIDO.sfx("aviso"); toast(V.dir > 0 ? "¡VIENTO → !" : "¡VIENTO ← !", "#bfe9ff", 1.3); }
        else if (V.estado === "aviso" && V.t <= 0) { V.estado = "activa"; V.t = 1.8 + p * 1.2; SONIDO.sfx("rafaga"); }
        else if (V.estado === "activa" && V.t <= 0) { V.estado = "calma"; V.sig = lerp(7, 3.2, p) * (0.8 + R() * 0.4); }
      } else if (V.estado !== "calma") { V.estado = "calma"; V.sig = 6; }
      V.w += ((V.estado === "activa" ? 1 : 0) - V.w) * Math.min(1, dt * 4);
      if (peligros) {
        M.sigRoca -= dt;
        if (M.sigRoca <= 0 && M.j.y > META + 50) {
          M.sigRoca = lerp(2.4, 0.9, p) * (0.8 + R() * 0.4) * 1.15;
          const u = R(); let tipo = u < 0.5 ? "roca" : u < 0.8 ? "rama" : "tronco";
          if (tipo === "tronco" && p < 0.12) tipo = "rama";
          const y = M.j.y - 40 - R() * 70;
          if (tipo === "roca") M.rocas.push({ tipo, x: clamp(M.j.x + (R() - 0.5) * 110, -HALF + 12, HALF - 12), y, t: 0.95, cayo: false });
          else if (tipo === "rama") { const w = 44 + R() * 30; M.rocas.push({ tipo, w, x: clamp(M.j.x + (R() - 0.5) * 90, -HALF + w / 2, HALF - w / 2), y, t: 1.1, t0: 1.1, cayo: false }); }
          else { const lado = R() < 0.5 ? -1 : 1, w = 80 + R() * 20; M.rocas.push({ tipo, w, lado, x: lado * (HALF - w / 2 + 6), y, t: 1.7, t0: 1.7, cayo: false }); }
        }
      } else if (M.sub === "cima") M.rocas = [];
      Rz.flash = Math.max(0, Rz.flash - dt * 2.6); Rz.boltT = Math.max(0, Rz.boltT - dt);
      Rz.sig -= dt * (0.5 + p);
      if (Rz.sig <= 0) { Rz.sig = (6 + R() * 8) * lerp(1.1, 0.5, p); lanzarRayo(false); }
      if (Rz.trueno >= 0) { Rz.trueno -= dt; if (Rz.trueno < 0) { SONIDO.sfx("trueno"); M.shake = Math.max(M.shake, 0.3); } }
    }

    function copos(dt) {
      const w = M.viento.w, p = progreso();
      M.brumaX += dt * (20 + 110 * w) * M.viento.dir;
      for (const e of M.esc) { e.x += M.viento.dir * (220 + 260 * e.s) * (0.15 + w) * dt; if (e.x < -4) e.x += VW + 8; if (e.x > VW + 4) e.x -= VW + 8; }
      const vx = -22 + M.viento.dir * w * 150, vy = 55 + 70 * p;
      for (const c of M.copos) {
        c.x += vx * c.s * dt; c.y += vy * c.s * dt;
        if (c.y > VH) { c.y -= VH; c.x = R() * VW; }
        if (c.x < 0) c.x += VW; if (c.x > VW) c.x -= VW;
      }
    }

    const choca = (e, r) => Math.abs(e.x - r.x) < r.w / 2 + 3 && Math.abs(e.y - r.y) < 5;
    function golpeObstaculo(r) {
      const j = M.j;
      r.cd = 1.2;
      if (j.roca) { toast("¡Modo Roca!", "#d9d3ea", 0.9); return; }
      if (j.stun > 0 || j.caida) return;
      if (j.rafaga > 0) { toast("¡Salto!", "#ffe14d", 0.7); return; }
      j.stun = 0.7; j.vy = 60; j.boost = 0; M.golpes++;
      SONIDO.sfx("herido"); M.shake = Math.max(M.shake, 0.2); chispas(j.x, j.y, "#8a6a3a", 8);
      toast("¡Tropezaste!", "#ff9ec5", 0.8);
    }
    function caer() {
      const G = getG(), j = M.j;
      j.caida = { t: 0, lado: Math.sign(j.x) || 1 }; j.roca = false; j.vx = 0; j.vy = 0; M.caidas++;
      G.energia = Math.max(0, G.energia - 20);
      SONIDO.sfx("caida"); M.shake = Math.max(M.shake, 0.4);
      toast("¡Te caíste por el precipicio!", "#ff9ec5", 1.6);
    }
    function golpeJugador(r) {
      const j = M.j;
      if (j.roca) { SONIDO.sfx("impacto"); chispas(j.x, j.y, "#b7b3cc", 6); toast("¡Modo Roca!", "#d9d3ea", 0.9); return; }
      if (j.stun > 0 || j.rafaga > 0) return;
      j.stun = 0.8; j.vy = 70; j.vx = (j.x < r.x ? -1 : 1) * 40; j.boost = 0; M.golpes++;
      SONIDO.sfx("herido"); M.shake = Math.max(M.shake, 0.2); chispas(j.x, j.y, "#ff7b82", 8);
      toast("¡Auch!", "#ff9ec5", 0.8);
    }

    function jugador(dt) {
      const G = getG(), j = M.j, quien = G.activo, V = M.viento;
      if (j.caida) {                                          // cayendo por el precipicio
        j.caida.t += dt;
        if (j.caida.t > 1.3) { j.caida = null; j.x = 0; j.y = Math.min(LARGO, j.y + 35); j.stun = 0.9; j.vx = 0; j.vy = 0; toast("¡De vuelta en la senda!", "#cfe", 1.2); }
        const lado = M.par.x < 0 ? -1 : 1; M.par.x += (j.x + 30 * lado - M.par.x) * Math.min(1, dt * 4); M.par.y += (j.y + 17 - M.par.y) * Math.min(1, dt * 4);
        return;
      }
      j.stun = Math.max(0, j.stun - dt); j.boost = Math.max(0, j.boost - dt);
      j.rafaga = Math.max(0, j.rafaga - dt); j.cdr = Math.max(0, j.cdr - dt);
      // poderes: Togo = Modo Roca (mantener K), Sasy = ráfaga (K)
      if (quien === "togo") {
        const quiere = mantiene("KeyK") && j.stun <= 0;
        if (quiere && !j.roca && G.energia >= 8) { j.roca = true; SONIDO.sfx("roca"); chispas(j.x, j.y, "#8f8aa8", 8); }
        if (!quiere && j.roca) { j.roca = false; SONIDO.sfx("cambiar"); }
        if (j.roca) { G.energia -= 18 * dt; if (G.energia <= 0) { G.energia = 0; j.roca = false; toast("Sin energía", "#ff9", 1); } }
      } else {
        j.roca = false;
        if (pres("KeyK") && j.cdr <= 0 && j.stun <= 0) {
          if (G.energia >= 30) { G.energia -= 30; j.rafaga = 0.7; j.cdr = 1.5; SONIDO.sfx("rafaga"); chispas(j.x, j.y, "#fff", 10); }
          else toast("Poca energía", "#ff9", 0.9);
        }
      }
      if (!j.roca) G.energia = Math.min(100, G.energia + 9 * dt);
      // movimiento
      let mx = (mantiene("ArrowRight", "KeyD") ? 1 : 0) - (mantiene("ArrowLeft", "KeyA") ? 1 : 0);
      let my = (mantiene("ArrowDown", "KeyS") ? 1 : 0) - (mantiene("ArrowUp", "KeyW") ? 1 : 0);
      if (j.rafaga > 0 && !mx && !my) my = -1;
      if (j.stun > 0 || j.roca) { mx = 0; my = 0; }
      const n = Math.hypot(mx, my) || 1;
      let v = quien === "togo" ? 52 : 54;
      if (j.boost > 0) v *= 1.3;
      if (j.rafaga > 0) v = 135;
      const nieve = enNieve(j), hielo = enHielo(j);
      if (nieve) v *= 0.55;
      const viento = j.roca ? 0 : V.dir * V.w * (38 + 28 * progreso()) * V.k;
      const curva = j.roca || my >= 0 ? 0 : -segEn((LARGO - j.y) * K).curve * 6 * Math.min(1, v / 54);   // las curvas empujan hacia afuera
      let tx = mx / n * v + viento + curva, ty = my / n * v * (my < 0 ? 1 - 0.3 * V.w : 1);
      if (j.roca) { tx = 0; ty = 0; }
      const k = hielo ? 1.8 : (j.rafaga > 0 ? 30 : 12);
      j.vx += (tx - j.vx) * Math.min(1, k * dt); j.vy += (ty - j.vy) * Math.min(1, k * dt);
      if (j.stun > 0) { j.vx *= 0.9; j.vy *= 0.9; }
      j.x = clamp(j.x + j.vx * dt, -HALF - 20, HALF + 20);
      j.y = clamp(j.y + j.vy * dt, TOPE, LARGO + 4);
      if (Math.abs(j.x) > HALF + 7) caer();
      j.moviendo = Math.hypot(j.vx, j.vy) > 8;
      if (j.rafaga > 0 && Math.floor(M.t * 40) % 2) M.part.push({ x: j.x + (R() - 0.5) * 8, y: j.y + 3, h: 3, vx: 0, vy: 8, vh: 5, t: 0.25, c: "#fff" });
      if (!j.roca && hielo && j.moviendo && Math.floor(M.t * 12) % 4 === 0) M.part.push({ x: j.x, y: j.y + 2, h: 1, vx: (R() - 0.5) * 20, vy: 6, vh: 14, t: 0.3, c: "#bfe9ff" });
      // la pareja sigue
      const lado = j.x < 0 ? 1 : -1;
      M.par.x += (j.x + 30 * lado - M.par.x) * Math.min(1, dt * 4);
      M.par.y += (j.y + 17 - M.par.y) * Math.min(1, dt * 4);
    }

    function laska(dt) {
      const L = M.laska, j = M.j, V = M.viento;
      L.stun = Math.max(0, L.stun - dt);
      if (!L.llego) {
        let v = 49;
        const d = L.y - j.y;                       // positivo: ella va detrás
        if (d < -110) v *= 0.93; else if (d > 110) v *= 1.07;
        v *= 1 + 0.08 * Math.sin(M.t * 0.9 + 1.3);
        v *= 1 - 0.1 * V.w;
        if (enNieve(L)) v *= 0.7;
        if (L.stun > 0) v = 0;
        if (M.sub === "carrera" || M.sub === "cima") {
          M.sigTropiezo -= dt;
          if (M.sigTropiezo <= 0 && M.sub === "carrera") { M.sigTropiezo = 11 + R() * 5; L.stun = 1.1; if (Math.abs(L.y - j.y) < 160) toast("¡Laska resbaló!", "#9fd8ff", 1.2); }
        }
        L.y -= v * dt;
        const nx = L.x + (Math.sin(M.t * 0.8) * 50 - L.x) * Math.min(1, dt * 2);
        L.vx = (nx - L.x) / Math.max(dt, 1e-3); L.x = nx;
      } else {
        const dx = -34 - L.x, dy = TOPE - 2 - L.y, d = Math.hypot(dx, dy);       // espera junto a la canasta
        if (d > 3) { L.x += dx / d * 60 * dt; L.y += dy / d * 60 * dt; L.vx = dx; }
      }
    }

    function llegaJugador() {
      M.tJug = M.t; M.sub = "cima";
      if (!M.ganador) M.ganador = "tu";
      SONIDO.sfx("victoria");
      M.rocas = [];
      if (M.ganador === "laska") {
        toast("Laska llegó primero", "#9fd8ff", 2.5);
        decir([
          { q: "Laska", t: "¡Primera! Ni se me despeinó el pelo. La mejor cama junto al fuego es mía." },
          { q: "Togo", t: "Mañana pedimos revancha." },
          { q: "Sasy", t: "Yo iba a ganar... me distraje con un hueso." },
          { q: "Laska", t: "La tormenta ya está aquí. ¡A la canasta, rápido!" },
        ], () => { M.puedeCanasta = true; M.dichoCima = true; });
      } else {
        toast("¡Llegaron primero!", "#ffe14d", 2.5);
        decir([
          { q: "Togo", t: "¡La cima! ¡Llegamos primero!" },
          { q: "Sasy", t: "¿Y Laska? Aún viene subiendo..." },
        ], null);
      }
    }
    function llegaLaska() {
      M.laska.llego = true; M.tLas = M.t;
      if (!M.ganador) {
        M.ganador = "laska";
        toast("¡LASKA LLEGÓ PRIMERO!", "#9fd8ff", 2.5);
      } else if (M.ganador === "tu") {
        decir([
          { q: "Laska", t: "¡Imposible! ¡Me ganaron unos cachorros!" },
          { q: "Togo", t: "Es que yo me volví roca y el viento no pudo conmigo." },
          { q: "Sasy", t: "Y yo corrí con la ráfaga. ¡La mejor cama es nuestra!" },
          { q: "Laska", t: "Está bien, se la ganaron. Pero la tormenta ya está aquí: ¡a la canasta!" },
        ], () => { M.puedeCanasta = true; M.dichoLaska = true; });
      }
    }

    // ---------------------------------------------------------------- viaje en canasta y refugio
    function iniciarViaje() {
      M.sub = "canasta"; M.viaje = { t: 0, dicho: false, u: 0 }; M.fade = 0;
      SONIDO.sfx("canasta");
    }
    function viajeEnCanasta(dt) {
      const v = M.viaje;
      v.t += dt; v.u = clamp(v.t / VIAJE, 0, 1);
      const R0 = M.rayo; R0.flash = Math.max(0, R0.flash - dt * 2.6); R0.boltT = Math.max(0, R0.boltT - dt);
      R0.sig -= dt * 1.5;
      if (R0.sig <= 0) { R0.sig = 2.5 + R() * 2.5; R0.flash = 1; R0.boltT = 0.28; R0.trueno = 0.2 + R() * 0.4; R0.bolt = [[60 + R() * 200, 0], [60 + R() * 200, 40], [60 + R() * 200, 80]]; }
      if (R0.trueno >= 0) { R0.trueno -= dt; if (R0.trueno < 0) { SONIDO.sfx("trueno"); M.shake = Math.max(M.shake, 0.25); } }
      copos(dt);
      SONIDO.viento(0.9);
      if (v.t > 0.2 && Math.floor(v.t * 1.3) !== Math.floor((v.t - dt) * 1.3)) SONIDO.sfx("canasta");
      if (v.u > 0.42 && !v.dicho) {
        v.dicho = true;
        decir([
          { q: "Sasy", t: "¡No mires abajo, Togo!" },
          { q: "Togo", t: "Yo cerré los ojos desde que salimos." },
          { q: "Laska", t: "Qué lentos son para ser kanichis... ¡mira, ya se ve el refugio!" },
        ], null);
      }
      M.fade = v.u > 0.93 ? clamp((v.u - 0.93) / 0.07, 0, 1) : 0;
      if (v.u >= 1) {
        M.sub = "refugio"; M.fade = 1;
        M.refugio = { t: 0, inicio: false, dormir: false, td: 0 };
      }
    }
    function actualizarRefugio(dt) {
      const r = M.refugio;
      r.t += dt; M.fade = Math.max(0, 1 - r.t / 1.2);
      SONIDO.viento(0.22);
      if (!r.dormir) {
        const R0 = M.rayo; R0.flash = Math.max(0, R0.flash - dt * 2.6);
        R0.sig -= dt; if (R0.sig <= 0) { R0.sig = 4 + R() * 4; R0.flash = 0.8; R0.trueno = 0.4; }
        if (R0.trueno >= 0) { R0.trueno -= dt; if (R0.trueno < 0) SONIDO.sfx("trueno"); }
      }
      if (!r.inicio && r.t > 1.2) {
        r.inicio = true;
        const gano = M.ganador === "tu";
        decir([
          { q: "Togo", t: "¡Tierra firme! Y qué calentito está esto." },
          gano ? { q: "Laska", t: "Te cedo la cama junto al fuego... pero solo por esta noche." }
            : { q: "Laska", t: "Yo me quedo con la cama junto al fuego. Buenas noches, lentos." },
          gano ? { q: "Sasy", t: "Qué buena perdedora. ¿Compartimos un hueso?" }
            : { q: "Sasy", t: "Mañana corremos otra vez, y esta vez sin distraerme." },
          { q: "Togo", t: "Escuchen la tormenta allá afuera... aquí adentro se está de maravilla." },
          { q: "", t: "Y así, con el fuego crujiendo y el viento aullando afuera, los tres se durmieron." },
        ], () => { r.dormir = true; r.td = 0; });
      }
      if (r.dormir) {
        r.td += dt;
        M.oscuro = clamp(r.td / 5, 0, 1);
        if (r.td > 7.5) {
          SONIDO.viento(0);
          terminar({ gano: M.ganador === "tu", tJug: M.tJug, tLas: M.tLas, golpes: M.golpes, huesos: M.nHuesos, caidas: M.caidas });
        }
      }
    }

    // ================================================================ dibujo
    function dibujar() {
      if (!M) iniciar();
      const sub = M.sub;
      ctx.save();
      if (M.shake > 0) ctx.translate(Math.round((Math.random() - 0.5) * 6 * Math.min(1, M.shake * 3)), Math.round((Math.random() - 0.5) * 6 * Math.min(1, M.shake * 3)));
      if (sub === "previa") dibujarPrevia();
      else if (sub === "canasta") dibujarViaje();
      else if (sub === "refugio") dibujarRefugio();
      else if (M.cine) dibujarCine();
      else { dibujarCarrera({}); dibujarClima(); dibujarHud(); }
      ctx.restore();
      if (M.fade > 0) { ctx.fillStyle = "rgba(0,0,0," + M.fade + ")"; ctx.fillRect(0, 0, VW, VH); }
    }

    // ---------- carrera vista desde atrás (pseudo-3D)
    const FOG = [118, 126, 108];
    const C = {
      ruta: [[92, 88, 80], [82, 79, 72]], tabla: [[128, 94, 58], [112, 82, 50]],
      riel: [[224, 118, 38], [236, 224, 186]], rielMadera: [[84, 58, 34], [96, 68, 40]],
      falda: [[58, 58, 62], [68, 66, 70]], falda2: [[32, 34, 36], [40, 40, 44]], mar: [[150, 156, 186], [140, 146, 178]],
    };
    function poli(color, pts) {
      ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath(); ctx.fill();
    }
    function proyectar(z, x, y, camX, camY) {
      const s = CAMD / z;
      return { s, x: VW / 2 + s * (x - camX) * VW / 2, y: HOR + s * (camY - y) * VH / 2, w: s * ROADW * VW / 2 };
    }
    function dibujarCielo(p) {
      const t = getG().t, tm = clamp(0.35 + 0.65 * p, 0, 1);
      const g = ctx.createLinearGradient(0, 0, 0, HOR + 4);
      g.addColorStop(0, rgb(lerp(28, 8, tm), lerp(38, 16, tm), lerp(40, 20, tm)));
      g.addColorStop(0.65, rgb(lerp(92, 48, tm), lerp(110, 62, tm), lerp(100, 56, tm)));
      g.addColorStop(1, rgb(lerp(170, 132, tm), lerp(168, 128, tm), lerp(130, 98, tm)));
      ctx.fillStyle = g; ctx.fillRect(0, 0, VW, HOR + 6);
      // tormenta: capas de nubes oscuras al fondo (las montañas quedan delante)
      for (let i = 0; i < 6; i++) { const x = ((i * 90 + t * (3 + i) + M.bgX * 0.5) % 520 + 520) % 520 - 140; nube(x, -40 + (i % 3) * 12, 26 + (i % 2) * 8, "#14162a", "#2a2d52", 0.96); }
      for (let i = 0; i < 4; i++) { const x = ((i * 130 + t * (7 + i) + M.bgX) % 520 + 520) % 520 - 140; nube(x, -6 + (i % 2) * 10, 20, "#3a3e66", "#585d88", 0.5); }
      // cordillera lejana
      { const off = M.bgX * 0.3 + 5000, i0 = Math.floor(off / 24), fr = off - i0 * 24;
        for (let k = -1; k < VW / 24 + 2; k++) { const h = 8 + hash(i0 + k, 3) * 26, x = k * 24 - fr; poli("#3c4a44", [[x - 6, HOR + 2], [x + 12, HOR - h], [x + 30, HOR + 2]]); } }
      // enormes macizos rocosos a los lados, con caras iluminadas y cumbres nevadas
      const sh = Math.sin(M.bgX * 0.004) * 14;
      for (const lado of [-1, 1]) {
        const cx = VW / 2 + lado * 112 + sh * lado, pts = [];
        for (let k = -9; k <= 9; k++) {
          const x = cx + k * 11, env = Math.exp(-((k / 5.6) ** 2));
          pts.push([x, HOR + 8 - (9 + 58 * env + (hash(k + 20, lado + 2) - 0.5) * 16 * env)]);
        }
        for (let i = 0; i < pts.length - 1; i++) {
          const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], clara = (y1 > y0) === (lado < 0);
          poli(clara ? "#6c6a5c" : "#262a28", [[x0, y0], [x1, y1], [x1, HOR + 10], [x0, HOR + 10]]);
          if (i % 2 === 0) poli("rgba(8,12,10,.5)", [[x0, y0 + 4], [(x0 + x1) / 2, y1 + 10], [(x0 + x1) / 2 + 4, HOR + 10], [x0 + 3, HOR + 10]]);
        }
        for (let i = 0; i < pts.length - 1; i++) {                      // nieve en lo alto
          const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]; if (Math.min(y0, y1) > HOR - 26) continue;
          const d = 7 + hash(i, lado + 7) * 9;
          poli("rgba(226,228,208,.9)", [[x0, y0], [x1, y1], [x1, y1 + d * 0.6], [(x0 + x1) / 2, y1 + d], [x0, y0 + d * 0.7]]);
        }
      }
      for (let i = 0; i < 3; i++) { const x = ((i * 190 + t * (9 + i * 2) + M.bgX * 1.1) % 560 + 560) % 560 - 150; nube(x, -16 + i * 7, 22, "#1c1f3a", "#34386a", 0.22); }
      // bancos de nubes blancas pegados a las montañas
      for (let i = 0; i < 9; i++) { const x = ((i * 74 + t * (3 + i % 3) + M.bgX * 0.7) % 640 + 640) % 640 - 200; nube(x, HOR - 12 + (i % 3) * 5, 17 + (i % 2) * 6, "#b8bca4", "#e6e6d2", 0.92); }
      // rayos de fondo
      for (const b of M.bolts) {
        if (b.dur <= 0 || !b.pts) continue;
        const al = Math.min(1, b.dur * 7) * (0.7 + 0.3 * Math.sin(t * 90 + b.dur * 40));
        b.pts.forEach((pts, k) => {
          const gr = k === 0 ? 1 : 0.55;
          for (const [ancho, col] of [[7 * gr, "rgba(150,180,255,"], [3.2 * gr, "rgba(205,222,255,"], [1.3 * gr, "rgba(255,255,255,"]]) {
            ctx.strokeStyle = col + al * (ancho > 4 ? 0.28 : 1) + ")"; ctx.lineWidth = ancho;
            ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
          }
        });
      }
      // bruma del horizonte
      const h = ctx.createLinearGradient(0, HOR - 10, 0, HOR + 6);
      h.addColorStop(0, "rgba(180,186,212,0)"); h.addColorStop(1, "rgba(196,202,224,.8)");
      ctx.fillStyle = h; ctx.fillRect(0, HOR - 10, VW, 16);
    }

    function dibujarCarrera(op) {
      const G = getG(), j = M.j, segs = M.segs, p = progreso();
      const camHM = op.camH || 1;
      dibujarCielo(p);
      // fondo de nubes bajo el horizonte (se ve por los huecos)
      const mar = ctx.createLinearGradient(0, HOR, 0, VH);
      mar.addColorStop(0, "rgb(196,196,170)"); mar.addColorStop(0.3, "rgb(146,152,130)"); mar.addColorStop(1, "rgb(60,70,62)");
      ctx.fillStyle = mar; ctx.fillRect(0, HOR + 1, VW, VH - HOR);
      for (let i = 0; i < 14; i++) {                    // nubes bajas que pasan por debajo de la cresta
        const fy = (i * 0.137 + 0.08) % 1, y = HOR + 2 + fy * (VH - HOR), esc = 0.25 + 1.1 * fy;
        const xx = ((i * 83 + getG().t * (4 + 10 * fy) * (i % 2 ? 1 : -1) + M.bgX * (0.5 + fy)) % 640 + 640) % 640 - 200;
        nube(xx, y - 12 * esc, 22 * esc + 5, i % 3 ? "#a4a88c" : "#bdbfa4", i % 3 ? "#cfd0b6" : "#e2e2cc", 0.7 + 0.2 * fy);
      }
      const zJ = (LARGO - j.y) * K, camZ = zJ - PDZ * camHM;
      const base = Math.max(0, Math.floor(camZ / SEGL)), pct = (camZ - base * SEGL) / SEGL;
      const camXw = j.x / HALF * ROADW * 0.6, camY = CAMH * camHM + elevEn(zJ);
      // proyección de los segmentos de cerca a lejos (acumulando las curvas)
      const pr = M.pr = [];
      let x = 0, dx = -segs[base].curve * pct, crest = VH;
      for (let n = 0; n < NDRAW; n++) {
        const sg = segs[base + n]; if (!sg) break;
        const z1 = sg.z1 - camZ, z2 = sg.z2 - camZ;
        const a = z1 > 1 ? proyectar(z1, x, sg.y1, camXw, camY) : null;
        const b = z2 > 1 ? proyectar(z2, x + dx, sg.y2, camXw, camY) : null;
        pr.push({ sg, a, b, n, crest });
        if (b) crest = Math.min(crest, b.y);
        x += dx; dx += sg.curve;
      }
      // de lejos a cerca
      const tormenta = 0.15 + 0.5 * p;
      for (let k = pr.length - 1; k >= 0; k--) {
        const q = pr[k], a = q.a, b = q.b, sg = q.sg;
        if (!a || !b || b.y > a.y + 0.5) continue;
        const f = clamp(Math.pow(q.n / NDRAW, 1.4), 0, 0.93) * (0.8 + 0.2 * tormenta);
        const par = Math.floor(sg.i / 3) % 2, y1 = a.y + 0.5, y2 = b.y;
        if (sg.vacio) continue;
        // faldas de roca de la cresta (a los dos lados)
        for (const lado of [-1, 1]) {
          poli(mezcla(C.falda[par], FOG, f), [[b.x + lado * b.w * 1.2, y2], [a.x + lado * a.w * 1.2, y1], [a.x + lado * a.w * 1.55, y1 + a.w * 0.55], [b.x + lado * b.w * 1.55, y2 + b.w * 0.55]]);
          poli(mezcla(C.falda2[par], FOG, f), [[b.x + lado * b.w * 1.55, y2 + b.w * 0.55], [a.x + lado * a.w * 1.55, y1 + a.w * 0.55], [a.x + lado * a.w * 2.4, y1 + a.w * 1.5], [b.x + lado * b.w * 2.4, y2 + b.w * 1.5]]);
        }
        for (const lado of [-1, 1]) {                           // estratos de la roca (repisas)
          poli(mezcla(par ? [96, 98, 122] : [30, 32, 50], FOG, f), [[b.x + lado * b.w * 1.3, y2 + b.w * 0.2], [a.x + lado * a.w * 1.3, y1 + a.w * 0.2], [a.x + lado * a.w * 1.38, y1 + a.w * 0.26], [b.x + lado * b.w * 1.38, y2 + b.w * 0.26]]);
          poli(mezcla(par ? [30, 32, 50] : [84, 86, 110], FOG, f), [[b.x + lado * b.w * 1.6, y2 + b.w * 0.8], [a.x + lado * a.w * 1.6, y1 + a.w * 0.8], [a.x + lado * a.w * 1.7, y1 + a.w * 0.88], [b.x + lado * b.w * 1.7, y2 + b.w * 0.88]]);
        }
        for (const lado of [-1, 1]) {                           // grietas de la roca y nieve en el borde
          if (hash(sg.i, lado + 9) > 0.45) poli(mezcla([24, 26, 42], FOG, f), [[a.x + lado * a.w * 1.22, y1 + a.w * 0.04], [a.x + lado * a.w * 1.3, y1 + a.w * 0.04], [a.x + lado * a.w * 1.4, y1 + a.w * 0.5], [a.x + lado * a.w * 1.3, y1 + a.w * 0.5]]);
          if (hash(sg.i, lado + 4) > 0.5) poli(mezcla([228, 234, 246], FOG, f), [[b.x + lado * b.w * 1.2, y2], [a.x + lado * a.w * 1.2, y1], [a.x + lado * a.w * (1.28 + 0.25 * hash(sg.i, 2)), y1 + a.w * 0.1], [b.x + lado * b.w * 1.28, y2 + b.w * 0.1]]);
        }
        // senda
        const col = sg.plat ? C.tabla[par] : C.ruta[par];
        poli(mezcla(col, FOG, f), [[b.x - b.w, y2], [b.x + b.w, y2], [a.x + a.w, y1], [a.x - a.w, y1]]);
        if (!sg.plat) {
          const h6 = hash(sg.i, 6);
          if (hash(sg.i, 5) > 0.55) { const u = (h6 - 0.5) * 1.5; poli(mezcla([58, 54, 62], FOG, f), [[a.x + u * a.w, y1], [a.x + (u + 0.05) * a.w, y1], [b.x + (u + 0.09) * b.w, y2], [b.x + (u + 0.04) * b.w, y2]]); }
          if (hash(sg.i, 7) > 0.5) for (const lado of [-1, 1]) poli(mezcla([226, 230, 240], FOG, f * 0.9 + 0.05), [[a.x + lado * a.w * 0.8, y1], [a.x + lado * a.w * (0.97 - 0.1 * h6), y1], [b.x + lado * b.w * (0.97 - 0.1 * h6), y2], [b.x + lado * b.w * 0.8, y2]]);
        }
        // hielo y nieve honda
        for (const pc of sg.parches) {
          const c1 = pc.tipo === "hielo" ? [150, 208, 244] : [232, 238, 250];
          poli(mezcla(c1, FOG, f), [[a.x + pc.u0 * a.w, y1], [a.x + pc.u1 * a.w, y1], [b.x + pc.u1 * b.w, y2], [b.x + pc.u0 * b.w, y2]]);
          if (pc.tipo === "hielo" && par) poli("rgba(255,255,255,.35)", [[a.x + (pc.u0 * 0.4) * a.w, y1], [a.x + (pc.u0 * 0.4 + 0.15) * a.w, y1], [b.x + (pc.u0 * 0.4 + 0.15) * b.w, y2], [b.x + (pc.u0 * 0.4) * b.w, y2]]);
        }
        // bordes rojo y blanco (en la meseta, barandas de madera)
        const rc = (sg.plat ? C.rielMadera : C.riel)[Math.floor(sg.i / 2) % 2];
        for (const lado of [-1, 1]) {
          poli(mezcla(rc, FOG, f), [[b.x + lado * b.w, y2], [b.x + lado * b.w * 1.2, y2], [a.x + lado * a.w * 1.2, y1], [a.x + lado * a.w, y1]]);
        }
      }
      // bruma que el viento arrastra pegada a los acantilados
      for (let i = 0; i < 8; i++) {
        const fy = (i * 0.21 + 0.04) % 1, y = HOR + 4 + fy * 64, esc = 0.5 + fy * 1.3;
        const xx = (((i * 97 + M.brumaX * (0.5 + fy)) % 720) + 720) % 720 - 250;
        nube(xx, y - 6 * esc, 16 * esc + 4, "#b8bca4", "#dcdcc4", 0.2 + 0.12 * M.viento.w + 0.1 * p);
      }
      // objetos: de lejos a cerca
      const W = pr.length ? pr[0].sg : null; if (!W) return;
      const ents = [], agregar = (z, lat, f) => { if (z > camZ + 30 && z < camZ + NDRAW * SEGL) ents.push({ z, lat, f }); };
      for (const d of M.decor) {
        if (d.z < camZ || d.z > camZ + NDRAW * SEGL) continue;
        agregar(d.z, d.lat, pt => dibujarDecor(d, pt));
      }
      for (const h of M.huesos) if (!h.hecho) agregar((LARGO - h.y) * K, h.x / HALF, pt => dibujarHueso(pt));
      for (const r of M.rocas) agregar((LARGO - r.y) * K, r.x / HALF, pt => dibujarRocaCayendo(r, pt));
      agregar((LARGO - META) * K, 0, pt => dibujarMeta(pt));
      agregar((LARGO + 8) * K - 600, 0, pt => dibujarSalida(pt));
      agregar((LARGO - CANASTA.y) * K, 0, pt => dibujarCanasta(pt));
      agregar((LARGO - 62) * K, 1.25, pt => dibujarTorre(pt));
      const L = M.laska, lado = G.activo === "togo" ? "sasy" : "togo";
      agregar((LARGO - M.par.y) * K, M.par.x / HALF, pt => dibujarPerro(lado, pt, { moviendo: j.moviendo, fase: 1.7 }));
      agregar((LARGO - L.y) * K, L.x / HALF, pt => dibujarPerro("laska", pt, { moviendo: L.stun <= 0, stun: L.stun > 0, etiqueta: "LASKA", fase: 0.6 }));
      agregar(zJ, j.x / HALF, pt => dibujarPerro(G.activo, pt, { moviendo: j.moviendo, roca: j.roca, stun: j.stun > 0, flecha: !j.caida, fase: 0, boost: j.boost > 0 || j.rafaga > 0, caida: j.caida }));
      for (const pa of M.part) agregar((LARGO - pa.y) * K, pa.x / HALF, pt => {
        ctx.fillStyle = pa.c; ctx.globalAlpha = clamp(pa.t * 3, 0, 1);
        const t = Math.max(1, Math.round(pt.sc * 1.3)); ctx.fillRect(Math.round(pt.x), Math.round(pt.y - pa.h * pt.sc * 0.8), t, t); ctx.globalAlpha = 1;
      });
      ents.sort((a, b) => b.z - a.z);
      for (const e of ents) {
        const pt = puntoPantalla(e.z, e.lat);
        if (!pt || pt.x < -50 || pt.x > VW + 50) continue;
        e.f(pt);
      }
      // desenfoque de velocidad: estelas que salen del punto de fuga hacia el borde inferior
      const v = M.vel;
      if (v > 0.3 && !op.sinLineas && pr.length > 40) {
        const q = pr[Math.min(pr.length - 1, 34)], vx = q.a ? q.a.x : VW / 2, vy = q.a ? q.a.y : HOR + 20, t = getG().t;
        ctx.lineWidth = 1;
        for (let i = 0; i < 34; i++) {
          const xb = -140 + (i + hash(i, 1)) * ((VW + 280) / 34), ph = ((t * (1.4 + 1.2 * v) + hash(i, 2)) % 1), l = 0.1 + 0.22 * v * hash(i, 3);
          const s0 = 0.18 + ph * 0.82, s1 = Math.min(1.15, s0 + l);
          ctx.strokeStyle = i % 3 ? "rgba(10,10,20," + Math.min(0.26, 0.1 * v + 0.06) + ")" : "rgba(235,240,255," + Math.min(0.24, 0.09 * v + 0.05) + ")";
          ctx.beginPath(); ctx.moveTo(vx + (xb - vx) * s0, vy + (VH + 10 - vy) * s0); ctx.lineTo(vx + (xb - vx) * s1, vy + (VH + 10 - vy) * s1); ctx.stroke();
        }
      }
    }
    // punto de la pista (z) ya proyectado en este cuadro: { x, y, w, sc } o null si está oculto
    function puntoPantalla(z, lat) {
      const pr = M.pr; if (!pr.length) return null;
      const base = pr[0].sg.i, n = Math.floor(z / SEGL) - base;
      if (n < 0 || n >= pr.length) return null;
      const q = pr[n]; if (!q.a || !q.b) return null;
      const t = clamp((z - q.sg.z1) / SEGL, 0, 1);
      const x = lerp(q.a.x, q.b.x, t), y = lerp(q.a.y, q.b.y, t), w = lerp(q.a.w, q.b.w, t);
      if (y > q.crest + 1) return null;                    // tapado por una loma más cercana
      return { x: x + lat * w, y, w, sc: w / W0 * 1.9, f: clamp(Math.pow(n / NDRAW, 1.4), 0, 0.93) };
    }
    function velo(pt) { ctx.globalAlpha = 1 - pt.f * 0.85; }

    function dibujarPerro(nombre, pt, o) {
      const G = getG(), sc = pt.sc, w = Math.max(6, Math.round(33 * sc)), x = Math.round(pt.x), y = Math.round(pt.y);
      velo(pt);
      if (o.caida) {                                          // se cae por el precipicio: gira, se achica y se pierde entre las nubes
        const t = o.caida.t, k = Math.max(0, 1 - t / 1.3), ww = Math.round(w * (1 - t * 0.3));
        ctx.save(); ctx.translate(x + o.caida.lado * t * 23 * sc, y - w * 0.5 + t * t * 68 * sc); ctx.rotate(o.caida.lado * t * 3.2);
        ctx.globalAlpha = k; ctx.imageSmoothingEnabled = true; ctx.drawImage(IMG[nombre + "_atras_a"], -ww / 2, -ww / 2, ww, ww); ctx.imageSmoothingEnabled = false; ctx.restore(); ctx.globalAlpha = 1; return;
      }
      ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(x, y, w * 0.4, w * 0.09, 0, 0, 6.283); ctx.fill();
      const mov = o.moviendo && !o.roca;
      const img = o.roca ? IMG.togo_roca : IMG[nombre + "_atras_" + (mov && Math.floor(G.t * 8 + o.fase) % 2 ? "b" : "a")];
      const bob = mov ? Math.abs(Math.sin(G.t * 16 + o.fase)) * 1.2 * sc : 0;
      const tiembla = o.stun ? Math.round(Math.sin(G.t * 50) * 1.5) : 0;
      ctx.imageSmoothingEnabled = !o.roca;                      // pelaje suave; la roca sigue en pixel art
      ctx.drawImage(img, x - Math.round(w / 2) + tiembla, Math.round(y - w + 2 * sc - bob), w, w);
      ctx.imageSmoothingEnabled = false;
      if (o.boost) { ctx.fillStyle = "rgba(255,255,255,.7)"; for (let i = 0; i < 3; i++) { ctx.fillRect(x - w / 2 - 3 - i * 3, Math.round(y - w * 0.5 + i * 3), 3, 1); ctx.fillRect(x + w / 2 + i * 3, Math.round(y - w * 0.5 + i * 3), 3, 1); } }
      if (o.stun) { ctx.fillStyle = "#ffe14d"; for (let i = 0; i < 3; i++) { const a = G.t * 6 + i * 2.1; ctx.fillRect(Math.round(x + Math.cos(a) * 8 * sc), Math.round(y - w - 1 + Math.sin(a) * 2), 2, 2); } }
      ctx.globalAlpha = 1;
      if (o.etiqueta && sc > 0.35) texto(o.etiqueta, x, y - w - 10, "#9fd8ff", 8, "center");
      if (o.flecha) {
        const by = y - w - 6 + Math.round(Math.sin(G.t * 6) * 1.5);
        ctx.fillStyle = "#ffe14d"; ctx.beginPath(); ctx.moveTo(x - 3, by); ctx.lineTo(x + 3, by); ctx.lineTo(x, by + 4); ctx.fill();
      }
    }
    function dibujarDecor(d, pt) {
      const sc = pt.sc, x = Math.round(pt.x), y = Math.round(pt.y), f = pt.f;
      if (d.tipo === "bandera") {
        const t = getG().t;
        ctx.fillStyle = mezcla([60, 44, 30], FOG, f); ctx.fillRect(x - Math.max(1, sc * 0.8), Math.round(y - 30 * sc), Math.max(1, Math.round(sc * 1.6)), Math.round(30 * sc));
        const on = Math.sin(t * 6 + d.z * 0.001) * 2 * sc;
        poli(mezcla([212, 48, 56], FOG, f), [[x, y - 30 * sc], [x + 14 * sc * Math.sign(-d.lat) + on, y - 26 * sc], [x, y - 21 * sc]]);
      } else if (d.tipo === "pico") {
        const h = (22 + d.v * 40) * sc, w = (10 + d.v * 8) * sc, by = y + 8 * sc;
        poli(mezcla([42, 44, 68], FOG, f), [[x - w, by], [x - w * 0.1, by - h], [x + w * 0.2, by - h * 0.9], [x + w, by]]);
        poli(mezcla([30, 32, 52], FOG, f), [[x + w * 0.2, by - h * 0.9], [x + w, by], [x + w * 0.1, by]]);
        poli(mezcla([226, 232, 246], FOG, f), [[x - w * 0.1, by - h], [x - w * 0.42, by - h * 0.68], [x + w * 0.05, by - h * 0.74], [x + w * 0.2, by - h * 0.9]]);
      } else if (d.tipo === "pino") {
        dibujarPino(x, y + 6 * sc, sc * (0.5 + d.v * 0.3), f, 0);
      } else if (d.tipo === "arbol" && IMG.tile_arbol) {
        const w = Math.max(4, Math.round(18 * sc)); velo(pt); ctx.drawImage(IMG.tile_arbol, x - w / 2, y - w + 2, w, w); ctx.globalAlpha = 1;
      }
    }
    function dibujarHueso(pt) {
      const sc = pt.sc, w = Math.max(4, Math.round(14 * sc * 0.8)), t = getG().t;
      velo(pt); ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(pt.x, pt.y, w * 0.45, w * 0.15, 0, 0, 6.283); ctx.fill();
      ctx.drawImage(IMG.hueso, Math.round(pt.x - w / 2), Math.round(pt.y - w - 2 * sc + Math.sin(t * 4 + pt.x) * sc), w, w); ctx.globalAlpha = 1;
    }
    function dibujarRocaCayendo(r, pt) {
      const sc = pt.sc, tipo = r.tipo || "roca", t = getG().t;
      if (tipo === "roca") {
        if (!r.cayo) {
          const k = 1 - r.t / 0.95;
          ctx.fillStyle = "rgba(0,0,0," + (0.25 + 0.3 * k) + ")"; ctx.beginPath(); ctx.ellipse(pt.x, pt.y, (5 + 9 * k) * sc, (1.8 + 3 * k) * sc, 0, 0, 6.283); ctx.fill();
          const alto = r.t * 120 * sc * 0.55;
          ctx.fillStyle = "#6c6f86"; ctx.beginPath(); ctx.arc(pt.x, pt.y - alto - 5 * sc, 6 * sc, 0, 6.283); ctx.fill();
          ctx.fillStyle = "#a8abc2"; ctx.beginPath(); ctx.arc(pt.x - 2 * sc, pt.y - alto - 7 * sc, 2.5 * sc, 0, 6.283); ctx.fill();
          if (Math.floor(t * 8) % 2) texto("!", pt.x, pt.y - alto - 22 * sc, "#ff6b6b", 10, "center");
        } else {
          poli("#6c6f86", [[pt.x - 6 * sc, pt.y], [pt.x - 3 * sc, pt.y - 6 * sc], [pt.x + 4 * sc, pt.y - 5 * sc], [pt.x + 7 * sc, pt.y]]);
          ctx.fillStyle = "#a8abc2"; ctx.fillRect(pt.x - 3 * sc, pt.y - 5 * sc, 4 * sc, 2 * sc);
        }
        return;
      }
      const z = (LARGO - r.y) * K, a = puntoPantalla(z, (r.x - r.w / 2) / HALF), b = puntoPantalla(z, (r.x + r.w / 2) / HALF);
      if (!a || !b) return;
      const xl = a.x, xr = b.x, y = pt.y;
      if (!r.cayo) {
        const k = 1 - r.t / (r.t0 || 1.1);
        ctx.fillStyle = "rgba(0,0,0," + (0.18 + 0.32 * k) + ")"; ctx.fillRect(Math.round(xl), Math.round(y - 1.5 * sc), Math.round(xr - xl), Math.max(2, Math.round(4 * sc)));
        if (Math.floor(t * 8) % 2) texto("!", (xl + xr) / 2, y - 46 * sc, "#ff6b6b", 11, "center");
        if (tipo === "rama") dibujarTronco(xl, xr, y - r.t * 60 * sc - 8 * sc, sc, 0.7, 0);
        else { const pb = puntoPantalla(z, r.lado * 1.32); if (pb) dibujarPino(pb.x, pb.y, pb.sc, 0, -r.lado * k * 1.35 + Math.sin(t * 30) * 0.04 * (1 - k)); }
      } else {
        ctx.globalAlpha = Math.min(1, r.post);
        dibujarTronco(xl, xr, y, sc, tipo === "rama" ? 0.8 : 1.5, tipo === "tronco" ? r.lado : 0);
        ctx.globalAlpha = 1;
      }
    }
    function dibujarTronco(xl, xr, y, sc, grosor, lado) {
      const h = Math.max(2, 5 * sc * grosor);
      poli("#5b3d20", [[xl, y - h], [xr, y - h * 0.85], [xr, y], [xl, y + h * 0.1]]);
      ctx.fillStyle = "#7d5a34"; ctx.fillRect(Math.round(xl), Math.round(y - h), Math.round(xr - xl), Math.max(1, Math.round(h * 0.3)));
      ctx.strokeStyle = "#4a3018"; ctx.lineWidth = Math.max(1, sc * 0.8);
      for (let i = 1; i <= 4; i++) { const x = lerp(xl, xr, i / 5); ctx.beginPath(); ctx.moveTo(x, y - h * 0.6); ctx.lineTo(x + (i % 2 ? 4 : -4) * sc, y - h - 6 * sc); ctx.stroke(); }
      ctx.fillStyle = "#1d4a3a"; const cx = lado ? (lado < 0 ? xl : xr) : (xl + xr) / 2; ctx.beginPath(); ctx.arc(cx, y - h, h * 1.4, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#2c6a52"; ctx.beginPath(); ctx.arc(cx - h * 0.3, y - h * 1.3, h * 0.8, 0, 6.283); ctx.fill();
    }
    // pino (de pie o inclinándose: ang en radianes, pivote en la base)
    function dibujarPino(x, y, sc, f, ang) {
      ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(ang);
      ctx.fillStyle = mezcla([62, 42, 26], FOG, f); ctx.fillRect(Math.round(-2 * sc), Math.round(-14 * sc), Math.max(2, Math.round(4 * sc)), Math.round(14 * sc));
      for (let i = 0; i < 3; i++) {
        const by = -10 * sc - i * 11 * sc, ww = (13 - i * 3) * sc;
        poli(mezcla([20, 54, 44], FOG, f), [[-ww, by], [0, by - 17 * sc], [ww, by]]);
        poli(mezcla([226, 232, 246], FOG, f), [[-ww * 0.45, by - 8 * sc], [0, by - 17 * sc], [ww * 0.45, by - 8 * sc]]);
      }
      ctx.restore();
    }
    function dibujarMeta(pt) {
      const sc = pt.sc, ptL = puntoPantalla((LARGO - META) * K, -1.12), ptR = puntoPantalla((LARGO - META) * K, 1.12);
      if (!ptL || !ptR) return;
      const xl = ptL.x, xr = ptR.x, y = pt.y, a = 56 * sc, b = 38 * sc, f = pt.f;
      ctx.fillStyle = mezcla([90, 62, 34], FOG, f);
      ctx.fillRect(Math.round(xl - 2 * sc), Math.round(y - a - 4 * sc), Math.max(2, Math.round(4 * sc)), Math.round(a + 4 * sc));
      ctx.fillRect(Math.round(xr - 2 * sc), Math.round(y - a - 4 * sc), Math.max(2, Math.round(4 * sc)), Math.round(a + 4 * sc));
      const n = 16, cw = (xr - xl) / n, ch = (a - b) / 2;
      for (let i = 0; i < n; i++) for (let r = 0; r < 2; r++) { ctx.fillStyle = (i + r) % 2 ? "#15151c" : "#f4f4f8"; ctx.fillRect(Math.round(xl + i * cw), Math.round(y - a + r * ch), Math.ceil(cw) + 1, Math.ceil(ch) + 1); }
      ctx.fillStyle = mezcla([212, 52, 58], FOG, f); ctx.fillRect(Math.round(xl), Math.round(y - a - 4 * sc), Math.round(xr - xl), Math.max(2, Math.round(4 * sc)));
      if (sc > 0.6) texto("CIMA", (xl + xr) / 2, y - a - 16 * sc, "#fff", Math.min(14, 8 * sc + 4), "center");
    }
    function dibujarSalida(pt) {
      const sc = pt.sc, ptL = puntoPantalla((LARGO + 8) * K - 600, -1.1), ptR = puntoPantalla((LARGO + 8) * K - 600, 1.1);
      if (!ptL || !ptR) return;
      ctx.fillStyle = "#5a3d22"; const y = pt.y;
      ctx.fillRect(Math.round(ptL.x - 2 * sc), Math.round(y - 30 * sc), Math.max(2, Math.round(4 * sc)), Math.round(30 * sc));
      ctx.fillRect(Math.round(ptR.x - 2 * sc), Math.round(y - 30 * sc), Math.max(2, Math.round(4 * sc)), Math.round(30 * sc));
      ctx.fillRect(Math.round(ptL.x), Math.round(y - 30 * sc), Math.round(ptR.x - ptL.x), Math.max(3, Math.round(8 * sc)));
      if (sc > 0.5) texto("SALIDA", (ptL.x + ptR.x) / 2, y - 29 * sc, "#ffe9a8", Math.min(11, 5 * sc + 3), "center");
    }
    function dibujarTorre(pt) {
      const sc = pt.sc, x = Math.round(pt.x), y = Math.round(pt.y);
      ctx.fillStyle = "#3b2a1c"; ctx.fillRect(x - Math.round(3 * sc), Math.round(y - 70 * sc), Math.max(2, Math.round(6 * sc)), Math.round(70 * sc));
      ctx.fillStyle = "#222"; ctx.fillRect(x - Math.round(7 * sc), Math.round(y - 72 * sc), Math.round(14 * sc), Math.max(2, Math.round(4 * sc)));
    }
    function dibujarCanasta(pt) {
      const sc = pt.sc, x = Math.round(pt.x), y = Math.round(pt.y), t = getG().t, bob = Math.sin(t * 2) * sc;
      const w = 15 * sc, h = 14 * sc;
      ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(x, y, w * 1.1, 3 * sc, 0, 0, 6.283); ctx.fill();
      // cuerdas hasta el cable
      ctx.strokeStyle = "#222"; ctx.lineWidth = Math.max(1, sc * 0.5); ctx.beginPath(); ctx.moveTo(x - w * 0.8, y - h + bob); ctx.lineTo(x, y - 46 * sc); ctx.lineTo(x + w * 0.8, y - h + bob); ctx.stroke();
      ctx.fillStyle = "#222"; ctx.fillRect(x - 3 * sc, Math.round(y - 49 * sc), Math.round(6 * sc), Math.max(2, Math.round(4 * sc)));
      poli("#a87a3c", [[x - w, y - h + bob], [x + w, y - h + bob], [x + w * 0.8, y + bob], [x - w * 0.8, y + bob]]);
      ctx.fillStyle = "#c79a55"; ctx.fillRect(Math.round(x - w), Math.round(y - h + bob), Math.round(w * 2), Math.max(2, Math.round(3 * sc)));
      ctx.strokeStyle = "#7a5524"; ctx.lineWidth = 1; ctx.beginPath(); for (let i = -0.7; i <= 0.7; i += 0.35) { ctx.moveTo(x + i * w, y - h + 3 * sc + bob); ctx.lineTo(x + i * w * 0.9, y + bob); } ctx.stroke();
      if (M.sub === "cima" && M.puedeCanasta && dist(M.j, CANASTA) < 36) {
        const by = Math.round(y - 62 * sc);
        ctx.fillStyle = "rgba(10,8,22,.9)"; ctx.fillRect(98, by - 4, 124, 14);
        texto("E: lanzarse en la canasta", 160, by - 3, "#ffe14d", 9, "center");
      }
    }

    // ---------- clima sobre la escena: oscuridad, nieve, viento y rayos
    function dibujarClima() {
      const G = getG(), p = progreso(), w = M.viento.w, t = G.t, rz = M.rayo;
      // oscuridad de tormenta y viñeta
      ctx.fillStyle = "rgba(14,22,14," + (0.08 + 0.26 * p) + ")"; ctx.fillRect(0, 0, VW, VH);
      // niebla que va y viene sobre la senda lejana: a veces la cima desaparece y no sabes si llegarás
      if (M.sub === "carrera" || M.sub === "cuenta") {
        const duda = 0.5 + 0.5 * Math.sin(t * 0.55 + 1.3) * Math.sin(t * 0.23), al = clamp(0.25 + 0.6 * duda * (0.5 + 0.7 * p), 0, 0.85);
        const nb = ctx.createLinearGradient(0, HOR - 16, 0, HOR + 46);
        nb.addColorStop(0, "rgba(150,156,128,0)"); nb.addColorStop(0.35, "rgba(150,156,128," + al + ")"); nb.addColorStop(1, "rgba(150,156,128,0)");
        ctx.fillStyle = nb; ctx.fillRect(0, HOR - 16, VW, 62);
      }
      const vg = ctx.createRadialGradient(VW / 2, VH / 2 + 10, 34, VW / 2, VH / 2, 180);
      vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0," + (0.45 + 0.3 * p) + ")");
      ctx.fillStyle = vg; ctx.fillRect(0, 0, VW, VH);
      // siluetas oscuras de riscos en primer plano (como en un juego de sombras)
      if (M.sub === "carrera" || M.sub === "cuenta") {
        ctx.fillStyle = "rgba(4,6,5,.92)";
        for (const lado of [-1, 1]) {
          const bx = lado < 0 ? 0 : VW, sw = Math.sin(t * 0.7 + lado) * 2 + M.vel * 3;
          ctx.beginPath(); ctx.moveTo(bx, VH);
          for (let k = 0; k <= 6; k++) ctx.lineTo(bx - lado * (k * 9 + (k % 2 ? 6 : 0) + sw), VH - 10 - 70 * Math.exp(-k / 2.6) - (k % 2) * 9);
          ctx.lineTo(bx - lado * 64, VH); ctx.closePath(); ctx.fill();
        }
      }
      // latido: poca energía o al borde del precipicio
      { const G2 = getG(), bajo = G2.energia < 28 && M.sub === "carrera", borde = Math.abs(M.j.x) > HALF - 24 && M.sub === "carrera";
        if (bajo || borde) { const l = Math.pow(Math.max(0, Math.sin(t * (bajo ? 7 : 5))), 6) * 0.35, g2 = ctx.createRadialGradient(VW / 2, VH / 2, 60, VW / 2, VH / 2, 190);
          g2.addColorStop(0, "rgba(120,0,0,0)"); g2.addColorStop(1, "rgba(120,10,10," + l + ")"); ctx.fillStyle = g2; ctx.fillRect(0, 0, VW, VH); } }
      // nieve
      const n = Math.floor(30 + 130 * p), vx = -22 + M.viento.dir * w * 150;
      for (let i = 0; i < n; i++) {
        const c = M.copos[i];
        ctx.fillStyle = "rgba(255,255,255," + (0.5 + 0.4 * c.s / 1.4) + ")";
        const largo = Math.min(14, Math.abs(vx) * 0.05 * c.s);
        ctx.fillRect(Math.round(c.x), Math.round(c.y), Math.max(1, Math.round(largo)), 1 + (c.s > 1.1 ? 1 : 0));
      }
      if (M.viento.estado !== "calma") {
        const a = M.viento.estado === "activa" ? 0.55 : 0.25 * (Math.floor(t * 8) % 2);
        ctx.strokeStyle = "rgba(235,245,255," + a + ")"; ctx.lineWidth = 1;
        for (let i = 0; i < 9; i++) {
          const y = (i * 41 + t * 60) % VH, x = ((i * 97 + t * 520 * M.viento.dir) % (VW + 80) + VW + 80) % (VW + 80) - 40;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - M.viento.dir * 34, y); ctx.stroke();
        }
      }
      if (M.viento.estado !== "calma" || w > 0.05) {          // escombros y polvo que vuela con el viento
        const a = M.viento.estado === "aviso" ? 0.4 : 0.9;
        for (let i = 0; i < M.esc.length; i++) {
          const e = M.esc[i]; ctx.fillStyle = i % 3 ? "rgba(70,62,64," + a + ")" : "rgba(226,230,240," + a + ")";
          const l = 2 + Math.round(e.s * 4); ctx.fillRect(Math.round(e.x), Math.round(e.y), l, 1 + (i % 4 === 0 ? 1 : 0));
        }
      }
      dibujarRayo(rz);
    }
    function dibujarRayo(rz) {
      if (rz.boltT > 0 && rz.bolt) {
        const al = Math.min(1, rz.boltT * 5), lista = Array.isArray(rz.bolt[0][0]) ? rz.bolt : [rz.bolt];
        lista.forEach((pts, k) => {
          const g = k % 4 === 0 ? 1 : 0.5;
          for (const [ancho, col] of [[7 * g, "rgba(150,180,255,"], [3.5 * g, "rgba(200,220,255,"], [1.4 * g, "rgba(255,255,255,"]]) {
            ctx.strokeStyle = col + al * (ancho > 4 ? 0.25 : 1) + ")"; ctx.lineWidth = ancho;
            ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
          }
        });
      }
      if (rz.flash > 0) { ctx.fillStyle = "rgba(215,228,255," + rz.flash * 0.5 + ")"; ctx.fillRect(0, 0, VW, VH); }
    }

    // ---------- cinemática del último tramo (dibujada por el propio motor)
    function dibujarCine() {
      const c = M.cine, u = clamp(c.t / 4.6, 0, 1), e = suave(clamp(u * 1.6, 0, 1));
      ctx.save();
      ctx.translate(VW / 2, 140); const z = 1 + 0.32 * suave(u); ctx.scale(z, z); ctx.translate(-VW / 2, -140);
      dibujarCarrera({ camH: lerp(1, 0.5, e), sinLineas: true });
      ctx.restore();
      dibujarClima();
      const bh = Math.round(24 * clamp(c.t / 0.5, 0, 1));
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, VW, bh); ctx.fillRect(0, VH - bh, VW, bh);
      const a = clamp((c.t - 0.5) / 0.5, 0, 1), sa = clamp(1 - (c.t - 4.0) / 0.6, 0, 1) * a;
      ctx.globalAlpha = sa;
      texto("¡ÚLTIMO TRAMO!", 160, 30, "#ffe9a8", 20, "center");
      texto("La cima está a la vista... y la tormenta ya está encima.", 160, 56, "#fff", 9, "center");
      ctx.globalAlpha = 1;
      if (c.t > 1.2) texto("Enter: saltar", VW - 6, VH - 18, "#9ab", 8, "right");
    }

    // ---------- interfaz de la carrera
    function panelHud(x, y, w, h) {
      poli("rgba(12,18,42,.84)", [[x + 4, y], [x + w, y], [x + w, y + h - 4], [x + w - 4, y + h], [x, y + h], [x, y + 4]]);
      ctx.fillStyle = "#4aa3ff"; ctx.fillRect(x, y + 4, 2, h - 8);
    }
    function dibujarHud() {
      const G = getG(), j = M.j, L = M.laska;
      // título y cronómetro (arriba a la izquierda)
      panelHud(3, 3, 112, 21);
      ctx.fillStyle = "#e8edf8"; ctx.beginPath(); ctx.moveTo(8, 18); ctx.lineTo(13, 8); ctx.lineTo(16, 13); ctx.lineTo(19, 9); ctx.lineTo(25, 18); ctx.fill();
      texto("PICO TORMENTA", 30, 8, "#fff", 10);
      panelHud(3, 26, 112, 19);
      ctx.strokeStyle = "#e8edf8"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(13, 36, 5, 0, 6.283); ctx.moveTo(13, 36); ctx.lineTo(13, 33); ctx.moveTo(13, 36); ctx.lineTo(15.5, 37); ctx.stroke(); ctx.fillStyle = "#e8edf8"; ctx.fillRect(11.5, 28, 3, 2);
      const tt = Math.max(0, M.t), mm = Math.floor(tt / 60), ss = Math.floor(tt % 60), cc = Math.floor((tt * 100) % 100), p2 = n => String(n).padStart(2, "0");
      texto("00:" + p2(mm) + ":" + p2(ss) + ":" + p2(cc), 24, 30, "#ffe9a8", 11);
      // energía
      ctx.fillStyle = "#000"; ctx.fillRect(4, 49, 62, 8); ctx.fillStyle = "#2a2740"; ctx.fillRect(5, 50, 60, 6);
      ctx.fillStyle = j.roca ? "#b7b3cc" : "#4cc9f0"; ctx.fillRect(5, 50, Math.round(60 * G.energia / 100), 6);
      texto("ENERGÍA", 70, 48, "#cfe", 9);
      // velocímetro (arriba a la derecha)
      const kmh = Math.round(clamp(-j.vy, 0, 300) * 2.2), cx = VW - 28, cy = 28, rad = 20;
      ctx.fillStyle = "rgba(12,18,42,.84)"; ctx.beginPath(); ctx.arc(cx, cy, rad + 5, 0, 6.283); ctx.fill();
      const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22, frac = clamp(kmh / 300, 0, 1);
      for (let i = 0; i < 24; i++) {
        const f0 = i / 24, f1 = (i + 0.8) / 24, on = f0 <= frac;
        ctx.strokeStyle = on ? "rgb(" + (255 - 25 * f0 | 0) + "," + (210 - 170 * f0 | 0) + "," + (40 + 20 * f0 | 0) + ")" : "rgba(120,130,160,.35)";
        ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, rad, lerp(a0, a1, f0), lerp(a0, a1, f1)); ctx.stroke();
      }
      texto("KM/H", cx, cy - 11, "#cfd6ea", 7, "center"); texto(String(kmh), cx, cy - 4, "#fff", 13, "center");
      texto(Math.round(1200 + (LARGO - j.y) * 0.8) + " m", cx, cy + 31, "#9ab", 8, "center");
      if (M.sub === "carrera") {
        const dif = Math.round((L.y - j.y) * 0.8);
        if (!L.llego && M.ganador !== "laska") texto(dif >= 0 ? "Vas " + dif + " m adelante" : "Laska va " + (-dif) + " m adelante", 191, 3, dif >= 0 ? "#9eff9e" : "#ff9e9e", 9, "center");
        else if (M.ganador === "laska") texto("Laska ya llegó", 191, 3, "#ff9e9e", 9, "center");
      }
      // posición (abajo a la izquierda)
      const pos = (M.ganador === "laska" || (!M.ganador && L.y < j.y)) ? 2 : 1;
      panelHud(3, VH - 31, 60, 28);
      texto("POSICIÓN", 9, VH - 29, "#9ab", 8);
      texto(pos + "/2", 9, VH - 19, pos === 1 ? "#9eff9e" : "#ff9e9e", 14);
      // mini mapa del recorrido (abajo a la derecha)
      const ruta = u => [VW - 20 + Math.sin(u * 7.5) * 8 + Math.sin(u * 2.3) * 4, lerp(168, 112, u)];
      for (const [col, ancho] of [["rgba(8,10,24,.75)", 5], ["#eef1fa", 2.4]]) {
        ctx.strokeStyle = col; ctx.lineWidth = ancho; ctx.lineJoin = "round"; ctx.beginPath();
        for (let i = 0; i <= 32; i++) { const [x, y] = ruta(i / 32); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke();
      }
      { const [fx, fy] = ruta(1); for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) { ctx.fillStyle = (i + k) % 2 ? "#111" : "#fff"; ctx.fillRect(fx + 1 + i * 2, fy - 9 + k * 2, 2, 2); } ctx.fillStyle = "#ddd"; ctx.fillRect(fx, fy - 10, 1, 10); }
      const pu = clamp((LARGO - L.y) / (LARGO - META), 0, 1), pj = clamp((LARGO - j.y) / (LARGO - META), 0, 1);
      const [lx, ly] = ruta(pu), [px, py] = ruta(pj);
      ctx.fillStyle = "#9fd8ff"; ctx.beginPath(); ctx.arc(lx, ly, 2.5, 0, 6.283); ctx.fill();
      ctx.fillStyle = "rgba(8,10,24,.85)"; ctx.beginPath(); ctx.arc(px, py, 5.5, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(px, py + 1, 2, 0, 6.283); ctx.fill();
      for (const [dx, dy] of [[-3, -2], [-1, -4], [1.5, -4], [3.5, -2]]) { ctx.beginPath(); ctx.arc(px + dx * 0.9, py + dy * 0.9, 0.9, 0, 6.283); ctx.fill(); }
      // peligro: borde del precipicio
      if (!j.caida && M.sub !== "cuenta" && Math.abs(j.x) > HALF - 16) {
        const lado = Math.sign(j.x), al = 0.22 + 0.18 * (Math.floor(G.t * 8) % 2);
        const g = ctx.createLinearGradient(lado > 0 ? VW : 0, 0, lado > 0 ? VW - 70 : 70, 0);
        g.addColorStop(0, "rgba(255,40,60," + al + ")"); g.addColorStop(1, "rgba(255,40,60,0)"); ctx.fillStyle = g; ctx.fillRect(lado > 0 ? VW - 70 : 0, 0, 70, VH);
        texto("¡BORDE!", 160, 66, "#ff8a9a", 12, "center");
      }
      if (j.caida && j.caida.t > 0.9) { ctx.fillStyle = "rgba(0,0,0," + clamp((j.caida.t - 0.9) / 0.4, 0, 1) + ")"; ctx.fillRect(0, 0, VW, VH); }
      // ayudas
      if (M.sub === "carrera" && M.t < 8) {
        ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(70, VH - 30, 180, 26);
        texto(G.activo === "togo" ? "Togo: mantén K = Modo Roca" : "Sasy: K = ráfaga (gasta energía)", 160, VH - 28, "#fff", 9, "center");
        texto("C: cambiar de perro · huesos = energía", 160, VH - 16, "#cfe", 9, "center");
      }
      if (M.viento.estado === "aviso") {
        const flecha = M.viento.dir > 0 ? "»»»" : "«««";
        if (Math.floor(G.t * 6) % 2) texto(flecha + "  VIENTO  " + flecha, 160, 40, "#bfe9ff", 12, "center");
      }
      if (M.sub === "cuenta") texto(String(Math.ceil(M.cuenta)), 160, 40, "#ffe14d", 40, "center");
      if (M.aviso && M.aviso.s) texto(M.aviso.s, 160, 56, M.aviso.color, 14, "center");
      if (M.sub === "cima" && !M.puedeCanasta && !G.dialogo && M.ganador === "tu" && !M.laska.llego) texto("Esperando a Laska...", 160, 40, "#9fd8ff", 10, "center");
    }

    // ---------- nubes (sprites opacos)
    const cacheNubes = {};
    function nubeImg(r, a, b) {
      const k = r + a + b; if (cacheNubes[k]) return cacheNubes[k];
      const c = document.createElement("canvas"); c.width = Math.ceil(r * 6.4); c.height = Math.ceil(r * 2.8);
      const x = c.getContext("2d");
      const blobs = (col, dy, esc) => {
        x.fillStyle = col;
        for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(r * 1.1 + i * r * 0.75, r * 1.6 + Math.sin(i * 2.3) * r * 0.28 + dy, r * (0.72 + 0.28 * Math.sin(i + 1)) * esc, 0, 6.283); x.fill(); }
      };
      blobs(a, 0, 1); blobs(b, -r * 0.22, 0.8);
      return (cacheNubes[k] = c);
    }
    // nube opaca (a = cuerpo, b = parte alta) que se dibuja con una transparencia uniforme
    function nube(x, y, r, a, b, alpha) {
      ctx.globalAlpha = alpha == null ? 1 : alpha; ctx.drawImage(nubeImg(Math.round(r), a, b), Math.round(x), Math.round(y)); ctx.globalAlpha = 1;
    }

    // ---------- previa: panorama de la montaña
    function bolt(x0, y0, x1, y1, semilla) {
      const pts = [[x0, y0]], n = 7;
      for (let i = 1; i < n; i++) pts.push([lerp(x0, x1, i / n) + (hash(semilla, i) - 0.5) * 22, lerp(y0, y1, i / n)]);
      pts.push([x1, y1]);
      ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
    }
    // c = { x, y, z }: centro de cámara y zoom sobre el mundo del panorama (320 de ancho, ~250 de alto)
    function panorama(c, tormenta) {
      const t = getG().t, k = Math.floor(t / 3.1), ph = t / 3.1 - k;
      const destello = hash(k, 7) < 0.65 && ph < 0.13 ? 1 - ph / 0.13 : 0;
      const g = ctx.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, rgb(lerp(34, 14, tormenta), lerp(40, 18, tormenta), lerp(66, 36, tormenta)));
      g.addColorStop(0.6, rgb(lerp(96, 54, tormenta), lerp(100, 58, tormenta), lerp(130, 86, tormenta)));
      g.addColorStop(1, rgb(lerp(150, 96, tormenta), lerp(130, 84, tormenta), lerp(150, 110, tormenta)));
      ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
      ctx.save();
      ctx.translate(VW / 2, VH / 2); ctx.scale(c.z, c.z); ctx.translate(-c.x, -c.y);
      // nubes de tormenta (capas lejanas)
      for (let i = 0; i < 5; i++) { const x = ((i * 150 + t * (6 + i)) % 620) - 190; nube(x, 12 + (i % 2) * 16, 22, "#3c4066", "#5a5f88", 0.7); }
      for (let i = 0; i < 7; i++) { const x = ((i * 100 + t * (3 + i)) % 640) - 200; nube(x, -34 + (i % 3) * 20, 34 + (i % 2) * 8, "#14162a", "#252848", 0.95); }
      // cordillera lejana
      ctx.fillStyle = "#3d4163"; ctx.beginPath(); ctx.moveTo(-200, 300); ctx.lineTo(-200, 150); ctx.lineTo(-120, 120); ctx.lineTo(-60, 150); ctx.lineTo(0, 110); ctx.lineTo(60, 160); ctx.lineTo(100, 140); ctx.lineTo(110, 300); ctx.fill();
      ctx.beginPath(); ctx.moveTo(250, 300); ctx.lineTo(250, 140); ctx.lineTo(300, 100); ctx.lineTo(350, 150); ctx.lineTo(420, 110); ctx.lineTo(520, 160); ctx.lineTo(520, 300); ctx.fill();
      // montaña principal
      ctx.fillStyle = "#2b2e49";
      ctx.beginPath(); ctx.moveTo(-20, 320); ctx.lineTo(30, 214); ctx.lineTo(80, 176); ctx.lineTo(112, 122); ctx.lineTo(140, 88); ctx.lineTo(160, 56);
      ctx.lineTo(176, 90); ctx.lineTo(184, 140); ctx.lineTo(190, 215); ctx.lineTo(190, 320); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#3a3e5e"; ctx.beginPath(); ctx.moveTo(30, 214); ctx.lineTo(80, 176); ctx.lineTo(112, 122); ctx.lineTo(140, 88); ctx.lineTo(160, 56); ctx.lineTo(150, 130); ctx.lineTo(120, 190); ctx.lineTo(90, 240); ctx.lineTo(60, 320); ctx.lineTo(-20, 320); ctx.fill();
      ctx.fillStyle = "#dfe6f4"; ctx.beginPath(); ctx.moveTo(160, 56); ctx.lineTo(176, 90); ctx.lineTo(170, 98); ctx.lineTo(164, 90); ctx.lineTo(157, 102); ctx.lineTo(148, 92); ctx.lineTo(140, 88); ctx.lineTo(150, 74); ctx.fill();
      // ladera con árboles (abajo)
      ctx.fillStyle = "#1e3a2c"; for (let i = 0; i < 14; i++) { const x = -10 + i * 14, y = 262 - (i % 4) * 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 6, y - 22); ctx.lineTo(x + 12, y); ctx.fill(); }
      // refugio al otro lado del abismo
      ctx.fillStyle = "#2b2e49"; ctx.beginPath(); ctx.moveTo(214, 320); ctx.lineTo(226, 200); ctx.lineTo(246, 178); ctx.lineTo(300, 172); ctx.lineTo(360, 180); ctx.lineTo(360, 320); ctx.fill();
      ctx.fillStyle = "#dfe6f4"; ctx.beginPath(); ctx.moveTo(228, 196); ctx.lineTo(246, 178); ctx.lineTo(300, 172); ctx.lineTo(340, 178); ctx.lineTo(300, 182); ctx.lineTo(250, 186); ctx.fill();
      ctx.fillStyle = "#5a3d22"; ctx.fillRect(250, 156, 24, 17); ctx.fillStyle = "#3b2a1c"; ctx.beginPath(); ctx.moveTo(247, 157); ctx.lineTo(262, 145); ctx.lineTo(277, 157); ctx.fill();
      ctx.fillStyle = "#ffcf5a"; ctx.fillRect(255, 161, 6, 6); ctx.fillStyle = "rgba(255,207,90,.25)"; ctx.beginPath(); ctx.arc(258, 164, 11, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#3b2a1c"; ctx.fillRect(268, 142, 3, 8);
      for (let i = 0; i < 4; i++) { ctx.fillStyle = "rgba(200,200,215," + (0.4 - i * 0.09) + ")"; ctx.beginPath(); ctx.arc(270 + Math.sin(t + i) * 4 + i * 3, 138 - i * 8 - (t * 8 % 8), 3 + i, 0, 6.283); ctx.fill(); }
      // estación de la cima y cable
      ctx.fillStyle = "#4a321c"; ctx.fillRect(154, 52, 14, 5); ctx.fillRect(166, 48, 2, 10);
      ctx.strokeStyle = "#101018"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(167, 52); ctx.quadraticCurveTo(212, 124, 256, 160); ctx.stroke();
      // mar de nubes en el abismo
      for (let i = 0; i < 8; i++) { const x = ((i * 80 + t * (5 + i % 3 * 2)) % 560) - 190; nube(x, 190 + (i % 3) * 8, 28, "#7e84a6", "#a9aec8", 0.85); }
      for (let i = 0; i < 6; i++) { const x = ((i * 100 + t * 9) % 600) - 200; nube(x, 214 + (i % 2) * 10, 32, "#4d5276", "#6a7094", 0.95); }
      // rayos
      if (destello > 0) {
        ctx.strokeStyle = "rgba(220,232,255," + destello + ")"; ctx.lineWidth = 2.5;
        const bx = 40 + hash(k, 3) * 240; bolt(bx, 20, bx + (hash(k, 4) - 0.5) * 60, 110 + hash(k, 5) * 60, k);
        ctx.strokeStyle = "rgba(255,255,255," + destello + ")"; ctx.lineWidth = 1; bolt(bx, 20, bx + (hash(k, 4) - 0.5) * 60, 110 + hash(k, 5) * 60, k);
      }
      ctx.restore();
      if (destello > 0) { ctx.fillStyle = "rgba(205,220,255," + destello * 0.4 + ")"; ctx.fillRect(0, 0, VW, VH); }
      return destello;
    }
    function dibujarPrevia() {
      const G = getG(), u = suave(clamp((G.t - M.t0) / 9, 0, 1));
      panorama({ x: 160, y: lerp(210, 90, u), z: 1 }, 0.55 + 0.4 * u);
      // los tres perritos al pie de la montaña
      if (u < 0.75) {
        
        ctx.save(); ctx.translate(VW / 2, VH / 2); ctx.translate(-160, -lerp(210, 90, u));
        ctx.drawImage(IMG.togo_arriba, 104, 244); ctx.drawImage(IMG.sasy_arriba, 122, 246); ctx.drawImage(IMG.laska_arriba, 144, 244);
        ctx.restore();
      }
      const a = 0.05 + 0.2 * (1 - u);
      ctx.fillStyle = "rgba(0,0,10," + a + ")"; ctx.fillRect(0, 0, VW, VH);
      texto("PICO TORMENTA", 160, 8, "#ffe9a8", 16, "center");
    }

    // ---------- viaje en canasta
    function dibujarViaje() {
      const G = getG(), v = M.viaje, u = suave(clamp((v.t - 0.4) / (VIAJE - 0.8), 0, 1));
      const sx = 167, sy = 52, ex = 256, ey = 160, cx = 212, cy = 124;       // el cable del panorama
      const bx = (1 - u) * (1 - u) * sx + 2 * (1 - u) * u * cx + u * u * ex;
      const by = (1 - u) * (1 - u) * sy + 2 * (1 - u) * u * cy + u * u * ey;
      const z = lerp(2.3, 1.7, u);
      const cam = { x: clamp(bx, 120, 220), y: by + 6, z };
      const rz = M.rayo;
      const dest = panorama(cam, 0.95);
      ctx.save(); ctx.translate(VW / 2, VH / 2); ctx.scale(z, z); ctx.translate(-cam.x, -cam.y);
      const sw = Math.sin(v.t * 2.2) * 0.12 + Math.sin(v.t * 5.3) * 0.04;
      ctx.translate(bx, by); ctx.rotate(sw);
      ctx.strokeStyle = "#222"; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(-5, 7); ctx.lineTo(0, 0); ctx.lineTo(5, 7); ctx.stroke();
      ctx.fillStyle = "#222"; ctx.fillRect(-2, -1.5, 4, 2);
      ctx.drawImage(IMG.togo_arriba, -9.5, 0, 8, 8); ctx.drawImage(IMG.laska_arriba, -3, -1, 8, 8); ctx.drawImage(IMG.sasy_arriba, 3, 0, 8, 8);
      ctx.fillStyle = "#a87a3c"; ctx.fillRect(-10, 5.5, 20, 7); ctx.fillStyle = "#c79a55"; ctx.fillRect(-10, 5.5, 20, 1.6);
      ctx.strokeStyle = "#7a5524"; ctx.lineWidth = 0.5; ctx.beginPath(); for (let i = -8; i <= 8; i += 4) { ctx.moveTo(i, 7); ctx.lineTo(i, 12.5); } ctx.stroke();
      ctx.restore();
      // nieve lateral y oscuridad
      const n = 150, vx = -170;
      for (let i = 0; i < n; i++) { const c = M.copos[i]; ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.fillRect(Math.round(c.x), Math.round(c.y), 1 + Math.round(c.s * 4), 1); }
      const vg = ctx.createRadialGradient(VW / 2, VH / 2, 50, VW / 2, VH / 2, 200);
      vg.addColorStop(0, "rgba(0,0,12,0)"); vg.addColorStop(1, "rgba(0,0,12,.55)"); ctx.fillStyle = vg; ctx.fillRect(0, 0, VW, VH);
      if (rz.flash > 0) { ctx.fillStyle = "rgba(215,228,255," + rz.flash * 0.45 + ")"; ctx.fillRect(0, 0, VW, VH); }
      if (u > 0.55) texto("Se ve el refugio...", 160, 150, "#ffe9a8", 10, "center");
    }

    // ---------- refugio, de noche
    function dibujarRefugio() {
      const G = getG(), t = G.t, r = M.refugio, rz = M.rayo;
      // pared de tablas
      ctx.fillStyle = "#5a3d22"; ctx.fillRect(0, 0, VW, 112);
      for (let x = 0; x < VW; x += 20) { ctx.fillStyle = (x / 20) % 2 ? "#654427" : "#58391f"; ctx.fillRect(x, 0, 20, 112); ctx.fillStyle = "#3b2a1c"; ctx.fillRect(x, 0, 1, 112); }
      // piso
      ctx.fillStyle = "#3f2a17"; ctx.fillRect(0, 112, VW, VH - 112);
      for (let y = 118; y < VH; y += 12) { ctx.fillStyle = "#4b331c"; ctx.fillRect(0, y, VW, 1); }
      ctx.fillStyle = "#2a1b0e"; ctx.fillRect(0, 110, VW, 3);
      // ventana con la tormenta
      ctx.fillStyle = "#2a1b0e"; ctx.fillRect(26, 22, 70, 58);
      const fondo = ctx.createLinearGradient(0, 26, 0, 76); fondo.addColorStop(0, "#1a1d36"); fondo.addColorStop(1, "#40456a");
      ctx.fillStyle = fondo; ctx.fillRect(30, 26, 62, 50);
      ctx.fillStyle = "rgba(255,255,255,.75)"; for (let i = 0; i < 26; i++) { const x = 30 + ((i * 23 + t * 120) % 62), y = 26 + ((i * 37 + t * 70) % 50); ctx.fillRect(x, y, 2, 1); }
      if (rz.flash > 0) { ctx.fillStyle = "rgba(220,232,255," + rz.flash * 0.9 + ")"; ctx.fillRect(30, 26, 62, 50); }
      ctx.fillStyle = "#2a1b0e"; ctx.fillRect(60, 26, 2, 50); ctx.fillRect(30, 50, 62, 2);
      // chimenea
      ctx.fillStyle = "#4a4a5a"; ctx.fillRect(208, 34, 84, 80); ctx.fillStyle = "#5a5a6c"; for (let y = 36; y < 112; y += 10) for (let x = 210; x < 290; x += 14) ctx.fillRect(x + ((y / 10) % 2 ? 6 : 0), y, 12, 8);
      ctx.fillStyle = "#17120e"; ctx.fillRect(224, 62, 52, 52);
      for (let i = 0; i < 6; i++) {                                // llamas
        const fx = 230 + i * 8, alto = 18 + Math.sin(t * 9 + i * 1.7) * 6 + (i % 2) * 5;
        ctx.fillStyle = "#ff8a2b"; ctx.beginPath(); ctx.moveTo(fx - 5, 112); ctx.lineTo(fx, 112 - alto); ctx.lineTo(fx + 5, 112); ctx.fill();
        ctx.fillStyle = "#ffd84d"; ctx.beginPath(); ctx.moveTo(fx - 2.5, 112); ctx.lineTo(fx, 112 - alto * 0.6); ctx.lineTo(fx + 2.5, 112); ctx.fill();
      }
      ctx.fillStyle = "#6b4a2b"; ctx.fillRect(228, 108, 44, 5);
      // camas y perros durmiendo
      const camas = [{ x: 76, n: "togo" }, { x: 130, n: "laska" }, { x: 184, n: "sasy" }];
      camas.forEach((c, i) => {
        ctx.fillStyle = "#7a2f3a"; ctx.fillRect(c.x - 20, 132, 44, 18); ctx.fillStyle = "#a54553"; ctx.fillRect(c.x - 20, 132, 44, 5);
        ctx.fillStyle = "#f2e8d6"; ctx.fillRect(c.x - 18, 129, 12, 6);
        const img = IMG[c.n + "_lado"], resp = Math.sin(t * 2 + i) * 0.5;
        ctx.save(); ctx.translate(c.x + 2, 146); ctx.scale(-1, 1 + resp * 0.03); ctx.drawImage(img, -14, -26, 28, 28); ctx.restore();
        ctx.fillStyle = "#c9506a"; ctx.fillRect(c.x - 6, 140, 30, 9); ctx.fillStyle = "#e07088"; ctx.fillRect(c.x - 6, 140, 30, 2);
        if (r.dormir || r.t > 2) { const zy = ((t * 10 + i * 8) % 22); ctx.globalAlpha = 1 - zy / 22; texto("z", c.x + 6 + Math.sin(t + i) * 3, 124 - zy, "#cfe", 9 + (i % 2) * 2); ctx.globalAlpha = 1; }
      });
      // farol
      ctx.fillStyle = "#222"; ctx.fillRect(150, 18, 2, 12); ctx.fillStyle = "#ffcf5a"; ctx.fillRect(146, 30, 10, 10); ctx.fillStyle = "rgba(255,207,90,.18)"; ctx.beginPath(); ctx.arc(151, 35, 24 + Math.sin(t * 7) * 1.5, 0, 6.283); ctx.fill();
      // luz del fuego y noche
      const fuego = ctx.createRadialGradient(250, 100, 6, 250, 100, 190 + Math.sin(t * 11) * 6);
      fuego.addColorStop(0, "rgba(255,150,50," + (0.34 + 0.05 * Math.sin(t * 13)) + ")"); fuego.addColorStop(1, "rgba(255,120,30,0)");
      ctx.fillStyle = fuego; ctx.fillRect(0, 0, VW, VH);
      if (M.oscuro > 0) {
        ctx.fillStyle = "rgba(6,8,32," + (0.62 * M.oscuro) + ")"; ctx.fillRect(0, 0, VW, VH);
        ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = fuego; ctx.fillRect(0, 0, VW, VH); ctx.globalCompositeOperation = "source-over";
        if (M.oscuro > 0.8) texto("Buenas noches...", 160, 14, "#cfe", 12, "center");
      }
    }

    return { iniciar, actualizar, dibujar, get M() { return M; }, META, LARGO, CANASTA, HALF };
  };
})();
