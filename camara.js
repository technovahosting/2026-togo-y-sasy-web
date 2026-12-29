// Control por cámara: el jugador sostiene un objeto ROJO en cada mano y los mueve como si corriera.
//  - subir y bajar las manos  -> el perro avanza (flecha arriba virtual)
//  - inclinar las manos a un lado -> mueve a izquierda o derecha
//  - las dos manos arriba -> poder (tecla K)
// Todo se calcula en el navegador con una miniatura de 64 × 48; la imagen nunca sale del equipo.
(function () {
  "use strict";
  const W = 64, H = 48;
  const UMBRAL = 0.5;                       // velocidad vertical (alturas de imagen por segundo) que cuenta como «correr»

  const esRojo = (r, g, b) => r > 120 && r - g > 60 && r - b > 50 && g < 160;

  // Busca los objetos rojos en una imagen RGBA y devuelve hasta dos manos {x, y, n} (x e y de 0 a 1, ordenadas de izquierda a derecha)
  function analizar(px, w, h) {
    const xs = [], ys = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (esRojo(px[i], px[i + 1], px[i + 2])) { xs.push(x); ys.push(y); }
    }
    if (xs.length < 6) return [];
    let a = 0, b = 0;
    for (let i = 1; i < xs.length; i++) { if (xs[i] < xs[a]) a = i; if (xs[i] > xs[b]) b = i; }
    let c = [[xs[a], ys[a]], [xs[b], ys[b]]];
    if (Math.abs(c[0][0] - c[1][0]) < w * 0.14) c = [[xs[a], ys[a]]];          // un solo objeto
    let cl = [];
    for (let it = 0; it < 5; it++) {
      cl = c.map(() => ({ sx: 0, sy: 0, n: 0 }));
      for (let i = 0; i < xs.length; i++) {
        let k = 0, dm = 1e9;
        for (let q = 0; q < c.length; q++) { const d = (xs[i] - c[q][0]) ** 2 + (ys[i] - c[q][1]) ** 2; if (d < dm) { dm = d; k = q; } }
        cl[k].sx += xs[i]; cl[k].sy += ys[i]; cl[k].n++;
      }
      c = c.map((p, q) => cl[q].n ? [cl[q].sx / cl[q].n, cl[q].sy / cl[q].n] : p);
    }
    return c.map((p, q) => ({ x: (p[0] + 0.5) / w, y: (p[1] + 0.5) / h, n: cl[q].n })).filter(m => m.n >= 5).sort((p, q) => p.x - q.x);
  }

  function crearCamara() {
    const C = {
      activa: false, estado: "apagada", msg: "",            // estado: apagada | pidiendo | buscando | error
      abajo: new Set(), pulsada: new Set(),                  // teclas virtuales que el juego mezcla con el teclado
      manos: [], energia: 0, listoSeg: 0, sinManos: 0, centro: 0.5, sim: null, avanza: 0, arriba: 0, kAntes: false, ritmo: 0,
    };
    let video = null, flujo = null, acum = 0, previas = null;
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const cx = cv.getContext("2d", { willReadFrequently: true });

    C.analizar = analizar;
    C.activar = async function () {
      C.activa = true; C.estado = "pidiendo"; C.msg = "Permite el acceso a la cámara"; C.listoSeg = 0; C.manos = []; previas = null;
      if (C.sim) { C.estado = "buscando"; return; }
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("Este navegador no ofrece cámara (hace falta https o localhost)");
        flujo = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240, facingMode: "user" }, audio: false });
        video = document.createElement("video"); video.muted = true; video.playsInline = true; video.srcObject = flujo; await video.play();
        C.estado = "buscando"; C.msg = "";
      } catch (e) { C.estado = "error"; C.msg = "No se pudo abrir la cámara: " + (e && e.message ? e.message : e); }
    };
    C.apagar = function () {
      if (flujo) flujo.getTracks().forEach(t => t.stop());
      flujo = null; video = null; C.activa = false; C.estado = "apagada"; C.manos = []; C.abajo.clear(); C.pulsada.clear(); C.energia = 0; C.avanza = 0;
    };
    // pruebas sin cámara: simular([{x,y},{x,y}]) (o null para volver a la cámara real)
    C.simular = function (m) { C.sim = m; if (m && C.activa && C.estado === "pidiendo") C.estado = "buscando"; };

    C.actualizar = function (dt) {
      if (!C.activa || (C.estado !== "buscando")) { C.abajo.clear(); return; }
      let manos;
      if (C.sim) { manos = C.sim; acum += dt; }
      else {
        acum += dt; manos = C.manos;
        if (video && video.readyState >= 2 && acum >= 1 / 20) {
          cx.save(); cx.translate(W, 0); cx.scale(-1, 1); cx.drawImage(video, 0, 0, W, H); cx.restore();      // espejo, como un reflejo
          manos = analizar(cx.getImageData(0, 0, W, H).data, W, H);
        } else { C.abajo.clear(); C.mantener(dt); return; }
      }
      const dtm = Math.max(acum, 1e-3); acum = 0;
      // velocidad vertical de las manos (solo si se ve el mismo número de manos que antes)
      let v = 0;
      if (previas && previas.length === manos.length && manos.length) {
        for (let i = 0; i < manos.length; i++) v += Math.abs(manos[i].y - previas[i].y) / dtm;
        v /= Math.max(1, manos.length) * 0.7;
      }
      previas = manos.map(m => ({ x: m.x, y: m.y }));
      C.manos = manos;
      C.energia += (v - C.energia) * Math.min(1, dtm * 6);
      C.ritmo = Math.min(1, C.energia / (UMBRAL * 2.5));
      if (C.energia > UMBRAL) C.avanza = 0.4;
      C.sinManos = manos.length ? 0 : C.sinManos + dtm;
      C.listoSeg = manos.length >= 2 ? C.listoSeg + dtm : 0;
      if (manos.length >= 2 && C.listoSeg < 1.0) C.centro += ((manos[0].x + manos[1].x) / 2 - C.centro) * Math.min(1, dtm * 4);   // el centro se aprende al calibrar
      C.mantener(dtm);
    };
    // convierte lo visto en teclas virtuales
    C.mantener = function (dt) {
      C.avanza = Math.max(0, C.avanza - dt);
      C.abajo.clear();
      if (C.sinManos > 0.8) { C.arriba = 0; C.avanza = 0; return; }
      if (C.avanza > 0) C.abajo.add("ArrowUp");
      if (C.manos.length) {
        const mx = C.manos.reduce((s, m) => s + m.x, 0) / C.manos.length, my = C.manos.reduce((s, m) => s + m.y, 0) / C.manos.length;
        if (mx - C.centro > 0.13) C.abajo.add("ArrowRight"); else if (mx - C.centro < -0.13) C.abajo.add("ArrowLeft");
        C.arriba = my < 0.22 ? C.arriba + dt : 0;                                   // las dos manos bien arriba = poder
      }
      const k = C.arriba > 0.3;
      if (k) { C.abajo.add("KeyK"); if (!C.kAntes) C.pulsada.add("KeyK"); }
      C.kAntes = k;
    };
    // vista en miniatura con las manos marcadas
    C.dibujarVista = function (ctx, x, y, w, h) {
      ctx.save();
      ctx.fillStyle = "#06080a"; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
      if (!C.sim && video) { ctx.imageSmoothingEnabled = true; ctx.drawImage(cv, x, y, w, h); ctx.imageSmoothingEnabled = false; }
      ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(x, y, w, h);
      for (const m of C.manos) {
        ctx.strokeStyle = "#ffe14d"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x + m.x * w, y + m.y * h, Math.max(3, w * 0.07), 0, 6.283); ctx.stroke();
        ctx.fillStyle = "#ff3a3a"; ctx.fillRect(Math.round(x + m.x * w) - 1, Math.round(y + m.y * h) - 1, 3, 3);
      }
      ctx.strokeStyle = C.manos.length >= 2 ? "#7dff9a" : "#ff9e9e"; ctx.lineWidth = 1; ctx.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1);
      ctx.restore();
    };
    return C;
  }
  window.crearCamara = crearCamara;
})();
