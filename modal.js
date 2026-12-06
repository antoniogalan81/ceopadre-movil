// VENTANAS (V3.9): UN comportamiento para todos los <dialog> modales de CEOPadre (PC y móvil), sin código por página.
//  · Pulsar FUERA de la ventana = lo mismo que Escape = «Volver/Cerrar»: se lanza el evento `cancel` de la ventana, así
//    cada una aplica su protección de siempre (borrador guardado, conversación conservada, «Cancelar» en un visor que
//    pedía confirmar). Si nadie lo impide, se cierra sin valor de retorno: NUNCA es aceptar, aprobar, ejecutar ni borrar.
//  · Sólo la ventana de ARRIBA: las de debajo son inertes (top layer del navegador), así que el clic no llega a ellas ni a
//    la página de detrás (además se detiene aquí).
//  · El clic tiene que EMPEZAR y TERMINAR fuera: seleccionar texto dentro y soltar fuera no cierra nada.
//  · Una ventana que no deba cerrarse así lleva data-fuera="no" (ninguna lo necesita hoy).
// El foco vuelve solo al elemento que abrió la ventana (comportamiento nativo de <dialog>).

const fuera = (d, e) => {
  const r = d.getBoundingClientRect();
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
};

/** Cierra como «Volver»: respeta a quien escuche `cancel` (puede impedirlo o cerrar a su manera). */
export function volver(d) {
  if (!d?.open) return;
  if (d.dispatchEvent(new Event('cancel', { cancelable: true }))) d.close();
}

export function ventanasUniversales(doc = document) {
  // Teclado del móvil: alto visible real (--vvh) y lo que tapa el teclado (--kb), para que las ventanas tipo hoja quepan
  // encima de él. Sin visualViewport (PC antiguo) no se pone nada y rige 100dvh.
  const vv = doc.defaultView?.visualViewport;
  if (vv) {
    const ajustar = () => {
      const r = doc.documentElement.style;
      r.setProperty('--vvh', `${Math.round(vv.height)}px`);
      const kb = Math.max(0, Math.round(doc.defaultView.innerHeight - vv.height - vv.offsetTop));
      r.setProperty('--kb', `${kb}px`);
      // 19-11 (vivo, 390 px): con un contexto real la cabecera de «Consultar» ocupaba 208 px y el historial quedaba en 8 px.
      // Con el teclado abierto se pliega lo secundario (style.css, .teclado); vuelve al cerrarlo.
      doc.documentElement.classList.toggle('teclado', kb > 150);
      // El campo que se está escribiendo sigue a la vista al abrirse el teclado.
      const a = doc.activeElement;
      if (a?.closest?.('dialog[open]') && /^(TEXTAREA|INPUT|SELECT)$/.test(a.tagName)) a.scrollIntoView({ block: 'nearest' });
    };
    vv.addEventListener('resize', ajustar);
    vv.addEventListener('scroll', ajustar);
    ajustar();
  }
  // VENTANAS DE TRABAJO (06-12, norma permanente de Antonio): en el PC toda ventana donde se lee, escribe o trabaja se abre
  // GRANDE por defecto (style.css, «dialog.trabajo»: ~94 % del navegador, sólo con ratón y ≥ 640 px; el móvil no cambia).
  // Se decide aquí, por el CONTENIDO y no por ventana: un campo de texto, una conversación, un documento, una tabla o un
  // contenido alto la hacen «de trabajo»; una confirmación o aviso breve sigue compacta. Una ventana nueva lo hereda sola.
  // Excepciones explícitas, si alguna vez hacen falta: data-ventana="compacta" | "grande".
  const win = doc.defaultView;
  const esTrabajo = (d) => d.dataset.ventana !== 'compacta' && (d.dataset.ventana === 'grande' || d.matches('.composer, .ceo-chat')
    || !!d.querySelector('textarea, iframe, [contenteditable="true"], pre, table, .msg') || d.scrollHeight > win.innerHeight * 0.45);
  if (win?.MutationObserver) {
    new win.MutationObserver((cambios) => {
      for (const m of cambios) {
        const d = m.target instanceof win.HTMLDialogElement ? m.target : m.target.closest?.('dialog');
        if (!d) continue;
        if (!d.open) { d.classList.remove('trabajo'); continue; } // reutilizada (p. ej. #dlg): se vuelve a decidir al abrirla
        if (!d.classList.contains('trabajo') && esTrabajo(d)) d.classList.add('trabajo'); // nunca encoge mientras está abierta
      }
    }).observe(doc.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
  }
  let desde = null;
  doc.addEventListener('pointerdown', (e) => {
    const d = e.target;
    desde = d instanceof HTMLDialogElement && d.open && fuera(d, e) ? d : null;
  }, true);
  doc.addEventListener('click', (e) => {
    const d = e.target;
    const ok = d instanceof HTMLDialogElement && d.open && d === desde && d.dataset.fuera !== 'no' && fuera(d, e);
    desde = null;
    if (!ok) return;
    e.preventDefault();
    e.stopPropagation();
    volver(d);
  }, true);
}

// Borradores de las hojas de pregunta (ask): lo escrito y cerrado sin aceptar (fuera, Escape o Volver) vuelve al reabrir
// la misma pregunta. Sólo en memoria de esta pestaña; nunca contraseñas.
const borradores = new Map();
export const borrador = {
  leer: (clave) => borradores.get(clave) || null,
  guardar: (clave, valores) => { if (Object.values(valores).some((v) => String(v || '').trim())) borradores.set(clave, valores); else borradores.delete(clave); },
  borrar: (clave) => borradores.delete(clave),
};
