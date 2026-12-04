// MAMA T64 · opción (a) del CEO: los DOS juicios de Antonio que el uso no puede deducir (C15 «fichas útiles» y A4 «los niveles suenan
// distinto»), un toque cada uno. Tarjeta ABIERTA sólo cuando el comprobador ya acreditó por uso C3, C8, C9 y C17 (`mostrar`, lo
// decide el PC); antes, plegada, por si Antonio quiere abrirla. No envía avisos ni mensajes. Sólo cuenta desde el teléfono (lo
// clasifica el PC). Estado: en el PC por la API local; en el móvil por el latido del PC (data.juicio), sin órdenes extra.
import { h } from './dom.js';
import { decideRow } from './map.js';

const PREGUNTA = {
  C15: '¿Las fichas de tus proyectos inmobiliarios te resultan útiles y su documentación está bien clasificada?',
  A4: '¿Los avisos de distinta prioridad suenan o se muestran distinto en tu teléfono?',
};

export function juicioUi({ api, toast, local, estado = () => null, disp = async () => null }) {
  let ultimo = null, ocupado = false;
  const sitio = () => {
    const body = document.getElementById('m-body');
    if (!body?.parentNode) return null;
    let el = document.getElementById('m-juicio');
    if (!el) { el = h('div', { id: 'm-juicio' }); body.parentNode.insertBefore(el, body); }
    return el;
  };
  async function responder(k, v) {
    if (ocupado) return;
    ocupado = true;
    try {
      const r = await api.cmd('mama.juicio', { k, v, disp: await disp() });
      if (!r?.ok || r.data?.ok === false) { toast(r?.error || 'No se pudo guardar', 'bad'); return; }
      ultimo = r.data;
      toast(r.data.cuenta ? 'Anotado. Gracias.' : 'Anotado, pero sólo cuenta si lo respondes desde el teléfono', r.data.cuenta ? 'ok' : 'ask');
    } finally { ocupado = false; pintar(ultimo); }
  }
  function tarjeta(e) {
    const filas = e.pendientes.map((k) => h('div', { class: 'm-juicio-q', 'data-k': k }, h('p', { class: 'small' }, PREGUNTA[k]),
      decideRow({ yes: () => responder(k, 'si'), no: () => responder(k, 'no'), yesLabel: 'Sí', noLabel: 'No' })));
    const nota = h('p', { class: 'muted small' }, 'Un toque cada una. Sólo cuenta si respondes desde el teléfono.');
    if (e.mostrar) return h('section', { class: 'side-card m-juicio', 'aria-labelledby': 'm-juicio-h' }, h('h2', { id: 'm-juicio-h' }, 'Dos comprobaciones rápidas'), nota, ...filas);
    return h('details', { class: 'side-card m-juicio' }, h('summary', {}, `Comprobar ${e.pendientes.length === 1 ? '1 punto' : `${e.pendientes.length} puntos`} de Mama`), nota, ...filas);
  }
  /** Pinta con `e` o, si no llega, con el estado del PC (API local) o del latido (móvil). Sin pendientes no pinta nada. */
  async function pintar(e) {
    if (!e) e = local ? await api.cmd('mama.juicio.ver', {}).then((r) => (r?.ok ? r.data : null)).catch(() => null) : estado();
    const el = sitio();
    if (!el) return;
    const abierto = el.querySelector('details')?.open;
    el.replaceChildren(...(e?.pendientes?.length ? [tarjeta(e)] : []));
    if (abierto) el.querySelector('details')?.setAttribute('open', '');
  }
  return { pintar: (e) => void pintar(e) };
}
