// CEOPadre en el navegador. En el PC habla con la API local; en el móvil, con Supabase.
// No ejecuta nada: pinta el estado y deja órdenes. Todo el texto se inserta como texto (nunca HTML).
import { cleanGoal, conditionsText, decisionCount, decisionsText, direccion, esPotente, esperaHumana, gestText, mood, needsDecision, netStatus, office, passwordAt, pcOnline, priority, PROMPT_LIMIT, PROMPT_WARN, quotaView, REAUTH_MS, claude7d, actualizado, resetText, waitingConditions, zone, pulso, antes, sinConexion } from './zones.js';
import { describir, leer, marca } from './mama-contexto.js'; // T-A: contrato único de contexto para MAMA (y del panel de consulta)
import { claro, h } from './dom.js';
import { advice, comunes, decideRow, EFECTO, explica, mapBody, mapPanel, pendingDecisions, proposals } from './map.js';
import { remoteUi } from './remoto.js';
import { autoUi } from './automatizaciones.js';
import { mensajesUi } from './mensajes.js';
import { negocioUi } from './negocio.js';
import { mamaUi } from './mama.js';
import { aiEditor } from './redactor.js';
import { alquileresUi } from './alquiler.js';
import { copiaUi } from './copia.js';
import { borrador, ventanasUniversales } from './modal.js';
import { miniTarjeta, seguimientoUi } from './tarjeta.js';
import * as retirada from './retirada.js'; // 53099883: lo respondido sale al momento de la lista (PC y móvil)

ventanasUniversales(); // V3.9: clic fuera = Volver/Cerrar en TODAS las ventanas modales (web/modal.js)

const LOCAL = ['127.0.0.1', 'localhost'].includes(location.hostname);
// GESTIÓN · ALQUILERES: tarjeta de cada inquilino («Me ha pagado») dentro de GESTIONES. run/ask se usan al pulsar.
const ALQ = alquileresUi({ run: (...a) => run(...a), ask: (o) => ask(o), cmd: (op, p) => api.cmd(op, p), toast: (m, k) => toast(m, k), LOCAL });
// COPIA DE SEGURIDAD ECOAPP: sólo en el PC (el disco y el motor están aquí); se crea al abrir Agentes por primera vez.
let COPIA = null;
const copiaMinis = () => (LOCAL ? (COPIA ??= copiaUi({ cmd: (op, p) => api.cmd(op, p), toast: (m, k) => toast(m, k), ask: (o) => ask(o) })).minis() : []);
const $ = (s) => document.querySelector(s);

// ------------------------------------------------------------------ transporte

// 28-11 · Pulsar el número de «Necesita tu intervención» enseña exactamente qué lo compone (ref, clase, proyecto, qué), por clases.
document.addEventListener('click', (e) => {
  if (e.target?.id !== 'n-need') return;
  const box = $('#need-desglose');
  if (!box) return;
  box.dataset.abierto = box.dataset.abierto ? '' : '1';
  box.hidden = !box.dataset.abierto || !box.childElementCount;
  e.target.setAttribute('aria-expanded', box.dataset.abierto ? 'true' : 'false');
});
const CLASE_INTERV = { DECISION: 'Decisiones', AUTORIZACION: 'Autorizaciones', ACCION: 'Acciones tuyas', MENSAJE: 'Mensajes por aprobar', BLOQUEO: 'Bloqueos' };
function pintarDesglose(iv) {
  const box = $('#need-desglose');
  if (!box) return;
  box.hidden = !iv || !iv.total || !box.dataset.abierto;
  if (!iv) return;
  box.replaceChildren(...Object.keys(CLASE_INTERV).filter((k) => iv.por[k]).map((k) => {
    const g = document.createElement('div'); g.className = 'desglose-grupo';
    const h = document.createElement('h3'); h.textContent = `${CLASE_INTERV[k]} · ${iv.por[k]}`; g.append(h);
    for (const x of (iv.items || []).filter((i) => i.clase === k)) { // en el móvil sólo llegan los contadores (sin textos)
      const p = document.createElement('p'); p.className = 'desglose-item';
      p.textContent = `${x.ref} · ${x.proyecto || '—'} · ${x.texto}`; g.append(p);
    }
    return g;
  }));
}

function localApi() {
  const call = async (path, opts = {}) => {
    const ui = document.querySelector('meta[name="ceo-ui"]')?.content || '';
    const r = await fetch(path, { ...opts, headers: { 'x-ceo': '1', 'content-type': 'application/json', ...(ui ? { 'x-ceo-ui': ui } : {}) } });
    return r.json();
  };
  let remotos = [], remSig = null;
  return {
    async state() {
      const r = await call('/api/state');
      // En el PC el logo lo sirve el propio CEOPadre (la huella en la URL evita cachés viejas).
      for (const c of r.data.proyectos) c._logo = c.logo ? `/logo/${encodeURIComponent(c.id)}?h=${c.logo}` : null;
      // MANDO REMOTO: el mismo panel que en el móvil; la foto sólo se relee cuando cambia su huella.
      const sig = JSON.stringify(Object.entries(r.data.remotos || {}).map(([id, b]) => [id, b.hash, b.at, b.error]));
      if (sig !== remSig) { const x = await call('/api/remoto'); if (x.ok) { remotos = x.data; remSig = sig; } }
      return { proyectos: r.data.proyectos, pc: { online: true }, remoto: r.data.remoto, cuenta: r.data.remoto?.cuenta || '', cuotas: r.data.cuotas, remotos, negocio: r.data.negocio, ui: r.data.ui, autorizaciones: r.data.autorizaciones || [], confirmaciones: r.data.confirmaciones || [], motor: r.data.motor, recursos: r.data.recursos || null };
    },
    async details(id) { return (await call(`/api/details?proyecto=${encodeURIComponent(id)}`)).data; },
    // 02-12 (revisión Codex tarde n.º 1): lo que concede autoridad lo confirma Antonio con Windows Hello. El servidor guarda la orden
    // y devuelve el reto ligado a ella; aquí sólo se firma ese reto (un gesto) y el servidor ejecuta la orden guardada.
    async cmd(op, params) {
      if (op === 'confirmacion.firmar' && !params?.asercion) return confirmarHello(call, { id: params.id }); // tarjeta de «Te necesita»: firma ahora
      const orden = () => call('/api/cmd', { method: 'POST', body: JSON.stringify({ op, params }) });
      let r = await orden();
      if (r?.hello_sin_registrar && await registrarHello(call)) r = await orden();
      return r?.confirmar ? confirmarHello(call, r.confirmar) : r;
    },
    watch(cb) { setInterval(cb, 2500); },
  };
}

// ------------------------------------------------------------------ Windows Hello (WebAuthn, sólo en el PC)
const aBytes = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(String(s).length / 4) * 4, '=')), (c) => c.charCodeAt(0));
const aB64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const firmaCmd = (call, op, params) => call('/api/cmd', { method: 'POST', body: JSON.stringify({ op, params }) });
// WebAuthn no admite una IP como dominio: la confirmación necesita la página en http://localhost (mismo servidor y puerto).
async function enLocalhost() {
  if (location.hostname === 'localhost') return true;
  const url = `${location.protocol}//localhost:${location.port}${location.pathname}`;
  if (await ask({ title: 'Confirmar con Windows Hello', ok: 'Abrir en localhost', help: `Windows Hello sólo funciona con CEOPadre abierto en ${url} (el mismo, con otro nombre). Ábrelo ahí, guárdalo como favorito y repite la orden.` })) location.assign(url);
  return false;
}
async function confirmarHello(call, c) {
  if (!(await enLocalhost())) return { ok: false, error: 'Sin confirmar: abre CEOPadre en localhost; la solicitud sigue pendiente' };
  // 02-12: la solicitud no caduca; el reto de la firma se pide NUEVO justo ahora, al pulsar (vale una vez y unos minutos).
  const v = await firmaCmd(call, 'confirmacion.ver', { id: c.id });
  if (!v.ok) return v;
  c = v.data;
  try {
    const cred = await navigator.credentials.get({ publicKey: { challenge: aBytes(c.reto), rpId: c.rpId, userVerification: 'required', timeout: 120_000,
      allowCredentials: (c.credenciales || []).map((id) => ({ type: 'public-key', id: aBytes(id), transports: ['internal'] })) } });
    const x = cred.response;
    return firmaCmd(call, 'confirmacion.firmar', { id: c.id, asercion: { id: cred.id, clientDataJSON: aB64u(x.clientDataJSON), authenticatorData: aB64u(x.authenticatorData), signature: aB64u(x.signature) } });
  } catch (e) { return { ok: false, error: `Windows Hello no lo ha confirmado: no se ha hecho nada (${e.message})` }; }
}
/** Alta de Windows Hello en este PC. La primera vez exige el código del paso elevado (tools\hello-alta.ps1 como administrador). */
async function registrarHello(call) {
  if (!(await enLocalhost())) return false;
  const v = await ask({ title: 'Registrar Windows Hello en este PC', ok: 'Registrar',
    help: 'Una sola vez. Las autorizaciones, aprobaciones y traspasos se confirmarán con tu PIN o huella de Windows Hello. Ejecuta como administrador tools\\hello-alta.ps1 de CEOPadre y escribe aquí el código que enseña (caduca en 15 min).',
    fields: [{ name: 'codigo', label: 'Código de alta', placeholder: 'XXXX-XXXX-XXXX-XXXX' }] });
  if (!v) return false;
  const a = await firmaCmd(call, 'hello.reto_alta', {});
  if (!a.ok) { toast(a.error, 'bad'); return false; }
  try {
    const cred = await navigator.credentials.create({ publicKey: { challenge: aBytes(a.data.reto), rp: { id: a.data.rpId, name: 'CEOPadre' },
      user: { id: aBytes(a.data.usuario.id), name: a.data.usuario.nombre, displayName: 'Antonio' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, attestation: 'none', timeout: 120_000,
      excludeCredentials: (a.data.excluir || []).map((id) => ({ type: 'public-key', id: aBytes(id) })) } });
    let r = await firmaCmd(call, 'hello.registrar', { reto: a.data.reto, codigo: v.codigo, credencial: { id: cred.id, clientDataJSON: aB64u(cred.response.clientDataJSON), attestationObject: aB64u(cred.response.attestationObject) } });
    if (r.confirmar) r = await confirmarHello(call, r.confirmar);
    toast(r.ok ? r.data.mensaje : r.error, r.ok ? 'ok' : 'bad');
    return !!r.ok;
  } catch (e) { toast(`Windows Hello no se ha registrado: ${e.message}`, 'bad'); return false; }
}
/** Orden pedida fuera de la página (p. ej. node tools/ceo.mjs remoto.aprobar): http://localhost:PORT/#confirmar=<id>. */
async function confirmarDesdeEnlace() {
  const id = /^#confirmar=([\w-]+)$/.exec(location.hash)?.[1];
  // 02-12: http://localhost:PORT/#registrar-hello abre el alta de Windows Hello (antes sólo salía al dar una orden de autoridad
  // desde la página, y una orden pedida fuera de ella no podía guardarse sin credencial).
  const alta = location.hash === '#registrar-hello';
  if ((!id && !alta) || !LOCAL) return;
  history.replaceState(null, '', location.pathname);
  const call = (path, opts) => fetch(path, { ...opts, headers: { 'x-ceo': '1', 'content-type': 'application/json', 'x-ceo-ui': document.querySelector('meta[name="ceo-ui"]')?.content || '' } }).then((r) => r.json());
  if (alta) { await registrarHello(call); return; }
  const v = await firmaCmd(call, 'confirmacion.ver', { id });
  if (!v.ok) return toast(v.error, 'bad');
  const q = v.data.resumen;
  if (!(await ask({ title: `Confirmar: ${q.que}`, ok: 'Confirmar con Windows Hello', danger: true,
    help: `Orden pedida fuera de esta página. Confírmala sólo si la has pedido tú. Detalle: ${JSON.stringify(q.parametros)}${q.contenido ? ` · se aprueba exactamente: ${JSON.stringify(q.contenido)}` : ''} · huella ${q.huella}` }))) return;
  const r = await confirmarHello(call, v.data);
  toast(r.ok ? (r.data?.mensaje || 'Hecho') : r.error, r.ok ? 'ok' : 'bad');
}

async function remoteApi() {
  const { SUPABASE_URL, SUPABASE_ANON } = await import('./config.js');
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }, global: { headers: { 'x-ceo': 'movil' } } });

  let pc = null, cuenta = null;
  const logos = new Map(); // id → { hash, data }
  const remotes = new Map(); // MANDO REMOTO: id → fila de ceo_remoto; la foto (datos) sólo se relee si cambia su huella
  // 20-11 · Supabase: cada latido del PC (20 s) avisa por Realtime y el estado se relee. Antes bajaban TODAS las tarjetas
  // (~100 KB medidos con 20 proyectos) cada vez; ahora sólo id+posición+fecha y los datos de las que cambiaron.
  const tarjetas = new Map(); // id → { at, datos }
  const online = () => pcOnline(pc?.visto_en); // tiempo real contra el sello del servidor; nunca un valor guardado
  return {
    sb,
    async state() {
      const [c, p, rm] = await Promise.all([sb.from('ceo_card').select('id,posicion,at').order('posicion'), sb.from('ceo_pc').select('*').maybeSingle(),
        sb.from('ceo_remoto').select('id,nombre,hash,error,at').order('nombre')]);
      if (c.error) throw new Error(c.error.message);
      const nuevas = c.data.filter((r) => tarjetas.get(r.id)?.at !== r.at).map((r) => r.id);
      if (nuevas.length) {
        const d = await sb.from('ceo_card').select('id,datos,at').in('id', nuevas);
        if (d.error) throw new Error(d.error.message);
        for (const x of d.data) tarjetas.set(x.id, { at: x.at, datos: x.datos });
      }
      for (const id of [...tarjetas.keys()]) if (!c.data.some((r) => r.id === id)) tarjetas.delete(id);
      const changed = (rm.data || []).filter((x) => remotes.get(x.id)?.hash !== x.hash).map((x) => x.id);
      if (changed.length) {
        const d = await sb.from('ceo_remoto').select('id,datos').in('id', changed);
        for (const x of d.data || []) remotes.set(x.id, { datos: x.datos });
      }
      // «Foto hace…» = cuándo la comprobó el PC por última vez (el latido lo dice aunque no haya cambiado nada), no cuándo cambió.
      const beat = p.data?.datos?.remoto || {};
      const remotos = (rm.data || []).filter((x) => remotes.has(x.id)).map((x) => {
        const v = { ...remotes.get(x.id), ...x, ...(beat[x.id]?.hash === x.hash && beat[x.id].at > x.at ? { at: beat[x.id].at } : {}) };
        remotes.set(x.id, v);
        return v;
      });
      pc = p.data;
      const proyectos = c.data.filter((r) => tarjetas.has(r.id)).map((r) => ({ ...tarjetas.get(r.id).datos })); // copia: la caché no se toca
      // Logos: sólo los que faltan o cambiaron de huella, una vez (tabla ceo_logo, sin Realtime).
      // Caché del teléfono por huella: un logo sólo se descarga de nuevo si cambia.
      for (const x of proyectos) {
        if (!x.logo || logos.get(x.id)?.hash === x.logo) continue;
        try { const v = JSON.parse(localStorage.getItem(`ceo-logo-${x.id}`) || 'null'); if (v?.hash === x.logo) logos.set(x.id, v); } catch { /* sin almacenamiento */ }
      }
      const need = proyectos.filter((x) => x.logo && logos.get(x.id)?.hash !== x.logo).map((x) => x.id);
      if (need.length) {
        const l = await sb.from('ceo_logo').select('id,hash,data').in('id', need);
        for (const x of l.data || []) {
          logos.set(x.id, x);
          try { localStorage.setItem(`ceo-logo-${x.id}`, JSON.stringify({ hash: x.hash, data: x.data })); } catch { /* lleno o bloqueado: sólo memoria */ }
        }
      }
      for (const x of proyectos) x._logo = x.logo && logos.get(x.id)?.hash === x.logo ? logos.get(x.id).data : null;
      cuenta ??= (await sb.auth.getUser()).data.user?.email || '';
      return { proyectos, pc: { online: online(), visto: pc?.visto_en }, cuenta, motor: pc?.datos?.estado ? { estado: pc.datos.estado } : null, cuotas: pc?.datos?.cuotas, remotos, negocio: pc?.datos?.negocio, ui: pc?.datos?.ui, autorizaciones: pc?.datos?.autorizaciones || [], confirmaciones: pc?.datos?.confirmaciones || [], recursos: pc?.datos?.recursos || null, encargos: pc?.datos?.encargos || [], juicio: pc?.datos?.juicio || null };
    },
    async details(id) { const r = await sb.from('ceo_card').select('detalle').eq('id', id).maybeSingle(); return r.data?.detalle; },
    // `alGuardar`: la orden ya está en la cola durable (ceo_orden); aunque el teléfono se cierre o recargue, el PC la aplicará.
    async cmd(op, params, { alGuardar } = {}) {
      if (!online()) return { ok: false, error: 'El PC no está conectado ahora mismo: la orden no se envía.' };
      if (esPotente(op, params)) {
        const extra = await strongConfirm(sb, op, params);
        if (!extra?.ok) return { ok: false, error: extra?.error || 'Cancelado: no se ha enviado nada.' };
        params = { ...params, confirmado: true, _auth: extra.token };
      }
      const id = crypto.randomUUID();
      const usuario = (await sb.auth.getUser()).data.user?.id;
      const ins = await sb.from('ceo_orden').insert({ id, usuario, operacion: op, parametros: params });
      if (ins.error) return { ok: false, error: ins.error.message };
      alGuardar?.();
      for (const t0 = Date.now(); Date.now() - t0 < 60_000;) {
        await new Promise((r) => setTimeout(r, 700));
        const { data } = await sb.from('ceo_orden').select('estado,respuesta').eq('id', id).maybeSingle();
        if (data?.estado === 'hecha') return data.respuesta;
        if (data?.estado === 'caducada') return { ok: false, error: 'El PC no recogió la orden a tiempo' };
      }
      // La orden está GUARDADA en ceo_orden y el PC la aplicará: no es un fallo (no se repite ni vuelve a la lista).
      return { ok: false, pendiente: true, error: 'El PC sigue con ello; mira la tarjeta en un momento' };
    },
    watch(cb) {
      sb.channel('ceo-movil')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'ceo_card' }, cb)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'ceo_pc' }, cb)
        .subscribe((st) => { if (st === 'SUBSCRIBED') cb(); });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') cb(); });
      setInterval(cb, 30_000);
    },
  };
}

// MODO SEGURO (sólo móvil): una orden potente (texto libre a Claude) se confirma siempre y, si la contraseña se escribió hace
// más de 30 min, se vuelve a pedir. El PC lo comprueba sobre el token firmado: una sesión robada no basta.
async function strongConfirm(sb, op, params) {
  const s = (await sb.auth.getSession()).data.session;
  if (!s) return { ok: false, error: 'Sesión caducada: vuelve a entrar' };
  const where = data.proyectos.find((c) => c.id === params?.proyecto || (params?.trabajo && c.trabajo === params.trabajo))?.nombre || 'el proyecto';
  const fresh = Date.now() - passwordAt(s.access_token) < REAUTH_MS - 60_000;
  const what = op === 'bandeja.aprobar' ? { title: 'Confirmar envío a terceros', text: `Vas a autorizar el envío de ${params?.items?.length || 0} mensaje(s) desde tu cuenta.` }
    : op === 'automatizacion.guardar' ? { title: 'Guardar procedimiento', text: `Guardas un procedimiento que Claude ejecutará en tu PC cada vez que pulses el botón («${where}»).` }
    : op === 'automatizacion.programar' ? { title: 'Confirmar horario', text: 'La automatización se ejecutará sola en tu PC a esa hora, igual que al pulsar ▶ EJECUTAR.' }
    : op === 'proyecto.revisar' ? { title: 'Confirmar revisión', text: `Claude revisará «${where}» en tu PC (sólo lectura: no cambia código ni datos).` }
    : op === 'autorizacion.aprobar' ? { title: 'Confirmar autorización', text: 'Concedes la autorización que acabas de elegir, con los límites de su ficha (usos, semana y caducidad). Si es una publicación del móvil, tu PC la publica ahora y gasta un uso (ninguno si ya estaba publicada).' }
    : op === 'autorizacion.crear' ? { title: 'Confirmar autorización nueva', text: 'Concedes al CEO lo que acabas de rellenar, con esos límites. Puedes revocarla cuando quieras desde este mismo panel.' }
    : op === 'ceo.aplicar' ? aplicarQue(params)
    : op.startsWith('negocio.') ?{ title: 'Confirmar objetivo de negocio', text: 'El director de CEOPadre lanzará trabajos de Claude en tu PC para este objetivo (gasto 0 €, nada sale a terceros sin ti).' }
    : { title: 'Confirmar orden a Claude', text: `Vas a enviar texto libre a Claude en «${where}». Claude puede ejecutar código en tu PC.` };
  const r = await ask({ title: what.title, ok: what.ok || 'Enviar al PC',
    help: `${what.text}${fresh ? '' : ' Por seguridad, escribe tu contraseña (como mucho una vez cada 30 min).'}`,
    fields: fresh ? [] : [{ name: 'password', type: 'password', label: 'Contraseña de CEOPadre' }] });
  if (!r) return null;
  if (fresh) return { ok: true, token: s.access_token };
  const { data: d, error } = await sb.auth.signInWithPassword({ email: s.user.email, password: r.password });
  if (error) return { ok: false, error: `Contraseña no válida: no se ha enviado nada (${error.message})` };
  return { ok: true, token: d.session.access_token };
}

/** 22-11 (añadido #2 T37): «Aplicar» desde una conversación (p. ej. la de una espera) dice EXACTAMENTE qué instrucción se
 *  aplicará, a quién va y qué equipo la ejecuta, antes de pedir la identidad. Sale de la propuesta que se ve en pantalla. */
function aplicarQue(params) {
  const m = ceo.conv?.mensajes?.find((x) => x.id === Number(params?.mensaje));
  const c = m?.datos?.cambio, para = params?.muestra ? params.muestra.para : m?.datos?.para;
  const texto = String(params?.muestra?.texto || params?.texto || c?.texto || c?.resumen || '(sin texto)');
  return { title: 'Confirmar «Aplicar»', ok: 'Aplicar',
    text: `Se aplicará exactamente esta instrucción: «${texto}». Va a: ${para?.nombre || 'el elemento de esta conversación'}. Lo ejecuta: ${para?.equipo || 'tu PC'}. Se aplica una sola vez.` };
}
/** 22-11 (T37): lo que ESTA pantalla enseña de una propuesta (instrucción exacta y destino/equipo). Viaja con «Aplicar» y el PC
 *  lo compara con lo que aplicaría: si cambió entre verlo y confirmarlo, no aplica nada (src/conversacion.js aplicar()). */
const muestraDe = (d, texto = null) => ({ texto: String(texto || d.cambio?.texto || d.cambio?.resumen || '').trim(), para: d.para ?? null });

// ------------------------------------------------------------------ vocabulario

const STATES = {
  LIBRE: ['⚪', 'SIN OBJETIVO', 'idle'], EN_COLA: ['⏳', 'PRÓXIMO · EN COLA', 'wait'], TRABAJANDO: ['🟢', 'TRABAJANDO', 'work'],
  ESPERANDO_DECISION: ['🟡', 'NECESITA TU RESPUESTA', 'ask'], PAUSADO: ['⏸️', 'EN PAUSA', 'idle'],
  ESPERANDO_CLAUDE: ['⏳', 'SIN CUOTA DE CLAUDE · ESPERANDO', 'wait'], ESPERANDO_CEO: ['⏳', 'SIN CUOTA DEL CEO · ESPERANDO', 'wait'],
  ESPERANDO_CONDICION: ['🔭', 'ESPERANDO', 'wait'], ESPERANDO_ANTONIO: ['✋', 'NECESITA QUE HAGAS ALGO', 'ask'],
  SIN_ACTIVIDAD: ['🟠', 'TRABAJANDO · SIN SEÑALES', 'warn'], BLOQUEADO: ['🔴', 'BLOQUEADO', 'bad'], ERROR: ['🔴', 'HAY UN PROBLEMA', 'bad'],
  LISTO: ['✅', 'TE TOCA: CONTINUAR', 'ok'], TERMINADO: ['✅', 'TERMINADO Y COMPROBADO', 'ok'], CANCELADO: ['⚪', 'CANCELADO', 'idle'],
};
const OPEN = ['LIBRE', 'TERMINADO', 'CANCELADO'];
const WAITING = ['ESPERANDO_CLAUDE', 'ESPERANDO_CEO'];
// La hora de vuelta se compara con el reloj de ESTE dispositivo: al pasar, cambia el texto sin llamar a nadie.
const future = (iso) => !!iso && Date.parse(iso) > Date.now();
const hhmm = (iso) => {
  const d = new Date(iso), t = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? t : `${d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' })} ${t}`;
};
// Indicador INTERMEDIO en Dirección (c2a957fa): sin «de 50» ni nada que sugiera ahorro; la fecha de sus DATOS va aparte
// de la de medición y, si el comprobador no la declara, se dice. null = no es intermedio (cada sitio lo pinta como siempre).
const kpiIntermedio = (k) => (k.tipo !== 'intermedio' ? null : `${k.nombre}: ${k.error ? 'sin medir' : k.valor ?? '—'}${k.unidad ? ` ${k.unidad}` : ''}` +
  ` · intermedio, no es resultado ni ahorro · ${k.datos_at ? `datos del ${hhmm(k.datos_at)}` : 'fecha de los datos: no consta'}${k.medido_at ? ` · medido ${hhmm(k.medido_at)}` : ''}`);
function waitLines(c) {
  const who = c.estado === 'ESPERANDO_CLAUDE' ? 'Claude' : 'un CEO';
  // Reanudación automática (ajuste de Antonio): lo dice la tarjeta, y si ésta en concreto no se reanuda, por qué.
  if (c.cuota?.auto) return [future(c.espera_hasta) ? `Esperando a ${who} hasta aproximadamente las ${hhmm(c.espera_hasta)}.` : `Esperando a que ${who} vuelva a estar disponible.`,
    c.cuota.no_reanuda && !/vuelve hacia|sin cuota/.test(c.cuota.no_reanuda) ? `No se reanuda solo: ${c.cuota.no_reanuda}.` : 'Se reanuda solo cuando vuelva la cuota, con el mismo contexto. No tienes que hacer nada.'];
  if (future(c.espera_hasta)) return [`Esperando a ${who} hasta aproximadamente las ${hhmm(c.espera_hasta)}.`, 'Pulsa CONTINUAR cuando quieras reintentarlo.'];
  if (c.espera_hasta) return [`${c.estado === 'ESPERANDO_CLAUDE' ? 'Claude debería' : 'Debería haber un CEO'} estar disponible.`, 'Ya puedes continuar: pulsa CONTINUAR.'];
  return [`${c.estado === 'ESPERANDO_CLAUDE' ? 'Claude no está disponible' : 'Ningún CEO está disponible'} temporalmente (sin hora conocida).`, 'Pulsa CONTINUAR cuando quieras reintentarlo.'];
}

function ago(iso) {
  if (!iso) return '—';
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return `hace ${s} s`;
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return new Date(iso).toLocaleDateString('es-ES');
}

// ------------------------------------------------------------------ app

let api, data = { proyectos: [], pc: { online: true } }, openId = null;

let toastT, toastEl = null;
function toast(msg, kind = '') {
  // Referencia propia: un diálogo que se ELIMINA al cerrarse (p. ej. el panel de Alquileres) se llevaría #toast consigo y
  // desde entonces ningún aviso se vería (T35: excepción en cada toast tras cerrar Alquileres).
  const t = (toastEl ??= $('#toast'));
  // Con un diálogo modal abierto, el aviso vive dentro de él: si no, quedaría tapado por el fondo.
  const host = document.querySelector('dialog[open]') || document.body;
  if (t.parentElement !== host) host.append(t);
  t.textContent = msg; t.className = `toast show ${kind}`;
  clearTimeout(toastT); toastT = setTimeout(() => { t.className = 'toast'; }, 3500);
}

// La barra de pestañas (móvil) y la pestaña de arriba (PC) dicen en qué sección estás.
const TAB_OF = { 'p-list': 'home', 'p-detail': 'home', 'p-remote': 'home', 'p-negocio': 'negocio', 'p-autos': 'autos', 'p-bandeja': 'inbox', 'p-mama': 'mama' };
/** Marca la sección actual en la cabecera y en la barra de abajo (Proyectos comparte pantalla con Dirección). */
function marcarTab(go) {
  for (const t of document.querySelectorAll('#appbar .tabs .tab, #tabbar button')) {
    const de = t.dataset.tab || t.dataset.go || { 'b-negocio': 'negocio', 'b-autos': 'autos', 'b-inbox': 'inbox', 'b-mama': 'mama' }[t.id];
    const on = de === go; t.classList.toggle('on', on); if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
  }
}
const show = (id) => {
  for (const s of ['p-login', 'p-list', 'p-detail', 'p-remote', 'p-autos', 'p-bandeja', 'p-negocio', 'p-mama']) $('#' + s).hidden = s !== id;
  const bar = $('#tabbar');
  bar.hidden = id === 'p-login';
  if (id === 'p-login') for (const f of ['#b-ceo', '#b-mama-fab']) { const x = $(f); if (x) x.hidden = true; }
  $('#appbar').hidden = id === 'p-login';
  marcarTab(TAB_OF[id]);
  for (const b of bar.querySelectorAll('button')) { const on = b.dataset.go === TAB_OF[id]; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
};
function goTab(go, push = true) {
  if (push) navPush({ v: go === 'home' ? null : go });
  if (go === 'home') { openId = null; show('p-list'); window.scrollTo(0, 0); return; }
  if (go === 'proyectos') { openId = null; show('p-list'); marcarTab('proyectos'); const z = $('#z-projects'); z.open = true; z.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  $({ negocio: '#b-negocio', autos: '#b-autos', inbox: '#b-inbox', mama: '#b-mama' }[go])?.click();
}
// NAVEGACIÓN (V3.6): cada sección, proyecto, objetivo o conversación tiene su dirección (?v= · ?proyecto= · ?objetivo= · ?ceo=):
// el botón Atrás del navegador vuelve a la anterior y un enlace directo abre exactamente eso.
function navPush(q) {
  const u = new URL(location.href);
  const nuevo = 'ceo' in q ? q : { v: null, proyecto: null, trabajo: null, objetivo: null, ceo: null, ...q }; // cambiar de pantalla limpia lo demás; la conversación se superpone
  for (const [k, v] of Object.entries(nuevo)) { if (v == null) u.searchParams.delete(k); else u.searchParams.set(k, v); }
  u.searchParams.delete('informe');
  if (u.search !== location.search) history.pushState({}, '', u.pathname + u.search);
}
function aplicarRuta() {
  const q = new URLSearchParams(location.search);
  if (q.get('ceo')) void openCeo(q.get('ceo'), { push: false }); else if ($('#ceo').open) cerrarCeo(false);
  if (q.get('proyecto')) { const c = (data.proyectos || []).find((p) => p.id === q.get('proyecto')); if (c) { if (q.get('trabajo')) void irATrabajo(c.id, q.get('trabajo'), false); else actions.details(c, false); return; } }
  if (q.get('objetivo')) { nui?.openOne(q.get('objetivo')); return; }
  if (!q.get('ceo') || q.get('v')) goTab(q.get('v') || 'home', false);
}
/** T22 r9 · ACUSE DE APERTURA: sólo el toque de un aviso de Mama trae ?m=<id> (sw.js). ¿Estaba la app cerrada? Una ventana
 *  que abre el aviso nace sin la marca de sesión; la pestaña que ya vivía la conserva al navegar (sw.js NO cambia: es
 *  sensible y bloquearía el permiso reutilizable de publicar). Se dice al PC UNA vez (la URL se limpia: recargar no repite)
 *  por la cola de órdenes normal; sin aviso en pantalla (no es una orden de Antonio). */
function acusarAviso() {
  let viva = false;
  try { viva = sessionStorage.getItem('ceo-viva') === '1'; sessionStorage.setItem('ceo-viva', '1'); } catch { /* sin almacenamiento: «cerrada» */ }
  const u = new URL(location.href), m = u.searchParams.get('m');
  if (!m) return;
  u.searchParams.delete('m');
  history.replaceState(history.state, '', u.pathname + u.search + u.hash);
  void datosDispositivo().then((disp) => api.cmd('mama.push.acuse', { id: m, app: viva ? 'abierta' : 'cerrada', disp })).catch(() => {});
}
/** T64 · Lo justo para que el PC clasifique el dispositivo (teléfono, emulador, PC, navegador automatizado); el modelo no se guarda. */
async function datosDispositivo() {
  const u = navigator.userAgentData;
  let mo = null;
  try { mo = u?.getHighEntropyValues ? (await u.getHighEntropyValues(['model'])).model ?? null : null; } catch { mo = null; }
  return { w: navigator.webdriver === true, m: typeof u?.mobile === 'boolean' ? u.mobile : null, p: u?.platform ?? null, mo };
}
/** T64 · RECEPCIÓN: comunica los avisos que el service worker anotó al mostrarlos (web/sw.js anotarRecibo) y los olvida. */
async function reportarRecibos() {
  try {
    if (!('caches' in window)) return;
    const c = await caches.open('avisos-recibidos');
    const ks = (await c.keys()).slice(0, 20);
    if (!ks.length) return;
    const recibos = (await Promise.all(ks.map(async (k) => { try { return await (await c.match(k)).json(); } catch { return null; } }))).filter(Boolean)
      .map((r) => ({ id: r.id, app: r.app }));
    const r = await api.cmd('mama.push.recibido', { recibos, disp: await datosDispositivo() });
    if (r?.ok !== false) await Promise.all(ks.map((k) => c.delete(k)));
  } catch { /* se reintenta en la próxima apertura */ }
}
/** T3 · ENLACE COMPARTIDO desde otra app (share_target del manifiesto: ?hub_enlace · hub_texto · hub_titulo): abre HUB Intelligence
 *  en Agentes con el enlace YA ESCRITO en su entrada (no se envía ni se analiza solo). La URL se limpia: recargar no lo repite. */
function compartidoHub() {
  const u = new URL(location.href), q = u.searchParams;
  const [enlace, texto, titulo] = ['hub_enlace', 'hub_texto', 'hub_titulo'].map((k) => (q.get(k) || '').trim());
  if (!enlace && !texto && !titulo) return;
  for (const k of ['hub_enlace', 'hub_texto', 'hub_titulo']) q.delete(k);
  history.replaceState(history.state, '', u.pathname + u.search + u.hash);
  // Android suele mandar el enlace dentro de «texto»: se queda el enlace; si no hay ninguno, el texto o el título.
  aui?.openHub(enlace || /https?:\/\/\S+/.exec(texto)?.[0] || texto || titulo);
}
window.addEventListener('popstate', aplicarRuta);
window.addEventListener('ceo:nav', (e) => navPush(e.detail || {}));
window.addEventListener('ceo:abrir', (e) => { if (e.detail?.ref) void openCeo(e.detail.ref, { pregunta: e.detail.pregunta || null, destino: e.detail.destino || null }); });
window.addEventListener('ceo:copiar', (e) => { if (e.detail?.ref) void copiarConsulta(e.detail.ref, e.detail.btn || null); });
document.addEventListener('click', (e) => {
  const t = e.target.closest?.('#tabbar [data-go], .tabs [data-tab]');
  if (t) goTab(t.dataset.go || t.dataset.tab);
  // Un clic fuera cierra el menú «Más».
  const m = $('#more');
  if (m?.open && !m.contains(e.target)) m.open = false;
});
let rui = null; // MANDO REMOTO (web/remoto.js)
let aui = null; // AUTOMATIZACIONES y BANDEJA DE APROBACIÓN (web/automatizaciones.js)
let nui = null; // OBJETIVOS DE NEGOCIO (web/negocio.js)
let mui = null; // MAMA (web/mama.js)

async function refresh() {
  try {
    data = await api.state();
    net = 'ok';
  } catch (e) {
    // Sin red: se dice en el indicador (una vez) y se sigue enseñando lo último conocido; otro fallo sí se avisa.
    const offline = !navigator.onLine || /fetch|network|load failed/i.test(String(e?.message));
    if (offline) { net = 'offline'; paintList(); return; }
    toast(`No se pudo leer: ${e.message}`, 'bad');
    return;
  }
  paintList();
  if (openId) paintDetail();
  // Un resultado que llega tarde (encargo terminado) aparece en el panel abierto donde se pidió (sin repintar si no cambió nada).
  try { if ($('#ceo')?.open && ceo.conv && !ceo.conv.pensando) void refreshCeo(); } catch { /* aún arrancando */ }
  rui?.paint();
  aui?.paint();
  nui?.paint();
  ALQ.sync(data.proyectos); // ficha de alquiler abierta: al día con los datos reales
  avisoVersion(data.ui);
}

// VERSIÓN DE LA INTERFAZ (13-11: «WhatsApp / Comunicaciones» existía en el PC y Antonio no lo veía: el móvil tenía la copia
// publicada antes y nada lo decía). En el PC: si web/ cambió desde que se abrió la página, se ofrece recargar; si la copia
// del móvil es anterior, se dice que falta publicarla. En el móvil: se dice que esta app aún no tiene lo último del PC.
let uiCargada = null, uiCerrado = '';
// T36: lo que tapa el aviso por abajo (px desde el borde inferior), para que la conversación de Mama y su caja de escribir
// queden por encima mientras se ve (web/style.css usa --aviso-h). 0 si no se ve.
function medirAviso() {
  const bar = $('#aviso-ui');
  const alto = bar && !bar.hidden ? Math.max(0, Math.ceil(innerHeight - bar.getBoundingClientRect().top) + 8) : 0;
  document.documentElement.style.setProperty('--aviso-h', `${alto}px`);
}
addEventListener('resize', medirAviso);
function avisoVersion(ui) {
  try { avisoVersionPintar(ui); } finally { medirAviso(); }
}
function avisoVersionPintar(ui) {
  const bar = $('#aviso-ui');
  if (!bar || !ui?.web) return;
  uiCargada ??= ui.web;
  let txt = '', recargar = false;
  if (LOCAL && ui.web !== uiCargada) { txt = 'La interfaz de CEOPadre ha cambiado desde que abriste esta página'; recargar = true; }
  // 14-11 (GOAL 2.0): sólo con cambios REALES para el móvil, archivo a archivo contra lo publicado (src/ui-version.js); un cambio
  // que en el móvil no se ejecuta (p. ej. mama.js) ya no lo dispara. Sin la lista (PC antiguo) se compara la huella como antes.
  const cambios = Array.isArray(ui.relevantes) ? ui.relevantes : ui.movil && ui.movil !== ui.web ? ['interfaz'] : [];
  // T40 · LOTE: mientras llegan entregas seguidas de web/, no se pide nada: se agrupan en UNA publicación (src/ui-version.js).
  const agrupando = !txt && cambios.length && ui.lote && !ui.lote.listo;
  if (!txt && cambios.length) {
    const que = Array.isArray(ui.relevantes) ? ` (${cambios.slice(0, 4).join(', ')}${cambios.length > 4 ? '…' : ''})` : '';
    txt = agrupando ? `Cambios del móvil agrupándose${que}: se te pedirá una sola publicación a partir de las ${new Date(ui.lote.listo_at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })} si no llega otra entrega. «PUBLICAR YA» sólo si es urgente`
      : LOCAL ? `El móvil no tiene los últimos cambios confirmados de la interfaz${que}. AUTORIZAR prepara la publicación en Dirección, con lo que cambia y sus pruebas`
        : `Esta app aún no tiene los últimos cambios del PC${que}. AUTORIZAR prepara la publicación en Dirección (se aprueba con tu contraseña)`;
  }
  const clave = `${txt}|${ui.web}`;
  // Añadido #3 §8: si la publicación ya se te pide en Dirección (su tarjeta con la ficha), este aviso no la repite.
  const yaPedida = !recargar && (data.autorizaciones || []).some((a) => a.accion === 'PUBLICAR_MOVIL');
  bar.hidden = !txt || uiCerrado === clave || yaPedida;
  if (bar.hidden) return;
  $('#aviso-ui-txt').textContent = txt;
  const autorizar = !recargar; // PC y móvil: el aviso nunca pide algo que no se pueda hacer desde aquí
  $('#b-aviso-ui').hidden = !recargar && !autorizar;
  $('#b-aviso-ui').textContent = autorizar ? (agrupando ? 'PUBLICAR YA' : 'AUTORIZAR') : 'RECARGAR';
  $('#b-aviso-ui').onclick = async (e) => {
    if (autorizar) {
      // Prepara la solicitud (un uso, 2 días) o devuelve la que ya espera: nunca duplica ni concede nada; se aprueba en el panel.
      const b = e.currentTarget;
      b.disabled = true;
      const r = await api.cmd('autorizacion.solicitar', { proyecto: 'CEOPadre', accion: 'PUBLICAR_MOVIL', usos_total: 1, limite_semana: 1, dias: 2,
        motivo: `${agrupando ? 'URGENTE · ' : ''}cambios de la interfaz sin publicar: ${cambios.join(', ')}`.slice(0, 190), ...(agrupando ? { urgente: true } : {}) });
      b.disabled = false;
      if (!r?.ok) { toast(r?.error || 'No se pudo preparar la solicitud', 'bad'); return; }
      // Nada que publicar, ya cubierto por una autorización vigente o agrupándose: se dice y no se abre un panel que no pide nada.
      if (r.data?.nada || r.data?.vigente || r.data?.agrupando) { toast(r.data.mensaje, 'ok'); uiCerrado = clave; bar.hidden = true; medirAviso(); return; }
      // La solicitud aparece en Dirección con su ficha (paintAuts): se lleva allí, no a un panel técnico.
      uiCerrado = clave; bar.hidden = true; medirAviso();
      await refresh();
      // Servidor anterior (sin «autorizaciones» en el estado): la solicitud sólo se ve en el panel de permisos.
      if ((data.autorizaciones || []).length) scrollToId('need-auts'); else openConexiones('autorizaciones');
      return;
    }
    if (typing()) { toast('Termina (o cierra) lo que estás escribiendo y vuelve a pulsar', 'bad'); return; }
    location.reload();
  };
  $('#b-aviso-ui-x').onclick = () => { uiCerrado = clave; bar.hidden = true; medirAviso(); };
}

async function run(op, params, okMsg, btn, retiradas = null) {
  if (btn) btn.disabled = true;
  // RETIRADA INMEDIATA (53099883): lo que se contesta sale YA de la lista (y no vuelve al recargar mientras la orden siga viva).
  // `retiradas`: marcas ya hechas por quien llama (panel «Consultar», donde el botón no está dentro de la tarjeta).
  const rets = (retiradas || (btn && retirada.responde(op, params) ? [retirada.retirarDesde(btn)] : [])).filter(Boolean);
  const ret = rets[0] || null;
  if (rets.length) { try { paintList(); } catch { /* el contador se pondrá al día con los datos nuevos */ } } // «te espera» baja ya
  try {
    const r = await api.cmd(op, params, { alGuardar: () => rets.forEach((x) => retirada.resolver(x, 'ENVIADA')) }).catch((e) => ({ ok: false, error: e.message }));
    for (const x of rets) retirada.resolver(x, r?.ok ? 'CONFIRMADA' : r?.pendiente ? 'ENVIADA' : 'FALLIDA');
    // Lo escrito en la última ventana se conserva hasta que el PC CONFIRMA la orden: si falla (PC desconectado, caducada…),
    // al reabrir la misma ventana vuelve el texto (antes se perdía al pulsar Aceptar).
    if (r?.ok) { toast(r.data?.mensaje || okMsg, 'ok'); for (const k of enviados) borrador.borrar(k); enviados.clear(); }
    else if (r?.pendiente) toast('Enviada: tu respuesta está guardada y el PC la aplicará en cuanto pueda (no hace falta repetirla).', 'ok');
    else toast(`${r?.error || 'No se pudo'}${ret ? ' · Vuelve a estar en tu lista' : ''}${enviados.size ? ' · Lo que escribiste se conserva: vuelve a abrir la ventana.' : ''}`, 'bad');
    detailCache = null; // tras una orden, DETALLES (y el mapa) se vuelven a pedir: nada de estado viejo en pantalla
    await refresh();
    return r?.ok;
  } finally { if (btn) btn.disabled = false; }
}

// Hoja modal reutilizable. fields: [{name, label, type:'textarea'|'text', value, placeholder}]
const enviados = new Set(); // borradores de ventanas aceptadas cuya orden aún no ha confirmado el PC (la confirmación de contraseña también abre una)
function ask({ title, help = '', fields = [], ok = 'Aceptar', danger = false, ctx = null }) {
  const dlg = $('#dlg');
  // T-C: un editor dice QUÉ se edita (contrato T-A): MAMA abierta desde él habla de ESE elemento. Sin ctx, la hoja no se marca.
  for (const k of Object.keys(dlg.dataset)) if (k.startsWith('mama')) delete dlg.dataset[k];
  for (const [k, v] of Object.entries(marca(ctx || {}))) dlg.setAttribute(k, v);
  // Lo escrito y cerrado sin aceptar (fuera, Escape o Volver) vuelve al reabrir la misma pregunta (web/modal.js).
  const clave = `${title}|${fields.map((f) => f.name).join(',')}`;
  const previo = borrador.leer(clave);
  const inicial = Object.fromEntries(fields.map((f) => [f.name, f.value || '']));
  // Sólo se guardó lo que Antonio cambió: vuelve aunque el campo traiga valor (p. ej. el texto de la tarea que modificaba).
  if (previo) fields = fields.map((f) => (previo[f.name] && ['textarea', 'text', undefined].includes(f.type) ? { ...f, value: previo[f.name] } : f));
  $('#dlg-title').textContent = title;
  $('#dlg-help').textContent = help;
  $('#dlg-help').hidden = !help;
  const box = $('#dlg-fields');
  box.textContent = '';
  for (const f of fields) {
    if (f.type === 'node') { box.append(f.node); continue; } // contenido propio (p. ej. las cuentas de IA): no es un valor
    if (f.type === 'checkbox') { box.append(h('label', { class: 'check' }, h('input', { name: f.name, type: 'checkbox', checked: !!f.value }), ' ', f.label)); continue; }
    const required = f.required !== false;
    // choice: una opción de una lista cerrada (p. ej. TikTok / Instagram), ya elegida si sólo hay una.
    if (f.type === 'choice') {
      box.append(h('label', { class: 'field' }, f.label, h('select', { name: f.name, required },
        (f.options || []).length > 1 && !f.value ? h('option', { value: '' }, 'Elige…') : null, (f.options || []).map((o) => h('option', { value: o.value, selected: o.value === f.value, disabled: !!o.disabled && o.value !== f.value }, o.label)))));
      continue;
    }
    const input = f.type === 'textarea'
      ? h('textarea', { name: f.name, rows: 5, placeholder: f.placeholder || '', required })
      : f.type === 'password' ? h('input', { name: f.name, type: 'password', autocomplete: 'current-password', required })
      : h('input', { name: f.name, type: ['url', 'date'].includes(f.type) ? f.type : 'text', inputmode: f.type === 'url' ? 'url' : f.inputmode || null, max: f.max || null, placeholder: f.placeholder || '', required, spellcheck: 'false' });
    input.value = f.value || '';
    // Intro en un campo de una línea = Aceptar (si no, el formulario enviaría el primer botón: «Volver»).
    if (f.type !== 'textarea') input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#dlg-ok').click(); } });
    box.append(h('label', { class: 'field' }, f.label, input));
  }
  const okBtn = $('#dlg-ok');
  okBtn.textContent = ok;
  okBtn.className = `btn ${danger ? 'danger' : 'primary'}`;
  dlg.returnValue = '';
  dlg.showModal();
  box.querySelector('textarea,input,select')?.focus();
  return new Promise((resolve) => {
    dlg.addEventListener('close', () => {
      if (dlg.returnValue !== 'ok') {
        const escrito = {};
        for (const f of fields) if (!f.type || f.type === 'text' || f.type === 'textarea') { const v = box.querySelector(`[name="${f.name}"]`)?.value || ''; if (v.trim() && v !== inicial[f.name]) escrito[f.name] = v; }
        borrador.guardar(clave, escrito);
        return resolve(null);
      }
      const out = {};
      for (const f of fields) { if (f.type === 'node') continue; const el = box.querySelector(`[name="${f.name}"]`); out[f.name] = f.type === 'checkbox' ? el.checked : f.type === 'password' ? el.value : el.value.trim(); }
      for (const el of box.querySelectorAll('input[type=password]')) el.value = ''; // la contraseña no se queda en el formulario
      const escrito = {};
      for (const f of fields) if (!f.type || f.type === 'text' || f.type === 'textarea') { if (out[f.name] && out[f.name] !== inicial[f.name]) escrito[f.name] = out[f.name]; }
      borrador.guardar(clave, escrito); if (Object.keys(escrito).length) enviados.add(clave);
      resolve(out);
    }, { once: true });
  });
}

// Editor grande (casi pantalla completa en el móvil). TIPO · SESIÓN · CEO arriba; el texto NUNCA se recorta ni se
// retoca. Sólo avisa cerca del límite práctico de Claude y no deja enviar por encima (lo mismo comprueba el PC).
// `modo` null = sin selector de CEO; `sesiones` false = sin selector de sesión (objetivo nuevo: siempre sesión nueva).
const HELP = {
  INSTRUCCION: { AUTO: 'Codex decide el mejor prompt para Claude.', MANUAL: 'CEO en MANUAL: tu instrucción va tal cual a Claude.' },
  DIRECTO: 'Claude recibe exactamente este texto. Codex no lo lee.',
  CONTINUAR: 'Claude mantiene el contexto de esta conversación.', NUEVA: 'Inicia una conversación limpia con Claude.',
  ANADIR: 'Si el ejecutor está trabajando le llega al momento; si no, se guarda y se entrega sola en el primer punto seguro (nunca corta una compilación ni una publicación).',
};
let draft = ''; // lo último escrito y cancelado sin querer (sólo en memoria de esta pestaña)
// `pendientes`: los que esperan a salir; cada uno se edita desde aquí (se cierra SIN enviar y se abre su editor).
// `anadir`: AÑADIR AL OBJETIVO (sin TIPO/SESIÓN/CEO: va al mismo objetivo y a la sesión que ya trabaja).
function compose({ title, text = '', tipo = 'INSTRUCCION', sesion = 'CONTINUAR', modo = null, ok = 'Enviar', sesiones = true, trabajo = null, pendientes = [], anadir = false, para = '' }) {
  const dlg = $('#composer'), ta = $('#cmp-text'), okBtn = $('#cmp-ok');
  const v = { tipo, sesion, modo };
  $('#cmp-title').textContent = title;
  okBtn.textContent = ok;
  const paint = () => {
    const n = ta.value.length;
    $('#cmp-count').textContent = `${n.toLocaleString('es-ES')} caracteres`;
    const over = n > PROMPT_LIMIT;
    $('#cmp-warn').hidden = n <= PROMPT_WARN;
    $('#cmp-warn').textContent = over ? `Este prompt supera el límite práctico de Claude (${PROMPT_LIMIT.toLocaleString('es-ES')} caracteres). No se recorta: acórtalo o divídelo.`
      : 'Se acerca al límite práctico de Claude.';
    okBtn.disabled = over || !ta.value.trim();
    $('#cmp-help').textContent = anadir ? HELP.ANADIR : [v.tipo === 'DIRECTO' ? HELP.DIRECTO : v.modo ? HELP.INSTRUCCION[v.modo] : 'En AUTO la interpreta Codex; en MANUAL va tal cual a Claude.', sesiones ? HELP[v.sesion] : 'Objetivo nuevo: conversación limpia con Claude.'].join(' ');
  };
  $('#cmp-opts').replaceChildren(...(anadir ? [] : [
    seg('cmp-tipo', 'TIPO', [['INSTRUCCION', 'INSTRUCCIÓN', 'Te digo lo que quiero y Codex decide el prompt'], ['DIRECTO', 'PROMPT DIRECTO', HELP.DIRECTO]], v.tipo, (x) => { v.tipo = x; paint(); }),
    sesiones ? seg('cmp-sesion', 'SESIÓN', [['CONTINUAR', 'CONTINUAR', HELP.CONTINUAR], ['NUEVA', 'NUEVA', HELP.NUEVA]], v.sesion, (x) => { v.sesion = x; paint(); }) : null,
    modo ? seg('cmp-modo', 'CEO', [['AUTO', 'AUTO', MODO_HELP.AUTO], ['MANUAL', 'MANUAL', MODO_HELP.MANUAL]], v.modo, (x) => { v.modo = x; paint(); }) : null,
  ]).filter(Boolean));
  // A quién llega y en qué estado está (sólo «Enviar instrucción ahora»): dos líneas, a todo lo ancho.
  const pb = $('#cmp-para');
  pb.hidden = !(anadir && para);
  pb.replaceChildren(...(anadir && para ? [para].flat() : []));
  let editar = null;
  const box = $('#cmp-pend');
  box.hidden = !pendientes.length;
  box.replaceChildren(...(pendientes.length ? [h('p', { class: 'lbl' }, `Pendientes de enviar (${pendientes.length})`),
    pendList(pendientes, (p) => [iconBtn('edit', 'Editar pendiente', () => { editar = p; dlg.close(''); })])] : []));
  ta.value = text || draft; // editar un pendiente trae su texto; escribir uno nuevo recupera el borrador
  ta.oninput = paint;
  // Pegar último informe: lo trae CEOPadre (no el portapapeles). Se inserta en el cursor sin borrar nada; no envía
  // ni cambia TIPO/SESIÓN/CEO. Sin objetivo no hay informe que pegar.
  const paste = $('#cmp-paste');
  paste.disabled = !trabajo;
  paste.title = trabajo ? 'Pegar el informe completo del último resultado de Claude' : NO_REPORT;
  paste.setAttribute('aria-label', paste.title);
  paste.onclick = async () => {
    paste.disabled = true;
    const r = await fullReport(trabajo);
    paste.disabled = false;
    if (r.error) { toast(r.error, 'bad'); return; }
    insertText(ta, r.texto);
    paint();
  };
  paint();
  dlg.returnValue = '';
  dlg.showModal();
  ta.focus();
  return new Promise((resolve) => {
    dlg.addEventListener('close', () => {
      const texto = ta.value;
      const sent = dlg.returnValue === 'ok' && texto.trim() && texto.length <= PROMPT_LIMIT;
      if (!text) draft = sent ? '' : texto;
      resolve(editar ? { editar } : sent ? { texto, ...v } : null);
    }, { once: true });
  });
}

// ------------------------------------------------------------------ iconos (SVG en línea, sin librerías)

const ICONS = {
  target: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm0 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  info: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 8v7m0-10.5v.5',
  unlink: 'M9 15l6-6M10.5 5.5l1.8-1.8a4.2 4.2 0 0 1 6 6l-1.8 1.8M13.5 18.5l-1.8 1.8a4.2 4.2 0 0 1-6-6l1.8-1.8M3 3l18 18',
  pause: 'M8 5v14M16 5v14',
  play: 'M7 4.5v15l12-7.5z',
  stop: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM9 9l6 6M15 9l-6 6',
  message: 'M4 5h16v11H9l-5 4z',
  retry: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  image: 'M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4M15 8.5v.01',
  folder: 'M3 6h6l2 2h10v11H3zM12 11v5M9.5 13.5h5',
  briefcase: 'M3 7h18v12H3zM9 7V5h6v2M3 12h18',
  chevron: 'M6 9l6 6 6-6',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  gauge: 'M4 18a8 8 0 1 1 16 0M12 18l4-6',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  paste: 'M8 4h8v3H8zM6 5.5H5V21h14V5.5h-1M9 12h6M9 16h6',
  plus: 'M12 5v14M5 12h14',
  send: 'M3 11l18-8-8 18-2-8zM11 13l10-10',
  task: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',
  ask: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.7v.5M12 17v.01',
};
function svg(name) {
  const NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', ICONS[name]);
  s.append(p);
  return s;
}
// Botón de icono: siempre con aria-label y title (accesible y con ayuda al pasar el ratón).
const iconBtn = (name, label, onclick, cls = '') => h('button', { class: `icon-btn ${cls}`, type: 'button', 'aria-label': label, title: label, onclick }, svg(name));

// Logo del proyecto o, si no hay, un marcador limpio con la inicial.
function logo(c, cls = '') {
  const ph = () => h('span', { class: `logo ph ${cls}`, 'aria-hidden': 'true' }, (c.nombre || '?').trim().charAt(0).toUpperCase());
  if (!c._logo) return ph();
  const img = h('img', { class: `logo ${cls}`, src: c._logo, alt: '', width: 32, height: 32, loading: 'lazy', decoding: 'async' });
  img.addEventListener('error', () => img.replaceWith(ph()), { once: true });
  return img;
}

// ------------------------------------------------------------------ acciones

const actions = {
  pause: (c, b) => run('trabajo.pausar', { trabajo: c.trabajo }, 'Pausado', b),
  // CONTINUAR antes de la hora anunciada: el PC no llama a nadie y avisa; probar igualmente es decisión de Antonio.
  async resume(c, b) {
    // «YA LO HE HECHO»: se registra la parte de Antonio (no reanuda nada ni da por buena la verificación técnica).
    if (c.estado === 'ESPERANDO_ANTONIO') return run('espera.hecho', { trabajo: c.trabajo }, 'Registrado', b);
    b.disabled = true;
    let r;
    try { r = await api.cmd('trabajo.reanudar', { trabajo: c.trabajo }); } finally { b.disabled = false; }
    if (r?.ok && r.data?.esperar) {
      const ok = await ask({ title: 'Todavía no', help: `${r.data.mensaje}. Si pruebas ahora se gasta un intento que probablemente falle.`, ok: 'PROBAR AHORA' });
      if (ok) await run('trabajo.reanudar', { trabajo: c.trabajo, probar_ahora: true }, 'Probando ahora', b);
      return;
    }
    if (r?.ok) toast(r.data?.mensaje || 'Reanudado', 'ok'); else toast(r?.error || 'No se pudo', 'bad');
    await refresh();
  },
  // Cancelar = este objetivo termina: se para su ronda en curso. Un monitor persistente sigue vivo salvo que se marque.
  async cancel(c, b, trabajo = c.trabajo, condicion = c.condicion) {
    const ok = await ask({ title: `¿Cancelar ${c.nombre}?`, ok: 'Sí, cancelar', danger: true,
      help: `Se detiene la ronda en curso de este objetivo (y sólo de este). No se borra ni se revierte nada del proyecto; el historial se conserva.${condicion ? ' Su monitor persistente sigue vivo salvo que marques detenerlo.' : ''}`,
      fields: condicion ? [{ name: 'detener', type: 'checkbox', label: 'Detener también su monitor' }] : [] });
    if (ok) run('trabajo.cancelar', { trabajo, confirmar: true, detener_monitores: ok.detener === true }, 'Cancelado', b);
  },
  // AÑADIR AL OBJETIVO: al MISMO objetivo en curso (no es objetivo nuevo, ni instrucción para después, ni prompt directo).
  // ENVIAR INSTRUCCIÓN AHORA: una orden para ESTE trabajo (no crea objetivo ni tarea). Se dice antes a quién llega y en qué
  // estado está; después, lo que pasó de verdad (enviada al ejecutor / guardada con su motivo). Su estado sigue en la tarjeta.
  async add(c, b) {
    const info = await api.cmd('trabajo.instrucciones', { trabajo: c.trabajo });
    const d = info?.ok ? info.data : null;
    const dest = d?.destinatario;
    const corto = (x, n) => (x.length > n ? `${x.slice(0, n - 1)}…` : x);
    const para = dest ? [h('span', {}, h('b', {}, 'Para: '), `${dest.proyecto} · ${corto(dest.objetivo, 80)}`),
      h('span', {}, h('b', {}, 'Ahora: '), corto(`${d.motivo} (lo atiende ${dest.ejecutor})`, 170))] : '';
    const r = await compose({ title: `Enviar instrucción ahora · ${c.nombre}`, ok: 'Enviar ahora', anadir: true, trabajo: c.trabajo, para });
    if (r && !(await run('objetivo.anadir', { trabajo: c.trabajo, texto: r.texto }, 'Instrucción guardada', b))) draft = r.texto;
  },
  // AÑADIR TAREA AL OBJETIVO: amplía la hoja de ruta del objetivo de negocio (no se ejecuta en ese instante).
  async tarea(c, b) {
    if (!c.meta_id) { toast('Este trabajo no pertenece a un objetivo con hoja de ruta: usa «Enviar instrucción ahora»', 'bad'); return; }
    const v = await api.cmd('negocio.ver', { id: c.meta_id });
    if (!v?.ok) { toast(v?.error || 'No se pudo leer el objetivo', 'bad'); return; }
    const fases = v.data.hoja?.fases || [];
    const r = await ask({ title: `Añadir tarea al objetivo · ${cleanGoal(v.data.titulo || '')}`.slice(0, 120), ok: 'Añadir tarea',
      help: 'Amplía el trabajo pendiente del objetivo: queda en su hoja de ruta, con tu autoría, y el director la planifica. No se ejecuta en este instante (para eso, «Enviar instrucción ahora»).',
      fields: [{ name: 'texto', label: 'Qué hay que hacer', type: 'textarea' },
        ...(fases.length ? [{ name: 'fase', label: 'Fase', type: 'choice', value: fases.at(-1).id, options: fases.map((f) => ({ value: f.id, label: `${f.id} · ${f.nombre}`.slice(0, 90) })) }] : []),
        { name: 'primera', type: 'checkbox', label: 'Que sea la siguiente tarea (prioritaria)' }] });
    if (!r) return;
    await run('negocio.hoja', { id: c.meta_id, op: 'añadir', texto: r.texto, fase: r.fase || undefined, primera: r.primera === true }, 'Tarea añadida', b);
  },
  ceo: (c) => openCeo(`trabajo:${c.trabajo}`, ['ERROR', 'BLOQUEADO'].includes(c.estado) ? { pregunta: '¿Qué ha fallado y qué recomiendas?' } : { pregunta: '¿Qué está haciendo ahora, por qué y qué falta para terminar?' }),
  // Escribir (instrucción o prompt directo) sobre el objetivo actual. Con algo en marcha queda como pendiente.
  async instruct(c, b) {
    const pendientes = c.pendientes ? (await api.details(c.id))?.pendientes || [] : [];
    const r = await compose({ title: `Escribir · ${c.nombre}`, modo: c.modo || 'AUTO', trabajo: c.trabajo, pendientes });
    if (r?.editar) { await editPending(r.editar, c.trabajo); return; }
    // Si el PC lo rechaza, el texto vuelve al borrador: nunca se pierde lo escrito.
    if (r && !(await run('trabajo.instruccion', { trabajo: c.trabajo, texto: r.texto, tipo: r.tipo, sesion: r.sesion, modo: r.modo }, 'Enviado', b))) draft = r.texto;
  },
  // ✓ en una autorización de GASTO (regla 0 €) sigue pidiendo un SÍ explícito: es dinero.
  async approve(c, b) {
    if (esGasto(c) && !(await ask({ title: '¿Autorizas este gasto?', help: c.recomendacion || c.propuesta, ok: 'SÍ, AUTORIZO ESTE GASTO', danger: true }))) return;
    await (c.version ? run('decision.resolver', { proyecto: c.id, ref: c.ref, version: c.version, accion: 'APROBAR' }, 'Aprobado', b) : run('trabajo.aprobar', { trabajo: c.trabajo }, 'Aprobado', b));
  },
  // 20-11: contestar con texto la decisión que pide confirmar un hecho (mismo decision.contestar que «Consultar» y MAMA).
  async responder(c, b) {
    const r = await ask({ title: 'Tu respuesta', help: c.propuesta, ok: 'Enviar', fields: [{ name: 't', label: 'Respuesta', type: 'textarea' }] });
    if (r?.t?.trim()) await run('decision.contestar', { proyecto: c.id, ref: c.ref, version: c.version, texto: r.t.trim() }, 'Respondida', b);
  },
  reject: (c, b) => (c.version ? run('decision.resolver', { proyecto: c.id, ref: c.ref, version: c.version, accion: 'RECHAZAR' }, 'Rechazado', b) : run('trabajo.rechazar', { trabajo: c.trabajo }, 'Rechazado', b)),
  // ↺ La alternativa del CEO para ESTA versión de la decisión (el PC ejecuta el texto que guardó, no el de la pantalla).
  alternativa: (c, b) => run('decision.alternativa', { proyecto: c.id, ref: c.ref, version: c.version }, 'Alternativa en marcha', b),
  // ? PREGUNTAR A CODEX: sólo una recomendación (llega a la tarjeta en segundos). No aprueba ni rechaza nada.
  consult: (c, ref) => openCeo(`decision:${c.id}:${ref}`, { pregunta: '¿Qué recomiendas y por qué?' }),
  // Objetivo nuevo = sesión de Claude nueva y CEO AUTO por defecto.
  async goal(c, b) {
    // Un objetivo nuevo es para un encargo INDEPENDIENTE: si ya hay uno vivo en el proyecto, se avisa (no se impide).
    const vivo = c.trabajo && !['LIBRE', 'TERMINADO', 'CANCELADO'].includes(c.estado);
    if (vivo && !(await ask({ title: `${c.nombre} ya tiene un objetivo en marcha`, ok: 'Sí, es un encargo independiente',
      help: `Ahora: «${cleanGoal(c.objetivo || '').slice(0, 160)}». Si lo que quieres es corregir, priorizar o ampliar ese trabajo, cierra esto y usa «Enviar instrucción ahora» o «Añadir tarea al objetivo»: un objetivo nuevo empieza otra conversación y va a la cola.`, fields: [] }))) return;
    const r = await compose({ title: `Nuevo objetivo · ${c.nombre}`, modo: 'AUTO', sesiones: false, ok: 'Iniciar', trabajo: c.trabajo });
    if (r && !(await run('objetivo.iniciar', { proyecto: c.id, texto: r.texto, tipo: r.tipo, modo: r.modo }, 'Objetivo iniciado', b))) draft = r.texto;
  },
  details: (c, push = true) => { openId = c.id; paintDetail(true); show('p-detail'); window.scrollTo(0, 0); if (push) navPush({ proyecto: c.id }); },
  unlink: (c, b) => unlink(c, b),
};

// Acción principal con texto (sólo cuando hay que decidir algo); el resto, iconos.
// Lista PLANA siempre (13-11): `add` es un grupo y un array anidado tumbaba el detalle del proyecto (summaryPanel filtra con
// getAttribute: TypeError → panel en blanco desde 873fe85). h() aplanaba en las tarjetas y por eso sólo fallaba el detalle.
const buttonsFor = (c) => botones(c).flat();
function botones(c) {
  const I = (icon, label, act, cls) => iconBtn(icon, label, (e) => actions[act](c, e.currentTarget), cls);
  const T = (label, act) => h('button', { class: 'btn primary small', type: 'button', onclick: (e) => actions[act](c, e.currentTarget) }, label);
  const e = c.estado;
  const info = I('info', `Detalles de ${c.nombre}`, 'details');
  const instr = I('message', 'Mensaje para la próxima ronda o prompt directo', 'instruct');
  // Las cotidianas, visibles: enviar una orden ya, consultar al CEO y (si tiene hoja de ruta) añadir una tarea.
  const add = [I('send', 'Enviar instrucción ahora', 'add', 'accent'), I('ask', 'Consultar', 'ceo'), c.meta_id ? I('task', 'Añadir tarea al objetivo', 'tarea') : null];
  const stop = I('stop', 'Cancelar objetivo', 'cancel', 'danger');
  // LISTO: Claude entregó y espera. CONTINUAR = primer pendiente o (AUTO) que el CEO retome; en MANUAL sin nada, escribir.
  if (e === 'LISTO') return [c.modo !== 'MANUAL' || c.pendientes || c.anadidos ? T(c.modo === 'MANUAL' ? 'ENVIAR SIGUIENTE' : 'CONTINUAR', 'resume') : null,
    add, instr, I('target', 'Nuevo objetivo', 'goal', 'accent'), stop, info];
  // Esperando una condición: no ocupa el hueco; se puede empezar otro objetivo, reactivarlo ya o añadirle algo.
  if (e === 'ESPERANDO_CONDICION') return [I('target', 'Nuevo objetivo', 'goal', 'accent'), I('play', 'Reactivar ahora', 'resume'), add, stop, info];
  // Espera algo que sólo puede hacer Antonio: se sigue comprobando sola; «Ya lo he hecho» la comprueba y sigue ya.
  if (e === 'ESPERANDO_ANTONIO') return [T('YA LO HE HECHO', 'resume'), I('target', 'Nuevo objetivo', 'goal', 'accent'), add, stop, info];
  if (OPEN.includes(e)) return [I('target', 'Nuevo objetivo', 'goal', 'accent'), e === 'TERMINADO' ? instr : null, info, I('unlink', 'Quitar de CEOPadre', 'unlink', 'danger')];
  if (e === 'ESPERANDO_DECISION') return [add, instr, stop, info];
  if (WAITING.includes(e)) return [T('CONTINUAR', 'resume'), I('pause', 'Pausar', 'pause'), add, instr, stop, info];
  if (e === 'TRABAJANDO' || e === 'EN_COLA') return [add, I('pause', 'Pausar', 'pause'), e !== 'EN_COLA' ? instr : null, stop, info];
  // Sin señales: sigue siendo trabajo en curso (CEOPadre lo corta y reintenta solo); relanzarlo ya es una emergencia.
  // F4 (opción A de Antonio, 23-11): sin conexión con OTRO equipo no se ofrece «Reintentar»: ese equipo puede seguir trabajando.
  if (sinConexion(c)) return [add, I('pause', 'Pausar', 'pause'), instr, stop, info];
  if (e === 'SIN_ACTIVIDAD') return [add, I('pause', 'Pausar', 'pause'), I('play', 'Reintentar ahora', 'resume'), instr, stop, info];
  return [T(e === 'PAUSADO' ? 'REANUDAR' : 'REINTENTAR', 'resume'), add, instr, stop, info];
}

// En las tarjetas, lenguaje claro (sin comandos, rutas ni hashes); el texto íntegro al pasar el ratón y en el detalle.
const line = (label, text, cls = '') => h('p', { class: `ln ${cls}`, title: text || '' }, h('b', {}, label), ' ', claro(text) || '—');
// Regla 0 €: una autorización de gasto se enseña con el bloque literal (qué, cuánto, para qué, alternativa gratis) y con
// botones que dicen que se autoriza GASTAR DINERO; el resto de decisiones, como siempre.
const esGasto = (x) => (x.propuesta || '').startsWith('⚠️ AUTORIZACIÓN DE GASTO');
const decisionLines = (x) => {
  if (esGasto(x)) return [h('p', { class: 'ln gasto' }, x.recomendacion || x.propuesta)];
  const [rec, opts] = String(x.recomendacion || '').split(/\n?OPCIONES:\n?/);
  // Las alternativas, a la vista (antes plegadas): cada una en su línea, con su letra.
  const alts = String(opts || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
  return [line('QUÉ NECESITA', x.propuesta), rec ? line('EL CEO RECOMIENDA', rec) : null,
    alts.length ? h('ul', { class: 'alts' }, alts.map((a) => { const m = /^([A-Z])\s*[—:–-]\s*(.*)$/.exec(a); return h('li', {}, m ? [h('b', {}, m[1]), ' ', m[2]] : a); })) : null];
};
/** TRABAJO POSTERIOR FUERA DE CEOPADRE: lo que se espera de Antonio puede estar superado. Sólo avisa (con datos) y deja
 *  conciliar: nunca da la pregunta por respondida ni el objetivo por terminado (src/commands.js trabajo.conciliar). */
function superadaBox(c) {
  const s = c.superada;
  if (!s) return null;
  const donde = (s.carpetas || []).map((x) => `${x.nombre} (${x.n})`).join(' · ');
  return h('div', { class: 'superada', role: 'note' },
    h('p', { class: 'ln' }, h('b', {}, 'TRABAJO POSTERIOR FUERA DE CEOPADRE'),
      ` ${s.archivos}${s.parcial ? '+' : ''} archivo${s.archivos === 1 ? '' : 's'} cambiado${s.archivos === 1 ? '' : 's'} después de esto (último ${when(s.ultimo)})${donde ? `: ${donde}` : ''}. Puede estar superado; no se ha dado por respondido ni autorizado.`),
    s.muestra?.length ? h('details', { class: 'prop-more', 'data-k': `sup-${c.trabajo}` }, h('summary', {}, 'Qué cambió'), h('ul', { class: 'a-pend' }, s.muestra.map((x) => h('li', { class: 'mono' }, x)))) : null,
    h('div', { class: 'row' },
      h('button', { class: 'btn primary small', type: 'button', title: 'El CEO hace que Claude relea el estado real y, si sigue haciendo falta, te vuelve a preguntar con datos nuevos',
        onclick: (e) => run('trabajo.conciliar', { trabajo: c.trabajo }, 'Enviado', e.currentTarget) }, 'REVISAR CON LO NUEVO'),
      h('button', { class: 'btn ghost small', type: 'button', title: 'Lo que se te pide sigue vigente: deja de avisar hasta que haya cambios nuevos',
        onclick: (e) => run('trabajo.vigente', { trabajo: c.trabajo }, 'Anotado', e.currentTarget) }, 'Sigue vigente')));
}
/** La decisión del objetivo (ESPERANDO_DECISION): qué cambia, recomendación de Codex si la hay y ✓ ✕ ?. Igual en todas partes. */
// Qué pasa con cada botón, dicho antes de pulsarlo (lo que hace de verdad el motor: trabajo.aprobar / trabajo.rechazar).
const conseq = (c) => (esGasto(c) ? null : h('p', { class: 'ln conseq' }, h('b', {}, 'SI APRUEBAS'), ' el CEO sigue con lo propuesto. ',
  h('b', {}, 'SI RECHAZAS'), ' busca otra vía sin ese cambio o termina explicando por qué no se puede.'));
const jobDecision = (c) => (c.estado === 'ESPERANDO_DECISION' ? h('div', { class: 'decision', ...marca({ tipo: 'decision', id: c.ref || `trabajo:${c.trabajo}`, proyecto: c.id, version: c.version, titulo: c.propuesta }) }, superadaBox(c), // 53099883: marca = se retira al pulsar
  ...(explica(c.consejo, 'trabajo') && !esGasto(c) ? [explica(c.consejo, 'trabajo'), h('details', { class: 'prop-more tecnico' }, h('summary', {}, 'Detalle técnico'), ...decisionLines(c))]
    : [...decisionLines(c), advice(c.consejo), conseq(c)]),
  // 20-11: si pide confirmar un hecho, «Aprobar» no lo confirma: el botón principal abre la respuesta (llega como su respuesta).
  decideRow({ yes: (e) => (c.abierta ? actions.responder(c, e.currentTarget) : actions.approve(c, e.currentTarget)), no: (e) => actions.reject(c, e.currentTarget),
    ask: c.ref ? (e) => actions.consult(c, c.ref, e.currentTarget) : null,
    alt: c.consejo?.alternativa && c.version ? (e) => actions.alternativa(c, e.currentTarget) : null, altLabel: c.consejo?.alternativa?.etiqueta, rec: c.consejo?.veredicto,
    yesLabel: esGasto(c) ? 'Sí, autorizo este gasto' : c.abierta ? 'Responder' : c.consejo?.aprobar || 'Aprobar la propuesta', noLabel: esGasto(c) ? 'No autorizo este gasto' : c.consejo?.rechazar || 'Rechazar la propuesta' }),
  // Un trabajo esperando no se pospone (seguiría parado igual): lo independiente ya sigue en otros trabajos.
  comunes({ copy: (b) => copiarConsulta(`decision:${c.id}:${c.ref}`, b), detalles: () => detallesDecision(c.nombre, c, 'trabajo'), instruir: (b) => actions.instruct(c, b) })) : null);
/** «Ver detalles» de cualquier decisión: contexto, justificación, alternativas, riesgos y consecuencias, en texto llano
 *  (el visor se cierra al pulsar fuera sin aplicar nada). `k` = la decisión con su consejo; `extra` = filas propias. */
function detallesDecision(titulo, k, tipo, extra = []) {
  const e = k.consejo?.explicacion || {};
  const [rec, opts] = String(k.recomendacion || '').split(/\n?OPCIONES:\n?/);
  const filas = [['QUÉ PASA', e.que_pasa], ['QUÉ SE PROPONE', e.que_proponen || k.propuesta], ...extra,
    ['EL CEO RECOMIENDA', [k.consejo?.veredicto && ({ APROBAR: k.consejo.aprobar || 'Aprobar', RECHAZAR: k.consejo.rechazar || 'Rechazar', ALTERNATIVA: k.consejo.alternativa?.etiqueta, RESPONDER: k.consejo.respuesta, POSPONER: 'Esperar', INVESTIGAR: 'Comprobar antes un dato' }[k.consejo.veredicto] || k.consejo.veredicto), k.consejo?.motivo || rec].filter(Boolean).join(' — ')],
    ['ALTERNATIVAS', [opts, k.consejo?.alternativa ? `${k.consejo.alternativa.etiqueta}: ${k.consejo.alternativa.texto || ''}` : ''].filter(Boolean).join('\n')],
    [`SI APRUEBAS${k.consejo?.aprobar ? ` («${k.consejo.aprobar}»)` : ''}`, e.si_apruebo || k.si_apruebo], [`SI RECHAZAS${k.consejo?.rechazar ? ` («${k.consejo.rechazar}»)` : ''}`, e.si_rechazo || k.si_rechazo],
    ['RIESGO', k.consejo?.riesgo], ['QUÉ HACE CEOPADRE', EFECTO[tipo]]];
  view(`Detalles · ${titulo}`, filas.filter(([, v]) => v && String(v).trim()).map(([t, v]) => `${t}\n${v}`).join('\n\n') || 'Sin más detalles: pregunta al CEO.');
}

// ------------------------------------------------------------------ la oficina

// Texto del estado en los puestos (lo que Antonio lee de un vistazo).
const MOOD_LABEL = { ESPERANDO_DECISION: 'Necesita tu respuesta', ERROR: 'Hay un problema', BLOQUEADO: 'Bloqueado',
  SIN_ACTIVIDAD: 'Trabajando (sin señales; se recupera solo)', TRABAJANDO: 'Trabajando', ESPERANDO_CLAUDE: 'Sin cuota de Claude · esperando', ESPERANDO_CEO: 'Sin cuota del CEO · esperando',
  ESPERANDO_CONDICION: 'Esperando (otro trabajo o una condición)', ESPERANDO_ANTONIO: 'Necesita que hagas algo', EN_COLA: 'Próximo: en cola', LIBRE: 'Sin objetivo', PAUSADO: 'En pausa', LISTO: 'Te toca: continuar', TERMINADO: 'Terminado y comprobado', CANCELADO: 'Cancelado' };
// Sin conexión con el equipo remoto: no promete recuperarse solo (no se repite ni se reencola sin comprobar Git).
const SIN_CONEXION_LABEL = 'Sin conexión con su equipo (no se repite ni se reencola solo)';
// Una decisión pendiente de Antonio (del objetivo o del canon) manda sobre cualquier otro estado.
const decisionLabel = (c) => { const n = decisionCount(c); return n > 1 ? `Necesita tu respuesta · ${n}` : 'Necesita tu respuesta'; };
const status = (c, text) => h('span', { class: 'status' }, h('i', { class: 'dot', 'aria-hidden': 'true' }),
  text || (needsDecision(c) ? decisionLabel(c) : sinConexion(c) ? SIN_CONEXION_LABEL : MOOD_LABEL[c.estado] || c.estado));

/** Decisiones del canon (preguntas y cambios protegidos) en el puesto: cuántas, estado real del objetivo y a decidirlas. */
function canonDecisionLine(c) {
  const n = (c.decisiones?.length || 0) + (c.propuestas?.length || 0);
  if (!n) return null;
  return h('div', { class: 'decision' },
    h('p', { class: 'ln' }, h('b', {}, 'NECESITA TU RESPUESTA'), ` ${n} ${n === 1 ? 'pregunta pendiente' : 'preguntas pendientes'}`,
      c.estado !== 'ESPERANDO_DECISION' && c.estado !== 'LIBRE' ? ` · el objetivo sigue: ${MOOD_LABEL[c.estado] || c.estado}` : ''),
    h('div', { class: 'row' }, h('button', { class: 'btn primary small', type: 'button', onclick: () => openDecisions(c.id) }, 'RESPONDER')));
}

/** Puesto de trabajo (EN MARCHA): qué hace, qué sigue y, si hay que decidir, la decisión a mano. */
// «última señal hace N»: la hora del último evento real del proceso (no un contador que avanza solo): lento ≠ parado.
const signal = (c) => (c.ultima_actividad ? `última señal ${ago(c.ultima_actividad)}` : '');
// F2 · «¿avanza de verdad?» en DOS líneas como mucho: el semáforo con su motivo (y cuándo se comprobó la espera o lo reimpulsó
// CEOPadre) y las 3 últimas acciones con su hora. En el PC, las acciones reales (sólo locales); en el móvil, los pasos por ronda.
function pulsoLineas(c) {
  const p = pulso(c, Date.now(), hhmm);
  if (!p) return { pulso: null, antes: null };
  const xs = antes(c);
  return { pulso: h('p', { class: `ln pulso p-${p.clase.toLowerCase()}`, 'data-pulso': p.clase, title: `${p.etiqueta || p.clase}: ${p.motivo}` },
      h('i', { class: 'sem', 'aria-hidden': 'true' }), h('b', {}, p.etiqueta || p.clase), ' ', p.motivo),
    antes: xs.length ? h('p', { class: 'ln antes', title: xs.map((x) => `${hhmm(x.at)} ${x.largo || x.texto}`).join('\n') }, h('b', {}, 'ANTES'),
      ...xs.map((x) => h('span', { class: 'paso' }, h('time', { datetime: x.at }, hhmm(x.at)), ' ', x.texto)))
      // Sólo si el PC ya manda los pasos (servidor con F2): uno anterior no los trae y no se afirma «sin pasos».
      : Array.isArray(c.pasos) ? h('p', { class: 'ln antes' }, h('b', {}, 'ANTES'), h('span', { class: 'paso' }, 'todavía sin pasos terminados')) : null };
}
// Lo que el puesto pide a Antonio cuando no es una pregunta: dicho en una frase, con el botón que lo resuelve al lado.
function needLine(c) {
  if (WAITING.includes(c.estado)) { const [a, b] = waitLines(c); return line('TE NECESITA', `${a} ${b}`); }
  if (c.estado === 'ESPERANDO_ANTONIO') return line('TE NECESITA', c.te_necesita || 'Una acción tuya: cuando la hagas, CEOPadre lo comprueba solo y sigue.');
  if (c.estado === 'LISTO') return line('TE TOCA', c.modo === 'MANUAL' ? 'Claude terminó su parte: envía la siguiente instrucción.' : 'Claude terminó su parte: pulsa Continuar o da una instrucción.');
  return null;
}
// TARJETA PULSABLE: toda la tarjeta abre su detalle (lo mismo que el botón «i»); los controles de dentro conservan su
// propia acción (no se dispara también el detalle) y seleccionar texto no la abre. Ratón, toque y teclado (Intro/Espacio).
function pulsable(el, abrir, nombre) {
  el.tabIndex = 0;
  el.classList.add('pulsable');
  el.setAttribute('aria-label', `${nombre}: abrir detalles`);
  el.addEventListener('click', (e) => {
    // Sólo los controles DE DENTRO de la tarjeta conservan su acción: un <details> que CONTIENE la tarjeta (cajón «Todos los
    // proyectos») no cuenta (18-11: sus azulejos no abrían nada).
    const ctl = e.target.closest('button, a, input, select, textarea, summary, details, label, [role=button]');
    if ((ctl && ctl !== el && el.contains(ctl)) || String(window.getSelection?.() || '')) return;
    abrir();
  });
  el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === el) { e.preventDefault(); abrir(); } });
  return el;
}
function desk(c) {
  const running = ['TRABAJANDO', 'SIN_ACTIVIDAD'].includes(c.estado);
  const decision = jobDecision(c);
  const need = needLine(c);
  const pl = pulsoLineas(c);
  return pulsable(h('article', { class: `desk m-${mood(c)}`, 'data-id': c.id, ...marca({ tipo: ['ERROR', 'BLOQUEADO'].includes(c.estado) ? 'error' : c.trabajo ? 'trabajo' : 'proyecto', id: c.trabajo || c.id, proyecto: c.id, version: c.te_necesita ? retirada.huella(c.te_necesita) : null, titulo: c.nombre, acciones: c.trabajo ? ['trabajo.instruccion'] : [] }) },
    h('header', { class: 'unit-head' }, logo(c),
      h('div', { class: 'title' }, h('h3', { title: c.nombre }, c.nombre), status(c)),
      c.estado === 'TRABAJANDO' ? h('span', { class: 'beacon', title: 'Trabajando ahora', 'aria-hidden': 'true' }) : null),
    h('p', { class: 'ln goal', title: c.objetivo }, cleanGoal(c.objetivo)),
    need,
    pl.pulso,
    running ? line('HACIENDO AHORA', c.actividad ? `${c.actividad} · ${signal(c)}` : 'preparando el siguiente paso') : null,
    pl.antes,
    need || decision ? null : line(running ? 'ÚLTIMO AVANCE' : 'SITUACIÓN', c.ahora),
    running && c.siguiente ? line('DESPUÉS', c.siguiente, 'next') : null,
    c.detalle && ['BLOQUEADO', 'ERROR', 'SIN_ACTIVIDAD'].includes(c.estado) ? h('p', { class: 'note' }, c.detalle) : null,
    c.pendientes ? h('p', { class: 'ln muted' }, h('b', {}, 'PENDIENTES'), ` ${c.pendientes}`) : null,
    c.anadidos ? ordenLinea(c) : null,
    decision || superadaBox(c),
    canonDecisionLine(c),
    h('div', { class: 'actions' }, buttonsFor(c))), () => actions.details(c), c.nombre);
}

/** Otro objetivo del proyecto que espera algo que sólo puedes hacer tú (renovar un permiso…): qué y el botón que lo resuelve. */
function tuyaCard(x) {
  const hum = esperaHumana(x.tuya || x.condicion || '');
  return h('article', { class: 'desk m-need', 'data-id': `${x.c.id}:${x.trabajo}`, ...marca({ tipo: 'espera', id: x.trabajo, proyecto: x.c.id, version: retirada.huella(x.condicion), titulo: x.c.nombre, acciones: ['espera.hecho', 'trabajo.instruccion'] }) },
    h('header', { class: 'unit-head' }, logo(x.c), h('div', { class: 'title' }, h('h3', {}, x.c.nombre), status({ estado: 'ESPERANDO_ANTONIO' }))),
    h('p', { class: 'ln goal', title: x.objetivo }, cleanGoal(x.objetivo)),
    line('TE NECESITA', hum.que ? hum.que.charAt(0).toUpperCase() + hum.que.slice(1) : x.tuya || x.condicion),
    h('p', { class: 'ln muted' }, 'Cuando lo hagas, CEOPadre lo comprueba solo y sigue. Si ya lo has hecho, pulsa el botón.'),
    h('div', { class: 'row' }, h('button', { class: 'btn primary small', type: 'button', onclick: (e) => run('espera.hecho', { trabajo: x.trabajo }, 'Registrado', e.currentTarget) }, 'Ya lo he hecho'),
      h('button', { class: 'btn ghost small', type: 'button', onclick: () => openCeo(`trabajo:${x.trabajo}`, { pregunta: '¿Qué necesitas exactamente de mí, para qué, y hay alguna alternativa que no me necesite?' }) }, '💬 Consultar'),
      h('button', { class: 'btn ghost small', type: 'button', onclick: () => actions.details(x.c) }, 'Ver detalles')),
    // Otra instrucción: la de siempre del trabajo; no se pospone (CEOPadre ya lo comprueba solo, sin avisar de más).
    comunes({ copy: (b) => copiarConsulta(`trabajo:${x.trabajo}`, b), instruir: (b) => actions.instruct({ ...x.c, trabajo: x.trabajo }, b) }));
}
/** ESPERANDO ALGO EXTERNO: en lenguaje normal (qué falta, cuándo se miró, qué pasará). Lo técnico, en la ficha. */
// Una espera con su motivo REAL (src/commands.js dependenciaDe): qué espera, de quién depende, qué hará después, cuándo se
// comprobó y si te necesita. Si el motivo no se puede determinar, se dice («pendiente de diagnóstico»), no se inventa.
const CLASE_ESPERA = { OTRO_TRABAJO: 'Esperando otro trabajo', PUBLICACION: 'Esperando una publicación', CONDICION: 'Esperando una condición técnica',
  TU_RESPUESTA: 'Necesita tu respuesta', SIN_DIAGNOSTICO: 'Espera pendiente de diagnóstico' };
function waitCard(x) {
  const c = x.c, e = x.esperas[0];
  const hum = esperaHumana(e?.descripcion || x.condicion || '');
  const clase = e?.clase || (x.condicion ? 'CONDICION' : 'SIN_DIAGNOSTICO');
  const titulo = clase === 'CONDICION' && hum.titulo !== 'Esperando algo externo' ? hum.titulo : CLASE_ESPERA[clase];
  const que = hum.que ? hum.que.charAt(0).toUpperCase() + hum.que.slice(1) : 'No consta: pendiente de diagnóstico.';
  const hasta = e?.hasta ? new Date(e.hasta).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : '';
  const tuya = clase === 'TU_RESPUESTA';
  const cj = { ...c, trabajo: x.trabajo }; // las acciones van al trabajo que espera (puede no ser el que enseña la tarjeta)
  const pl = x.trabajo === c.trabajo ? pulsoLineas(c) : {}; // pasos y acciones son de c.trabajo
  const dep = e ? [e.depende, e.depende_estado ? ` · ahora ${(MOOD_LABEL[e.depende_estado] || e.depende_estado).toLowerCase()}${e.depende_actividad ? `: ${e.depende_actividad}` : ''}` : ''].join('') : 'No consta';
  return pulsable(h('article', { class: 'wait-card', 'data-id': `${c.id}:${x.trabajo}`, ...marca({ tipo: 'espera', id: x.trabajo, proyecto: c.id, titulo: `${c.nombre} — ${titulo}`, acciones: ['espera.comprobar', 'trabajo.instruccion'] }) },
    h('header', { class: 'unit-head' }, logo(c), h('div', { class: 'title' }, h('h3', {}, `${c.nombre} — ${titulo}`),
      h('small', { class: 'muted goal1', title: x.objetivo }, hum.asunto || cleanGoal(x.objetivo)))),
    pl.pulso, pl.antes,
    h('dl', { class: 'wait-dl' },
      h('dt', {}, 'Qué espera'), h('dd', {}, que),
      h('dt', {}, 'De quién depende'), h('dd', {}, dep),
      h('dt', {}, 'Qué hará después'), h('dd', {}, hum.luego),
      e?.cada_s ? [h('dt', {}, 'Última comprobación'), h('dd', {}, `${e.comprobada ? ago(e.comprobada) : 'aún no'}${e.error ? ' · no se pudo comprobar' : ' · todavía no se cumple'} · se mira cada ${Math.round(e.cada_s / 60) || 1} min${hasta ? ` hasta el ${hasta}` : ''}`)] : null,
      h('dt', {}, '¿Te necesita?'), h('dd', {}, tuya ? 'Sí: es algo que sólo puedes hacer tú.' : 'No: CEOPadre lo comprueba solo y continúa cuando se cumpla.')),
    x.trabajo === c.trabajo && c.anadidos ? ordenLinea(c) : null,
    h('div', { class: 'row' },
      h('button', { class: 'btn primary small', type: 'button', onclick: (ev) => actions.add(cj, ev.currentTarget) }, 'Enviar instrucción ahora'),
      h('button', { class: 'btn ghost small', type: 'button', onclick: () => openCeo(e?.id ? `espera:${e.id}` : `trabajo:${x.trabajo}`, { pregunta: '¿Por qué está esperando exactamente, qué hará después y qué pasaría si lo reactivo?' }) }, 'Consultar'),
      e?.id ? h('button', { class: 'btn ghost small', type: 'button', title: 'Repite ya su comprobación; si se cumple, el trabajo continúa solo', onclick: (ev) => run('espera.comprobar', { id: e.id }, 'Comprobado', ev.currentTarget) }, 'Comprobar ahora') : null,
      c.meta_id && x.trabajo === c.trabajo ? h('button', { class: 'btn ghost small', type: 'button', onclick: (ev) => actions.tarea(c, ev.currentTarget) }, 'Añadir tarea') : null,
      h('button', { class: 'link', type: 'button', onclick: () => actions.details(c) }, 'Ver detalles'))), () => actions.details(c), c.nombre);
}

// Qué es cada condición vigilada (src/clase-trabajo.js naturalezaEspera), en el orden en que interesa.
const NATURALEZA = { EVENTO: 'Eventos externos vigilados', VERIFICACION: 'Verificaciones de criterios con uso real', COMPROBACION: 'Comprobaciones técnicas' };
/** Filas de «Seguimiento automático»: una por condición (o por grupo de trabajos con la misma), su naturaleza y su tarjeta. */
function seguimiento(filas) {
  const rows = filas.flatMap((f) => (f.items.length > 1 ? [{ f, e: f.items.flatMap((x) => x.esperas || [])[0] || null }]
    : (f.items[0].esperas?.length ? f.items[0].esperas : [null]).map((e) => ({ x: f.items[0], e }))))
    .map((r) => {
      const c = (r.x || r.f.items[0]).c, hum = esperaHumana(r.e?.descripcion || r.x?.condicion || '');
      const nat = NATURALEZA[r.e?.naturaleza] ? r.e.naturaleza : 'COMPROBACION';
      const titulo = nat === 'EVENTO' ? hum.titulo : nat === 'VERIFICACION' ? 'Verificación de un criterio' : CLASE_ESPERA[r.e?.clase] || 'Comprobación técnica';
      const que = one(hum.que || r.e?.depende || 'pendiente de diagnóstico', 120);
      const card = () => (r.f ? grupoCard(r.f) : waitCard({ ...r.x, esperas: r.e ? [r.e] : [] }));
      return { ...r, c, nat, titulo, que, card, fallando: !!r.e?.falla_desde };
    });
  const fallando = rows.filter((r) => r.fallando), resto = rows.filter((r) => !r.fallando);
  const linea = (r) => fold(`seg-${r.e?.id ?? `${r.c.id}:${(r.x || r.f.items[0]).trabajo}`}`, `${r.c.nombre} · ${r.titulo} — ${r.que}`, r.card());
  const grupos = Object.keys(NATURALEZA).map((k) => resto.filter((r) => r.nat === k)).filter((xs) => xs.length)
    .map((xs) => h('section', { class: 'seg-grupo', 'aria-label': NATURALEZA[xs[0].nat] }, h('h4', {}, `${NATURALEZA[xs[0].nat]} (${xs.length})`), ...xs.map(linea)));
  const resumen = `${rows.length} comprobaci${rows.length === 1 ? 'ón automática' : 'ones automáticas'} en seguimiento · 0 requieren tu intervención${fallando.length ? ` · ${fallando.length} no se ${fallando.length === 1 ? 'puede' : 'pueden'} comprobar (arriba)` : ''}`;
  return { total: rows.length, fallando, resto, grupos, resumen };
}
const one = (t, n) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

/**
 * T37 · VARIOS TRABAJOS, UNA ACCIÓN: una sola fila (la tarjeta compacta de las necesidades, con decideRow y comunes) en vez de
 * una tarjeta por trabajo. Si es tuya, «Ya lo he hecho» la confirma para todos (espera.hecho por cada espera del grupo que el
 * PC no haya cubierto ya por citarse entre sí) y se comprueba al momento sin IA; si no, «Comprobar ahora» las repite todas.
 */
function grupoCard(f) {
  const x0 = f.items[0], todas = f.items.flatMap((x) => x.esperas || []);
  // La espera raíz (la que citan las demás) dice la acción con sus palabras; si no está a la vista, la primera tuya.
  const raiz = Number(String(f.key).split(':')[1]);
  const e0 = todas.find((e) => e.id === raiz) || todas.find((e) => f.esperas.includes(e.id)) || todas[0];
  const hum = esperaHumana(e0?.descripcion || x0.condicion || '');
  const n = f.items.length;
  const clase = e0?.clase || 'CONDICION';
  const que = hum.que ? hum.que.charAt(0).toUpperCase() + hum.que.slice(1) : (e0?.depende || 'No consta: pendiente de diagnóstico.');
  const nombres = [...new Set(f.items.map((x) => x.c.nombre))].join(', ');
  const ref = `grupo:${f.key}`;
  const ask = () => openCeo(e0?.id ? `espera:${e0.id}` : `trabajo:${x0.trabajo}`, { pregunta: f.peticion ? `¿Qué necesitas exactamente de mí? Desbloquea ${n} trabajos: ¿hay alguna alternativa que no me necesite?` : '¿Por qué esperan exactamente, qué harán después y qué pasaría si los reactivo?' });
  const ids = todas.filter((e) => e.id).map((e) => e.id);
  return h('article', { class: `need-card compacta wait-group${f.peticion ? ' m-need' : ''}`, 'data-id': ref, 'data-ref': ref, 'aria-label': `${n} trabajos, una acción: ${que}`,
    ...marca({ tipo: 'espera', id: e0?.id ?? x0.trabajo, proyecto: x0.c.id, titulo: `${n} trabajos — ${que}`, acciones: [f.peticion ? 'espera.hecho' : 'espera.comprobar', 'trabajo.instruccion'] }) },
    h('p', { class: 'need-t' }, h('b', {}, f.peticion ? 'Necesita que hagas algo' : CLASE_ESPERA[clase] || 'En espera'), ` — ${que}`),
    h('p', { class: 'need-nivel' }, `Una sola acción para ${n} trabajos (${nombres}). `,
      h('small', { class: 'muted' }, f.peticion ? 'Hazla una vez: cuenta para todos y CEOPadre lo comprueba solo.' : `De quién depende: ${e0?.depende || 'no consta'} · CEOPadre lo comprueba solo y continúa cuando se cumpla.`)),
    h('details', { class: 'prop-more need-ctx', 'data-k': `grp-${f.key}` }, h('summary', {}, `Los ${n} trabajos que esperan esto`),
      h('ul', { class: 'mlist' }, f.items.map((x) => h('li', { 'data-trabajo': x.trabajo }, h('b', {}, x.c.nombre), ` · ${cleanGoal(x.objetivo)} `,
        h('button', { class: 'link', type: 'button', onclick: () => actions.details(x.c) }, 'Ver detalles')))),
      h('p', { class: 'small muted' }, `Qué hará después: ${hum.luego}`)),
    decideRow(f.peticion ? { yes: (e) => grupoHecho(f, e.currentTarget), yesLabel: 'Ya lo he hecho', ask }
      : { yes: ids.length ? (e) => grupoComprobar(ids, e.currentTarget) : null, yesLabel: 'Comprobar ahora', ask }),
    comunes({ copy: (b) => copiarConsulta(`trabajo:${x0.trabajo}`, b), detalles: () => view(`Detalles · ${n} trabajos, una acción`, [`QUÉ ESPERAN\n${que}`, `TRABAJOS\n${f.items.map((x) => `${x.c.nombre} · ${cleanGoal(x.objetivo)}`).join('\n')}`, `QUÉ HARÁ DESPUÉS\n${hum.luego}`].join('\n\n')),
      instruir: (b) => actions.add({ ...x0.c, trabajo: x0.trabajo }, b) }));
}
// Una orden por fila a la vez (doble clic = una sola): mientras va al PC, todos los botones de la fila quedan inactivos.
const grupoVuelo = new Set();
async function enGrupo(b, fn) {
  const card = b?.closest('.need-card'), k = card?.dataset.ref;
  if (!k || grupoVuelo.has(k)) return;
  grupoVuelo.add(k);
  const bs = [...card.querySelectorAll('button')].filter((y) => !y.disabled);
  for (const y of bs) y.disabled = true;
  card.setAttribute('aria-busy', 'true');
  try { await fn(); } finally { grupoVuelo.delete(k); for (const y of bs) y.disabled = false; card.removeAttribute('aria-busy'); }
}
const grupoHecho = (f, b) => enGrupo(b, async () => {
  const hechas = new Set();
  const ret = retirada.retirarDesde(b);
  let ok = false, pendiente = false;
  for (const id of f.esperas) {
    if (hechas.has(id)) continue;
    const r = await api.cmd('espera.hecho', { id }, { alGuardar: () => retirada.resolver(ret, 'ENVIADA') }).catch((e) => ({ ok: false, error: e.message }));
    if (r?.pendiente) { pendiente = true; break; }
    if (!r?.ok) { toast(`${r?.error || 'No se pudo'}${hechas.size ? ` · ya registradas: ${hechas.size}` : ''}`, 'bad'); break; }
    ok = true;
    for (const x of r.data?.esperas || [id]) hechas.add(x);
  }
  // Con alguna ya registrada el grupo sale (lo que falte se verá como espera propia); si no salió ninguna, vuelve.
  retirada.resolver(ret, ok ? 'CONFIRMADA' : pendiente ? 'ENVIADA' : 'FALLIDA');
  if (pendiente) toast('Enviada: tu confirmación está guardada y el PC la aplicará en cuanto pueda.', 'ok');
  if (hechas.size) toast(`Registrado: confirmado por ti para ${f.items.length} trabajos (${hechas.size} esperas de la misma acción). Verificando ahora sin IA.`, 'ok');
  detailCache = null;
  await refresh();
});
const grupoComprobar = (ids, b) => enGrupo(b, async () => {
  const rs = [];
  for (const id of ids) rs.push(await api.cmd('espera.comprobar', { id }));
  const ok = rs.filter((r) => r?.ok);
  toast(ok.length ? `Comprobadas ${ok.length}: ${ok.map((r) => r.data?.mensaje).filter(Boolean)[0] || 'hecho'}` : rs[0]?.error || 'No se pudo', ok.length ? 'ok' : 'bad');
  detailCache = null;
  await refresh();
});

/** Azulejo (EN ESPERA): logo, nombre, estado mínimo y las acciones de siempre (y, si espera, qué espera). */
function tile(c) {
  return pulsable(h('article', { class: `tile m-${mood(c)}`, 'data-id': c.id, ...marca({ tipo: 'proyecto', id: c.id, titulo: c.nombre }) },
    logo(c),
    h('div', { class: 'title' }, h('h3', { title: c.nombre }, c.nombre), status(c),
      c.estado === 'ESPERANDO_CONDICION' && c.condicion ? h('small', { class: 'muted cond', title: c.condicion }, c.condicion) : null,
      c.estado === 'ESPERANDO_ANTONIO' && c.te_necesita ? h('small', { class: 'muted cond', title: c.te_necesita }, c.te_necesita) : null),
    h('div', { class: 'actions' }, buttonsFor(c))), () => actions.details(c), c.nombre);
}

// GESTIONES: una unidad más de la oficina (mismo tamaño que sus vecinas) que se abre como un cajón, en la misma página.
let gestOpen = (() => { try { return localStorage.getItem('ceo-gest-open') === '1'; } catch { return false; } })();
function gestUnit(o, asDesk) {
  const r = o.resumen;
  const m = r.necesita ? 'need' : r.trabajando ? 'work' : r.esperando ? 'wait' : 'idle';
  const toggle = () => {
    gestOpen = !gestOpen;
    try { localStorage.setItem('ceo-gest-open', gestOpen ? '1' : '0'); } catch { /* sin almacenamiento */ }
    paintList();
    $('[data-id="gestiones"] .chevron')?.focus({ preventScroll: true });
  };
  const btn = h('button', { class: `icon-btn chevron${gestOpen ? ' open' : ''}`, type: 'button', 'aria-expanded': String(gestOpen), 'aria-controls': 'gest-list',
    'aria-label': gestOpen ? 'Cerrar GESTIONES' : 'Abrir GESTIONES', title: gestOpen ? 'Cerrar' : 'Abrir', onclick: (e) => { e.stopPropagation(); toggle(); } }, svg('chevron'));
  const head = [h('img', { class: 'logo', src: 'gestiones.svg', alt: '', width: 36, height: 36 }),
    h('div', { class: 'title' }, h('h3', {}, 'GESTIONES'), status({ estado: '' }, gestText(r)))];
  // Abierta: la propia unidad se despliega a lo ancho con sus gestiones dentro (un cajón, no otra página).
  if (gestOpen) {
    return h('section', { class: `drawer gest m-${m} is-open`, 'data-id': 'gestiones', 'aria-label': 'Gestiones' },
      h('header', { class: 'unit-head' }, ...head,
        h('button', { class: 'btn primary small', type: 'button', onclick: (e) => createFolder('gestion.crear', 'gestión', 'E:\\ECOAPP\\Gestiones', e.currentTarget) }, '+ Nueva gestión'),
        btn),
      h('div', { class: 'drawer-grid', id: 'gest-list' },
        o.gestiones.length ? o.gestiones.map((c) => (zone(c) === 'marcha' ? desk(c) : tile(c)))
          : h('p', { class: 'zone-empty' }, 'Todavía no hay gestiones. Crea la primera: Hacienda, Facturas, Seguros…')));
  }
  return h('article', { class: `${asDesk ? 'desk' : 'tile'} gest m-${m}`, 'data-id': 'gestiones', onclick: toggle },
    asDesk ? [h('header', { class: 'unit-head' }, ...head, btn), h('p', { class: 'ln' }, 'Asuntos pequeños con su propia carpeta: Hacienda, facturas, seguros…')]
      : [...head, h('div', { class: 'actions' }, btn)]);
}

function repaint(box, items) {
  const active = document.activeElement?.closest?.('[data-id]')?.dataset.id;
  // Lo que Antonio desplegó sigue desplegado tras el repintado periódico (T37: «Los N trabajos» se cerraba solo).
  const abiertos = new Set([...box.querySelectorAll('details[open][data-k]')].map((x) => x.dataset.k));
  box.replaceChildren(...items);
  for (const x of box.querySelectorAll('details[data-k]')) if (abiertos.has(x.dataset.k)) x.open = true;
  if (active) box.querySelector(`[data-id="${CSS.escape(active)}"] button`)?.focus({ preventScroll: true });
}

// CENTRO DE DIRECCIÓN (V3.3). Arriba, las cuatro preguntas; debajo, cada trabajo en UNA sección (sin repetir tarjetas):
// necesita tu intervención · con problemas · trabajando · esperando algo externo · próximos · conseguido · proyectos y agentes.
// El reparto es web/zones.js direccion() (estados reales del motor; nada estimado). Las secciones vacías no ocupan sitio.
function paintList() {
  const pcl = $('#pc-line');
  pcl.hidden = LOCAL || data.pc.online || net === 'offline';
  if (!pcl.hidden) pcl.textContent = data.pc.visto ? `El PC no está conectado (visto ${ago(data.pc.visto)}). Ves el último estado conocido; las órdenes no se envían.` : 'Aún no se ha visto el PC.';
  $('#acct').textContent = data.cuenta || '';
  paintNet();
  const o = office(data.proyectos);
  const d = direccion(data.proyectos);
  const inboxN = data.proyectos.reduce((a, c) => a + (c.bandeja || []).filter((m) => ['PENDIENTE', 'BLOQUEADO', 'NO_CONFIRMADO', 'FALLIDO'].includes(m.estado)).length + (c.wa_pendientes || []).length, 0);
  const negNeed = (data.negocio?.te_necesitan || 0) + (data.negocio?.necesidades || 0);
  // Cosas que te esperan (no tarjetas): cada pregunta, cada puesto que te pide algo, las respuestas y los objetivos de negocio.
  const autN = (data.autorizaciones || []).length;
  // T37: una petición tuya que desbloquea varios trabajos es UNA fila y cuenta UNA vez (web/zones.js porAccion).
  // 28-11 · corrección estructural 02: el número sale de la FUENTE ÚNICA del PC (src/decisiones.js intervenciones), la misma que cuenta
  // MAMA; la fórmula de antes queda sólo para una foto antigua que aún no la trae.
  const iv = data.intervenciones;
  let need = iv ? iv.total : d.kpis.decisiones + d.necesitaSolas.filter((c) => !needsDecision(c)).length + d.peticiones.length + d.tuyasSolas.length + inboxN + negNeed + autN;
  pintarDesglose(iv);
  paintAuts();
  repaint($('#atender'), [...d.necesitaSolas.filter((c) => !needsDecision(c)).map(desk), ...d.peticiones.map(grupoCard), ...d.tuyasSolas.map(tuyaCard)]);
  // 53099883: lo ya respondido que el PC aún no ha quitado de los datos no cuenta como «te espera» (está oculto); lo que el PC ya
  // quitó deja de estar marcado.
  retirada.limpiar();
  need = Math.max(0, need - retirada.ocultosEn());
  $('#n-need').textContent = String(need);
  $('#z-need').hidden = !need;
  // Con problemas: sólo si hay.
  repaint($('#problemas'), d.problemas.map(desk));
  $('#n-bad').textContent = String(d.problemas.length);
  $('#z-bad').hidden = !d.problemas.length;
  // Trabajando: la actividad real de Claude; vacío = una línea, no un hueco.
  repaint($('#marcha'), d.trabajando.map(desk));
  $('#n-marcha').textContent = String(d.trabajando.length);
  $('#marcha-empty').hidden = d.trabajando.length > 0;
  // SEGUIMIENTO AUTOMÁTICO (19-11): lo que CEOPadre vigila solo no es trabajo de Antonio. Una línea de resumen; el detalle plegado
  // por naturaleza, una línea por condición (no por trabajo: un trabajo con 7 esperas enseñaba sólo la primera) y la tarjeta
  // completa dentro. Una comprobación que no se puede hacer (racha de error) se ve fuera del pliegue: no se esconde.
  // Un trabajo que te espera a ti (su acción va arriba, una vez) también vigila criterios técnicos: van aquí, no se pierden.
  const tePiden = [...new Map([...d.peticiones.flatMap((g) => g.items),
    ...d.tuyas.map((x) => ({ c: x.c, trabajo: x.trabajo, objetivo: x.objetivo, esperas: (x.c.esperando || []).find((y) => y.trabajo === x.trabajo)?.esperas || [] })),
    ...d.necesita.filter((c) => c.estado === 'ESPERANDO_ANTONIO' && c.trabajo).map((c) => ({ c, trabajo: c.trabajo, objetivo: c.objetivo, esperas: c.esperas_info || [] }))]
    .map((x) => [x.trabajo, x])).values()];
  const seg = seguimiento([...d.filasEspera, ...tePiden.flatMap((x) => x.esperas.filter((e) => !e.de_antonio).map((e) => ({ items: [{ ...x, esperas: [e] }] })))]);
  repaint($('#esperando'), [...seg.fallando.map((r) => r.card()), seg.resto.length ? fold('seg-todo', seg.resumen, ...seg.grupos) : null].filter(Boolean));
  $('#n-wait').textContent = String(seg.total);
  $('#z-wait').hidden = !seg.total;
  // Todos los proyectos: plegado al final (GESTIONES + los que tienen historia + los que están en reposo).
  repaint($('#espera'), [gestUnit(o, false), ...d.conHistoria.map(tile)].filter(Boolean));
  paintIdle(d.sinActividad);
  $('#n-espera').textContent = String(d.kpis.proyectos);
  $('#office-sum').textContent = need ? `${need} ${need === 1 ? 'cosa te espera' : 'cosas te esperan'}` : 'nada te espera ahora';
  $('#empty').hidden = data.proyectos.length > 0;
  paintBrief(d, need, inboxN);
  paintGoals();
  paintNext(d);
  paintDone(d);
  paintProjects(d);
  paintRecursos();
  paintTabs(inboxN, negNeed);
  paintQuota();
  paintDecisions();
  paintConditions();
  rui?.paintCards($('#remotes'));
}

// LAS CUATRO PREGUNTAS: cada respuesta en una frase con su número real, y un toque lleva al detalle.
let briefSig = null;
function paintBrief(d, need, inboxN) {
  const k = d.kpis, prox = k.proxima;
  const negNext = (goals.list || []).find((o) => o.vista?.despues && ['ACTIVA', 'ESPERANDO_ANTONIO'].includes(o.estado));
  const first = d.necesita[0];
  // «Nada en marcha» con su porqué (src/negocio.js porQueParado): tareas sin lanzar, acciones tuyas, observación, cuota, fallos.
  const p = !k.trabajando && data.negocio?.parado, pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const porQue = p ? [p.sin_lanzar && pl(p.sin_lanzar, 'tarea sin lanzar', 'tareas sin lanzar'), p.fallos && pl(p.fallos, 'con fallo técnico', 'con fallo técnico'),
    p.cuota && pl(p.cuota, 'sin cuota', 'sin cuota'), p.antonio && pl(p.antonio, 'espera tu acción', 'esperan tu acción'),
    p.observacion && pl(p.observacion, 'en observación', 'en observación'), p.internas && pl(p.internas, 'dependencia interna', 'dependencias internas')].filter(Boolean).join(' · ') : '';
  const items = [
    ['need', '¿Qué necesita de mí?', need ? `${need} ${need === 1 ? 'cosa' : 'cosas'}` : 'Nada ahora',
      need ? [first && `${first.nombre}: ${needsDecision(first) ? 'una respuesta' : (MOOD_LABEL[first.estado] || '').toLowerCase()}`, inboxN && `${inboxN} respuesta${inboxN === 1 ? '' : 's'} por aprobar`, (data.autorizaciones || []).length && `${data.autorizaciones.length} permiso${data.autorizaciones.length === 1 ? '' : 's'} por decidir`].filter(Boolean).join(' · ') : 'CEOPadre sigue solo y te avisará', () => scrollToId('z-need')],
    ['work', '¿Qué está haciendo?', k.trabajando ? `${k.trabajando} en marcha` : 'Nada en marcha',
      porQue || [d.trabajando[0] && `${d.trabajando[0].nombre}: ${d.trabajando[0].actividad || 'trabajando'}`, k.esperando && `${k.esperando} en espera`, k.problemas && `${k.problemas} con problemas`].filter(Boolean).join(' · ') || 'Dale un objetivo a un proyecto', () => scrollToId(k.trabajando ? 'h-marcha' : k.esperando ? 'z-wait' : 'h-marcha')],
    ['done', '¿Qué ha conseguido?', `${k.terminados7} ${k.terminados7 === 1 ? 'terminado' : 'terminados'}`,
      `esta semana, comprobados con evidencia${data.negocio?.abiertos ? ` · ${data.negocio.abiertos} objetivo${data.negocio.abiertos === 1 ? '' : 's'} de negocio en marcha` : ''}`, () => scrollToId('s-done')],
    // Lo que el DIRECTOR decidió hacer después (objetivos de negocio) manda sobre los horarios.
    negNext ? ['next', '¿Qué hará después?', cleanGoal(negNext.titulo).slice(0, 40), negNext.vista.despues.slice(0, 140), () => nui?.openOne(negNext.id)] :
    ['next', '¿Qué hará después?', prox ? hhmm(prox.programa.proxima) : 'Nada programado',
      prox ? `${prox.nombre.charAt(0)}${prox.nombre.slice(1).toLowerCase()} · ${prox.proyectoNombre}` : d.pausadas.length ? `${d.pausadas.length} con horario en pausa` : 'Programa un agente en Agentes', () => scrollToId('s-next')],
  ];
  const sig = JSON.stringify(items.map((x) => x.slice(0, 4)));
  if (sig === briefSig) return;
  briefSig = sig;
  $('#kpis').replaceChildren(...items.map(([cls, q, a, sub, go]) => h('button', { class: `q-tile q-${cls}${cls === 'need' && need ? ' hot' : ''}`, type: 'button', onclick: go },
    h('span', { class: 'q-q' }, q), h('span', { class: 'q-a' }, a), h('small', { class: 'q-s' }, sub))));
}
// replaceChildren() pinta «null» y los arrays como texto: sólo nodos.
const fill = (box, ...kids) => box.replaceChildren(...kids.flat(Infinity).filter(Boolean));
const scrollToId = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

// Cabecera de cada panel lateral: título, contador y, si hay, un enlace a la vista completa.
const sideHead = (id, title, n, link) => h('header', { class: 'side-head' }, h('h2', { id }, title), n != null ? h('span', { class: 'count' }, String(n)) : null,
  link ? h('button', { class: 'link', type: 'button', onclick: link[1] }, link[0]) : null);

// OBJETIVOS EMPRESARIALES: el resumen de la vista de Negocio (misma orden negocio.lista; cada 60 s como mucho).
const goals = { at: 0, list: null, busy: false, k: '', huella: null };
// T37 · respondidas en las últimas 48 h: se ven con su estado real (en cola · recibida · ejecutada) sin abrir el objetivo.
const RECIENTE_MS = 48 * 3600_000;
const reciente = (n) => n.estado !== 'PENDIENTE' && n.por === 'antonio' && n.resuelta_at && Date.now() - Date.parse(n.resuelta_at) < RECIENTE_MS;
function paintGoals() {
  const n = data.negocio?.abiertos || 0;
  // Una necesidad nueva (o resuelta en otro dispositivo) cambia el latido: se relee ya, sin esperar al minuto.
  const k = JSON.stringify(data.negocio || {});
  if (k !== goals.k) { goals.k = k; goals.at = 0; }
  if (n && !goals.busy && Date.now() - goals.at > 60_000 && data.pc.online !== false) {
    goals.busy = true;
    void api.cmd('negocio.lista', goals.huella ? { huella: goals.huella } : {}).then((r) => { if (r?.ok && !r.data.igual) { goals.list = r.data.objetivos; goals.huella = r.data.huella || null; } })
      // El intento cuenta aunque falle (sin red / PC caído): sin esto, finally → paintGoals → otra llamada al instante, en bucle.
      .finally(() => { goals.at = Date.now(); goals.busy = false; paintGoals(); });
  }
  const list = n ? (goals.list || []).filter((g) => !['ALCANZADA', 'CANCELADA', 'CERRADA', 'ACEPTADA'].includes(g.estado)) : [];
  const kpi = (g) => {
    const medido = (k) => k.disponible && k.valor != null;
    const r = g.kpis.find((k) => (k.tipo || 'resultado') === 'resultado' && medido(k)), i = g.kpis.find((k) => k.tipo === 'intermedio' && medido(k));
    return r ? `Resultado: ${r.nombre}: ${r.valor}${r.unidad ? ` ${r.unidad}` : ''} de ${r.objetivo}` : i ? `Resultado aún sin medir · ${kpiIntermedio(i)}`
      : g.kpis.length ? 'Resultado: aún sin medir' : 'Resultado: sin indicadores aprobados';
  };
  const sig = JSON.stringify([n, data.pc.online, list.map((g) => [g.id, g.estado, g.pregunta, kpi(g), g.prioridad, g.trabajos.terminados, g.trabajos.en_curso?.ahora,
    (g.necesidades || []).map((x) => [x.id, x.estado, x.version, x.pospuesta, x.consejo?.estado, x.consejo?.veredicto, x.entrega?.estado])])]);
  const box = $('#s-goals');
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  // T37 P0 · INTERVENCIONES RESUELTAS DESDE DIRECCIÓN (antes «Abrir y responder» llevaba al objetivo a buscar la pregunta).
  const ng = $('#need-goals');
  const abiertos = new Set([...ng.querySelectorAll('details[open]')].map((x) => x.dataset.k));
  fill(ng, list.filter((g) => g.te_necesita || (g.necesidades || []).some(reciente)).map(goalNeeds));
  for (const x of ng.querySelectorAll('details')) if (abiertos.has(x.dataset.k)) x.open = true;
  if (ng.childElementCount) $('#z-need').hidden = false;
  fill(box, sideHead('h-goals', 'Objetivos de negocio', n, ['Ver todos', () => nui?.open()]),
    n && !goals.list ? h('p', { class: 'muted small' }, 'Cargando…')
      : list.length ? h('ul', { class: 'side-list goals' }, list.map((g) => h('li', { class: `g-${g.te_necesita ? 'need' : 'ok'}` },
        h('button', { class: 'side-item', type: 'button', onclick: () => nui?.openOne(g.id) },
          h('b', {}, g.titulo), h('span', { class: `a-chip t-${g.te_necesita ? 'ask' : g.estado === 'ACTIVA' ? 'work' : 'idle'}` }, g.estado_texto),
          h('small', { class: 'muted' }, `${kpi(g)} · ${g.trabajos.terminados} trabajo${g.trabajos.terminados === 1 ? '' : 's'} hecho${g.trabajos.terminados === 1 ? '' : 's'}${g.trabajos.en_curso ? ` · ahora en ${g.trabajos.en_curso.proyecto}` : ''}`)),
        nui?.prioridadFila(g))))
        : [h('p', { class: 'muted small' }, 'Escribe el resultado que quieres («Quiero conseguir clientes para GEST7 por redes sociales»): el CEO lo analiza, te pregunta lo necesario, lo organiza y trabaja solo.'),
          h('button', { class: 'btn primary', type: 'button', disabled: data.pc.online === false, onclick: (e) => nui?.crear(e.currentTarget) }, '+ Nuevo objetivo de negocio')]);
}

// Cada objetivo que te necesita: sus peticiones con la MISMA tarjeta, ref, versión y órdenes que dentro del objetivo (web/negocio.js
// needCard, compacta) y lo que respondiste hace poco con su estado real. Sólo el PLAN por aprobar se abre aparte: es una
// actuación protegida que se aprueba viendo el plan entero (con su versión). Lo que espera un TRABAJO va en su tarjeta, debajo.
function goalNeeds(g) {
  const pend = (g.vista?.te_necesito || []).filter((x) => !x.pospuesta);
  const hechas = (g.necesidades || []).filter(reciente).slice(0, 3);
  const pregunta = g.pregunta && ['ESPERANDO_ANTONIO', 'BLOQUEADA'].includes(g.estado);
  const plan = g.estado === 'ESPERANDO_APROBACION';
  const deTrabajo = g.te_necesita && !pend.length && !pregunta && !plan;
  const off = data.pc.online === false;
  return h('section', { class: 'decision need-goal', 'data-goal': g.id, 'aria-label': `Objetivo de negocio: ${g.titulo}` },
    h('p', { class: 'ln' }, h('b', {}, 'OBJETIVO DE NEGOCIO'), ` ${g.titulo} · ${g.estado_texto}`),
    plan ? h('div', { class: 'need-card compacta' }, h('p', { class: 'need-t' }, h('b', {}, 'Aprobar el plan'), ' — el CEO preparó la hoja de ruta de este objetivo y espera tu aprobación.'),
      h('p', { class: 'need-nivel' }, 'Por qué: sin tu aprobación el objetivo no empieza. Se aprueba viendo el plan entero (actuación protegida).'),
      h('div', { class: 'row' }, h('button', { class: 'btn primary small', type: 'button', onclick: () => nui?.openOne(g.id) }, 'Abrir el plan para aprobarlo'))) : null,
    pregunta ? h('div', { class: 'need-card compacta', 'data-ref': `objetivo:${g.id}`, ...marca({ tipo: 'decision', id: `objetivo:${g.id}`, objetivo: g.id, version: retirada.huella(g.pregunta), titulo: g.pregunta }) }, h('p', { class: 'need-t' }, h('b', {}, 'Te pregunta el director'), ` — ${g.pregunta}`),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary small', type: 'button', disabled: off, onclick: (e) => goalAnswer(g, e.currentTarget) }, 'Responder'),
        g.categoria === 'CUOTA' || g.categoria === 'DIRECTOR' ? h('button', { class: 'btn ghost small', type: 'button', disabled: off, onclick: (e) => run('negocio.reanudar', { id: g.id }, 'Reanudado', e.currentTarget).then(() => { goals.at = 0; paintGoals(); }) }, 'Reanudar') : null)) : null,
    nui ? pend.map((x) => nui.intervencion(g, x)) : null,
    deTrabajo ? h('p', { class: 'muted small' }, 'Lo que espera de ti un trabajo de este objetivo está en su tarjeta, aquí debajo.') : null,
    hechas.length ? h('details', { class: 'prop-more need-hechas', 'data-k': `hechas-${g.id}` }, h('summary', {}, `Respondidas hace poco (${hechas.length}) · estado real`),
      h('ul', { class: 'mlist' }, hechas.map((x) => nui?.respondida(g, x)))) : null,
    h('div', { class: 'row' }, h('button', { class: 'link', type: 'button', onclick: () => nui?.openOne(g.id) }, 'Ver el objetivo completo (opcional)')));
}
const goalBusy = new Set();
async function goalAnswer(g, b) {
  if (goalBusy.has(g.id)) return;
  goalBusy.add(g.id);
  try {
    // ask() conserva lo escrito si el PC no confirma (sin red, error): al volver a pulsar «Responder» reaparece.
    const r = await ask({ title: `Responder · ${g.titulo}`, help: g.pregunta, ok: 'Enviar', fields: [{ name: 'respuesta', label: 'Tu respuesta', type: 'textarea' }] });
    if (r?.respuesta && await run('negocio.responder', { id: g.id, respuesta: r.respuesta }, 'Respuesta enviada', b)) { goals.at = 0; paintGoals(); }
  } finally { goalBusy.delete(g.id); }
}

// PRÓXIMOS TRABAJOS: sólo lo programado (fecha, hora y para qué) o preparado para empezar. Las esperas tienen su sección.
function paintNext(d) {
  const items = d.proximos.slice(0, 6);
  const sig = JSON.stringify([items, d.pausadas.map((a) => a.id)]);
  const box = $('#s-next');
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  fill(box, sideHead('h-next', 'Próximos trabajos', items.length, ['Agentes', () => $('#b-autos').click()]),
    items.length ? h('ul', { class: 'side-list' }, items.map((x) => h('li', {}, h('button', { class: 'side-item', type: 'button', onclick: () => (x.tipo === 'auto' ? $('#b-autos').click() : actions.details({ id: x.id })) },
      h('span', { class: 'ico', 'aria-hidden': 'true' }, x.tipo === 'auto' ? '⏰' : '⏳'),
      h('b', {}, x.tipo === 'auto' ? `${hhmm(x.cuando)} · ${x.titulo.toLowerCase()}` : cleanGoal(x.titulo)),
      h('small', { class: 'muted' }, `${x.proyecto}${x.para ? ` · ${x.para}` : ''}`)))))
      : h('p', { class: 'muted small' }, 'Nada programado ni en cola.'),
    d.pausadas.length ? h('p', { class: 'muted small' }, `Con horario en pausa: ${d.pausadas.map((a) => `${a.nombre.toLowerCase()} (${a.proyectoNombre}, ${a.programa.texto.replace(' (hora de Madrid)', '').toLowerCase()})`).join(' · ')}`) : null);
}

// TERMINADO Y COMPROBADO: objetivos cerrados (el motor sólo cierra con evidencia) y ejecuciones de agentes completadas.
function paintDone(d) {
  const sig = JSON.stringify([d.terminados.map((c) => [c.id, c.updated_at, c.ahora]), d.autosHechas.map((a) => [a.id, a.ultima.fin])]);
  const box = $('#s-done');
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  const day = (iso) => new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
  fill(box, sideHead('h-done', 'Resultados', null),
    d.terminados.length || d.autosHechas.length ? h('ul', { class: 'side-list done' },
      d.terminados.slice(0, 3).map((c) => h('li', marca({ tipo: 'resultado', id: c.trabajo || c.id, proyecto: c.id, titulo: c.nombre }), h('button', { class: 'side-item', type: 'button', onclick: () => actions.details(c) },
        h('span', { class: 'ico ok', 'aria-hidden': 'true' }, '✓'), h('b', {}, c.nombre), h('small', { class: 'muted' }, `${day(c.updated_at)} · ${c.ahora || 'terminado'}`)))),
      d.autosHechas.slice(0, 2).map((a) => h('li', {}, h('button', { class: 'side-item', type: 'button', onclick: () => $('#b-autos').click() },
        h('span', { class: 'ico ok', 'aria-hidden': 'true' }, '⚙'), h('b', {}, `${a.nombre.toLowerCase()} · ${a.proyectoNombre}`),
        h('small', { class: 'muted' }, `${day(a.ultima.fin)} · ${a.ultima.resultado?.resumen || 'completada'}`)))))
      : h('p', { class: 'muted small' }, 'Aún no hay trabajos cerrados.'));
}

// PROYECTOS Y AGENTES: accesos, no tarjetas. Los proyectos con actividad como fichas pequeñas; el resto, a un toque.
function paintProjects(d) {
  const box = $('#s-proj');
  const act = d.conHistoria;
  const sig = JSON.stringify([act.map((c) => [c.id, c.estado, c.logo]), d.kpis.proyectos, d.kpis.agentes]);
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  fill(box, sideHead('h-proj', 'Proyectos y agentes', null),
    h('div', { class: 'chips' }, act.slice(0, 8).map((c) => h('button', { class: 'pchip', type: 'button', title: `${c.nombre} · ${MOOD_LABEL[c.estado] || c.estado}`, onclick: () => actions.details(c) },
      logo(c), h('span', {}, c.nombre)))),
    h('div', { class: 'row side-links' },
      h('button', { class: 'btn ghost small', type: 'button', onclick: () => goTab('proyectos') }, `Todos los proyectos (${d.kpis.proyectos})`),
      h('button', { class: 'btn ghost small', type: 'button', onclick: () => $('#b-autos').click() }, `Agentes (${d.kpis.agentes})`)));
}

// GOAL multi E · RECURSOS DE TRABAJO (src/recursos.js, mismo dato en el PC y en el móvil): una tarjeta por equipo con lo importante
// primero (estado REAL, perfil y cuota) y el detalle plegado. Lo que no es real se dice tal cual: «No conectado» o «Simulado».
// Los cambios usan las órdenes de la lista cerrada (proyecto.equipo, perfil.elegir) con ask/run: validan y auditan ellas.
const REC_ESTADO = { CONECTADO: ['Conectado', 'ok'], NO_CONECTADO: ['No conectado', 'idle'], SIMULADO: ['Simulado (pruebas)', 'warn'], SIN_SENAL: ['Sin señal', 'bad'] };
const REC_CUOTA = { DISPONIBLE: 'cuota disponible', POR_COMPROBAR: 'cuota por comprobar', SIN_SERVICIO: 'sin cuota' };
const recPerfil = (p) => (p ? `${p.proveedor} · ${p.titular}${p.estado === 'ACTIVO' ? '' : ` · ${p.estado}`}` : 'sin perfil');
const recCuota = (p, e) => (!p ? '' : p.cuota ? `${REC_CUOTA[p.cuota.estado] || p.cuota.estado}${p.cuota.hasta ? ` hasta ${hhmm(p.cuota.hasta)}` : ''}` : e.local ? 'cuota sin dato' : 'cuota: —');
async function recAsignar(e, b) {
  const opts = data.proyectos.filter((c) => !c.gestion).map((c) => ({ value: c.id, label: c.nombre }));
  const r = await ask({ title: `Asignar un proyecto a ${e.id}`, help: e.local ? 'Sus rondas se ejecutarán en este PC.' : `${e.estado === 'CONECTADO' ? '' : `Ahora ${e.id} está ${(REC_ESTADO[e.estado] || [e.estado])[0].toLowerCase()}: `}CEOPadre te dirá qué pasará de verdad con la siguiente ronda.`,
    fields: [{ name: 'proyecto', label: 'Proyecto', type: 'choice', options: opts }], ok: 'Asignar', ctx: { tipo: 'pantalla', id: 'recursos', titulo: 'Recursos de trabajo' } });
  if (r?.proyecto) await run('proyecto.equipo', { proyecto: r.proyecto, equipo: e.local ? '' : e.id }, 'Asignado', b);
}
async function recPredeterminado(r, b) {
  const activos = r.perfiles.filter((p) => p.estado === 'ACTIVO');
  const x = await ask({ title: 'Perfil de IA predeterminado', help: 'Vale para todos los trabajos sin perfil propio ni de su proyecto. Sólo se pueden elegir cuentas autenticadas y activas.',
    fields: [{ name: 'perfil', label: 'Perfil', type: 'choice', value: r.predeterminado || '', options: [{ value: '', label: 'Ninguno: manda la estrategia de IA' }, ...activos.map((p) => ({ value: p.id, label: `${p.proveedor} · ${p.titular} (${p.equipo})` }))] }], ok: 'Guardar' });
  if (x) await run('perfil.elegir', { ambito: 'predeterminado', perfil: x.perfil || '' }, 'Guardado', b);
}
// Instrucción #6 · SELECTOR por trabajo: equipo y motor (perfil) con las órdenes de siempre (trabajo.equipo, perfil.elegir).
async function recTrabajo(t, r, b) {
  const eqs = r.equipos.map((e) => ({ value: e.local ? r.local : e.id, label: `${e.id}${e.local ? ' (este PC)' : ''}` }));
  const pfs = r.perfiles.filter((p) => p.estado === 'ACTIVO');
  const x = await ask({ title: `Equipo y motor · ${t.nombre}`, help: `Ahora: ${t.equipo} · ${t.motor || 'sin motor'}${t.titular ? ` · ${t.titular}` : ''}. ${t.motivo}. Se aplica desde la siguiente ronda.`,
    fields: [{ name: 'equipo', label: 'Equipo', type: 'choice', value: t.por === 'trabajo' ? t.asignado : '', options: [{ value: '', label: 'El de su proyecto' }, ...eqs] },
      { name: 'perfil', label: 'Motor', type: 'choice', value: t.perfil_trabajo || '', options: [{ value: '', label: 'Según el proyecto o el predeterminado' }, ...pfs.map((p) => ({ value: p.id, label: `${p.proveedor} · ${p.titular} (${p.equipo})` }))] }],
    ok: 'Guardar', ctx: { tipo: 'pantalla', id: 'recursos', titulo: 'Recursos de trabajo' } });
  if (!x) return;
  if ((x.equipo || '') !== (t.por === 'trabajo' ? t.asignado : '')) await run('trabajo.equipo', { trabajo: t.id, equipo: x.equipo || '' }, 'Equipo guardado', b);
  if ((x.perfil || '') !== (t.perfil_trabajo || '')) await run('perfil.elegir', { ambito: 'trabajo', trabajo: t.id, perfil: x.perfil || '' }, 'Motor guardado', b);
}
const recLinea = (t) => `${t.equipo}${t.equipo !== t.asignado ? ` (asignado: ${t.asignado})` : ''} · ${t.motor || 'esperando motor'}${t.titular ? ` · ${t.titular}` : ''}`;
function paintRecursos() {
  const r = data.recursos, box = $('#s-recursos');
  if (!box) return;
  const sig = JSON.stringify([r || null, data.pc.online]);
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  box.hidden = !r;
  if (!r) return;
  const det = () => box.querySelector('details[data-k="rec-det"]');
  const abierto = !!det()?.open; // repintar tras una orden no cierra el detalle que Antonio tenía abierto
  const sinPc = data.pc.online === false;
  fill(box, sideHead('h-recursos', 'Cuentas y motores', r.perfiles.length),
    h('div', { class: 'rec-list' }, r.equipos.map((e) => miniTarjeta({ id: `eq-${e.id}`, clase: 'rec-eq', titulo: `${e.id}${e.local ? ' · este PC' : ''}`,
      estado: REC_ESTADO[e.estado] || [e.estado, 'idle'], sub: [recPerfil(e.perfil), recCuota(e.perfil, e)].filter(Boolean).join(' · '),
      desc: e.local ? `${e.trabajos} en marcha de ${e.tope} posibles · ${e.ram_libre_gb} GB libres` : e.motivo || '',
      ctx: { tipo: 'pantalla', id: 'recursos', titulo: `Recursos · ${e.id}` },
      accion: { txt: 'Asignar proyecto', disabled: sinPc, on: (b) => recAsignar(e, b) },
      abrir: () => { const d = det(); d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } }))),
    (r.trabajos || []).length ? h('ul', { class: 'side-list rec-trabajos', 'aria-label': 'Trabajos: equipo y motor' }, r.trabajos.map((t) => h('li', { class: 'rec-perfil' },
      h('b', {}, t.nombre), ' ', h('span', {}, recLinea(t)),
      ' ', h('button', { class: 'btn ghost small', type: 'button', disabled: sinPc, 'aria-label': `Cambiar equipo y motor de ${t.nombre}: ${t.titulo}`, onclick: (ev) => recTrabajo(t, r, ev.currentTarget) }, 'Cambiar'),
      h('small', { class: 'muted' }, `${t.titulo} — ${t.motivo}`)))) : null,
    fold('rec-det', 'Detalle: cuentas, proyectos y envío',
      (r.reparto || []).length ? h('ul', { class: 'side-list rec-reparto', 'aria-label': 'Reparto propuesto' }, r.reparto.map((x) => h('li', { class: 'rec-perfil' },
        h('b', {}, x.nombre), ` → ${x.propuesto}${x.actual === x.propuesto ? ' (aplicado)' : ` (ahora: ${x.actual})`}${x.confirmar ? ' · por confirmar' : ''} `,
        x.actual === x.propuesto ? null : h('button', { class: 'btn ghost small', type: 'button', disabled: sinPc, onclick: (ev) => run('proyecto.equipo', { proyecto: x.proyecto, equipo: x.propuesto }, 'Asignado', ev.currentTarget) }, 'Aplicar'),
        h('small', { class: 'muted' }, x.motivo)))) : null,
      h('p', { class: 'muted small' }, r.envio ? `Envío de rondas a otros equipos: activado (${[...r.equipos.filter((e) => e.transporte === 'cable').map((e) => `${e.id} por el cable`), r.canal === 'NINGUNO' ? '' : `canal ${r.canal === 'SIMULADO' ? 'SIMULADO de pruebas' : 'conectado'}`].filter(Boolean).join(' · ') || 'canal no conectado'}).`
        : 'Envío de rondas a otros equipos: desactivado. Todo se ejecuta en este PC aunque un proyecto tenga otro equipo asignado.'),
      h('ul', { class: 'side-list rec-perfiles' }, r.perfiles.map((p) => h('li', { class: 'rec-perfil' },
        h('span', { class: `a-chip t-${p.estado === 'ACTIVO' ? 'ok' : p.estado === 'PENDIENTE' ? 'warn' : 'idle'}` }, p.estado === 'ACTIVO' ? 'Activo' : p.estado === 'PENDIENTE' ? 'Pendiente' : 'Desactivado'),
        ' ', h('b', {}, `${p.proveedor} · ${p.titular}`), h('small', { class: 'muted' }, ` ${p.equipo}${p.id === r.predeterminado ? ' · predeterminado' : ''}${p.estado !== 'ACTIVO' && p.motivo ? ` — ${p.motivo}` : ''}`),
        p.autenticable && p.estado !== 'ACTIVO' ? h('button', { class: 'btn ghost small', type: 'button', disabled: sinPc, 'aria-label': `Autenticar la cuenta de ${p.titular}`, onclick: (ev) => run('perfil.autenticar', { perfil: p.id }, 'Autenticación iniciada', ev.currentTarget) }, 'Autenticar') : null))),
      h('p', { class: 'muted small' }, r.equipos.map((e) => `${e.id}: ${e.proyectos.length ? e.proyectos.join(', ') : e.local ? 'los demás proyectos' : 'ningún proyecto'}`).join(' · ')),
      h('div', { class: 'row side-links' }, h('button', { class: 'btn ghost small', type: 'button', disabled: sinPc, onclick: (ev) => recPredeterminado(r, ev.currentTarget) }, 'Perfil predeterminado…'))));
  if (abierto) det().open = true;
}

// Proyectos en reposo: una fila compacta (logo + nombre), plegada. Un toque abre su ficha.
let idleOpen = false;
function paintIdle(list) {
  const box = $('#idle');
  const sig = JSON.stringify([idleOpen, list.map((c) => [c.id, c.nombre, c.estado, c.logo])]);
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  box.replaceChildren(...(list.length ? [h('details', { class: 'fold idle-fold', open: idleOpen ? true : null, ontoggle: (e) => { idleOpen = e.currentTarget.open; box.dataset.sig = ''; } },
    h('summary', {}, `En reposo · ${list.length}`, h('small', { class: 'muted' }, ' sin objetivo activo ni actividad reciente')),
    h('div', { class: 'chips' }, list.map((c) => h('button', { class: 'pchip', type: 'button', 'data-id': c.id, title: `${c.nombre} · ${MOOD_LABEL[c.estado] || c.estado}`, onclick: () => actions.details(c) },
      logo(c), h('span', {}, c.nombre), h('small', { class: 'muted' }, (MOOD_LABEL[c.estado] || c.estado).toLowerCase())))))] : []));
}

// Pestañas: la de arriba (PC) y la barra inferior (móvil) dicen dónde estás y cuántas cosas te esperan.
function paintTabs(inboxN, negNeed) {
  const bar = $('#tabbar');
  const badge = (go, n) => { const b = bar.querySelector(`[data-go="${go}"] .badge`); if (!b) return; b.hidden = !n; b.textContent = String(n); };
  badge('inbox', inboxN);
  badge('negocio', negNeed);
}

// CONDICIONES EN ESPERA (vista global, plegada por defecto): cada condición completa con su COPIAR, y COPIAR TODAS.
// Sale de las mismas tarjetas que se acaban de pintar; sólo se repinta si cambia algo (no rompe una selección ni el foco).
let condOpen = false, condSig = null;
async function copyCond(text, b) {
  b.disabled = true;
  try {
    const ok = await copyText(text);
    toast(ok ? 'Copiado' : 'CEOPadre no pudo copiar.', ok ? 'ok' : 'bad');
  } finally { b.disabled = false; }
}
function paintConditions() {
  const list = waitingConditions(data.proyectos);
  const sig = JSON.stringify(list);
  if (sig === condSig) return;
  condSig = sig;
  fill($('#conds'), list.length ? h('button', { class: 'link', type: 'button', title: 'Copiar todas las esperas, completas, para pegarlas donde quieras',
    onclick: (e) => copyCond(conditionsText(list), e.currentTarget) }, 'Copiar todas') : null);
}

// DECISIONES PENDIENTES (vista global): las preguntas que sólo contesta Antonio, agrupadas por proyecto. Sin IA: salen
// tal cual del canon de cada tarjeta. RESPONDER guarda la respuesta como decisión del canon; POSPONER la aparca 7 días.
/** ✓ ✕ ↺ de un cambio protegido del mapa: con la versión vista (si cambió, el PC no ejecuta nada). */
const decideCanon = (pid) => (id, que, b, x = null) => (que === 'alternativa' ? run('decision.alternativa', { proyecto: pid, ref: `propuesta:${id}`, version: x?.version }, 'Alternativa en marcha', b)
  : x?.version ? run('decision.resolver', { proyecto: pid, ref: `propuesta:${id}`, version: x.version, accion: que === 'aprobar' ? 'APROBAR' : 'RECHAZAR' }, que === 'aprobar' ? 'Aprobado' : 'Rechazado', b)
    : run(`canon.${que}`, { proyecto: pid, id }, que === 'aprobar' ? 'Aprobado' : 'Rechazado', b));
function decisionHandlers(p) {
  return {
    alternativa: (d, b) => run('decision.alternativa', { proyecto: p.id, ref: d.ref, version: d.version }, 'Respondida', b),
    copy: (ref, b) => copiarConsulta(`decision:${p.id}:${ref}`, b),
    async answer(d, b) {
      const r = await ask({ title: `Decidir · ${p.nombre}`, help: d.pregunta, ok: 'Guardar decisión',
        // 13-11: se precarga la RESPUESTA OPERATIVA que el CEO preparó para quien espera, nunca su análisis para ti.
        fields: [{ name: 'respuesta', label: 'Tu decisión', type: 'textarea', value: d.consejo?.responder?.texto || '', placeholder: 'Escribe la respuesta tal como quieres que la sigan Codex y Claude' }] });
      if (r?.respuesta) await run('decision.responder', { proyecto: p.id, id: d.id, respuesta: r.respuesta }, 'Respuesta enviada', b);
    },
    postpone: (d, b) => run('decision.posponer', { proyecto: p.id, id: d.id, dias: 7 }, 'Pospuesta 7 días', b),
    consult: (ref, b) => actions.consult(p, ref, b),
  };
}
// ⧉ Todas las decisiones que de verdad esperan a Antonio, en texto compacto para pegarlas en ChatGPT.
async function copyDecisions(b) {
  const { n, texto } = decisionsText(data.proyectos.filter(needsDecision));
  b.disabled = true;
  try {
    const ok = n && await copyText(texto);
    toast(ok ? `✓ Copiadas ${n} ${n === 1 ? 'decisión' : 'decisiones'}` : 'CEOPadre no pudo copiar las decisiones.', ok ? 'ok' : 'bad');
  } finally { b.disabled = false; }
}
// Sólo se repinta si cambia algo de lo que enseña (un repintado cada 2,5 s cerraba los «Detalles» abiertos y movía el foco).
let decSig = null;
function paintDecisions() {
  const box = $('#decisions');
  const withDec = data.proyectos.filter(needsDecision);
  const n = withDec.reduce((a, p) => a + decisionCount(p), 0);
  box.hidden = !n;
  // El número también en la pestaña/app: se ve sin abrir CEOPadre.
  document.title = n ? `(${n}) CEOPadre` : 'CEOPadre';
  const sig = JSON.stringify(withDec.map((p) => [p.id, p.nombre, p.estado, p.trabajo, p.propuesta, p.recomendacion, p.consejo, p.propuestas, p.decisiones, p.superada, p.objetivo, p._logo]));
  if (sig === decSig) return;
  decSig = sig;
  if (!n) { box.replaceChildren(); return; }
  const wasOpen = new Set([...box.querySelectorAll('details[open]')].map((x) => x.dataset.k));
  box.replaceChildren(
    h('button', { class: 'icon-btn dec-copy', type: 'button', 'aria-label': `Copiar las ${n} decisiones pendientes`, title: 'Copiar todas las decisiones (para pegarlas en ChatGPT)',
      onclick: (e) => copyDecisions(e.currentTarget) }, h('span', { 'aria-hidden': 'true' }, '⧉')),
    // Siempre a la vista (antes iba plegado y se perdía entre lo demás): cada proyecto con su objetivo y qué se decide.
    h('div', { class: 'dec-global', 'data-k': 'decisiones' },
      h('p', { class: 'dec-title' }, `${n} ${n === 1 ? 'decisión pendiente' : 'decisiones pendientes'} · sólo tú puedes decidir`),
      withDec.map((p) => h('section', { class: `dec-proj m-${mood(p)}`, 'data-dec': p.id },
        h('header', { class: 'unit-head' }, logo(p), h('div', { class: 'title' }, h('h3', {}, p.nombre),
          p.objetivo ? h('small', { class: 'muted goal1', title: p.objetivo }, cleanGoal(p.objetivo)) : null),
          iconBtn('info', `Detalles de ${p.nombre}`, () => actions.details(p))),
        jobDecision(p),
        proposals(p, decideCanon(p.id), (ref, b) => actions.consult(p, ref, b), (ref, b) => copiarConsulta(`decision:${p.id}:${ref}`, b)),
        pendingDecisions(p.decisiones, decisionHandlers(p), false)))));
  for (const x of box.querySelectorAll('details')) if (wasOpen.has(x.dataset.k)) x.open = true;
}

/** DECIDIR en un puesto: lleva a su decisión en «Necesita tu intervención». */
function openDecisions(id) {
  ($(`#decisions [data-dec="${CSS.escape(id)}"]`) || $('#decisions'))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Indicador de conexión: Operativo · PC desconectado · Sin internet. Con lo que ya hay (latido del PC y el navegador).
let net = 'ok';
function paintNet() {
  const s = netStatus({ local: LOCAL, browserOnline: navigator.onLine, reachable: net !== 'offline', pcOnline: data.pc.online, motor: data.motor });
  const el = $('#net');
  el.className = `net m-${s[0]}`;
  el.lastChild.textContent = s[1];
  el.title = `${s[1]}${s[2] ? ` · ${s[2]}` : ''} · pulsa para ver la estrategia de IA`;
}
// Cuota: sólo un icono con el % que QUEDA de CLAUDE 7D, en rojo si lo que queda por día hasta su reinicio baja de
// RITMO_MIN; al pulsarlo, la tabla por proveedor y la hora de la última lectura correcta (datos ya leídos, ninguna llamada).
function paintQuota() {
  const q = quotaView(data.cuotas), c = claude7d(data.cuotas);
  for (const box of document.querySelectorAll('.quota')) {
    box.hidden = false;   // sin ninguna lectura se ve «—» y «Actualizado: no disponible»
    const n = box.querySelector('.q-max');
    n.textContent = c ? `${Math.round(c.disponible)} %` : '—';
    n.classList.toggle('q-low', !!c?.rojo);
    box.querySelector('.quota-pop').replaceChildren(
      ...(q ? [h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Usado'), h('th', {}, 'Disponible'), h('th', {}, 'Reinicio'))),
        h('tbody', {}, q.filas.map((f) => h('tr', {}, h('th', {}, f.nombre), h('td', {}, f.usado), h('td', {}, f.disponible), h('td', {}, f.reinicio)))))] : []),
      h('small', { class: 'muted' }, `Actualizado: ${actualizado(data.cuotas)}`));
  }
}
// Un clic fuera cierra el desplegable de cuota.
document.addEventListener('click', (e) => { for (const d of document.querySelectorAll('.quota[open]')) if (!d.contains(e.target)) d.open = false; });
window.addEventListener('online', () => { net = 'ok'; void refresh(); });
window.addEventListener('offline', () => { net = 'offline'; paintNet(); paintList(); });

// NUEVO PROYECTO (E:\ECOAPP\<nombre>) y NUEVA GESTIÓN (E:\ECOAPP\Gestiones\<nombre>): sólo crean la carpeta y la vinculan.
async function createFolder(op, what, where, b) {
  const r = await ask({ title: `Nueva ${what === 'proyecto' ? 'carpeta de proyecto' : 'gestión'}`,
    help: `Se crea la carpeta ${where}\\<nombre> y se añade a CEOPadre. No se genera código ni se ejecuta ninguna IA.`,
    fields: [{ name: 'nombre', label: 'Nombre', placeholder: what === 'proyecto' ? 'Ej.: MiProyecto' : 'Ej.: Facturas' }], ok: 'Crear' });
  if (!r?.nombre) return;
  b.disabled = true;
  let res;
  try { res = await api.cmd(op, { nombre: r.nombre }); } finally { b.disabled = false; }
  if (res?.ok && res.data?.existe) {
    const ok = await ask({ title: 'Esa carpeta ya existe', help: `${res.data.mensaje}`, ok: 'Vincular la existente' });
    if (ok) await run(op, { nombre: r.nombre, vincular_existente: true }, 'Vinculada', b);
    return;
  }
  if (res?.ok) toast(res.data?.mensaje || 'Creado', 'ok'); else toast(res?.error || 'No se pudo', 'bad');
  await refresh();
}

// ------------------------------------------------------------------ detalles
// Visible: estado, CEO AUTO/MANUAL, objetivo breve, AHORA, SIGUIENTE, último resultado, escribir, pendientes y rondas.
// Plegado: proveedores, consumo, informe y objetivo completos, lecciones y acciones técnicas. Sin IA: sólo datos que ya hay.

const fmt = (n) => (n == null ? '—' : Number(n).toLocaleString('es-ES'));
const when = (iso) => new Date(iso).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const TIPO = { INSTRUCCION: 'INSTRUCCIÓN', DIRECTO: 'DIRECTO' };
const MODO_HELP = { AUTO: 'Codex decide y continúa', MANUAL: 'Tú decides; Claude espera' };
const MARK = { hecho: '✓', comprobado: '✓', pendiente: '…', problema: '⚠' };

/** Bloque plegable que recuerda si estaba abierto entre repintados (data-k). */
const fold = (k, summary, ...kids) => h('details', { class: 'fold', 'data-k': k }, h('summary', {}, summary), ...kids);

/** Grupo de opciones (radio nativo: teclado y lector de pantalla gratis). */
function seg(name, legend, options, value, onchange) {
  return h('fieldset', { class: 'seg' }, h('legend', {}, legend),
    options.map(([v, label, help]) => {
      const input = h('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => onchange(v) });
      return h('label', { title: help || '' }, input, h('span', {}, label));
    }));
}

// Visor de texto largo (objetivo o informe completo): texto plano, nunca HTML.
// Mapa completo: mismo diálogo grande que el editor; conserva el scroll al repintarse.
function paintMap(m, decide, consult) {
  const box = $('#map-body'), y = box.scrollTop;
  box.replaceChildren(...mapBody(m, decide, consult).filter(Boolean));
  box.scrollTop = y;
}

// INFORME DEL DÍA: secciones con datos reales (informe.ejecutivo). Lo vacío no ocupa sitio.
async function openInforme(horas = 24) {
  const box = $('#informe-body');
  $('#informe-title').textContent = horas > 24 ? 'Informe de los últimos 7 días' : 'Informe del día';
  $('#informe-semana').textContent = horas > 24 ? 'Últimas 24 horas' : 'Últimos 7 días';
  $('#informe-semana').onclick = () => openInforme(horas > 24 ? 24 : 168);
  $('#informe-ceo').onclick = () => { $('#informe').close(); void openCeo('general', { pregunta: horas > 24 ? '¿Qué es lo más importante de esta semana y qué recomiendas?' : '¿Qué es lo más importante del día y qué recomiendas?' }); };
  if (!$('#informe').open) $('#informe').showModal();
  fill(box, h('p', { class: 'muted' }, 'Cargando…'));
  const r = await api.cmd('informe.ejecutivo', { horas });
  if (!r?.ok) { fill(box, h('p', { class: 'bad' }, r?.error || 'El PC no responde')); return; }
  const x = r.data;
  const sec = (cls, title, items, row) => items.length ? h('section', { class: `inf-sec ${cls}` }, h('h3', {}, `${title} (${items.length})`), h('ul', {}, items.map((i) => h('li', {}, row(i))))) : null;
  const kpi = (k) => kpiIntermedio(k) || `${k.nombre}: ${k.error ? 'sin medir' : k.valor ?? '—'}${k.unidad ? ` ${k.unidad}` : ''}${k.anterior != null && k.valor != null && k.anterior !== k.valor ? ` (antes ${k.anterior})` : ''} · objetivo ${k.sentido} ${k.objetivo}`;
  const hechos = [x.necesita.length, x.problemas.length, x.trabajando.length, x.terminados.length];
  fill(box,
    h('p', { class: 'inf-lead' }, `${x.terminados.length} terminado${x.terminados.length === 1 ? '' : 's'} · ${x.trabajando.length} en marcha · ${x.necesita.length ? `${x.necesita.length} te necesita${x.necesita.length === 1 ? '' : 'n'}` : 'nada te necesita'} · ${x.problemas.length ? `${x.problemas.length} con problemas` : 'sin problemas'}`),
    sec('need', 'Necesita tu intervención', x.necesita, (i) => [h('b', {}, i.proyecto), ` — ${i.que}`, i.detalle ? h('small', {}, i.detalle) : null]),
    sec('bad', 'Problemas', x.problemas, (i) => [h('b', {}, i.proyecto), ` — ${i.que}`, i.detalle ? h('small', {}, i.detalle) : null]),
    sec('done', 'Terminado y comprobado', x.terminados, (i) => [h('b', {}, i.proyecto), ` — ${i.objetivo}`, ...i.comprobado.map((c) => h('small', { class: 'ok' }, `✓ ${c}`)), ...i.sin_comprobar.map((c) => h('small', { class: 'warn' }, `Sin comprobar: ${c}`))]),
    sec('goal', 'Objetivos de negocio', x.negocio, (m) => [h('b', {}, cleanGoal(m.titulo)), ` — ${(MOOD_NEGOCIO[m.estado] || m.estado).toLowerCase()}`, ...m.kpis.map((k) => h('small', {}, kpi(k))), ...m.avances.slice(0, 2).map((e) => h('small', { class: 'muted' }, e.texto))]),
    sec('work', 'Trabajando ahora', x.trabajando, (i) => [h('b', {}, i.proyecto), ` — ${i.ahora || i.objetivo}`]),
    sec('wait', 'En espera', x.esperando, (i) => [h('b', {}, i.proyecto), ` — ${esperaHumana(i.que).titulo || i.que}`, i.comprobada_at ? h('small', { class: 'muted' }, `Última comprobación ${hhmm(i.comprobada_at)}`) : null]),
    sec('bad', 'Dependencias internas paradas más de 6 h', x.rendimiento?.dependencias_paradas || [], (i) => [h('b', {}, i.proyecto), ` — ${i.que}`, h('small', { class: 'muted' }, `Espera #${i.espera} · ${i.horas} h`)]),
    sec('next', 'Después', x.despues, (i) => [h('b', {}, i.cuando ? hhmm(i.cuando) : 'En cola'), ` — ${i.que} · ${i.proyecto}`]),
    x.rendimiento ? h('p', { class: 'muted' }, `Rendimiento: ${x.rendimiento.iniciados} iniciados · ${x.rendimiento.terminados} terminados · ${x.rendimiento.cancelados} cancelados${x.rendimiento.horas_hasta_terminar != null ? ` · ${x.rendimiento.horas_hasta_terminar} h de media hasta terminar` : ''} · ${x.rendimiento.abiertos} abiertos ahora`) : null,
    consumoInforme(x.consumo, x.horas),
    x.automatizaciones.length ? h('p', { class: 'muted' }, `Agentes ejecutados: ${x.automatizaciones.map((a) => `${a.n} ${a.estado.toLowerCase()}`).join(' · ')}`) : null,
    hechos.every((n) => !n) && !x.negocio.length && !x.esperando.length ? h('p', { class: 'muted' }, 'Sin actividad en este periodo.') : null,
    h('p', { class: 'muted small' }, `Del ${new Date(x.desde).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} a ahora · datos de CEOPadre, sin estimaciones.`));
}
// CONSUMO DE IA del informe (src/consumo.js, T26): lo que el PC ya calculó, con su unidad, igual en PC y móvil; aquí no se
// recalcula nada. «M» = millones de tokens. Plegado: lo importante (por trabajo terminado) en el resumen.
function consumoInforme(c, horas) {
  if (!c) return null;
  const M = (n) => `${fmt(n)} M`;
  const li = (txt) => h('li', {}, txt);
  const n = (k, palabra) => `${k} ${palabra}${k === 1 ? '' : 's'}`;
  return h('details', { class: 'fold inf-consumo', 'data-k': 'inf-consumo' },
    h('summary', {}, `📊 Consumo de IA (${horas} h): ${c.millones_por_terminado != null ? `${M(c.millones_por_terminado)} tokens por trabajo terminado (${c.terminados})` : 'ningún trabajo terminado'}`),
    h('ul', { class: 'kv' },
      ...c.por_quien.map((f) => li(`${f.quien}: ${M(f.millones_entrada)} tokens de entrada (${f.pct} %) · ${fmt(f.miles_salida)} mil de salida · ${n(f.rondas, 'ronda')}${f.fallidas ? ` · ${n(f.fallidas, 'fallida')} (${M(f.millones_en_fallidas)})` : ''}${f.sin_dato ? ` · ${f.sin_dato} sin dato` : ''}`)),
      li(`Mediana por ronda de trabajador: ${M(c.mediana_ronda_millones)} tokens`),
      c.proyectos.length ? li(`Más consumo: ${c.proyectos.map((p) => `${p.proyecto} ${M(p.millones)} (${n(p.rondas, 'ronda')})`).join(' · ')}`) : null,
      c.desviaciones.length ? li(`Rondas >3× la mediana: ${c.desviaciones.map((d) => `${d.proyecto} ronda ${d.ronda} ${M(d.millones)} (${d.veces_mediana}×)`).join(' · ')}`) : null,
      ...Object.entries(c.por_perfil).map(([k, v]) => li(`Perfil ${k}: ${M(v.millones_por_ronda)} tokens por ronda (${n(v.rondas, 'ronda')}; ${v.corregir} CORREGIR, ${v.ampliar} ampliar)`))),
    h('small', { class: 'muted' }, `Medido: ${c.medido}.`));
}
// CONSULTAR AL CEO: una conversación persistente por elemento (decisión, proyecto, objetivo, trabajo, espera, agente o
// general). El CEO responde con el contexto ACTUAL; preguntar no aprueba nada; un cambio pedido se aplica con «Aplicar».
const ceo = { conv: null, ref: null, timer: null, t0: 0, destino: 'AUTO', elemento: null };
// CONSULTA CONTEXTUAL (ampliación 18-11): el panel sabe desde qué tarjeta se abrió (contrato data-mama-*: borrador, decisión,
// tarea… con id y versión). Se lee al abrir y se guarda como dato: un repintado de la tarjeta no lo pierde.
let ultimoClic = null;
document.addEventListener('click', (e) => { if (!e.target.closest?.('#ceo')) ultimoClic = e.target; }, true);
const DESTINO_TXT = { AUTO: 'Automático', MAMA: 'MAMA', CEO: 'CEO', HUB: 'HUB' };
const DESTINO_PH = { AUTO: 'Escribe lo que necesitas: CEOPadre decide quién lo resuelve…', MAMA: 'Pide a MAMA lo que necesites…', CEO: 'Pregunta o da una orden al CEO…',
  HUB: 'Qué vas a construir, o pega un enlace: el HUB te dice qué reutilizar, sin IA…' };
function pintarDestino() {
  for (const b of document.querySelectorAll('#ceo-destino button')) b.setAttribute('aria-pressed', String(b.dataset.destino === ceo.destino));
  $('#ceo-input').placeholder = DESTINO_PH[ceo.destino];
}
const VUELTA = { proyecto: 'Ir al proyecto', objetivo: 'Ir al objetivo', agentes: 'Ir a Agentes', inicio: 'Ir a Dirección' };
const draftKey = (ref) => `ceo-borrador:${ref}`;
const borradorCEO = { get: (ref) => { try { return localStorage.getItem(draftKey(ref)) || ''; } catch { return ''; } }, set: (ref, v) => { try { if (v) localStorage.setItem(draftKey(ref), v); else localStorage.removeItem(draftKey(ref)); } catch { /* sin almacenamiento */ } } };
async function openCeo(ref, { pregunta = null, push = true, id = null, destino = null } = {}) {
  if (!api) return;
  const dlg = $('#ceo');
  if (ceo.ref !== ref) { ceo.elemento = leer(ultimoClic); ceo.destino = 'AUTO'; }
  if (DESTINO_TXT[destino]) ceo.destino = destino; // Agentes: «Consultar» de la tarjeta del CEO o de MAMA llega ya elegido
  ceo.ref = ref;
  if (!dlg.open) dlg.showModal();
  if (push) navPush({ ceo: ref });
  $('#ceo-title').textContent = 'Consultar';
  pintarDestino();
  $('#ceo-ctx').textContent = '';
  fill($('#ceo-msgs'), h('p', { class: 'muted' }, 'Cargando la conversación…'));
  delete $('#ceo-msgs').dataset.firma; // vaciado: al reabrir la MISMA conversación hay que repintarla (antes quedaba «Cargando…»)
  fill($('#ceo-res'), null); fill($('#ceo-dec'), null);
  const r = await api.cmd('ceo.conversacion', { ref, ...(id ? { id } : {}) });
  if (ceo.ref !== ref) return;
  if (!r?.ok) { fill($('#ceo-msgs'), h('p', { class: 'bad' }, r?.error || 'El PC no responde')); return; }
  const conv = await conMamaPanel(r.data);
  if (ceo.ref !== ref) return;
  ceo.conv = conv;
  $('#ceo-input').value = borradorCEO.get(ref);
  paintCeo();
  if (pregunta && !r.data.mensajes.length && !r.data.pensando) await enviarCeo(pregunta);
  else if (r.data.pensando) pollCeo();
  // Con historial no se pregunta solo: la pregunta sugerida queda escrita, lista para enviar o cambiar.
  else if (pregunta && !$('#ceo-input').value) $('#ceo-input').value = pregunta;
}
function cerrarCeo(volverAtras = true) {
  clearTimeout(ceo.timer);
  if ($('#ceo').open) $('#ceo').close();
  if (volverAtras && new URLSearchParams(location.search).has('ceo')) navPush({ ceo: null });
}
const ACC = { APROBAR: 'Aprobar la propuesta', RECHAZAR: 'Rechazar la propuesta' };
// La decisión del panel «Consultar» sale ya de las listas: la tarjeta de la necesidad usa la referencia completa (ceo.ref) y la
// de la propuesta, la corta (d.ref), con la versión que se veía (el mismo hash que la tarjeta): una petición NUEVA del mismo
// trabajo no queda oculta tras la marca.
const retirarCeo = (d) => [...new Set([ceo.ref, d?.ref].filter((x) => x && x !== 'general'))]
  .map((id) => retirada.retirar({ tipo: 'decision', id, version: id === d?.ref ? d?.version : null }));
/** Decidir desde la conversación (barra de la decisión o un mensaje del CEO): con la versión que se ve. */
async function decidirCeo(accion, b, mensaje = null, version = null) {
  const d = ceo.conv?.decision;
  if (!d) return;
  if (accion === 'APROBAR' && d.gasto && !(await ask({ title: '¿Autorizas este gasto?', help: d.recomendacion || d.propuesta, ok: 'SÍ, AUTORIZO ESTE GASTO', danger: true }))) return;
  const op = accion === 'ALTERNATIVA' ? 'decision.alternativa' : 'decision.resolver';
  const etiqueta = accion === 'APROBAR' ? d.aprobar : accion === 'RECHAZAR' ? d.rechazar : d.alternativa?.etiqueta;
  if (b) b.disabled = true;
  const rets = retirarCeo(d);
  const r = await api.cmd(op, { proyecto: d.proyecto, ref: d.ref, version: version || d.version, accion, etiqueta, ...(mensaje ? { mensaje } : {}) },
    { alGuardar: () => rets.forEach((x) => retirada.resolver(x, 'ENVIADA')) }).catch((e) => ({ ok: false, error: e.message }));
  for (const x of rets) retirada.resolver(x, r?.ok ? 'CONFIRMADA' : r?.pendiente ? 'ENVIADA' : 'FALLIDA');
  if (b) b.disabled = false;
  if (!r?.ok && r?.pendiente) { toast('Enviada: tu decisión está guardada y el PC la aplicará en cuanto pueda (no hace falta repetirla).', 'ok'); return; }
  if (!r?.ok) {
    // Sin cerrar: se ve el problema y se puede reintentar o preguntar.
    fill($('#ceo-res'), h('p', { class: 'ceo-res bad', role: 'alert' }, `No se pudo: ${r?.error || 'el PC no responde'}`));
    toast(r?.error || 'No se pudo', 'bad');
    void refreshCeo();
    return;
  }
  await resueltoCeo(r.data);
}
/** Decisión resuelta: el resultado REAL un momento, la pantalla al día y el panel se cierra (el historial queda). */
async function resueltoCeo(x) {
  const FASE = { REGISTRADA: 'Registrada', EJECUTADA: 'Hecho', VERIFICADA: 'Hecho y comprobado' };
  fill($('#ceo-res'), h('p', { class: 'ceo-res ok', role: 'status' }, h('b', {}, `${FASE[x?.fase] || 'Registrada'}. `), x?.mensaje || ''));
  toast(x?.mensaje || 'Decisión registrada');
  await refreshCeo();
  await refresh?.();
  const ref = ceo.ref;
  setTimeout(() => { if (ceo.ref === ref && $('#ceo').open) cerrarCeo(); }, 2600);
}
/** «Copiar consulta»: el asunto entero en texto llano para preguntarlo fuera (ChatGPT, otra persona). */
async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); return true; } catch { /* sin permiso: método clásico */ }
  const t = h('textarea', { style: 'position:fixed;left:-9999px;top:0', readonly: '' }, texto);
  document.body.append(t); t.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; }
  t.remove();
  return ok;
}
async function copiarConsulta(ref, b, { id = null, conversacion = false } = {}) {
  const r = await api.cmd('ceo.copiar', { ref, id, conversacion });
  if (!r?.ok) { toast(r?.error || 'No se pudo preparar el texto', 'bad'); return; }
  if (await copiar(r.data.texto)) { toast('Copiado: pégalo en ChatGPT o donde quieras'); if (b) { const t = b.textContent; b.textContent = '✓ Copiado'; setTimeout(() => { b.textContent = t; }, 1800); } }
  else { await ask({ title: 'Copia este texto', help: 'Tu navegador no deja copiar solo: selecciónalo y cópialo.', fields: [{ name: 't', label: 'Consulta', type: 'textarea', value: r.data.texto }], ok: 'Cerrar' }); }
}
const copiarBtn = (ref) => h('button', { class: 'link copiar', type: 'button', title: 'Copia el asunto entero (sin datos sensibles) para consultarlo fuera', onclick: (e) => copiarConsulta(ref, e.currentTarget) }, '📋 Copiar consulta');
/** QUÉ SE DECIDE, qué hace cada botón y qué recomienda el CEO, sin salir de la conversación. */
function ceoDecision(c) {
  const d = c.decision;
  if (!d) return null; // resuelta o cambiada: lo dice ya la cabecera de la conversación
  const altB = d.alternativa ? { alt: (e) => decidirCeo('ALTERNATIVA', e.currentTarget), altLabel: d.tipo === 'pregunta' ? `Responder: ${d.alternativa.etiqueta}` : d.alternativa.etiqueta } : {};
  const recTxt = d.recomienda === 'APROBAR' ? d.aprobar || ACC.APROBAR : d.recomienda === 'RECHAZAR' ? d.rechazar || ACC.RECHAZAR : d.recomienda === 'ALTERNATIVA' ? d.alternativa?.etiqueta : null;
  const k = { estado: d.preparando ? 'PENDIENTE' : d.explicacion ? 'OK' : null, explicacion: d.explicacion, veredicto: d.recomienda, motivo: d.motivo, riesgo: d.riesgo,
    aprobar: d.aprobar, rechazar: d.rechazar, alternativa: d.alternativa, respuesta: null };
  const ex = explica(k, d.tipo);
  return h('section', { class: 'ceo-dec', 'aria-label': 'La decisión' },
    ex && d.explicacion ? ex : [
      h('p', { class: 'ln' }, h('b', {}, d.tipo === 'pregunta' ? 'PREGUNTA ' : 'PROPUESTA ORIGINAL '), d.propuesta),
      d.si_apruebo ? h('p', { class: 'ln small' }, h('b', {}, 'SI APRUEBAS '), d.si_apruebo, ' ', h('b', {}, 'SI RECHAZAS '), d.si_rechazo) : null,
      recTxt ? h('p', { class: 'ln reco' }, h('b', {}, 'EL CEO RECOMIENDA '), recTxt, d.motivo ? ` — ${d.motivo}` : '') : null,
      d.riesgo ? h('p', { class: 'ln bad small' }, h('b', {}, 'RIESGO '), d.riesgo) : null,
      ex, h('p', { class: 'ln small efecto' }, h('b', {}, 'QUÉ HACE CEOPADRE '), EFECTO[d.tipo] || '')],
    d.explicacion ? h('details', { class: 'prop-more tecnico' }, h('summary', {}, 'Detalle técnico'), h('p', { class: 'small' }, d.propuesta)) : null,
    decideRow({ yes: d.tipo === 'pregunta' ? null : d.abierta ? (e) => otraCeo(d, e.currentTarget, true) : (e) => decidirCeo('APROBAR', e.currentTarget),
      no: d.tipo === 'pregunta' ? null : (e) => decidirCeo('RECHAZAR', e.currentTarget),
      yesLabel: d.gasto ? 'Sí, autorizo este gasto' : d.abierta ? (String(d.responder?.texto || d.recomendacion || '').trim() ? 'Aceptar' : d.boton) : d.aprobar || d.boton || ACC.APROBAR, noLabel: d.gasto ? 'No autorizo este gasto' : d.rechazar || (d.tipo === 'necesidad' ? 'No lo voy a hacer' : ACC.RECHAZAR), rec: d.recomienda, ...altB }),
    // V3.11: también desde aquí, sin salir de la conversación: otra instrucción y posponer (sólo donde tienen sentido).
    comunes({ instruir: d.tipo === 'propuesta' ? null : (b) => otraCeo(d, b), posponer: d.tipo === 'necesidad' || d.tipo === 'pregunta' ? (b) => posponerCeo(d, b) : null }));
}
/** «Dar otra instrucción» (o responder una pregunta abierta) desde la conversación: la orden de siempre de cada clase. */
async function otraCeo(d, b, responder = false) {
  const r = await ask({ title: responder || d.tipo === 'pregunta' ? 'Tu respuesta' : 'Otra instrucción en lugar de la propuesta', help: d.propuesta, ok: 'Enviar',
    // 20-11: al RESPONDER, la recomendación del CEO viene escrita (se envía tal cual o se cambia); otra instrucción empieza vacía.
    fields: [{ name: 't', label: responder || d.tipo === 'pregunta' ? 'Respuesta' : 'Qué quieres que se haga', type: 'textarea', value: responder || d.tipo === 'pregunta' ? String(d.responder?.texto || d.recomendacion || '').trim() : '' }] });
  if (!r?.t) return;
  const id = d.ref.slice(d.ref.indexOf(':') + 1);
  const [op, params] = d.tipo === 'necesidad' ? ['negocio.necesidad', responder ? { id: d.necesidad, respuesta: r.t } : { id: d.necesidad, instruccion: r.t }]
    : d.tipo === 'pregunta' ? ['decision.responder', { proyecto: d.proyecto, id, respuesta: r.t }]
      : ['trabajo.instruccion', { trabajo: id, texto: r.t, tipo: 'INSTRUCCION' }];
  if (await run(op, params, 'Enviado', b, op === 'trabajo.instruccion' ? [] : retirarCeo(d))) await resueltoCeo({ fase: 'REGISTRADA', mensaje: responder ? 'Respuesta registrada: el director sigue con ella.' : 'Instrucción registrada en lugar de la propuesta.' });
}
async function posponerCeo(d, b) {
  const ok = d.tipo === 'necesidad' ? await run('negocio.posponer', { id: d.necesidad, dias: 7 }, 'Pospuesta 7 días', b, retirarCeo(d))
    : await run('decision.posponer', { proyecto: d.proyecto, id: d.ref.slice(d.ref.indexOf(':') + 1), dias: 7 }, 'Pospuesta 7 días', b, retirarCeo(d));
  if (ok) await resueltoCeo({ fase: 'REGISTRADA', mensaje: 'Pospuesta 7 días: sigue pendiente, sin avisos; lo demás continúa.' });
}
function ceoMsg(m, aplicados) {
  if (m.rol === 'antonio') return h('div', { class: 'msg yo' }, m.datos?.destino && m.datos.destino !== 'AUTO' ? h('p', { class: 'msg-who' }, `A ${DESTINO_TXT[m.datos.destino]}`) : null, h('p', {}, m.texto));
  if (m.rol === 'sistema') return h('div', { class: 'msg sis' }, h('p', {}, m.texto), seguimientoUi(m.seguimiento));
  const d = m.datos || {};
  const fila = (t, v, cls = '') => (v ? [h('dt', { class: cls }, t), h('dd', { class: cls }, v)] : null);
  return h('div', { class: `msg ceo${d.via === 'HUB' ? ' hub' : ''}` },
    h('p', { class: 'msg-who' }, d.via === 'HUB' ? `HUB Intelligence · sin IA${d.ms != null ? ` · ${d.ms} ms` : ''}` : d.via === 'MAMA' ? 'MAMA' : d.auto ? 'CEO · explicación inicial' : d.proveedor === 'CLAUDE' ? 'CEO · Claude (sustituto)' : 'CEO',
      h('button', { class: 'link msg-copy', type: 'button', title: 'Copiar esta respuesta', onclick: async (e) => { if (await copiar(m.texto)) { e.currentTarget.textContent = '✓'; toast('Respuesta copiada'); } } }, '📋')),
    h('p', { class: 'msg-r' }, m.texto),
    d.quiere_hacer || d.recomienda || d.por_que || d.riesgo || d.si_no ? h('dl', { class: 'msg-dl' },
      fila('RECOMIENDO', d.recomienda, 'reco'), fila('POR QUÉ', d.por_que), fila('RIESGO', d.riesgo, 'bad'),
      fila('PROPUESTA ORIGINAL', d.quiere_hacer), fila('SI NO LO HACEMOS', d.si_no)) : null,
    d.hechos?.length ? h('details', { class: 'msg-more' }, h('summary', {}, `Comprobado (${d.hechos.length})${d.inciertos?.length ? ` · sin confirmar (${d.inciertos.length})` : ''}`),
      h('ul', {}, d.hechos.map((x) => h('li', {}, x)), (d.inciertos || []).map((x) => h('li', { class: 'warn' }, `Sin confirmar: ${x}`)))) : d.inciertos?.length ? h('p', { class: 'small warn' }, `Sin confirmar: ${d.inciertos.join(' · ')}`) : null,
    d.cambio ? cambioBox(m, d, aplicados) : null,
    seguimientoUi(m.seguimiento)); // 20-11: el encargo que MAMA hizo desde este panel (recibido · en marcha · te necesita · terminado)
}
const CAMBIO_T = { ALTERNATIVA: 'ALTERNATIVA DEL CEO', APROBAR: 'APROBAR LA PROPUESTA (lo pediste)', RECHAZAR: 'RECHAZAR LA PROPUESTA (lo pediste)', PAUSAR: 'PAUSAR', REANUDAR: 'REANUDAR', INSTRUCCION: 'INSTRUCCIÓN', OBJETIVO_NUEVO: 'OBJETIVO NUEVO' };
/** El cambio que el CEO identificó: qué se ejecutará exactamente y el botón que lo autoriza (o por qué ya no vale). */
const MARCA_APLICAR = { Entregado: '✓ Instrucción enviada: ya la tiene su destino (abajo, su estado real)', Registrado: '✓ Registrada: queda guardada y se entrega en cuanto su destino pueda leerla', Aplicado: '✓ Hecho' };
function cambioBox(m, d, aplicados) {
  const k = d.cambio.tipo;
  const decide = ['APROBAR', 'RECHAZAR', 'ALTERNATIVA'].includes(k);
  const cur = ceo.conv?.decision;
  const vieja = decide && (!cur || cur.version !== d.version);
  return h('div', { class: `msg-cambio${k === 'ALTERNATIVA' ? ' alt' : ''}` },
    h('p', {}, h('b', {}, `${CAMBIO_T[k] || 'CAMBIO PROPUESTO'}: `), d.cambio.resumen || d.cambio.texto),
    k === 'ALTERNATIVA' && d.cambio.texto ? h('details', { class: 'msg-more' }, h('summary', {}, 'Qué se ejecutará exactamente'), h('p', {}, d.cambio.texto)) : null,
    d.para?.nombre ? h('p', { class: 'small muted msg-para' }, `Va a: ${d.para.nombre}${d.para.equipo ? ` · lo ejecuta ${d.para.equipo}` : ''}`) : null, // 22-11: a quién y en qué equipo
    // 22-11 (Antonio: «✓ Aplicado» y la operación seguía pendiente): se dice lo que pasó DE VERDAD (entregada ≠ hecha) y su estado real.
    aplicados.has(m.id) ? h('p', { class: 'small ok' }, MARCA_APLICAR[aplicados.get(m.id).marca] || '✓ Aplicado')
      : aplicados.descartados?.has(m.id) ? h('p', { class: 'small muted' }, 'Descartada por ti: no se ejecutó')
      : vieja ? h('p', { class: 'small muted' }, cur ? 'Propuesto para una versión anterior de la decisión: vuelve a preguntar.' : 'La decisión ya no está pendiente.')
        : h('button', { class: 'btn primary small', type: 'button', onclick: async (e) => {
          if (decide) { await decidirCeo(k, e.currentTarget, m.id, d.version); return; }
          await run('ceo.aplicar', { mensaje: m.id, muestra: muestraDe(d) }, 'Enviado', e.currentTarget); void refreshCeo(); // también si se rechaza: enseña lo vigente
        } }, k === 'ALTERNATIVA' ? `Elegir: ${d.cambio.resumen || 'la alternativa'}` : k === 'APROBAR' ? (cur?.aprobar || ACC.APROBAR) : k === 'RECHAZAR' ? (cur?.rechazar || ACC.RECHAZAR) : 'Aplicar'),
    // Modificar / descartar (no en las decisiones: ésas tienen sus propios botones de aprobar y rechazar).
    !decide && !vieja && !aplicados.has(m.id) && !aplicados.descartados?.has(m.id) ? h('div', { class: 'row small-gap' },
      ['INSTRUCCION', 'OBJETIVO_NUEVO'].includes(k) ? h('button', { class: 'btn ghost small', type: 'button', onclick: async (e) => {
        const r = await ask({ title: 'Modificar y enviar', help: 'Ajusta lo que el CEO propone. Se envía al mismo trabajo con tu texto.', ok: 'Enviar instrucción', fields: [{ name: 't', label: 'Instrucción', type: 'textarea', value: d.cambio.texto }] });
        if (r?.t && await run('ceo.aplicar', { mensaje: m.id, texto: r.t, muestra: muestraDe(d, r.t) }, 'Enviado', e.currentTarget)) void refreshCeo();
      } }, 'Modificar') : null,
      h('button', { class: 'btn ghost small', type: 'button', onclick: async (e) => { if (await run('ceo.descartar', { mensaje: m.id }, 'Descartada', e.currentTarget)) void refreshCeo(); } }, 'Descartar')) : null);
}
function paintCeo() {
  const c = ceo.conv;
  if (!c) return;
  $('#ceo-title').textContent = c.titulo || 'Consultar';
  $('#ceo-ctx').textContent = [ceo.elemento && !['proyecto', 'objetivo'].includes(ceo.elemento.tipo) ? `Sobre: ${describir(ceo.elemento)}` : '', c.resumen || ''].filter(Boolean).join(' · ');
  const k = c.vuelta && Object.keys(c.vuelta).find((x) => c.vuelta[x]);
  const vb = $('#ceo-volver');
  vb.hidden = !k;
  if (k) {
    vb.textContent = c.ref.startsWith('decision:') ? 'Ir a la decisión' : VUELTA[k] || 'Volver';
    vb.onclick = () => { cerrarCeo(false); if (k === 'proyecto') { const p = (data.proyectos || []).find((x) => x.id === c.vuelta.proyecto); if (p) actions.details(p); } else if (k === 'objetivo') nui?.openOne(c.vuelta.objetivo); else if (k === 'agentes') goTab('autos'); else goTab('home'); };
  }
  const aplicados = new Map(c.mensajes.filter((m) => m.rol === 'sistema').map((m) => [/^(Aplicado|Entregado|Registrado) \(#(\d+)\)/.exec(m.texto), m]).filter(([x]) => x)
    .map(([x, m]) => [Number(x[2]), { marca: x[1] === 'Aplicado' && / — (Entregado|Enviado)/.test(m.texto) ? 'Entregado' : x[1], seguimiento: m.seguimiento }])); // los antiguos «Aplicado … — Entregado» también
  const descartados = new Set(c.mensajes.filter((m) => m.rol === 'sistema').map((m) => Number((/^Descartado \(#(\d+)\)/.exec(m.texto) || [])[1])).filter(Boolean));
  aplicados.descartados = descartados;
  fill($('#ceo-dec'), ceoDecision(c));
  if (!c.decision) fill($('#ceo-res'), c.ref.startsWith('decision:') && c.aplicados?.length ? h('p', { class: 'ceo-res ok small' }, h('b', {}, 'Resuelta. '), c.aplicados.at(-1).texto.replace(/^(Aplicado \(#\d+\)|Decidido):\s*/, '')) : null);
  const sel = $('#ceo-otras');
  sel.hidden = !c.anteriores?.length;
  if (c.anteriores?.length) fill(sel, h('option', { value: '' }, `Anteriores (${c.anteriores.length})`),
    c.anteriores.map((x) => h('option', { value: x.id }, `${new Date(x.updated_at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${x.n} mensajes`)));
  const box = $('#ceo-msgs');
  // POSICIÓN DE LECTURA (11-11): antes cada sondeo (1,5 s mientras piensa) repintaba y bajaba al final, sacando a Antonio
  // de lo que leía y cerrando los desplegables. Ahora: sin cambios no se repinta; sólo se baja si ya estaba abajo (o si
  // acaba de escribir él); si no, se conserva su posición y se avisa de la respuesta nueva.
  const firma = `${c.id}|${c.mensajes.length}|${c.mensajes.at(-1)?.id}|${c.pensando}|${c.enviando || ''}|${c.error}|${c.mensajes.map((m) => (m.seguimiento ? `${m.seguimiento.estado}:${m.seguimiento.actualizado}` : '')).join('')}|${c.mensajes.map((m) => (m.datos?.para ? `${m.datos.para.nombre}:${m.datos.para.equipo}` : '')).join('')}`; // el seguimiento avanza sin mensajes nuevos; el destino/equipo de «Aplicar» puede cambiar (T37)
  if (firma === box.dataset.firma && !forzarAbajo) return;
  const nuevos = box.dataset.conv === c.id ? c.mensajes.length - Number(box.dataset.n || 0) : 0;
  const abajo = forzarAbajo || box.dataset.conv !== c.id || box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  const y = box.scrollTop;
  box.dataset.firma = firma; box.dataset.conv = c.id; box.dataset.n = String(c.mensajes.length);
  fill(box, c.mensajes.length ? c.mensajes.map((m) => ceoMsg(m, aplicados)) : h('p', { class: 'muted ceo-vacio' }, c.ref === 'general' ? 'Pregúntale lo que quieras sobre tus proyectos: «¿Qué es lo más importante que nos queda pendiente?»' : 'Pregúntale lo que quieras sobre esto. Responde con los datos actuales de CEOPadre.'),
    c.pensando ? h('div', { class: 'msg ceo pensando', role: 'status' }, h('p', {}, h('span', { class: 'dots', 'aria-hidden': 'true' }, '• • •'), c.enviando ? ` ${c.enviando}` : c.mensajes.at(-1)?.datos?.destino === 'MAMA' ? ' Recibida. MAMA está respondiendo…' : c.mensajes.at(-1)?.datos?.destino === 'HUB' ? ' Buscando en el HUB (sin IA)…' : ' Recibida. Respondiendo (si hace falta, se consulta a MAMA)…')) : null,
    // El fallo se ve (antes sólo desaparecía «respondiendo…») y se reintenta SIN volver a guardar la pregunta.
    !c.pensando && c.error && c.mensajes.at(-1)?.rol === 'antonio' ? h('div', { class: 'msg sis ceo-err', role: 'alert' }, h('p', {}, h('b', {}, 'El CEO no ha podido responder: '), c.error),
      h('button', { class: 'btn primary small', type: 'button', onclick: async (e) => { if (await run('ceo.reintentar', { conversacion: c.id }, 'Reintentando', e.currentTarget)) { ceo.t0 = Date.now(); void refreshCeo(); pollCeo(); } } }, 'Reintentar')) : null);
  $('#ceo-send').disabled = !!c.pensando;
  if (abajo) box.scrollTop = box.scrollHeight;
  else { box.scrollTop = y; if (nuevos > 0) avisoNuevo(box); }
  forzarAbajo = false;
}
let forzarAbajo = false; // Antonio acaba de escribir: su mensaje y la respuesta se ven aunque estuviera leyendo arriba
/** Aviso discreto «Respuesta nueva ↓» cuando llega algo mientras Antonio lee más arriba. */
function avisoNuevo(box) {
  let b = $('#ceo-nuevo');
  if (!b) {
    b = h('button', { id: 'ceo-nuevo', class: 'btn primary small ceo-nuevo', type: 'button', onclick: () => { box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' }); b.hidden = true; } }, 'Respuesta nueva ↓');
    box.after(b);
    box.addEventListener('scroll', () => { if (box.scrollHeight - box.scrollTop - box.clientHeight < 60) b.hidden = true; }, { passive: true });
  }
  b.hidden = false;
}
// Añadido #9 (19-11): en la PWA la respuesta de MAMA llega al panel como referencia; mui la completa con el historial cifrado del
// móvil. Si aún no ha llegado por el canal (el PC la sube cada ~15 s), se reintenta cada 5 s durante 1 min como mucho.
let mamaReintento = { id: null, n: 0, t: null };
async function conMamaPanel(d) {
  if (LOCAL || !mui || !d) return d;
  const { conv, faltan } = await mui.conMamaMovil(d);
  if (mamaReintento.id !== d.id) mamaReintento = { id: d.id, n: 0, t: null };
  clearTimeout(mamaReintento.t);
  if (faltan && !d.pensando && mamaReintento.n++ < 12) mamaReintento.t = setTimeout(() => { if ($('#ceo').open && ceo.conv?.id === d.id) void refreshCeo(); }, 5000);
  return conv;
}
async function refreshCeo() {
  if (!ceo.conv) return;
  const id = ceo.conv.id;
  const r = await api.cmd('ceo.conversacion', { ref: ceo.ref, id });
  // 23-11 (teléfono real): mismo ref NO es misma conversación. Con la cola del móvil (segundos) una respuesta en vuelo de la
  // conversación anterior pisaba la elegida en «Anteriores» (volvía a la de antes). Sólo se pinta si sigue siendo la abierta.
  if (r?.ok && ceo.ref === r.data.ref && ceo.conv?.id === id) { const conv = await conMamaPanel(r.data); if (ceo.ref === conv.ref && ceo.conv?.id === id) { ceo.conv = conv; paintCeo(); } }
  return r?.data;
}
function pollCeo() {
  clearTimeout(ceo.timer);
  ceo.t0 ||= Date.now();
  ceo.timer = setTimeout(async () => {
    const d = $('#ceo').open ? await refreshCeo() : null;
    if (d?.pensando && Date.now() - ceo.t0 < 5 * 60_000) pollCeo(); else ceo.t0 = 0;
  }, 1500);
}
async function enviarCeo(texto) {
  const t = String(texto || '').trim();
  if (!t) return;
  if (!ceo.conv) { toast('Aún se está abriendo la conversación: envíalo en un momento (tu texto sigue en la caja)'); return; } // en el móvil tarda 1-2 s
  // T37 (RI4888): el mensaje y su estado se ven YA. En la PWA la orden viaja por la cola del PC (hasta segundos): «Enviando…» →
  // «Guardada» (cola durable, ceo_orden) → «Recibida» (el PC la aceptó). Si no se pudo enviar, se retira y el texto vuelve a la caja.
  const antes = ceo.conv, destino = ceo.destino;
  const marcar = (enviando) => { if (ceo.conv?.id === antes.id) { ceo.conv = { ...ceo.conv, enviando }; paintCeo(); } };
  ceo.conv = { ...antes, pensando: true, error: null, enviando: LOCAL ? '' : 'Enviando…', mensajes: [...antes.mensajes, { id: -1, rol: 'antonio', texto: t, datos: { destino } }] };
  $('#ceo-input').value = '';
  forzarAbajo = true;
  paintCeo();
  const r = await api.cmd('ceo.preguntar', { conversacion: antes.id, texto: t, destino, ...(ceo.elemento ? { contexto: ceo.elemento } : {}) },
    { alGuardar: () => marcar('Guardada: tu PC la recoge en unos segundos…') });
  if (!r?.ok && !r?.pendiente) {
    if (ceo.conv?.id === antes.id) { ceo.conv = antes; paintCeo(); if (!$('#ceo-input').value) $('#ceo-input').value = t; }
    toast(r?.error || 'No se pudo enviar', 'bad'); return;
  }
  borradorCEO.set(ceo.ref, '');
  marcar(r?.pendiente ? 'Guardada: tu PC sigue con ella' : '');
  ceo.t0 = Date.now();
  if (destino === 'HUB' && r?.ok) await refreshCeo(); // T3: el HUB ya respondió (sin IA): se pinta sin esperar al sondeo
  pollCeo();
}
function ceoUi() {
  $('#ceo-destino').addEventListener('click', (e) => { const b = e.target.closest('button[data-destino]'); if (!b) return; ceo.destino = b.dataset.destino; pintarDestino(); $('#ceo-input').focus(); });
  $('#ceo-form').addEventListener('submit', (e) => { e.preventDefault(); void enviarCeo($('#ceo-input').value); });
  $('#ceo-input').addEventListener('input', (e) => borradorCEO.set(ceo.ref, e.target.value));
  $('#ceo-input').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); void enviarCeo(e.target.value); } });
  $('#ceo-cerrar').addEventListener('click', () => cerrarCeo());
  // Panel ancho en escritorio (respuestas largas y alternativas): se recuerda en este navegador.
  const ancho = (on) => { $('#ceo').classList.toggle('ancho', on); $('#ceo-ancho').setAttribute('aria-pressed', String(on)); $('#ceo-ancho').textContent = on ? '⤡ Estrechar' : '⤢ Ampliar'; try { localStorage.setItem('ceo-ancho', on ? '1' : ''); } catch { /* sin almacenamiento */ } };
  let a0 = false; try { a0 = localStorage.getItem('ceo-ancho') === '1'; } catch { /* sin almacenamiento */ }
  ancho(a0);
  $('#ceo-ancho').addEventListener('click', () => ancho(!$('#ceo').classList.contains('ancho')));
  $('#ceo-copiar').addEventListener('click', (e) => copiarConsulta(ceo.ref, e.currentTarget, { id: ceo.conv?.id, conversacion: true }));
  // El asunto cambió: conversación nueva sobre lo mismo; las anteriores siguen guardadas y se pueden reabrir.
  $('#ceo-nueva').addEventListener('click', async () => {
    const r = await api.cmd('ceo.conversacion', { ref: ceo.ref, nueva: true });
    if (r?.ok) { ceo.conv = r.data; paintCeo(); toast('Conversación nueva (las anteriores quedan guardadas)'); } else toast(r?.error || 'No se pudo', 'bad');
  });
  $('#ceo-otras').addEventListener('change', async (e) => {
    if (!e.target.value) return;
    const r = await api.cmd('ceo.conversacion', { ref: ceo.ref, id: e.target.value });
    if (r?.ok) { ceo.conv = await conMamaPanel(r.data); paintCeo(); if (r.data.pensando) pollCeo(); }
  });
  $('#ceo').addEventListener('cancel', (e) => { e.preventDefault(); cerrarCeo(); });
  // «Hablar con el CEO»: con el contexto de donde estás (la ficha de un proyecto) o general.
  $('#b-ceo').addEventListener('click', () => void openCeo(openId && !$('#p-detail').hidden ? `proyecto:${openId}` : 'general'));
}

// CONEXIONES Y PERMISOS: el secreto se escribe SÓLO en el PC (en el móvil viajaría por internet); allí se enseñan los pasos.
// AÑADIDO #3 §5/§8 · FICHA DE UNA AUTORIZACIÓN: la misma en Dirección y en «Conexiones y permisos». Arriba lo que se decide
// (qué, por qué, dónde, riesgo, qué gasta, qué pasa si apruebas); plegado lo que cambia y las pruebas; el historial, aparte.
const ETAPA_AUT = { SOLICITADA: 'Pendiente de tu aprobación', APROBADA: 'Aprobada · sin usar', UTILIZADA: 'Utilizada', PUBLICADA: 'Publicada · sin verificar', VERIFICADA: 'Publicada y verificada',
  CONSUMIDA: 'Consumida', CADUCADA: 'Caducada', REVOCADA: 'Revocada', RECHAZADA: 'Rechazada', SUSTITUIDA: 'Sustituida por otra' };
const autBusy = new Set();
/** Solicitud que espera tu confirmación (02-12: no caduca). PC: Windows Hello, con un reto nuevo al pulsar. Móvil: modo seguro,
 *  salvo traspasar o devolver un proyecto, que sólo se confirman en el PC. */
function confCard(c) {
  const que = c.que || c.resumen?.que || 'Solicitud', off = data.pc.online === false;
  const dia = c.creada ? new Date(c.creada).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
  const detalle = c.resumen ? JSON.stringify(c.resumen.contenido || c.resumen.parametros || {}) : '';
  return h('div', { class: 'need-card compacta aut-card', 'data-conf': c.id },
    h('b', {}, que),
    h('small', { class: 'muted' }, `Pedida el ${dia} · sigue pendiente hasta que la resuelvas`),
    detalle && detalle !== '{}' ? h('small', { class: 'muted' }, detalle.slice(0, 300)) : null,
    h('div', { class: 'acts' },
      !LOCAL && c.solo_pc ? h('small', {}, 'Esto se confirma en el PC con Windows Hello')
        : h('button', { class: 'btn primary small', type: 'button', disabled: off, onclick: (e) => run(LOCAL ? 'confirmacion.firmar' : 'confirmacion.aprobar', { id: c.id }, 'Hecho', e.currentTarget) }, LOCAL ? 'Confirmar con Windows Hello' : 'Aprobar'),
      h('button', { class: 'btn ghost-danger small', type: 'button', disabled: off, onclick: (e) => run('confirmacion.cancelar', { id: c.id }, 'Cancelada', e.currentTarget) }, 'Cancelar')));
}
function autCard(a, despues = () => {}) {
  const f = a.ficha, off = data.pc.online === false, bloqueada = f?.revision_ok === false;
  const hacer = async (op, params, okMsg, b) => {
    if (autBusy.has(a.id)) return; // doble clic o PC y móvil a la vez: una sola orden desde aquí (el PC lo vuelve a impedir)
    autBusy.add(a.id);
    try { if (await run(op, params, okMsg, b)) despues(); } finally { autBusy.delete(a.id); }
  };
  const varias = f?.alcance === 'varias' && !f.sensibles?.length;
  const acts = a.estado === 'SOLICITADA' ? [
    h('button', { class: 'btn primary small', type: 'button', disabled: off || bloqueada, onclick: (e) => hacer('autorizacion.aprobar', { id: a.id }, 'Autorizado', e.currentTarget) },
      a.accion !== 'PUBLICAR_MOVIL' ? 'Aprobar' : varias ? `Aprobar el permiso (${a.usos_total || 'varias'} publicaciones)` : 'Aprobar y publicar ya'),
    f?.alcance === 'varias' ? h('button', { class: 'btn small', type: 'button', disabled: off || bloqueada, onclick: (e) => hacer('autorizacion.aprobar', { id: a.id, solo_una: true }, 'Autorizado sólo esta vez', e.currentTarget) }, 'Sólo esta vez') : null,
    h('button', { class: 'btn ghost-danger small', type: 'button', disabled: off, onclick: (e) => hacer('autorizacion.revocar', { id: a.id }, 'Rechazada', e.currentTarget) }, 'Rechazar'),
  ] : a.estado === 'ACTIVA' ? [h('button', { class: 'btn ghost-danger small', type: 'button', disabled: off, onclick: (e) => hacer('autorizacion.revocar', { id: a.id }, 'Revocada', e.currentTarget) }, 'Revocar')] : [];
  const linea = (k, v) => (v ? h('p', { class: 'need-nivel' }, h('b', {}, `${k}: `), v) : null);
  // T40 (RI1222 §5): arriba QUÉ, POR QUÉ, QUÉ CAMBIA (en palabras de los commits), DÓNDE, USOS Y CADUCIDAD; el detalle, plegado.
  const asuntos = [...new Set((f?.cambia || []).map((c) => (c.asunto || '').replace(/^\w+(\([^)]*\))?!?:\s*/, '')).filter(Boolean))];
  const cambia = !f?.cambia ? null : !f.cambia.length ? 'nada confirmado pendiente ahora; se usará con la próxima entrega'
    : `${f.cambia.length} archivo${f.cambia.length === 1 ? '' : 's'} (${f.cambia.slice(0, 3).map((c) => c.archivo).join(', ')}${f.cambia.length > 3 ? '…' : ''})${asuntos.length ? ` — ${asuntos.slice(0, 2).join('; ')}${asuntos.length > 2 ? '…' : ''}` : ''}`;
  const dias = Math.max(1, Math.round((Date.parse(a.hasta) - Date.parse(a.created_at)) / 86_400_000));
  const usosCad = `${a.usos_total ? `${a.usos_total} uso${a.usos_total === 1 ? '' : 's'} en total · ` : 'sin tope total · '}${a.limite_semana ? `máx. ${a.limite_semana}/semana` : 'sin tope semanal'} · ${a.estado === 'SOLICITADA' ? (a.hasta ? `caduca a los ${dias} días de aprobarla` : 'sin fecha de fin') : a.hasta ? `vigente hasta el ${new Date(a.hasta).toLocaleDateString('es-ES')}` : 'sin caducidad'}`;
  return h('div', { class: 'need-card compacta aut-card', 'data-aut': String(a.id), ...(a.estado === 'SOLICITADA' ? marca({ tipo: 'decision', id: `autorizacion:${a.id}`, titulo: f?.que || a.accion_texto }) : {}), role: 'group', 'aria-label': `Permiso #${a.id}: ${f?.que || a.accion_texto}` },
    h('p', { class: 'need-t' }, h('b', {}, f?.que || a.accion_texto), ` — ${a.categoria || 'Autorización'} · ${a.proyecto_nombre || a.project_id} · #${a.id}`),
    f ? [linea('Por qué', f.porque), linea('Qué cambia', cambia), linea('Dónde', f.donde), linea('Usos y caducidad', usosCad), linea('Riesgo', f.riesgo), linea('Si apruebas', f.si_autorizo)]
      : [linea('Qué permite', a.texto && a.texto !== a.accion_texto ? a.texto : a.accion_texto), linea('Usos y caducidad', usosCad)],
    bloqueada ? h('p', { class: 'bad small' }, 'La revisión previa ha encontrado un problema (en «Ver cambios y pruebas»): no se puede aprobar hasta corregirlo.') : null,
    a.fallo ? h('p', { class: 'bad small' }, `Último intento ${when(a.fallo.at)}: FALLÓ — ${a.fallo.motivo}. No gastó ningún uso.`) : null,
    f ? h('details', { class: 'prop-more', 'data-k': `aut-cambios-${a.id}` }, h('summary', {}, `Ver cambios y pruebas${f.cambia ? ` (${f.cambia.length} archivo${f.cambia.length === 1 ? '' : 's'})` : ''}`),
      f.version ? h('p', { class: 'muted small' }, `Se publica ${f.version}.`) : null,
      f.permiso ? h('p', { class: 'muted small' }, f.permiso) : null,
      f.cambia ? (f.cambia.length ? h('ul', { class: 'mlist' }, f.cambia.map((c) => h('li', {}, h('b', {}, c.archivo), c.asunto ? ` — ${c.asunto}` : ''))) : h('p', { class: 'muted small' }, 'Nada confirmado pendiente de publicar.'))
        : h('p', { class: 'muted small' }, 'No se ha podido calcular la lista de cambios en este momento.'),
      h('p', { class: 'muted small' }, h('b', {}, 'Pruebas')), h('ul', { class: 'mlist' }, (f.pruebas || []).map((t) => h('li', {}, t)))) : null,
    h('div', { class: 'row a-acts' }, ...acts.filter(Boolean),
      h('button', { class: 'link', type: 'button', onclick: () => openConexiones('autorizaciones') }, 'Ver historial'),
      h('button', { class: 'link', type: 'button', onclick: () => void openCeo('general', { pregunta: `Sobre el permiso #${a.id} («${f?.que || a.accion_texto}»): ¿qué recomiendas y qué riesgo real tiene?` }) }, 'Consultar')));
}
// T41 (RI1311 §6): REGISTRO de quién aprueba, rechaza o usa cada permiso, en palabras (sin huellas ni identificadores). El mismo
// en Conexiones y en Dirección. Si la cadena de huellas no cuadra, se dice arriba y en rojo.
function registroAut(reg, n = 40) {
  if (!reg) return h('p', { class: 'muted small' }, 'El PC aún no tiene el registro de aprobaciones (se activa al recargar CEOPadre).');
  const integro = reg.ok ? h('p', { class: 'ok small', 'data-registro': 'ok' }, `✓ Registro íntegro: ${reg.total} ${reg.total === 1 ? 'anotación' : 'anotaciones'}, ninguna cambiada ni borrada.`)
    : h('p', { class: 'bad small', 'data-registro': 'roto' }, `✕ El registro de aprobaciones ha sido alterado (anotación ${reg.rota_en}: ${reg.motivo}). No te fíes de lo que diga a partir de ahí y avisa al CEO.`);
  const linea = (r) => h('li', { 'data-reg': String(r.id) }, h('b', {}, `${r.cuando} · ${r.quien} ${r.que} el permiso #${r.autorizacion}`),
    h('small', { class: 'muted' }, [r.operacion, r.proyecto, r.alcance, r.version ? `versión ${r.version}` : null, r.uso].filter(Boolean).join(' · ')),
    r.resultado || r.publicacion || r.verificacion ? h('small', { class: 'muted' }, [r.publicacion ? `publicada ${r.publicacion}` : null, r.verificacion || null, !r.publicacion ? r.resultado : null].filter(Boolean).join(' · ')) : null);
  return [integro, reg.filas.length ? h('ul', { class: 'mlist aut-registro' }, reg.filas.slice(0, n).map(linea))
    : h('p', { class: 'muted small' }, 'Aún no hay anotaciones: las aprobaciones anteriores a este registro se ven como «Aprobador no acreditado» en el historial.')];
}
// Dirección: sólo lo que Antonio tiene que DECIDIR (solicitudes pendientes); lo usado, publicado o rechazado va al historial.
// T41: debajo, plegado, quién aprobó los últimos permisos (se carga al abrirlo: no pesa en el estado de cada 2,5 s).
function quienAproboDir() {
  const caja = h('div', {}, h('p', { class: 'muted small' }, 'Cargando…'));
  return h('details', { class: 'prop-more', id: 'dir-registro', 'data-k': 'dir-registro',
    ontoggle: async (e) => {
      if (!e.currentTarget.open) return;
      const r = await api.cmd('conexion.lista', {});
      fill(caja, r?.ok ? registroAut(r.data.registro, 8) : h('p', { class: 'bad small' }, r?.error || 'El PC no responde'),
        h('button', { class: 'link', type: 'button', onclick: () => openConexiones('autorizaciones') }, 'Ver todo el historial'));
    } }, h('summary', {}, 'Quién ha aprobado los últimos permisos'), caja);
}
function paintAuts() {
  const box = $('#need-auts');
  if (!box) return;
  const reg = $('#dir-aut-registro'); // siempre a la vista (una línea plegada), haya o no permisos por decidir
  if (reg && !reg.childElementCount) fill(reg, quienAproboDir());
  const xs = data.autorizaciones || [], cs = data.confirmaciones || [];
  const s2 = JSON.stringify(xs.map((a) => [a.id, a.estado, a.ficha, a.fallo])) + JSON.stringify(cs.map((c) => c.id)) + String(data.pc.online);
  if (box.dataset.sig === s2 || document.querySelector('dialog[open]:not(#mama-panel)')) return;
  box.dataset.sig = s2;
  const abiertos = new Set([...box.querySelectorAll('details[open]')].map((x) => x.dataset.k));
  fill(box, xs.length + cs.length ? h('section', { class: 'decision need-goal', 'aria-label': 'Permisos por decidir' },
    h('p', { class: 'ln' }, h('b', {}, 'PERMISOS POR DECIDIR'), ` · ${xs.length + cs.length}. Nada se publica ni se usa sin tu aprobación. No caducan.`),
    cs.map((c) => confCard(c)), xs.map((a) => autCard(a))) : null);
  for (const x of box.querySelectorAll('details')) if (abiertos.has(x.dataset.k)) x.open = true;
}

async function openConexiones(foco = null) {
  const box = $('#conex-body');
  if (!$('#conexiones').open) $('#conexiones').showModal();
  const r = await api.cmd('conexion.lista', {});
  if (!r?.ok) { fill(box, h('p', { class: 'bad' }, r?.error || 'El PC no responde')); return; }
  const x = r.data;
  const nombreP = (id) => (data.proyectos || []).find((p) => p.id === id)?.nombre || 'todos los proyectos';
  const reabrir = () => openConexiones(foco);
  const conectar = async (sv, b) => {
    const proys = (data.proyectos || []).filter((p) => p.tipo !== 'GESTION');
    const manual = sv.comprobacion === 'manual';
    const v = await ask({ title: `Conectar ${sv.nombre}`, ok: manual ? 'Ya existe: marcar como conectada' : 'Comprobar y guardar cifrado',
      help: `${sv.pasos.map((p, i) => `${i + 1}. ${p}`).join(' ')} ${manual ? '' : 'El token se comprueba con el servicio oficial y se guarda CIFRADO en este PC (DPAPI): nunca va a los encargos, informes ni registros.'}`,
      fields: [{ name: 'proyecto', label: 'Proyecto', type: 'choice', required: false, options: [{ value: '', label: 'Todos' }, ...proys.map((p) => ({ value: p.id, label: p.nombre }))], value: '' },
        ...(manual ? [{ name: 'confirmo', label: 'Confirmo que la cuenta ya existe', type: 'checkbox' }, { name: 'cuenta', label: 'Nombre de la cuenta (opcional)', required: false }]
          : [{ name: 'secreto', label: 'Token de acceso', type: 'password' }])] });
    if (!v) return;
    if (await run('conexion.guardar', { servicio: sv.id, proyecto: v.proyecto || null, secreto: v.secreto, confirmo: !!v.confirmo, cuenta: v.cuenta }, 'Conectada', b)) reabrir();
  };
  const autorizar = async (b) => {
    const proys = (data.proyectos || []).filter((p) => p.tipo !== 'GESTION');
    const v = await ask({ title: 'Nueva autorización para el CEO', ok: 'Autorizar',
      help: 'Lo que el CEO puede hacer SOLO, con límite y caducidad. Nunca gastos, banca ni permisos. Puedes revocarla cuando quieras.',
      fields: [{ name: 'accion', label: 'Qué puede hacer', type: 'choice', options: Object.entries(x.acciones).map(([value, label]) => ({ value, label })) },
        { name: 'proyecto', label: 'Proyecto', type: 'choice', options: [{ value: '*', label: 'Todos (sólo permisos generales)' }, ...proys.map((p) => ({ value: p.id, label: p.nombre }))] },
        { name: 'servicio', label: 'Servicio (si aplica)', type: 'choice', required: false, options: [{ value: '', label: '—' }, ...x.servicios.filter((sv) => sv.id !== 'demo').map((sv) => ({ value: sv.id, label: sv.nombre }))], value: '' },
        { name: 'usos_total', label: 'Usos en total (vacío = sin tope)', required: false, value: '' },
        { name: 'limite_semana', label: 'Máximo por semana', value: '3' }, { name: 'dias', label: 'Caduca en (días)', value: '30' }] });
    // usos_total tal cual lo escribió Antonio: Number('abc') = NaN viajaba como null (= «sin tope») y el PC lo daba por bueno.
    const usos = String(v?.usos_total ?? '').trim();
    if (v && await run('autorizacion.crear', { ...v, usos_total: usos === '' ? null : usos, limite_semana: Number(v.limite_semana), dias: Number(v.dias) }, 'Autorizado', b)) reabrir();
  };
  // 14-11: el botón estaba al final de un panel de ~2.700 px (en el móvil, 4 pantallas más abajo): ahora va arriba, con las
  // solicitudes preparadas (un clic) y cada permiso con su nombre, proyecto, usos y fecha CON año.
  const fecha = (iso) => (iso ? new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }) : 'sin fecha');
  const ESTADO_AUT = { ACTIVA: 'Vigente', SOLICITADA: 'Pendiente de tu aprobación', CADUCADA: 'Caducada', CONSUMIDA: 'Consumida', REVOCADA: 'Revocada', RECHAZADA: 'Rechazada', SUSTITUIDA: 'Sustituida' };
  // limite_semana 0 = sin tope semanal y hasta NULL = sin caducidad (autorizado() las trata así): antes salía «1/0 esta semana · vigente hasta el sin fecha».
  const usos = (a) => `${a.usos_total ? `${a.usos_hechos}/${a.usos_total} usos en total · ` : ''}${a.limite_semana ? `${a.usos_semana}/${a.limite_semana} esta semana` : `${a.usos_semana} esta semana (sin tope semanal)`}`;
  const plazo = (a) => Math.max(1, Math.round((Date.parse(a.hasta) - Date.parse(a.created_at)) / 86_400_000));
  const detalle = (a) => {
    if (a.estado === 'SOLICITADA') return `${a.usos_total ? `${a.usos_total} uso${a.usos_total > 1 ? 's' : ''} en total · ` : ''}máx. ${a.limite_semana}/semana · ${a.hasta ? `caduca a los ${plazo(a)} días de aprobarla` : 'sin fecha de fin'}`;
    if (a.estado === 'ACTIVA') return `${usos(a)} · ${a.hasta ? `vigente hasta el ${fecha(a.hasta)}` : 'sin caducidad'}`;
    if (a.estado === 'CADUCADA') return `${usos(a)} · caducó el ${fecha(a.hasta)}`;
    return `${usos(a)} · ${(ESTADO_AUT[a.estado] || a.estado).toLowerCase()} el ${fecha(a.revocada_at || a.created_at)}`;
  };
  // Añadido #3 §6: qué pasó con cada uso. Publicación del móvil: versión y commit, verificada o no, y si REPITIÓ una versión que
  // otra autorización ya había publicado (aprobación gastada en vano).
  const pwaDe = (d) => /PWA (\w+)/.exec(d || '')?.[1] || null;
  const resultado = (a) => {
    if (!a.usos?.length) return a.estado === 'SOLICITADA' ? null : h('small', { class: 'muted' }, 'Resultado: no se llegó a usar');
    const linea = (u) => {
      const v = pwaDe(u.detalle);
      if (!v) return `${fecha(u.at)} · ${u.detalle || 'usada'}`;
      const previa = (x.autorizaciones || []).find((o) => o.id < a.id && o.usos?.some((w) => pwaDe(w.detalle) === v));
      const ver = /VERIFICADA:/.test(u.detalle) ? 'verificada (GitHub Pages la sirve)' : /SIN VERIFICAR/.test(u.detalle) ? 'SIN VERIFICAR: Pages servía otra' : 'verificación no registrada';
      return `${fecha(u.at)} · publicada versión ${v} (commit ${/commit (\w+)/.exec(u.detalle)?.[1] || '?'}) · ${ver}${previa ? ` · repitió la versión ya publicada con la #${previa.id}` : ''}`;
    };
    return h('small', { class: 'aut-res' }, `Resultado (#${a.id}): ${a.usos.map(linea).join(' | ')}`);
  };
  // Historial (§6): cada entrada con fecha, proyecto, categoría, quién, etapa real (APROBADA → UTILIZADA → PUBLICADA →
  // VERIFICADA, o caducada/revocada/rechazada/sustituida), resultado, enlace y fallo. Nunca una línea vacía.
  const fichaHist = (a) => h('li', { 'data-aut': String(a.id) }, h('b', {}, `#${a.id} · ${a.accion_texto}`),
    h('small', { class: a.etapa === 'VERIFICADA' ? 'ok' : ['PUBLICADA', 'APROBADA'].includes(a.etapa) ? 'warn' : 'muted' }, `${ETAPA_AUT[a.etapa] || ETAPA_AUT[a.estado] || a.estado} · ${a.proyecto_nombre || a.project_id} · pedida el ${fecha(a.created_at)}`),
    a.texto && a.texto !== a.accion_texto ? h('small', { class: 'muted' }, a.texto) : null,
    h('small', { class: 'muted' }, detalle(a)),
    a.quien ? h('small', { class: /^Aprobador no acreditado/.test(a.quien) ? 'warn' : 'muted', 'data-quien': String(a.id) }, a.quien) : null,
    a.cierre ? h('small', { class: 'muted' }, a.cierre) : null,
    resultado(a),
    a.enlace ? h('small', {}, h('a', { href: a.enlace, target: '_blank', rel: 'noopener' }, 'Ver el despliegue en GitHub')) : null,
    a.fallo ? h('small', { class: 'bad' }, `Último intento ${fecha(a.fallo.at)}: falló — ${a.fallo.motivo}`) : null);
  const auts = x.autorizaciones;
  const pend = auts.filter((a) => a.estado === 'SOLICITADA');
  const act = auts.filter((a) => a.estado === 'ACTIVA');
  const hist = auts.filter((a) => !['SOLICITADA', 'ACTIVA'].includes(a.estado));
  // §5: copias privadas, publicaciones públicas y permisos generales, cada uno en su grupo.
  const porCat = (xs, fn) => [...new Set(xs.map((a) => a.categoria || 'Autorizaciones'))].map((c) => [h('h5', {}, c), h('ul', {}, xs.filter((a) => (a.categoria || 'Autorizaciones') === c).map(fn))]);
  const secAut = h('section', { class: `inf-sec${foco === 'autorizaciones' ? ' foco' : ''}`, id: 'conex-aut' },
    h('h3', {}, 'Autorizaciones · lo que el CEO puede hacer solo'),
    // T40 · Caso F: lo subido a GitHub frente a lo que GitHub Pages sirve de verdad.
    x.pages?.discrepancia ? h('p', { class: 'bad small', id: 'conex-pages' }, `GitHub Pages NO sirve lo publicado (${fecha(x.pages.discrepancia.at)}): ${x.pages.discrepancia.motivo}`)
      : x.pages?.servida ? h('p', { class: 'muted small', id: 'conex-pages' }, `Móvil (GitHub Pages): sirve la versión ${x.pages.servida}${x.pages.publicada === x.pages.servida ? ', la misma que está publicada' : ''}${x.pages.comprobada_at ? ` · comprobado ${when(x.pages.comprobada_at)}` : ''}`) : null,
    h('button', { class: 'btn small', type: 'button', id: 'b-nueva-aut', onclick: (e) => autorizar(e.currentTarget) }, '+ Nueva autorización'),
    pend.length ? h('h4', {}, `Pendientes de tu aprobación (${pend.length})`) : null,
    pend.map((a) => autCard(a, reabrir)),
    h('h4', {}, `Vigentes (${act.length})`),
    act.length ? porCat(act, (a) => h('li', {}, autCard(a, reabrir), h('small', { class: 'muted' }, `${detalle(a)}${a.quien ? ` · ${a.quien}` : ''}`)))
      : h('p', { class: 'muted small' }, 'Nada: publicar, enviar o activar automatizaciones lo apruebas tú cada vez.'),
    hist.length ? h('details', { id: 'conex-hist' }, h('summary', {}, `Historial: usadas, publicadas, caducadas, revocadas, rechazadas y sustituidas (${hist.length})`), porCat(hist, fichaHist)) : null,
    h('details', { id: 'conex-registro', open: x.registro && !x.registro.ok }, h('summary', {}, `Registro de quién aprueba, rechaza y usa cada permiso${x.registro ? ` (${x.registro.total})` : ''}`), registroAut(x.registro)));
  fill(box, secAut,
    h('section', { class: 'inf-sec' }, h('h3', {}, 'Cuentas'), h('ul', {}, x.servicios.filter((sv) => sv.id !== 'demo' || x.conexiones.some((c) => c.servicio === 'demo')).map((sv) => {
      const cs = x.conexiones.filter((c) => c.servicio === sv.id && c.estado !== 'REVOCADA');
      return h('li', { class: foco === sv.id ? 'foco' : '' }, h('b', {}, sv.nombre),
        cs.length ? cs.map((c) => [h('small', { class: c.estado === 'CONECTADA' ? 'ok' : c.estado === 'FALLA' ? 'bad' : 'warn' }, `${c.estado === 'CONECTADA' ? '✓ Funciona' : c.estado === 'FALLA' ? '✗ No funciona' : c.estado === 'EXISTENTE' ? 'La cuenta existe (sin conectar a CEOPadre)' : 'Pendiente'} · ${nombreP(c.proyecto)}${c.cuenta ? ` · ${c.cuenta}` : ''}${c.verificacion ? ` · ${c.verificacion}` : ''}${c.comprobada_at ? ` · comprobada ${when(c.comprobada_at)}` : ''}`),
          // Lo que se desbloquea al arreglarla: las esperas activas que dependen de este servicio.
          c.dependen?.length ? h('small', { class: 'muted' }, `Dependen: ${c.dependen.map((d) => `#${d.espera} (trabajo ${String(d.trabajo).slice(0, 8)})`).join(', ')}`) : null]) : h('small', { class: 'muted' }, 'Sin conectar'),
        h('div', { class: 'a-acts' },
          LOCAL ? h('button', { class: 'btn small', type: 'button', onclick: (e) => conectar(sv, e.currentTarget) }, cs.some((c) => c.estado === 'CONECTADA') ? 'Volver a conectar' : 'Conectar')
            : h('button', { class: 'btn ghost small', type: 'button', onclick: () => view(`Conectar ${sv.nombre}`, `${sv.pasos.map((p, i) => `${i + 1}. ${p}`).join('\n')}\n\nEl último paso se hace en el PC: la clave nunca viaja por internet. En cuanto esté, el CEO lo comprueba y sigue solo.`) }, 'Ver pasos'),
          ...cs.filter((c) => ['CONECTADA', 'FALLA'].includes(c.estado)).map((c) => h('button', { class: 'btn ghost small', type: 'button', onclick: (e) => run('conexion.comprobar', { id: c.id }, 'Comprobada', e.currentTarget).then(reabrir) }, 'Comprobar ahora')),
          ...cs.filter((c) => c.estado === 'CONECTADA').map((c) => h('button', { class: 'btn ghost-danger small', type: 'button', onclick: (e) => run('conexion.revocar', { id: c.id }, 'Revocada', e.currentTarget).then(reabrir) }, 'Revocar'))));
    }))));
  box.scrollTop = 0;
}
window.addEventListener('ceo:conexiones', (e) => openConexiones(e.detail?.servicio || null));

const MOOD_NEGOCIO = { DEFINIENDO: 'Preparando el plan', ESPERANDO_APROBACION: 'Plan por aprobar', ACTIVA: 'En marcha', ESPERANDO_ANTONIO: 'Te necesita', PAUSADA: 'En pausa', ALCANZADA: 'Alcanzado', BLOQUEADA: 'Bloqueado',
  EN_SEGUIMIENTO: 'Hecho; resultado pendiente de acreditar', CERRADA: 'Cerrado sin acreditar', ACEPTADA: 'Cumplido · cerrado por Antonio' };

function view(title, text, src = null) {
  $('#viewer-title').textContent = title;
  $('#viewer-text').textContent = text;
  viewerSrc = src;
  $('#viewer-copy').hidden = !src;
  if (!$('#viewer').open) $('#viewer').showModal();
}

// ---- Informe completo de Claude: UNA fuente (orden «ronda.informe», la respuesta final tal cual) para el visor,
// los dos botones COPIAR y «Pegar último informe». Sólo lectura: 0 IA, no crea rondas ni toca el objetivo.
const NO_REPORT = 'No hay informe de Claude todavía.';
const reports = new Map(); // «trabajo:ronda» → texto (las rondas son inmutables)
let viewerSrc = null;      // { trabajo, ronda } del informe abierto en el visor

/** Sin `ronda`: el del último resultado. Devuelve { ronda, texto } o { error } (mensaje para Antonio). */
async function fullReport(trabajo, ronda = null) {
  if (!trabajo) return { error: NO_REPORT };
  const k = `${trabajo}:${ronda}`;
  if (ronda != null && reports.has(k)) return { ronda, texto: reports.get(k) };
  try {
    const r = await api.cmd('ronda.informe', { trabajo, ronda });
    if (!r?.ok) return { error: r?.error || 'No se pudo leer el informe' };
    reports.set(`${trabajo}:${r.data.ronda}`, r.data.texto);
    return r.data;
  } catch { return { error: 'No se pudo leer el informe' }; }
}

/** Portapapeles: API moderna y, si no hay permiso o contexto seguro, la copia clásica con una selección oculta. */
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* se prueba la vía clásica */ }
  const ta = h('textarea', { class: 'clip-buf', readonly: true, 'aria-hidden': 'true' });
  ta.value = text;
  (document.querySelector('dialog[open]') || document.body).append(ta); // fuera del modal no se puede seleccionar
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* sin soporte */ }
  ta.remove();
  return ok;
}

/** COPIAR (resumen y visor): el informe completo de esa ronda (sin ronda: el último), nunca el resumen. */
async function copiarInformeCompleto(trabajo, ronda, btn) {
  if (btn) btn.disabled = true;
  try {
    const r = await fullReport(trabajo, ronda);
    if (r.error) { toast(r.error, 'bad'); return false; }
    const ok = await copyText(r.texto);
    toast(ok ? 'Informe copiado' : 'CEOPadre no pudo copiar el informe.', ok ? 'ok' : 'bad');
    return ok;
  } finally { if (btn) btn.disabled = false; }
}

async function viewReport(trabajo, ronda) {
  const r = await fullReport(trabajo, ronda);
  if (r.error) { toast(r.error, 'bad'); return; }
  view(`Informe completo · ronda ${r.ronda}`, r.texto, { trabajo, ronda: r.ronda });
}

/** Inserta en el cursor (o al final) separando con una línea en blanco; nunca sustituye lo escrito. */
function insertText(ta, text) {
  const v = ta.value, at = Math.min(ta.selectionEnd ?? v.length, v.length);
  const before = v.slice(0, at), after = v.slice(at);
  const pre = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  const post = !after || after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n';
  ta.setRangeText(pre + text + post, at, at, 'end');
  ta.focus();
}

let detailCache = null;
/** HISTORIAL de conversaciones con el CEO de este proyecto (decisiones resueltas incluidas), en modo consulta. Se carga al abrir. */
function historialCeo(c) {
  const box = h('div', { class: 'hist-ceo' }, h('p', { class: 'muted small' }, 'Cargando…'));
  const el = h('details', { class: 'panel fold-ceo', 'data-k': `hist-${c.id}` }, h('summary', {}, '💬 Conversaciones con el CEO'), box);
  el.addEventListener('toggle', async () => {
    if (!el.open) return;
    const r = await api.cmd('ceo.conversaciones', { proyecto: c.id });
    const xs = r?.ok ? r.data.conversaciones : [];
    fill(box, xs.length ? h('ul', { class: 'notes' }, xs.map((x) => h('li', {},
      h('button', { class: 'link', type: 'button', onclick: () => openCeo(x.ref, { id: x.id }) }, x.titulo || 'Conversación'),
      h('small', { class: 'muted' }, ` · ${new Date(x.updated_at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${x.n} mensajes`),
      x.decidido ? h('small', { class: 'ok' }, ` · ${x.decidido.replace(/^(Aplicado \(#\d+\)|Decidido):\s*/, '').slice(0, 140)}`) : null)))
      : h('p', { class: 'muted small' }, r?.ok ? 'Aún no has hablado con el CEO sobre este proyecto.' : r?.error || 'El PC no responde'));
  });
  return el;
}
async function paintDetail(force) {
  const c = data.proyectos.find((p) => p.id === openId);
  if (!c) { openId = null; show('p-list'); return; }
  $('#d-name').textContent = c.nombre;
  Object.assign($('#p-detail').dataset, { mamaProyecto: c.id, mamaTitulo: c.nombre }); // T-A: la pantalla dice de qué proyecto es
  if (force || !detailCache || detailCache.id !== openId || Date.now() - detailCache.at > 4000) {
    detailCache = { id: openId, at: Date.now(), d: await api.details(openId) };
  }
  const d = detailCache.d || {};
  const body = $('#d-body');
  const wasOpen = new Set([...body.querySelectorAll('details[open]')].map((x) => x.dataset.k));
  // replaceChildren() pintaría «null» como texto: sólo nodos.
  // Canon: decidir un cambio propuesto (sólo Antonio). El mapa completo se repinta si está abierto.
  const decide = decideCanon(c.id);
  const consult = (ref, b) => actions.consult(c, ref, b);
  const openMap = () => { $('#map-title').textContent = `Mapa · ${c.nombre}`; paintMap(d.mapa, decide, consult); $('#map').showModal(); };
  body.replaceChildren(...[summaryPanel(c, d), direccionPanel(c, d), revisionPanel(c), aui?.projectPanel(c), esperasPanel(c, d), mapPanel(d.mapa, { open: openMap, decide, ...decisionHandlers(c) }), writePanel(c, d), roundsPanel(d), historialCeo(c), techPanel(c, d)].filter(Boolean));
  if ($('#map').open) paintMap(d.mapa, decide, consult);
  for (const x of body.querySelectorAll('details')) if (wasOpen.has(x.dataset.k)) x.open = true;
}

// REVISAR PROYECTO (CEO auditor): evidencia real (git, pruebas, despliegue, tareas) + una ronda que la contrasta. El
// resultado se pide una vez por revisión (no en cada repintado) y sus prioridades se lanzan como objetivos normales.
const revCache = new Map(); // proyecto → { key, data }
function revisionPanel(c) {
  const r = c.revision;
  const key = r ? `${r.id}:${r.estado}` : 'none';
  const cached = revCache.get(c.id);
  if (r && r.estado !== 'EN_CURSO' && cached?.key !== key) {
    revCache.set(c.id, { key, data: null });
    void api.cmd('proyecto.revision', { proyecto: c.id }).then((x) => { if (x?.ok) { revCache.set(c.id, { key, data: x.data.revision }); paintDetail(true); } });
  }
  const res = cached?.key === key ? cached.data?.resultado : null;
  const L = (label, xs) => (xs?.length ? [h('p', { class: 'lbl' }, label), h('ul', { class: 'a-pend' }, xs.map((x) => h('li', {}, typeof x === 'object' ? `${x.que} → ${x.como} → ${x.resultado}` : x)))] : null);
  const launch = async (p, btn) => {
    const ok = await ask({ title: 'Lanzar como objetivo', ok: 'Lanzar', help: p.objetivo + (p.requiere_antonio ? '\n\nOjo: la revisión dice que necesita algo tuyo.' : '') });
    if (ok) await run('objetivo.iniciar', { proyecto: c.id, texto: p.objetivo }, 'Objetivo lanzado', btn);
  };
  return h('section', { class: 'panel' }, h('h4', {}, 'Revisar proyecto'),
    c.fuera?.commits ? h('p', { class: 'ln' }, h('b', {}, 'FUERA DE CEOPADRE'), ` ${c.fuera.commits} commit${c.fuera.commits === 1 ? '' : 's'} desde la última actualización del mapa (${when(c.fuera.desde)}): el mapa puede estar desfasado.`) : null,
    r ? h('p', { class: 'ln muted' }, `Última revisión: ${when(r.created_at)} · ${r.estado === 'EN_CURSO' ? 'en marcha' : r.estado.toLowerCase()}`) : h('p', { class: 'muted' }, 'Nunca revisado. La revisión mira el repositorio real (no sólo el mapa) y separa lo comprobado de lo declarado.'),
    res ? h('div', { class: 'result' }, h('p', { class: 'ln' }, h('b', {}, 'ESTADO'), ` ${res.estado}`), L('COMPROBADO', res.comprobado), L('DECLARADO SIN VERIFICAR', res.declarado_sin_verificar),
      L('CONTRADICHO', res.contradicho), L('BLOQUEOS', res.bloqueos), L('RIESGOS', res.riesgos), L('DESVIACIONES', res.desviaciones),
      res.prioridades?.length ? [h('p', { class: 'lbl' }, 'PRÓXIMAS PRIORIDADES'), h('ol', { class: 'a-steps' }, res.prioridades.map((p) => h('li', {}, p.objetivo.slice(0, 300), h('small', { class: 'muted' }, ` · ${p.motivo}${p.requiere_antonio ? ' · necesita algo tuyo' : ''}`),
        ' ', h('button', { class: 'btn ghost small', type: 'button', onclick: (e) => launch(p, e.currentTarget) }, 'Lanzar'))))] : null) : cached?.key === key && cached.data?.error ? h('p', { class: 'note' }, cached.data.error) : null,
    h('div', { class: 'a-acts' }, h('button', { class: 'btn primary small', type: 'button', disabled: r?.estado === 'EN_CURSO', onclick: async (e) => {
      const x = await ask({ title: `Revisar ${c.nombre}`, ok: 'Revisar', help: 'Primero CEOPadre recoge la evidencia sin IA (git, pruebas y despliegue declarados, tareas de Windows, historial); después una ronda del motor la contrasta en el repositorio, sin cambiar código ni datos, y actualiza el mapa con lo comprobado.',
        fields: [{ name: 'indicaciones', label: 'Algo en lo que fijarse (opcional)', type: 'textarea', required: false }] });
      if (x) await run('proyecto.revisar', { proyecto: c.id, indicaciones: x.indicaciones }, 'Revisión lanzada', e.currentTarget);
    } }, r?.estado === 'EN_CURSO' ? 'REVISIÓN EN MARCHA' : 'REVISAR PROYECTO')));
}

/** Parte superior: esquemática. */
function summaryPanel(c, d) {
  const [, label, tone] = STATES[c.estado] || ['⚪', c.estado, 'idle'];
  const hasJob = c.estado !== 'LIBRE';
  const modo = d.modo || c.modo || 'AUTO';
  const running = ['TRABAJANDO', 'SIN_ACTIVIDAD'].includes(c.estado);
  const [ahora, siguiente] = WAITING.includes(c.estado) ? waitLines(c) : [running && c.actividad ? `${c.actividad} · ${c.ahora || ''}` : c.ahora, c.siguiente];
  const ceo = d.ceo || {};
  const exec = (ceo.proveedores || []).find((x) => x.nombre === 'Claude ejecutor');
  const execText = exec && future(exec.hasta) ? `limitado hasta ${hhmm(exec.hasta)}` : 'disponible';
  const r = d.resultado;
  const long = (c.objetivo_len || 0) > (c.objetivo || '').length;
  const relPropia = hasJob ? relDe(d, c.trabajo)[0] : null;
  const continuan = hasJob ? (d.relaciones || []).filter((x) => x.principal.id === c.trabajo).length : 0;
  return h('section', { class: `panel sum m-${mood(c)}`, ...(hasJob && c.trabajo ? { id: `trabajo-${c.trabajo}`, tabindex: '-1' } : {}) },
    h('div', { class: 'sum-head' }, h('span', { class: `pill tone-${needsDecision(c) ? 'ask' : tone}` }, needsDecision(c) ? decisionLabel(c) : label),
      c.pendientes ? h('span', { class: 'chip' }, `Pendientes ${c.pendientes}`) : null,
      c.anadidos ? h('span', { class: 'chip' }, `Instrucciones sin incorporar ${c.anadidos}`) : null,
      hasJob && c.trabajo ? h('button', { class: 'btn ghost small', type: 'button', onclick: () => openCeo(`trabajo:${c.trabajo}`, ['ERROR', 'BLOQUEADO'].includes(c.estado) ? { pregunta: '¿Qué ha fallado y qué recomiendas?' } : {}) }, '💬 Consultar') : null),
    hasJob && c.estado !== 'CANCELADO' ? h('div', { class: 'sum-ceo' },
      seg(`modo-${c.trabajo}`, 'CEO', [['AUTO', 'AUTO', MODO_HELP.AUTO], ['MANUAL', 'MANUAL', MODO_HELP.MANUAL]], modo,
        (v) => run('trabajo.modo', { trabajo: c.trabajo, modo: v }, v)),
      h('small', { class: 'muted' }, MODO_HELP[modo])) : null,
    hasJob ? fold('ceo', `CEO: ${modo === 'MANUAL' ? 'Antonio' : ceo.actual || 'Codex'} · ${modo} · Sesión: ${d.sesion === 'NUEVA' ? 'nueva' : 'actual'} · Claude ejecutor: ${execText}`,
      h('ul', { class: 'kv' },
        ceo.motivo ? h('li', {}, `Motivo: ${ceo.motivo}`) : null,
        ceo.vuelve ? h('li', {}, `Codex vuelve a probarse: ${when(ceo.vuelve)}`) : null,
        (ceo.proveedores || []).map((x) => h('li', {}, `${x.nombre}: ${future(x.hasta) ? `limitado (${x.motivo}) hasta aprox. ${hhmm(x.hasta)}` : 'disponible'}`)))) : null,
    // V3.7: sesiones de Claude que el CEO gestiona solo (sólo informativo: no hay nada que hacer aquí).
    hasJob && d.sesiones ? fold('sesiones', `Sesiones de Claude: ${d.sesiones.total} · la actual lleva ${d.sesiones.rondas_actual} ronda(s)`,
      h('ul', { class: 'kv' },
        h('li', {}, `Contexto medido en su última llamada: ${d.sesiones.contexto ? `${fmt(d.sesiones.contexto)} tokens (con ${fmt(d.sesiones.limite)} se abre una sesión limpia)` : 'sin medir todavía'}`),
        d.sesiones.ceo ? h('li', {}, `Última decisión del CEO: ${d.sesiones.ceo}`) : null,
        d.sesiones.proxima ? h('li', {}, `Próxima ronda: ${d.sesiones.proxima}`) : null,
        d.sesiones.cambios.map((x) => h('li', {}, `${new Date(x.at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · sesión ${x.sesion} desde la ronda ${x.desde_ronda}: ${x.motivo}`)))) : null,
    hasJob ? [
      h('p', { class: 'lbl' }, 'OBJETIVO ACTUAL'),
      h('p', { class: 'sum-goal' }, c.objetivo),
      long || (c.objetivo || '').length > 180 ? h('button', { class: 'link', type: 'button', onclick: () => openGoal(c) }, 'Ver objetivo completo') : null,
      line('AHORA', ahora), line('SIGUIENTE', siguiente, 'next'),
      relPropia ? relacionLinea(c.id, relPropia) : null,
      continuan ? h('p', { class: 'ln rel' }, h('b', {}, 'RELACIONES'), ` ${continuan === 1 ? '1 solicitud relacionada continúa' : `${continuan} solicitudes relacionadas continúan`} en este trabajo: el detalle está en «Historial de trabajo».`) : null,
      c.detalle && (!running || c.estado === 'SIN_ACTIVIDAD') ? h('p', { class: 'note' }, c.detalle) : null,
    ] : h('p', { class: 'muted' }, 'Sin objetivo todavía.'),
    jobDecision(c),
    r ? h('div', { class: 'result' }, h('p', { class: 'lbl' }, `ÚLTIMO RESULTADO · ronda ${r.ronda} · ${r.estado}`),
      h('ul', {}, r.puntos.map((x) => h('li', { class: `r-${x.tipo}` }, h('i', { 'aria-hidden': 'true' }, MARK[x.tipo] || '·'), ' ', x.texto))),
      h('div', { class: 'result-act' },
        h('button', { class: 'link', type: 'button', onclick: () => viewReport(c.trabajo, r.ronda) }, 'Ver informe completo'),
        h('button', { class: 'link icon-text', type: 'button', 'aria-label': 'Copiar informe completo', title: 'Copiar informe completo',
          onclick: (e) => copiarInformeCompleto(c.trabajo, null, e.currentTarget) }, svg('copy'), 'Copiar'))) : null,
    h('div', { class: 'actions' }, buttonsFor(c).filter((b) => b && b.getAttribute('aria-label') !== `Detalles de ${c.nombre}`)),
    // Lo técnico del motor (proveedores, autonomía, diagnóstico), plegado: a mano cuando hace falta, sin ocupar la cabecera.
    hasJob ? h('details', { class: 'fold motor', 'data-k': 'motor' }, h('summary', {}, 'Motor y diagnóstico'), autonomiaFold(d.autonomia), diagnosticoFold(d.diagnostico)) : null);
}

/** DIRECCIÓN DEL PROYECTO: objetivo, situación, conseguido, pendiente, comprobado, problemas y recomendaciones del CEO.
 *  Sólo junta lo que ya existe: el mapa (canon), el objetivo en curso y la última revisión. Lo que falta se dice. */
// Etapas de la conciliación con lo hecho fuera de CEOPadre (V3.5): se ven siempre, con su motivo.
const CONC = { DETECTADO: ['Cambios detectados fuera de CEOPadre', 'warn'], ANALIZANDO: ['Analizando los cambios', 'work'], ANALIZADO: ['Analizado, sin comprobar', 'warn'],
  VERIFICADO: ['Verificado; falta incorporarlo al mapa', 'warn'], INCORPORADO: ['Mapa al día con lo comprobado', 'ok'], AL_DIA: ['Mapa al día', 'ok'] };
function concChip(c) {
  const k = c.conciliacion;
  if (!k) return null;
  const [t, tone] = CONC[k.etapa] || [k.etapa, 'idle'];
  return h('p', { class: `conc conc-${tone}` }, h('b', {}, t), k.detalle && !k.detalle.startsWith(t) ? ` · ${k.detalle}` : k.detalle ? k.detalle.slice(t.length) : '', k.updated_at ? h('small', { class: 'muted' }, ` (${when(k.updated_at)})`) : null);
}
function direccionPanel(c, d) {
  const m = d.mapa && !d.mapa.error ? d.mapa : null;
  const e = m?.estado || { hecho: [], en_curso: [], falta: [], bloqueado: [] };
  const rev = revCache.get(c.id)?.data?.resultado || null;
  const txt = (x) => (typeof x === 'object' ? x.text || `${x.que} → ${x.resultado}` : x);
  const verif = e.hecho.filter((x) => /VERIFIC|COMPROB/i.test(x.evidence || ''));
  const comprobado = [...(rev?.comprobado || []).map((x) => `${x.que}: ${x.resultado}`), ...verif.map(txt)];
  const problemas = [...e.bloqueado.map(txt), ...(rev?.bloqueos || []), ...(rev?.contradicho || []),
    ['BLOQUEADO', 'ERROR'].includes(c.estado) && c.detalle ? c.detalle : null].filter(Boolean);
  const recos = [...(rev?.prioridades || []).slice(0, 3).map((p) => `${p.objetivo}${p.requiere_antonio ? ' (necesita algo tuyo)' : ''}`),
    c.siguiente && !['LIBRE', 'TERMINADO', 'CANCELADO'].includes(c.estado) ? `Siguiente paso: ${c.siguiente}` : null].filter(Boolean);
  const box = (t, items, empty, cls = '') => h('div', { class: `dir-box ${cls}` }, h('p', { class: 'lbl' }, `${t}${items.length ? ` · ${items.length}` : ''}`),
    items.length ? h('ul', { class: 'mlist' }, items.slice(0, 4).map((x) => h('li', {}, String(x).slice(0, 220))), items.length > 4 ? h('li', { class: 'more' }, `+${items.length - 4} más (mapa completo)`) : null)
      : h('p', { class: 'muted small' }, empty));
  const hasJob = !['LIBRE', 'CANCELADO'].includes(c.estado);
  const vivo = hasJob && c.estado !== 'TERMINADO';
  const prio = rev?.prioridades?.[0];
  // «Continúa con la siguiente prioridad»: la primera de la última revisión, o que el CEO la deduzca del mapa y la revisión.
  const seguir = async (b) => {
    const texto = prio ? prio.objetivo : 'Continúa con la siguiente prioridad de este proyecto según su mapa, lo pendiente y su última revisión. Antes de empezar, comprueba el estado real; verifica cada paso y no repitas lo ya hecho.';
    const ok = await ask({ title: 'Continuar con la siguiente prioridad', ok: 'Continuar', help: `${prio ? `Según la última revisión: «${prio.objetivo.slice(0, 300)}».` : 'El CEO elegirá la siguiente prioridad a partir del mapa y la última revisión.'}${vivo ? ' Ya hay un objetivo en marcha: éste esperará en cola.' : ''}` });
    if (ok) await run('objetivo.iniciar', { proyecto: c.id, texto }, 'Objetivo lanzado', b);
  };
  // «Quiero cambiar este objetivo»: con uno en marcha se corrige ESE objetivo (añadido, sin empezar de cero); si no, uno nuevo.
  const cambiar = (b) => (vivo ? actions.add(c, b) : actions.goal(c, b));
  return h('section', { class: 'panel dir', 'aria-labelledby': 'h-dir' },
    h('header', { class: 'dir-head' }, h('h4', { id: 'h-dir' }, 'Dirección del proyecto'),
      c.fuera?.commits || c.fuera?.archivos ? h('small', { class: 'muted' }, `fuera de CEOPadre: ${[c.fuera.commits && `${c.fuera.commits} commit${c.fuera.commits === 1 ? '' : 's'}`, c.fuera.archivos && `${c.fuera.archivos} archivo${c.fuera.archivos === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}`) : null),
    h('div', { class: 'dir-top' },
      h('div', {}, h('p', { class: 'lbl' }, 'OBJETIVO'), h('p', { class: 'dir-mission' }, m?.mision || m?.definicion?.resumen || 'Sin definir todavía: «Revisar proyecto» lo propone a partir del repositorio real.'),
        vivo ? h('small', { class: 'muted' }, `Ahora: ${cleanGoal(c.objetivo)}`) : null),
      h('div', {}, h('p', { class: 'lbl' }, 'SITUACIÓN'), h('p', {}, rev?.estado || c.ahora || (hasJob ? MOOD_LABEL[c.estado] : 'Sin objetivo en curso')),
        rev ? h('small', { class: 'muted' }, 'según la última revisión') : null)),
    // V3.5 · la ficha completa: realizado ≠ verificado ≠ publicado; decisiones vigentes; fecha y fuentes de la última revisión.
    concChip(c),
    h('div', { class: 'dir-grid' },
      box('REALIZADO', e.hecho.map(txt), 'Nada registrado todavía.'),
      box('VERIFICADO', comprobado, 'Nada comprobado todavía.', 'ok'),
      box('PUBLICADO', rev?.publicado || [], 'Nada confirmado en producción todavía.', 'ok'),
      box('TRABAJANDO', vivo ? [`${cleanGoal(c.objetivo)}${c.actividad ? ` · ${c.actividad}` : ''}`] : [], c.pausado ? 'Proyecto en pausa.' : 'Nada en marcha ahora.', 'reco'),
      box('PENDIENTE', [...e.en_curso.map(txt), ...e.falta.map(txt), ...(rev?.pendiente || [])], 'Nada pendiente registrado.'),
      box('PENDIENTE DE VERIFICAR', [...(c.conciliacion?.pendiente || []), ...(rev?.declarado_sin_verificar || [])], 'Nada.', 'warn'),
      box('PROBLEMAS', problemas, 'Ninguno registrado.', 'bad'),
      box('DECISIONES VIGENTES', (m?.decisiones || []).map((x) => `${x.texto}${x.fecha ? ` (${x.fecha})` : ''}${x.protegida ? ' 🔒' : ''}`), 'Ninguna registrada.'),
      box('SIGUIENTES PRIORIDADES', recos, 'Sin propuesta todavía: la conciliación o «Revisar proyecto» las propone.', 'reco')),
    h('p', { class: 'muted small dir-src' }, `Última revisión: ${revCache.get(c.id)?.data?.fin ? when(revCache.get(c.id).data.fin) : 'nunca'} · mapa actualizado: ${m?.actualizado ? when(m.actualizado) : '—'}${m?.fuentes?.length ? ` · fuentes: ${m.fuentes.slice(0, 4).join(', ')}` : ''}${revCache.get(c.id)?.data?.evidencia?.git?.ultimo_commit ? ` · git ${revCache.get(c.id).data.evidencia.git.ultimo_commit.hash}` : ''}`),
    h('div', { class: 'a-acts' },
      h('button', { class: 'btn primary', type: 'button', onclick: (e2) => seguir(e2.currentTarget) }, 'Continúa con la siguiente prioridad'),
      h('button', { class: 'btn ghost', type: 'button', onclick: (e2) => cambiar(e2.currentTarget) }, 'Quiero cambiar este objetivo'),
      c.pausado ? h('button', { class: 'btn primary small', type: 'button', onclick: (e2) => run('proyecto.reanudar', { proyecto: c.id }, 'Proyecto reanudado', e2.currentTarget) }, '▶ Continuar el proyecto')
        : h('button', { class: 'btn ghost small', type: 'button', title: 'Pausa TODO el proyecto: no empieza nada en él (ni horarios) y lo que trabaja se detiene sin perder lo hecho', onclick: async (e2) => {
          const b = e2.currentTarget;
          if (await ask({ title: `¿Pausar todo ${c.nombre}?`, help: 'Nada nuevo empezará en este proyecto (ni objetivos, ni horarios, ni objetivos de negocio) y lo que esté trabajando se detiene en un punto seguro. «Continuar el proyecto» lo retoma donde se quedó.', ok: 'Pausar el proyecto' })) await run('proyecto.pausar', { proyecto: c.id }, 'Proyecto en pausa', b);
        } }, '⏸ Pausar el proyecto'),
      c.conciliacion?.etapa === 'DETECTADO' ? h('button', { class: 'btn ghost small', type: 'button', onclick: (e2) => run('proyecto.conciliar', { proyecto: c.id }, 'Conciliando', e2.currentTarget) }, 'Conciliar ahora') : null,
      vivo ? h('button', { class: 'btn ghost small', type: 'button', onclick: (e2) => actions.instruct(c, e2.currentTarget) }, 'Dar una instrucción') : null,
      h('button', { class: 'btn ghost small', type: 'button', onclick: () => openCeo(`proyecto:${c.id}`) }, '💬 Consultar'),
      m ? h('button', { class: 'btn ghost small', type: 'button', onclick: () => { $('#map-title').textContent = `Mapa · ${c.nombre}`; paintMap(d.mapa, (id, que, b) => run(`canon.${que}`, { proyecto: c.id, id }, 'Hecho', b), (ref, b) => actions.consult(c, ref, b)); $('#map').showModal(); } }, 'Ver mapa completo') : null));
}

// Diagnóstico del objetivo (plegado): por qué está como está, sin abrir logs.
function diagnosticoFold(g) {
  if (!g) return null;
  const p = g.proceso, u = g.ultima_transicion;
  return fold('diagnostico', `Diagnóstico: ${g.estado} · bloquea: ${g.bloquea} · ${g.autorecuperable ? 'se recupera solo' : 'necesita a Antonio'}`,
    h('ul', { class: 'kv' },
      h('li', {}, `Proceso: ${p ? `${p.tipo} pid ${p.pid} (${p.vivo ? 'vivo' : 'muerto'}) desde ${when(p.desde)}${p.tareas_fondo ? ` · ${p.tareas_fondo} tarea(s) en segundo plano` : ''}` : 'ninguno'} · bucle ${g.bucle ? 'activo' : 'parado'} · paso ${g.paso}`),
      h('li', {}, `Última actividad: ${g.ultima_actividad ? when(g.ultima_actividad) : '—'}${g.actividad ? ` (${g.actividad})` : ''}`),
      u ? h('li', {}, `Última transición: ${u.estado}/${u.step} ${when(u.at)}${u.detalle ? ` — ${u.detalle}` : ''}`) : null,
      h('li', {}, `Reintentos: ${g.reintentos}`),
      (g.esperas || []).map((e) => h('li', {}, `Espera #${e.id}: ${e.descripcion} · próxima comprobación ${e.proxima ? when(e.proxima) : 'ya'}${e.error ? ` · error: ${e.error}` : ''}`))));
}

// Métricas de autonomía de CEOPadre (todas las carpetas; las recalcula el servidor solo). Antes/después de V2.7.
function autonomiaFold(a) {
  if (!a?.despues) return null;
  const x = a.despues, b = a.antes || {};
  const pct = (v) => (v == null ? '—' : `${v} %`);
  const fila = (k, t) => h('li', {}, `${t}: ${k === 'pct_terminados_sin_antonio' ? pct(x[k]) : x[k] ?? '—'} (antes ${k === 'pct_terminados_sin_antonio' ? pct(b[k]) : b[k] ?? '—'})`);
  return fold('autonomia', `Autonomía desde V2.7: ${x.dudas_resueltas_ceo ?? '—'} dudas resueltas por el CEO · ${x.dudas_escaladas_antonio ?? '—'} te las pasó a ti · ${x.intervenciones_por_objetivo ?? '—'} intervenciones/objetivo`,
    h('ul', { class: 'kv' },
      fila('objetivos', 'Objetivos'), fila('terminados', 'Terminados'), fila('dudas_resueltas_ceo', 'Dudas resueltas por el CEO'),
      fila('dudas_escaladas_antonio', 'Dudas que te pasó a ti'), fila('pct_terminados_sin_antonio', 'Terminados sin intervenir tú'),
      fila('intervenciones_por_objetivo', 'Intervenciones tuyas por objetivo'),
      h('li', { class: 'muted' }, a.muestra_suficiente ? `Actualizado ${when(a.generado)}` : `Muestra insuficiente (${x.terminados}/${a.muestra_minima} terminados): aún no se compara · actualizado ${when(a.generado)}`)));
}

async function openGoal(c) {
  if ((c.objetivo_len || 0) <= (c.objetivo || '').length) return view('Objetivo completo', c.objetivo);
  const r = await api.cmd('trabajo.objetivo', { trabajo: c.trabajo });
  if (r?.ok) view('Objetivo completo', r.data.texto); else toast(r?.error || 'No se pudo leer el objetivo', 'bad');
}

/** Escribir + pendientes (orden de creación; sólo un extracto de cada uno). */
// Estado REAL de una orden (src/commands.js vistaOrden): nunca «enviada» si sólo está guardada.
const ADD_STATE = { PENDIENTE: 'Guardada · aún no ha llegado', ENTREGADO: 'Enviada al ejecutor · sin acuse todavía', RECIBIDO: 'Recibida · el ejecutor la está atendiendo',
  INCORPORADO: 'Incorporada' };
/** En la tarjeta: la orden más antigua sin incorporar, con su estado y, si aún no ha llegado, el porqué. */
function ordenLinea(c) {
  const o = c.orden;
  if (!o) return h('p', { class: 'ln muted' }, h('b', {}, 'INSTRUCCIÓN'), ` ${c.anadidos} sin incorporar todavía`);
  const est = { GUARDADA: 'guardada, aún no ha llegado', ENVIADA: 'enviada al ejecutor, sin acuse todavía', RECIBIDA: 'recibida: el ejecutor la está atendiendo' }[o.fase] || o.fase.toLowerCase();
  return h('p', { class: `ln ${o.fase === 'GUARDADA' ? 'warn' : 'muted'}`, title: o.extracto },
    h('b', {}, `INSTRUCCIÓN #${o.n}`), ` ${est} (${ago(o.recibido || o.creado)})${o.motivo ? ` · ${o.motivo}` : ''}${c.anadidos > 1 ? ` · ${c.anadidos - 1} más` : ''}`);
}
function writePanel(c, d) {
  const hasJob = !['LIBRE', 'CANCELADO'].includes(c.estado);
  const canAdd = hasJob && c.estado !== 'TERMINADO';
  const open = (e) => (hasJob ? actions.instruct(c, e.currentTarget) : actions.goal(c, e.currentTarget));
  const pend = d.pendientes || [];
  const adds = d.anadidos || [];
  return h('section', { class: 'panel write' },
    canAdd ? h('button', { class: 'write-btn add', type: 'button', onclick: (e) => actions.add(c, e.currentTarget) },
      h('b', {}, 'Enviar instrucción ahora…'), h('small', { class: 'muted' }, 'Una orden para este trabajo: le llega al ejecutor en cuanto pueda atenderla, sin crear otro objetivo')) : null,
    canAdd && c.meta_id ? h('button', { class: 'write-btn', type: 'button', onclick: (e) => actions.tarea(c, e.currentTarget) },
      h('b', {}, 'Añadir tarea al objetivo…'), h('small', { class: 'muted' }, 'Amplía su hoja de ruta; se planifica, no se ejecuta en este instante')) : null,
    h('button', { class: 'write-btn', type: 'button', onclick: open }, hasJob ? 'Mensaje para la próxima ronda o prompt directo…' : 'Escribir un objetivo nuevo…'),
    adds.length ? [h('p', { class: 'lbl' }, `Instrucciones enviadas (${adds.length})`),
      h('ol', { class: 'pend' }, adds.map((a) => h('li', {},
        h('div', { class: 'pend-tags' }, h('span', { class: 'tag' }, `#${a.n}`),
          h('span', { class: `tag ${a.estado === 'INCORPORADO' ? 'done' : 'direct'}` }, `${ADD_STATE[a.estado] || a.estado}${a.estado === 'INCORPORADO' && a.ronda ? ` · ronda ${a.ronda}` : ''}`),
          h('small', { class: 'muted' }, ago(a.creado))),
        a.motivo ? h('p', { class: 'ln warn' }, a.motivo) : null,
        h('p', { class: 'pend-text' }, a.extracto, a.chars > a.extracto.length ? '…' : ''))))] : null,
    pend.length ? [h('p', { class: 'lbl' }, `Instrucciones pendientes (${pend.length})`),
      pendList(pend, (p) => [iconBtn('edit', 'Editar pendiente', () => editPending(p)), iconBtn('trash', 'Eliminar pendiente', (e) => deletePending(p, e.currentTarget), 'danger')])]
      : null);
}
/** Pendientes en su orden (sólo extracto); `acts(p)` = sus botones. */
const pendList = (pend, acts) => h('ol', { class: 'pend' }, pend.map((p) => h('li', {},
  h('div', { class: 'pend-tags' }, h('span', { class: `tag ${p.tipo === 'DIRECTO' ? 'direct' : ''}` }, TIPO[p.tipo] || p.tipo),
    h('span', { class: 'tag' }, p.sesion === 'NUEVA' ? 'NUEVA SESIÓN' : 'CONTINUAR'), h('small', { class: 'muted' }, `${fmt(p.chars)} car.`)),
  h('p', { class: 'pend-text' }, p.extracto),
  h('div', { class: 'pend-act' }, ...acts(p)))));

async function editPending(p, trabajo = detailCache?.d?.trabajo?.trabajo) {
  const r = await api.cmd('pendiente.leer', { id: p.id });
  if (!r?.ok) { toast(r?.error || 'No se pudo leer', 'bad'); return; }
  if (r.data.consumida) { toast('Ya se entregó (CONSUMIDA): no se puede editar', 'bad'); await refresh(); return; }
  const v = await compose({ title: 'Editar pendiente', text: r.data.texto, tipo: r.data.tipo, sesion: r.data.sesion, ok: 'Guardar', trabajo });
  if (v) await run('pendiente.editar', { id: p.id, texto: v.texto, tipo: v.tipo, sesion: v.sesion }, 'Pendiente actualizado');
}
async function deletePending(p, b) {
  const ok = await ask({ title: '¿Eliminar este pendiente?', help: `«${p.extracto.slice(0, 120)}${p.chars > 120 ? '…' : ''}» no se enviará.`, ok: 'Eliminar', danger: true });
  if (ok) await run('pendiente.eliminar', { id: p.id }, 'Pendiente eliminado', b);
}

/**
 * ESPERANDO UNA CONDICIÓN (monitorizado): qué se espera, cómo se comprueba, si su monitor vive y cuándo se miró por última
 * vez. Antonio puede comprobar ya, darla por cumplida, reactivar el objetivo o cancelarlo (el monitor sigue si no lo marca).
 */
function esperasPanel(c, d) {
  const list = (d.esperas || []).filter((x) => x.estado === 'ESPERANDO_CONDICION' || x.esperas.some((e) => e.estado === 'ACTIVA'));
  if (!list.length) return null;
  const B = (label, op, params, cls = '') => h('button', { class: `btn small ${cls}`, type: 'button', onclick: (e) => run(op, params, label, e.currentTarget) }, label);
  return h('section', { class: 'panel waits m-wait' }, h('h4', {}, `En espera (${list.length})`),
    list.map((x) => h('div', { class: 'wait-item' },
      h('p', { class: 'ln goal', title: x.objetivo }, x.objetivo),
      x.esperas.filter((e) => e.estado === 'ACTIVA').map((e) => h('div', { class: 'wait-cond' },
        line(e.interna ? 'SIGUE SOLO' : 'QUÉ SE ESPERA', e.descripcion),
        h('p', { class: 'ln muted' }, `Comprobada ${e.comprobada ? ago(e.comprobada) : 'aún no'} · cada ${Math.round(e.cada_s / 60) || 1} min · hasta ${when(e.hasta)}`),
        e.monitor ? h('p', { class: `ln ${e.monitor.vivo ? 'muted' : 'note'}` }, `Monitor pid ${e.monitor.pid}: ${e.monitor.vivo ? 'vivo' : `caído${e.monitor.relanzable ? ' (se relanza solo)' : ''}`}`) : null,
        e.error ? h('p', { class: 'ln muted' }, e.error) : null,
        h('div', { class: 'row' }, B('Comprobar ahora', 'espera.comprobar', { id: e.id }), B('Dar por cumplida', 'espera.resolver', { id: e.id, resultado: 'CUMPLIDA' })))),
      h('div', { class: 'row' },
        x.estado === 'ESPERANDO_CONDICION' ? B('Reactivar ahora', 'trabajo.reanudar', { trabajo: x.trabajo }) : null,
        x.estado === 'ESPERANDO_CONDICION' ? h('button', { class: 'btn small danger', type: 'button',
          onclick: (e) => actions.cancel(c, e.currentTarget, x.trabajo, x.esperas.some((w) => w.monitor)) }, 'Cancelar objetivo') : null))));
}

/** Historial de rondas: siempre visible, cada ronda plegada. */
// T3 (00890417): RELACIONES entre trabajos (src/relaciones.js, eventos de T1). La causa tal como se registró y un enlace real
// (?proyecto=&trabajo=) al trabajo principal que continúa: abre el proyecto y lleva el foco a su ficha. Nada nuevo que pulsar.
const relDe = (d, trabajo) => (d.relaciones || []).filter((r) => r.solicitud.id === trabajo);
const relTexto = (t) => `«${one(t.objetivo || 'trabajo sin título', 70)}»`;
function enlaceTrabajo(pid, t, texto) {
  return h('a', { class: 'link rel-link', href: `?proyecto=${encodeURIComponent(pid)}&trabajo=${encodeURIComponent(t.id)}`,
    onclick: (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return; e.preventDefault(); void irATrabajo(pid, t.id); } }, texto);
}
function relacionLinea(pid, r) {
  return h('p', { class: 'ln rel', 'data-rel': r.tipo }, h('span', { class: `a-chip t-${r.tono}` }, r.etiqueta), ' ', r.causa, '. ',
    enlaceTrabajo(pid, r.principal, `Ir al trabajo principal ${relTexto(r.principal)}`));
}
function relacionItem(pid, r) {
  return h('li', { 'data-rel': r.tipo }, h('time', { datetime: r.at }, when(r.at)), ' ', h('span', { class: `a-chip t-${r.tono}` }, r.etiqueta), ' ',
    r.solicitud.existe ? relTexto(r.solicitud) : 'Una solicitud que no se creó', ' → continúa en ', enlaceTrabajo(pid, r.principal, relTexto(r.principal)),
    h('small', { class: 'muted' }, ` · ${r.causa} · ${r.origen}${r.veces > 1 ? ` · ${r.veces} veces` : ''}`));
}
async function irATrabajo(pid, jid, push = true) {
  if (push) navPush({ proyecto: pid, trabajo: jid });
  if (openId !== pid) { openId = pid; show('p-detail'); window.scrollTo(0, 0); }
  await paintDetail(true);
  const el = document.getElementById(`trabajo-${jid}`);
  if (!el) return;
  const fold = el.closest('details');
  if (fold) fold.open = true;
  el.scrollIntoView({ block: 'start' });
  el.focus({ preventScroll: true });
}
function roundsPanel(d) {
  const rels = d.relaciones || [];
  return h('section', { class: 'panel' }, h('h4', {}, `Historial de trabajo (${d.rondas?.length || 0} pasos)`),
    // T3 (00890417): historial de relaciones (agrupado, absorbido, sustituido, duplicado, en revisión) con su causa y el principal.
    rels.length ? fold('relaciones', `Relaciones con otros trabajos (${rels.length})`,
      h('ol', { class: 'notes rel-hist' }, rels.map((r) => relacionItem(d.proyecto?.id, r)))) : null,
    // F2: las 20 últimas acciones con su hora, PLEGADAS (sólo el PC las tiene: nunca suben a Supabase).
    d.acciones?.length ? fold('acciones', `Últimas acciones con hora (${d.acciones.length})`,
      h('ol', { class: 'notes acciones' }, d.acciones.map((a) => h('li', {}, h('time', { datetime: a.at }, when(a.at)), ' ', a.texto)))) : null,
    ...(d.rondas?.length ? d.rondas.map((r) => roundItem(r, d.trabajo?.trabajo)) : [h('p', { class: 'muted' }, 'Todavía no ha trabajado en este objetivo.')]));
}

/** Todo lo técnico, plegado: consumo, lecciones, mensajes, objetivos anteriores y la carpeta. */
function techPanel(c, d) {
  const m = d.metricas;
  const lessons = d.lecciones || [];
  return h('section', { class: 'panel folds' },
    m ? fold('consumo', '📊 Consumo', h('ul', { class: 'kv' },
      h('li', {}, `Rondas: ${m.rondas}`),
      h('li', {}, `Decisiones CEO: ${m.codex.n ?? 0}${Object.keys(m.decisiones_por_ceo || {}).length ? ` (${Object.entries(m.decisiones_por_ceo).map(([k, v]) => `${k} ${v}`).join(' · ')})` : ''} · entrada ${fmt(m.codex.ent)} car. / ${fmt(m.codex.tin)} tokens (${fmt(m.codex.tcache)} en caché) · salida ${fmt(m.codex.sal)} car. / ${fmt(m.codex.tout)} tokens`),
      h('li', {}, `Encargos a Claude: ${m.claude.n ?? 0} · prompts ${fmt(m.claude.ent)} car. · tokens salida ${fmt(m.claude.tout)}`),
      h('li', {}, `Mayor entrada al CEO: ${fmt(m.codex.max_ent)} car. · informes antiguos reenviados: ${m.codex.informes_antiguos}`),
      h('li', {}, `Intervenciones de Antonio: ${m.intervenciones_antonio}`),
      h('li', {}, `Fallos/reintentos: ${(m.codex.fallos ?? 0) + (m.claude.fallos ?? 0)}`),
      h('li', {}, `Duración: ${Math.round(m.duracion_s / 60)} min`))) : null,
    lessons.length ? fold('lecciones', `Lecciones (${lessons.length})`, lessons.map(lessonItem)) : null,
    d.notas?.length ? fold('notas', `Mensajes y avisos (${d.notas.length})`,
      h('ul', { class: 'notes' }, d.notas.map((n) => h('li', {}, h('b', {}, n.kind === 'instruccion' ? `${TIPO[n.tipo] || n.tipo} · CONSUMIDA` : n.kind), ' ',
        n.text, n.chars > n.text.length ? '…' : '')))) : null,
    d.trabajos?.length > 1 ? fold('objetivos', `Objetivos de este proyecto (${d.trabajos.length})`,
      h('ul', { class: 'notes' }, d.trabajos.map((t) => { const r = relDe(d, t.id)[0];
        return h('li', t.id === c.trabajo ? {} : { id: `trabajo-${t.id}`, tabindex: '-1' }, h('b', {}, (STATES[t.estado] || [])[1] || t.estado), ' · ', t.objetivo, ' ',
          h('button', { class: 'link', type: 'button', onclick: () => openCeo(`trabajo:${t.id}`) }, 'Consultar'),
          r ? [' · ', h('span', { class: `a-chip t-${r.tono}` }, r.etiqueta), ' ', enlaceTrabajo(c.id, r.principal, 'Ir al trabajo principal')] : null); }))) : null,
    fold('proyecto', c.tipo === 'GESTION' ? 'Gestión' : 'Proyecto',
      h('p', { class: 'mono' }, d.proyecto?.ruta || c.ruta),
      c.componentes?.length ? h('p', { class: 'ln' }, h('b', {}, 'COMPONENTES'), ' ', c.componentes.join(' · ')) : null,
      h('div', { class: 'row' }, iconBtn('unlink', 'Quitar de CEOPadre', (e) => unlink(c, e.currentTarget), 'danger'))));
}

function roundItem(r, trabajo) {
  const list = (label, items) => (items?.length ? `${label}:\n${items.map((x) => `- ${x}`).join('\n')}` : '');
  const body = [list('Claude hizo', r.hecho), list('Claude comprobó', r.comprobado), list('SIN COMPROBAR', r.no_comprobado),
    list('Pendiente', r.pendiente), list('Problemas', r.problemas), r.cambio_de_alcance ? `Cambio de alcance: ${r.cambio_de_alcance}` : '',
    r.sin_formato ? '(Claude no devolvió el informe con formato)' : '', r.origen === 'ANTONIO' ? 'Mensaje literal de Antonio: sin revisión del CEO' : r.codex_decidio ? `${r.ceo || 'Codex'} decidió → ${r.codex_decidio}` : 'El CEO aún no ha decidido']
    .filter(Boolean).join('\n\n');
  const failed = String(r.estado).startsWith('FALLO');
  return h('details', { class: `round ${failed ? 'failed' : ''}`, 'data-k': `r-${r.ronda}-${r.fin}` },
    h('summary', {}, h('b', {}, `RONDA ${r.ronda} · ${r.estado}`),
      r.no_comprobado?.length ? h('em', {}, ` · sin comprobar: ${r.no_comprobado.length}`) : null, h('small', {}, ` ${ago(r.fin)}`)),
    h('pre', { class: 'prompt' }, `${r.origen === 'ANTONIO' ? 'Antonio envió (literal)' : 'El CEO pidió'}:\n${r.codex_pidio}`),
    h('pre', {}, body),
    failed || String(r.estado).startsWith('INTERRUMPIDA') || !trabajo ? null : h('button', { class: 'link', type: 'button', onclick: () => viewReport(trabajo, r.ronda) }, 'Ver informe completo'));
}

function lessonItem(l) {
  const B = (label, op, extra = {}) => h('button', { class: 'btn small', onclick: (e) => run(op, { id: l.id, ...extra }, label, e.currentTarget) }, label);
  return h('div', { class: 'lesson' }, h('p', {}, l.text), h('small', { class: 'muted' }, `${l.estado} · ${l.scope}`),
    l.estado === 'candidata' ? h('div', { class: 'row' }, B('Promover al proyecto', 'leccion.promover'), B('Promover a global', 'leccion.promover', { ambito: 'global' }), B('Rechazar', 'leccion.rechazar')) : null);
}

// ------------------------------------------------------------------ arranque

$('#d-back').addEventListener('click', () => { openId = null; navPush({}); show('p-list'); }); // 13-11: limpia ?proyecto= (recargar no lo reabre)
$('#viewer-copy').prepend(svg('copy'));
$('#viewer-copy').addEventListener('click', (e) => viewerSrc && copiarInformeCompleto(viewerSrc.trabajo, viewerSrc.ronda, e.currentTarget));
$('#cmp-paste').prepend(svg('paste'));
$('#b-create-project').addEventListener('click', (e) => createFolder('proyecto.nuevo', 'proyecto', 'E:\\ECOAPP', e.currentTarget));
// QUITAR = desvincular. CEOPadre no tiene ninguna función que borre carpetas.
async function unlink(c, btn) {
  const ok = await ask({ title: `¿Quitar ${c.nombre} de CEOPadre?`, ok: 'Sí, quitar', danger: true,
    help: 'Se quitará de CEOPadre. La carpeta y todos sus archivos permanecerán intactos. El historial se conserva y podrás volver a vincularlo cuando quieras.' });
  if (ok && await run('proyecto.desvincular', { proyecto: c.id, confirmar: true }, 'Quitado de CEOPadre', btn) && openId) { openId = null; show('p-list'); }
}

// ------------------------------------------------------------------ vincular proyecto
// Vincular = decirle a CEOPadre qué carpeta EXISTENTE es un proyecto. En el PC: selector de carpetas de
// Windows o lista detectada. En el móvil: sólo la lista que detecta el PC (nunca rutas escritas).

let linkTarget = null; // { ruta, nombre, candidato? }
const linkStatus = (t) => { $('#link-status').textContent = t; };

function linkConfirm(target) {
  linkTarget = target;
  $('#link-name').value = target.nombre;
  $('#link-path').textContent = target.ruta;
  $('#link-main').hidden = true;
  $('#link-confirm').hidden = false;
  $('#link-name').focus();
}

function linkBack() { linkTarget = null; $('#link-confirm').hidden = true; $('#link-main').hidden = false; }

async function linkLoad(refresh, tries = 0) {
  if (!tries) { linkStatus(refresh ? 'Buscando proyectos…' : 'Cargando…'); $('#link-list').textContent = ''; }
  const r = await api.cmd('proyecto.candidatos', { actualizar: refresh });
  if (!r?.ok) { linkStatus(r?.error || 'No se pudo consultar el PC'); return; }
  const c = r.data;
  if (c.buscando && tries < 20) { linkStatus('Buscando proyectos…'); setTimeout(() => linkLoad(false, tries + 1), 1500); return; }
  const ul = $('#link-list');
  ul.replaceChildren(...c.lista.map((x) => h('li', {},
    h('div', { class: 'cand-text' }, h('b', {}, x.nombre), h('small', { class: 'mono' }, x.ruta),
      x.componentes?.length ? h('small', {}, `Componentes: ${x.componentes.join(', ')}`) : null),
    h('button', { class: 'btn small', onclick: () => linkConfirm({ ruta: x.ruta, nombre: x.nombre, candidato: x.id }) }, 'Vincular'))));
  linkStatus(c.lista.length
    ? `${c.lista.length} sin vincular en ${c.raices.join(', ')}${c.actualizado ? ` · buscado ${ago(c.actualizado)}` : ''}`
    : `No hay proyectos sin vincular en ${c.raices.join(', ')}.`);
}

async function openLink() {
  const dlg = $('#link');
  linkBack();
  $('#link-pick').hidden = !LOCAL; // el selector de carpetas sólo tiene sentido delante del PC
  const offline = !LOCAL && !data.pc.online;
  $('#link-offline').hidden = !offline;
  $('#link-refresh').disabled = offline;
  $('#link-list').textContent = '';
  linkStatus('');
  dlg.showModal();
  if (!offline) await linkLoad(false);
}

$('#b-new-project').addEventListener('click', openLink);
$('#link-close').addEventListener('click', () => $('#link').close());
$('#link-back').addEventListener('click', linkBack);
$('#link-refresh').addEventListener('click', () => linkLoad(true));
$('#link-pick').addEventListener('click', async (e) => {
  const b = e.currentTarget;
  b.disabled = true;
  linkStatus('Se ha abierto el selector de carpetas de Windows en el PC…');
  try {
    const r = await api.cmd('proyecto.elegir_carpeta', {});
    if (!r?.ok) { linkStatus(r?.error || 'No se pudo abrir el selector'); return; }
    if (r.data.cancelado) { linkStatus('No se eligió ninguna carpeta.'); return; }
    if (r.data.ya_vinculado) { linkStatus(`${r.data.ruta} ya está vinculada.`); return; }
    linkStatus('');
    linkConfirm({ ruta: r.data.ruta, nombre: r.data.nombre });
  } finally { b.disabled = false; }
});
$('#link-ok').addEventListener('click', async (e) => {
  const nombre = $('#link-name').value.trim();
  if (!nombre) { $('#link-name').focus(); return; }
  const t = linkTarget;
  const ok = await run(t.candidato ? 'proyecto.vincular' : 'proyecto.crear',
    t.candidato ? { candidato: t.candidato, nombre } : { nombre, ruta: t.ruta }, 'Proyecto vinculado', e.currentTarget);
  if (ok) $('#link').close();
});
setInterval(() => { for (const el of document.querySelectorAll('[data-ago]')) el.textContent = ago(el.dataset.ago); }, 5000);
// Al pasar la hora de vuelta, repintar con el reloj local (ninguna llamada ni al PC ni a ninguna IA).
let waitSig = '';
setInterval(() => {
  const sig = data.proyectos.filter((c) => WAITING.includes(c.estado)).map((c) => `${c.id}:${future(c.espera_hasta)}`).join();
  if (sig !== waitSig && !$('#dlg').open) { waitSig = sig; paintList(); }
}, 15_000);

async function start() {
  api ??= LOCAL ? localApi() : await remoteApi();
  if (!LOCAL) {
    const { data: s } = await api.sb.auth.getSession();
    if (!s.session) {
      show('p-login');
      // El correo no va en el HTML publicado (00890417): se recuerda el último que entró en este dispositivo.
      if (!$('#l-email').value) $('#l-email').value = localStorage.getItem('ceo-login-email') || '';
      $('#l-go').onclick = async () => {
        const { error } = await api.sb.auth.signInWithPassword({ email: $('#l-email').value.trim(), password: $('#l-pass').value });
        if (error) { $('#l-err').textContent = error.message; $('#l-err').hidden = false; return; }
        $('#l-pass').value = '';
        localStorage.setItem('ceo-login-email', $('#l-email').value.trim());
        start();
      };
      return;
    }
  }
  const ai = aiEditor({ api, toast, onApplied: () => void refresh() }); // EDITAR CON IA (uno solo para todas las bandejas)
  ALQ.usarEditor(ai); // «Pedir al CEO» en WhatsApp / Comunicaciones de Alquileres
  rui ??= remoteUi({ api, ask, toast, show, data: () => data, ago, local: LOCAL, ai });
  aui ??= autoUi({ api, ask, toast, show, data: () => data, run, viewText: (t, x) => view(t, x), ai, alquileres: () => [...copiaMinis(), ...ALQ.minis(data.proyectos)],
    mensajes: LOCAL ? mensajesUi({ api, toast }) : null }); // MENSAJES (16-11): contactos y memoria, sólo en el PC
  nui ??= negocioUi({ api, ask, toast, show, data: () => data, run, viewText: (t, x) => view(t, x), onChange: () => { goals.at = 0; paintGoals(); }, consultar: (t) => openCeo('general', { pregunta: t }) });
  mui ??= mamaUi({ api, toast, show, local: LOCAL, encargosMovil: () => data?.encargos || [], juicio: () => data?.juicio || null, disp: datosDispositivo });
  show('p-list');
  await refresh();
  $('#b-ceo').hidden = false; $('#b-mama-fab').hidden = false;
  acusarAviso();
  void reportarRecibos();
  aplicarRuta(); // enlace directo (?v= · ?proyecto= · ?objetivo= · ?ceo=)
  void confirmarDesdeEnlace(); // #confirmar=<id>: orden pendiente de Windows Hello pedida fuera de la página
  compartidoHub();
  api.watch(() => void refresh());
  $('#b-sync').onclick = () => void syncAll(true);
  if (!LOCAL) { $('#b-logout').hidden = false; $('#b-logout').onclick = logout; }
  void syncAll(false); // al abrir CEOPadre: estado real de todos los proyectos (local, sin modelos)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - lastSync > AUTO_SYNC_MS) void syncAll(false); });
}

// SALIR: cierra la sesión de este móvil y, si se marca, TODAS las demás (móvil perdido o sospecha). El PC vuelve a entrar
// solo con su credencial local en menos de un minuto; quien tuviera una sesión robada se queda fuera.
async function logout() {
  const r = await ask({ title: 'Salir de CEOPadre', ok: 'Salir', help: 'Este móvil tendrá que volver a entrar con tu contraseña.',
    fields: [{ name: 'todas', type: 'checkbox', label: 'Cerrar también TODAS las demás sesiones (si perdiste un móvil o sospechas de un acceso)' }] });
  if (!r) return;
  await api.sb.auth.signOut({ scope: r.todas ? 'global' : 'local' }).catch(() => {});
  location.reload();
}

// ↻ ACTUALIZAR TODO: reconcilia todos los proyectos en el PC (sin IA) y refresca. Manual: siempre dice cómo fue. Automática
// (al abrir y al volver a primer plano, como mucho una cada AUTO_SYNC_MS): sólo avisa si algún proyecto no se pudo actualizar.
const AUTO_SYNC_MS = 60_000;
let syncing = null, lastSync = 0;
function syncAll(manual) {
  if (syncing) return syncing;
  const b = $('#b-sync');
  b.classList.add('busy'); b.disabled = true; b.setAttribute('aria-busy', 'true'); b.title = 'Actualizando…';
  if (manual) toast('Actualizando todos los proyectos…');
  syncing = (async () => {
    try {
      const r = await api.cmd('estado.sincronizar', {});
      lastSync = Date.now();
      const fallos = r?.ok ? r.data.errores.length : 1;
      const cuotaMal = Object.values(r?.data?.cuotas || {}).some((c) => !c.ok); // cuota sin releer: se avisa, no se disimula
      if (manual || (r?.ok && fallos)) toast(r?.ok ? r.data.mensaje : `No se pudo actualizar: ${r?.error || 'sin respuesta'}`, fallos || cuotaMal ? 'bad' : 'ok');
      detailCache = null;
      await refresh();
    } catch (e) { if (manual) toast(`No se pudo actualizar: ${e.message}`, 'bad'); } finally {
      b.classList.remove('busy'); b.disabled = false; b.removeAttribute('aria-busy'); b.title = 'Actualizar todos los proyectos ahora';
      syncing = null;
    }
  })();
  return syncing;
}

// ------------------------------------------------------------------ PWA (sólo en el móvil publicado)

const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
// ¿Hay algo escrito sin enviar? Entonces no se recarga (no se pierde texto de Antonio).
// 23-11 (#334, teléfono real): también la entrada de HUB, donde llega un enlace COMPARTIDO; la actualización automática recargaba
// la app nada más abrirse desde «Compartir» y el enlace (ya quitado de la URL) se perdía.
const typing = () => [...document.querySelectorAll('dialog[open] textarea, dialog[open] input:not([type=password]), .hub-entrada')].some((x) => x.value.trim());

function pwa() {
  if (LOCAL || !('serviceWorker' in navigator)) return;
  let asked = false; // sólo se recarga si Antonio pulsó ACTUALIZAR (nunca en la primera instalación ni en bucle)
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) { asked = false; location.reload(); } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    const offer = (w) => {
      if (!w || !navigator.serviceWorker.controller) return; // primera visita: no hay nada que «actualizar»
      // 12-11: Antonio seguía viendo la versión anterior (el botón ACTUALIZAR pasaba desapercibido). Sin ventanas abiertas ni
      // texto escrito, la versión nueva se aplica sola (al abrir o volver a la app); si hay algo abierto, queda el botón.
      if (!document.querySelector('dialog[open]') && !typing()) { asked = true; w.postMessage('SKIP_WAITING'); return; }
      $('#update').hidden = false;
      $('#b-update').onclick = () => {
        if (typing()) { toast('Termina (o cierra) lo que estás escribiendo y vuelve a pulsar ACTUALIZAR', 'bad'); return; }
        asked = true;
        $('#b-update').disabled = true;
        w.postMessage('SKIP_WAITING');
      };
    };
    offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); });
    });
    // Al volver a la app se mira si hay versión nueva (una petición del propio sw.js; nada de sondeos).
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => { /* sin service worker la app sigue funcionando en línea */ });

  // AVISOS: suscripción Web Push de este dispositivo. La clave pública la da el PC; la suscripción viaja como una orden más.
  if ('PushManager' in window && 'Notification' in window) {
    const b = $('#b-avisos');
    const pintar = (on) => { b.hidden = false; b.textContent = on ? '🔔 Avisos ✓' : '🔔 Avisos'; b.title = on ? 'Avisos activados en este móvil (pulsa para probar o desactivar)' : 'Activar avisos en este móvil'; };
    // Suscribe este dispositivo y se lo dice al PC. Devuelve null si todo fue bien o el texto del error.
    const BAJA = 'ceo-avisos-baja'; // Antonio los desactivó a mano en este dispositivo: nunca se reactivan solos
    const suscribir = async (reg) => {
      const k = await api.cmd('aviso.clave', {});
      if (!k?.ok) return k?.error || 'El PC no responde';
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(k.data.clave.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)) });
      const r = await api.cmd('aviso.suscribir', { suscripcion: sub.toJSON(), dispositivo: navigator.userAgentData?.platform || navigator.platform || 'móvil' });
      if (!r?.ok) { await sub.unsubscribe().catch(() => {}); return r?.error || 'No se pudo activar'; }
      localStorage.removeItem(BAJA);
      return null;
    };
    // 15-11: el «✓» lo decide el PC, no sólo el navegador. Si el PC borró la suscripción (el servicio de push la dio por
    // caducada) o el navegador ya no la tiene, y el permiso sigue concedido sin baja manual, se renueva sola (T22: así un
    // aviso no se descarta por «sin_dispositivo» sólo porque la suscripción caducó). Sin respuesta del PC, como antes.
    navigator.serviceWorker.ready.then(async (reg) => {
      let s = await reg.pushManager.getSubscription();
      if (s) { const x = await api.cmd('aviso.estado', { endpoint: s.endpoint }).catch(() => null); if (x?.ok && !x.data.activa) { await s.unsubscribe().catch(() => {}); s = null; } else { pintar(true); return; } }
      if (Notification.permission === 'granted' && !localStorage.getItem(BAJA)) { pintar(!(await suscribir(reg).catch((e) => e.message))); return; }
      pintar(false);
    }).catch(() => {});
    b.addEventListener('click', async () => {
      try {
        const reg = await navigator.serviceWorker.ready;
        const cur = await reg.pushManager.getSubscription();
        if (cur) {
          const r = await ask({ title: 'Avisos en este móvil', help: 'Están activados: te llega un aviso cuando algo te necesita o termina.', ok: 'Enviar un aviso de prueba',
            fields: [{ name: 'baja', label: 'Desactivarlos en este móvil', type: 'checkbox' }] });
          if (!r) return;
          if (r.baja) { localStorage.setItem(BAJA, '1'); await api.cmd('aviso.baja', { endpoint: cur.endpoint }); await cur.unsubscribe(); pintar(false); toast('Avisos desactivados en este móvil', 'ok'); return; }
          const x = await api.cmd('aviso.probar', {});
          toast(x?.ok ? x.data.mensaje : x?.error || 'No se pudo', x?.ok ? 'ok' : 'bad');
          return;
        }
        if (await Notification.requestPermission() !== 'granted') { toast('El navegador no ha dado permiso para avisos', 'bad'); return; }
        const err = await suscribir(reg);
        if (err) { toast(err, 'bad'); return; }
        pintar(true);
        toast('Avisos activados: te llegará uno cuando algo te necesite o termine', 'ok');
      } catch (e) { toast(`Avisos: ${e.message}`, 'bad'); }
    });
  }

  // Android/Chrome: «Instalar CEOPadre» discreto, sólo cuando el navegador lo ofrece y si no está ya instalada.
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; $('#b-install').hidden = standalone(); });
  window.addEventListener('appinstalled', () => { deferred = null; $('#b-install').hidden = true; });
  $('#b-install').addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice.catch(() => null);
    deferred = null;
    $('#b-install').hidden = true;
  });
}

// Informe del día y ajuste de cuota: en el PC y en el móvil (pwa() sólo corre en el móvil).
function ajustesUi() {
  ceoUi();
  // Altura REAL de la cabecera fija (cambia con el ancho, el zoom o el texto): lo que se queda fijo debajo y los saltos a
  // una sección se apartan exactamente eso, para que la barra nunca tape títulos ni botones.
  const ab = $('#appbar');
  const medir = () => document.documentElement.style.setProperty('--appbar-h', `${Math.ceil(ab.getBoundingClientRect().height)}px`);
  if ('ResizeObserver' in window) new ResizeObserver(medir).observe(ab); else addEventListener('resize', medir);
  medir();
  // `api` existe cuando start() termina de conectar (PC o Supabase): se espera a él.
  const listo = () => (api ? Promise.resolve() : new Promise((ok) => setTimeout(() => ok(listo()), 300)));
  $('#b-informe').addEventListener('click', () => openInforme(24));
  $('#b-conex').addEventListener('click', () => listo().then(() => openConexiones()));
  if (new URLSearchParams(location.search).has('informe')) listo().then(() => openInforme(24)); // desde el aviso diario
  // ESTRATEGIA DE IA (18-11; 24-11 por CUENTAS): quién PIENSA (cerebro) y quién TRABAJA, con qué cuenta, si cada función admite
  // sustituto del mismo titular y si lo parado por cuota se reanuda solo. Una sola ventana: la abren «Más → IA» y el indicador
  // de estado de la cabecera. PC y móvil: es una orden más (ajustes.ver / ajustes.guardar / perfil.autenticar).
  {
    const SESION = { AUTENTICADA: ['t-ok', 'Autenticada'], SIN_COMPROBAR: ['t-ok', 'Autenticada'], ABIERTA: ['t-warn', 'Autenticando…'], PENDIENTE: ['t-warn', 'Requiere autenticación'] };
    const fila = (c) => {
      const [cs, ts] = SESION[c.sesion] || SESION.PENDIENTE;
      const disp = c.sesion === 'PENDIENTE' || c.sesion === 'ABIERTA' ? null
        : c.disponible ? ['t-ok', 'Disponible'] : [c.sin_cuota ? 't-bad' : 't-warn', c.sin_cuota ? 'Sin cuota' : 'No disponible'];
      const vuelve = !c.disponible && c.hasta ? c.hasta : c.cuota?.reinicia;
      const auth = c.autenticable && c.sesion !== 'AUTENTICADA' && c.sesion !== 'SIN_COMPROBAR'
        ? h('button', { class: 'btn ghost small', type: 'button', disabled: c.sesion === 'ABIERTA', 'aria-label': `Autenticar ${c.nombre}`,
          onclick: async (ev) => {
            const b = ev.currentTarget; b.disabled = true; b.textContent = 'Abriendo…';
            const r = await api.cmd('perfil.autenticar', { perfil: c.perfil });
            toast(r?.ok ? r.data.mensaje : r?.error || 'No se pudo', r?.ok ? 'ok' : 'bad');
            b.textContent = r?.ok && !r.data.sin_cambios ? 'Termina en el navegador' : 'Autenticar'; b.disabled = !!r?.ok;
          } }, 'Autenticar') : null;
      return h('li', { class: 'ia-cuenta', title: c.motivo_sesion || '' },
        h('b', {}, c.nombre), h('span', { class: `a-chip ${cs}` }, ts), disp ? h('span', { class: `a-chip ${disp[0]}` }, disp[1]) : null,
        c.cuota ? h('span', { class: 'ia-cuota', title: 'Cuota disponible (la ventana más justa)' }, `${c.cuota.disponible} %`) : null,
        vuelve ? h('small', { class: 'muted' }, `vuelve ${resetText(vuelve)}`) : null,
        c.equipo ? h('small', { class: 'muted' }, c.equipo) : null, auth);
    };
    const OPC = (fn, cuentas, auto) => [{ value: 'AUTO', label: `Automático (${auto})` },
      ...cuentas.map((c) => ({ value: c.clave, label: c.nombre, disabled: !(fn === 'cerebro' ? c.cerebro_ok : c.trabajador_ok) }))];
    const abrir = async () => {
      const x = await api.cmd('ajustes.ver', {});
      if (!x?.ok) { toast(x?.error || 'El PC no responde', 'bad'); return; }
      const { ia, reanudar_cuota: reanudar } = x.data;
      const s = ia.seleccion, cuentas = ia.cuentas || [];
      const r = await ask({ title: 'Estrategia de IA',
        fields: [
          { name: 'cuentas', type: 'node', node: h('ul', { class: 'ia-cuentas', 'aria-label': 'Cuentas de IA' }, cuentas.map(fila)) },
          { name: 'cerebro', type: 'choice', label: 'Cerebro (dirige y decide)', value: s.cerebro, options: OPC('cerebro', cuentas, 'Codex') },
          { name: 'sustituir_cerebro', type: 'checkbox', label: 'Si se agota, relevo automático del mismo titular', value: s.sustituir_cerebro },
          { name: 'trabajador', type: 'choice', label: 'Trabajador (ejecuta los trabajos)', value: s.trabajador, options: OPC('trabajador', cuentas, 'Claude Galán') },
          { name: 'sustituir_trabajador', type: 'checkbox', label: 'Si se agota, relevo automático del mismo titular', value: s.sustituir_trabajador },
          { name: 'reanudar', type: 'checkbox', label: 'Reanudar solo cuando vuelva la cuota', value: reanudar },
        ], ok: 'Guardar' });
      if (!r) return;
      const g = await api.cmd('ajustes.guardar', { ia_politica: { cuentas: true, cerebro: r.cerebro, trabajador: r.trabajador,
        sustituir_cerebro: r.sustituir_cerebro, sustituir_trabajador: r.sustituir_trabajador } });
      if (g?.ok && r.reanudar !== reanudar) {
        const g2 = await api.cmd('ajustes.guardar', { reanudar_cuota: r.reanudar });
        if (!g2?.ok) toast(g2?.error || 'No se pudo guardar la reanudación', 'bad');
      }
      toast(g?.ok ? 'Estrategia de IA guardada: se aplica desde la siguiente ronda' : g?.error || 'No se pudo', g?.ok ? 'ok' : 'bad');
    };
    $('#b-cuota').addEventListener('click', () => listo().then(abrir));
    $('#net').addEventListener('click', () => listo().then(abrir));
  }

}
ajustesUi();
pwa();
// PC: si el servidor se reinicia con código nuevo, la página (abierta desde antes) se recarga sola cuando no hay nada abierto ni
// escrito; así nunca se queda una interfaz vieja contra un servidor nuevo (12-11: el recibo nuevo «no aparecía»).
if (LOCAL) {
  let commit = null;
  const mirar = async () => {
    try {
      const c = (await (await fetch('/api/health', { headers: { 'x-ceo': '1' }, cache: 'no-store' })).json())?.instancia?.commit;
      if (!c) return;
      if (commit && c !== commit && !document.querySelector('dialog[open]') && !typing()) location.reload();
      else if (!commit || !document.querySelector('dialog[open]')) commit = commit || c;
    } catch { /* servidor reiniciándose */ }
  };
  void mirar();
  setInterval(mirar, 60_000);
}
start();
