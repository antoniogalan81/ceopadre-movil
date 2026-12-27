// HABLAR CON MAMA (27-12): conversación de voz con las manos libres en el móvil. Escucha → el PC transcribe y MAMA contesta →
// el móvil lo dice en voz alta → vuelve a escuchar. No hay canal ni historial nuevos: la nota de voz y la respuesta son las de
// siempre (web/mama-movil.js → canal cifrado → transcripción en local). La voz de Mama es la del propio móvil (speechSynthesis).
// No se usa el reconocimiento de voz del navegador: en Chrome manda el audio a Google.
// El micrófono sólo se abre tras un toque de Antonio y se suelta mientras Mama piensa o habla, al ocultar la app y al cerrar.
import { h } from './dom.js';

// ---------------------------------------------------------------- funciones puras

export const OIR = { minVozMs: 240, silencioMs: 1500, sinVozMs: 8000, piso: 0.008, factor: 3 };
/** Decide cuándo ha terminado de hablar. `paso(nivel, t)` → 'sigue' | 'fin' (habló y calló) | 'nada' (no dijo nada).
 *  El umbral se ajusta al ruido del sitio: el nivel más bajo oído hace poco, por `factor`. */
export function detectorVoz(o = {}) {
  const c = { ...OIR, ...o };
  let t0 = null, antes = 0, ruido = null, vozMs = 0, ultimaVoz = 0;
  return {
    get hablo() { return vozMs >= c.minVozMs; },
    paso(nivel, t) {
      if (t0 === null) { t0 = antes = t; ruido = nivel; return 'sigue'; }
      const dt = Math.min(t - antes, 250); antes = t;
      ruido = nivel < ruido ? nivel : ruido + (nivel - ruido) * Math.min(1, dt / 8000); // baja al momento, sube despacio
      if (nivel > Math.max(c.piso, Math.min(ruido * c.factor, 0.08))) { vozMs += dt; ultimaVoz = t; }
      if (vozMs >= c.minVozMs) return t - ultimaVoz >= c.silencioMs ? 'fin' : 'sigue';
      return t - t0 >= c.sinVozMs ? 'nada' : 'sigue';
    },
  };
}

/** Lo que se dice en voz alta: sin formato, enlaces ni símbolos que el sintetizador deletrearía. */
export function textoHablado(s) {
  return String(s || '').replace(/```[\s\S]*?```/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, 'un enlace')
    .replace(/^\s*(?:[-*•]|#{1,6})\s+/gm, '').replace(/[*_`~>|]+/g, '').replace(/#(\d)/g, 'número $1').replace(/[«»]/g, '"')
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '').replace(/([^\s.,;:!?…])[ \t]*\n+/g, '$1. ').replace(/\s+/g, ' ').trim();
}

/** En trozos de ≤ `max` por frases: Chrome corta las locuciones largas a media frase. */
export function trocear(texto, max = 200) {
  const out = [];
  for (let f of String(texto || '').split(/(?<=[.!?…])\s+/)) {
    f = f.trim();
    while (f.length > max) { let i = f.lastIndexOf(' ', max); if (i < max / 2) i = max; out.push(f.slice(0, i).trim()); f = f.slice(i).trim(); }
    if (!f) continue;
    if (out.length && out.at(-1).length + f.length < max) out[out.length - 1] += ` ${f}`; else out.push(f);
  }
  return out;
}

/** Qué ha llegado desde que habló (ids que no estaban antes): su texto ya transcrito, la respuesta y los avisos que la acompañan. */
export function novedades(mensajes, antes) {
  const n = (mensajes || []).filter((m) => !antes.has(m.id));
  const mio = n.find((m) => m.rol === 'antonio' && m.via === 'movil');
  return { mio, fallo: mio?.estado === 'rechazado', oido: mio && (!mio.voz || mio.transcrita) ? mio.texto.replace(/^🎙\s*/u, '') : '',
    mama: n.filter((m) => m.rol === 'mama').map((m) => m.texto), sistema: n.filter((m) => m.rol === 'sistema').map((m) => m.texto) };
}

// ---------------------------------------------------------------- pantalla

const ESPERA_MAX = 150_000, AVISO_SOLO_MS = 5000;
export const FRASES = ['Ponme al día', '¿Qué tengo hoy?', '¿Qué necesita algo de mí?'];
const ROTULO = { lista: 'Toca para hablar', abriendo: 'Abriendo el micrófono…', escuchando: 'Te escucho', pensando: 'Pensando…', hablando: 'Mama' };
const BOTON = { lista: 'Hablar', abriendo: 'Cancelar', escuchando: 'Ya está', pensando: 'No esperar', hablando: 'Interrumpir' };

/**
 * `foto()` = última instantánea del canal; `enviarVoz(bytes, mime, seg)` y `enviarTexto(t)` la dejan en cola (y activan el sondeo
 * rápido); `mime` = formato de grabación ('' = este navegador no graba: quedan las frases). Devuelve { abrir, cerrar, abierta }.
 */
export function hablarUi({ foto, enviarVoz, enviarTexto, mime, bps, segMax, errorVoz = {} }) {
  let dlg = null, estado = 'lista', turno = 0, audio = null, oir = null, espera = null, reloj = 0, vigia = null, cebada = false;
  const el = (id) => dlg?.querySelector(`#${id}`);
  const decir = (id, t) => { const x = el(id); if (x && x.textContent !== t) x.textContent = t; };

  function poner(e, rotulo) {
    estado = e;
    if (!dlg) return;
    dlg.dataset.estado = e;
    decir('mh-estado', rotulo || ROTULO[e]);
    decir('mh-boton', BOTON[e]);
    el('mh-boton').disabled = e === 'lista' && !mime;
    el('mh-frases').hidden = e !== 'lista';
    el('mh-cara').style.setProperty('--nivel', '0');
  }
  const callar = () => { try { window.speechSynthesis?.cancel(); } catch { /* sin voz */ } };
  function soltarMicro() {
    if (!oir) return;
    const o = oir; oir = null;
    clearInterval(o.tic); o.fuente?.disconnect();
    if (o.rec.state !== 'inactive') { o.rec.onstop = null; o.rec.stop(); }
    o.s.getTracks().forEach((t) => t.stop());
  }
  /** Corta lo que haya en curso (lo asíncrono anterior deja de tener efecto) y se queda a la espera de un toque. */
  function parar(rotulo) { turno++; espera = null; soltarMicro(); callar(); poner('lista', rotulo); }

  // La primera locución y el analizador necesitan un gesto: se preparan en el toque. La voz de Android tarda en arrancar la primera
  // vez (5-12 s medidos en el emulador): se despierta aquí, después de callar(), y no cuando ya hay respuesta que decir.
  function preparar() {
    try { audio ??= new AudioContext(); void audio.resume(); } catch { audio = null; }
    if (cebada) return;
    cebada = true;
    try { const u = new SpeechSynthesisUtterance('a'); u.lang = 'es-ES'; u.volume = 0; window.speechSynthesis.speak(u); } catch { /* sin voz: se lee */ }
  }

  async function escuchar() {
    if (!mime) return poner('lista', 'Este navegador no puede grabar: usa las frases');
    const yo = ++turno;
    espera = null; soltarMicro(); callar(); poner('abriendo');
    let s;
    try { s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch { if (yo === turno) poner('lista', 'Sin permiso para el micrófono: actívalo para esta app en los ajustes del móvil'); return; }
    if (yo !== turno) { s.getTracks().forEach((t) => t.stop()); return; }
    const rec = new MediaRecorder(s, { mimeType: mime, audioBitsPerSecond: bps }), trozos = [], t0 = Date.now(), det = detectorVoz();
    const o = oir = { s, rec, tic: 0, fuente: null };
    let analiza = null;
    if (audio?.state === 'running') { // si no, el nivel sería siempre 0: se termina con el botón
      analiza = audio.createAnalyser(); analiza.fftSize = 1024;
      o.fuente = audio.createMediaStreamSource(s); o.fuente.connect(analiza);
    }
    const buf = new Float32Array(1024);
    rec.ondataavailable = (e) => { if (e.data.size) trozos.push(e.data); };
    rec.onstop = async () => {
      soltarMicro();
      if (yo !== turno) return;
      const seg = Math.max(1, Math.round((Date.now() - t0) / 1000));
      void enviar(async () => enviarVoz(new Uint8Array(await new Blob(trozos).arrayBuffer()), mime.split(';')[0], seg));
    };
    o.tic = setInterval(() => {
      if (yo !== turno) return;
      if (Date.now() - t0 >= segMax * 1000) return rec.stop();
      if (!analiza) return;
      analiza.getFloatTimeDomainData(buf);
      let q = 0; for (const x of buf) q += x * x;
      const nivel = Math.sqrt(q / buf.length), r = det.paso(nivel, Date.now());
      el('mh-cara')?.style.setProperty('--nivel', String(Math.min(1, nivel * 8).toFixed(2)));
      if (r === 'fin') { clearInterval(o.tic); rec.stop(); } else if (r === 'nada') parar('No te he oído. Toca para hablar');
    }, 60);
    rec.start();
    poner('escuchando'); navigator.vibrate?.(30);
  }

  async function enviar(entregar) {
    const yo = ++turno;
    soltarMicro(); callar(); poner('pensando', 'Enviando…'); decir('mh-tu', ''); decir('mh-mama', '');
    const antes = new Set((foto()?.mensajes || []).map((m) => m.id));
    try { await entregar(); } catch (e) { if (yo === turno) poner('lista', errorVoz[e?.codigo] || 'No se pudo enviar. Toca para repetirlo'); return; }
    if (yo !== turno) return;
    espera = { yo, antes, ms: 0, solo: 0 };
    poner('pensando');
  }
  /** Cada medio segundo: ¿ha llegado la respuesta? Los avisos sueltos (sin respuesta de Mama) esperan un poco por si llega. */
  function mirar() {
    if (!espera || document.hidden) return;
    const f = foto(), n = novedades(f?.mensajes, espera.antes);
    espera.ms += 500;
    if (n.oido) decir('mh-tu', n.oido);
    if (n.sistema.length && !n.mama.length) espera.solo += 500;
    if (n.mama.length || n.fallo && n.sistema.length || espera.solo >= AVISO_SOLO_MS) { espera = null; return void responder(n); }
    if (f?.pcActivo === false && espera.ms > 4000) return parar('El PC está apagado: te contestará en la conversación cuando vuelva');
    if (espera.ms >= ESPERA_MAX) return parar('Está tardando: te contestará en la conversación');
    if (f?.aviso === 'red') decir('mh-estado', 'Sin conexión: sale en cuanto vuelva');
    else decir('mh-estado', espera.ms > 25_000 ? 'Sigo en ello…' : 'Pensando…');
  }
  async function responder({ mama, sistema }) {
    const yo = ++turno, texto = [...mama, ...sistema].join('\n\n').replace(/\*\*/g, '');
    decir('mh-mama', texto); el('mh-mama').scrollTop = 0;
    poner('hablando');
    const dicho = await hablar(textoHablado(texto), yo);
    if (yo !== turno) return;
    if (!dicho) return poner('lista', 'Este móvil no ha podido decirlo en voz alta. Toca para hablar');
    await new Promise((r) => setTimeout(r, 250)); // que el micrófono no recoja la cola de su propia voz
    if (yo === turno) void escuchar();
  }
  /** true si se dijo entero. Un vigía por trozo: algún Android no avisa del final. */
  async function hablar(texto, yo) {
    const sy = window.speechSynthesis;
    if (!sy || !window.SpeechSynthesisUtterance) return false;
    const vs = sy.getVoices().filter((v) => /^es\b/i.test(v.lang.replace('_', '-')));
    const voz = vs.find((v) => v.localService && /^es[-_]ES/i.test(v.lang)) || vs.find((v) => v.localService) || null; // la del móvil: el texto no sale de él
    for (const t of trocear(texto)) {
      if (yo !== turno) return false;
      const ok = await new Promise((fin) => {
        const u = new SpeechSynthesisUtterance(t);
        u.lang = voz?.lang || 'es-ES'; if (voz) u.voice = voz;
        const corta = (r) => () => { u.onend = u.onerror = null; sy.cancel(); fin(r); };
        let tope = setTimeout(corta(false), 20_000); // no arranca
        u.onstart = () => { clearTimeout(tope); tope = setTimeout(corta(true), 5000 + t.length * 130); };
        u.onend = () => { clearTimeout(tope); fin(true); };
        u.onerror = () => { clearTimeout(tope); fin(false); };
        sy.speak(u);
      });
      if (!ok) return false;
    }
    return true;
  }

  function pulsar() {
    if (estado === 'escuchando') { if (oir?.rec.state === 'recording') oir.rec.stop(); }
    else if (estado === 'abriendo') parar();
    else if (estado === 'pensando') parar('Te contestará en la conversación');
    else { void escuchar(); preparar(); }
  }
  const despierto = async () => { try { if (dlg && !document.hidden) vigia = await navigator.wakeLock?.request('screen'); } catch { /* sin bloqueo de pantalla */ } };
  function visible() {
    if (!document.hidden) { void despierto(); return; }
    if (['abriendo', 'escuchando', 'hablando'].includes(estado)) parar(); // en segundo plano no se graba ni se habla
  }

  /** `tocado` = viene de un toque (empieza a escuchar); desde el icono del móvil no hay gesto y espera al primero. */
  function abrir({ tocado = false } = {}) {
    if (dlg) return;
    dlg = h('dialog', { class: 'mh', 'aria-labelledby': 'mh-titulo' },
      h('header', { class: 'mh-cab' }, h('h2', { id: 'mh-titulo' }, 'Hablar con Mama'), h('button', { class: 'mh-cerrar', type: 'button', id: 'mh-cerrar', onclick: cerrar }, 'Cerrar')),
      h('div', { class: 'mh-centro' }, h('div', { class: 'mh-cara', id: 'mh-cara' }, h('img', { src: 'mama-avatar-256.png', alt: '', width: 168, height: 168 })),
        h('p', { class: 'mh-estado', id: 'mh-estado', role: 'status' }, '')),
      h('div', { class: 'mh-textos' }, h('p', { class: 'mh-tu', id: 'mh-tu' }, ''), h('p', { class: 'mh-mama', id: 'mh-mama', tabindex: 0, 'aria-label': 'Respuesta de Mama' }, '')),
      h('div', { class: 'mh-frases', id: 'mh-frases' }, FRASES.map((t) => h('button', { type: 'button', onclick: () => { void enviar(() => enviarTexto(t)); preparar(); } }, t))),
      h('button', { class: 'mh-boton', type: 'button', id: 'mh-boton', onclick: pulsar }, ''));
    dlg.addEventListener('close', cerrar); // Escape o «Atrás» de Android
    document.body.append(dlg); dlg.showModal(); el('mh-boton').focus();
    document.addEventListener('visibilitychange', visible);
    reloj = setInterval(mirar, 500);
    window.speechSynthesis?.getVoices(); // Android las carga a la primera petición
    poner('lista', mime ? undefined : 'Este navegador no puede grabar: usa las frases');
    void despierto();
    if (tocado) pulsar();
  }
  function cerrar() {
    if (!dlg) return;
    parar(); clearInterval(reloj); document.removeEventListener('visibilitychange', visible);
    vigia?.release?.().catch(() => undefined); vigia = null;
    void audio?.close().catch(() => undefined); audio = null;
    const d = dlg; dlg = null; d.removeEventListener('close', cerrar); d.close(); d.remove();
  }
  return { abrir, cerrar, abierta: () => !!dlg };
}
