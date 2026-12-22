const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = s => document.querySelector(s);
const G = $('#gasto');
const cop = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('de-DE');
const num = s => Number(String(s).replace(/\D/g, ''));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
const dmy = f => f.split('-').reverse().join('/');
const suma = (a, k = 'monto') => a.reduce((t, x) => t + x[k], 0);
let cats = [], ingresos = [], saldo = 0, visto, form;

async function q(p) {
  const { data, error } = await p;
  if (error) { alert(error.message); throw error; }
  return data;
}
async function mesDatos(m) {
  const [a, b] = m.split('-').map(Number);
  const fin = `${m}-${new Date(a, b, 0).getDate()}`;
  const [gastos, pres] = await Promise.all([
    q(db.from('gastos').select().gte('fecha', m + '-01').lte('fecha', fin).order('fecha', { ascending: false })),
    q(db.from('presupuestos').select().eq('mes', m + '-01'))]);
  return { m, gastos, pres };
}
function ingresosDe(quien, m) {
  return ingresos.filter(i => i.quien === quien && i.fecha.startsWith(m))
    .reduce((t, i) => t + i.monto, 0);
}
function partes(monto, m) {
  const r = G.reparto.value, j = ingresosDe('jose', m), t = j + ingresosDe('marilin', m);
  if (r === 'prop' && !t) return null;
  const p = { 50: .5, jose: 1, marilin: 0, pct: Math.min(100, Math.max(0, +G.pct.value)) / 100, prop: j / t }[r];
  const parte_jose = Math.round(monto * p);
  return { parte_jose, parte_marilin: monto - parte_jose };
}
const comun = g => g.reparto !== 'jose' && g.reparto !== 'marilin';
const gastado = (d, id) => suma(d.gastos.filter(g => comun(g) && g.categoria_id === id));
const tope = (d, id) => d.pres.find(p => p.categoria_id === id)?.monto ?? 0;

async function vista() {
  G.pct.hidden = G.reparto.value !== 'pct';
  const m = G.fecha.value.slice(0, 7), id = +G.categoria.value, monto = num(G.monto.value);
  if (!m || !id) return;
  if (form?.m !== m) form = await mesDatos(m);
  if (m !== G.fecha.value.slice(0, 7) || id !== +G.categoria.value) return;
  const t = tope(form, id), g = gastado(form, id), queda = t - g - monto, p = partes(monto, m);
  const r = G.reparto.value;
  if (r === 'jose' || r === 'marilin') {
    $('#vista').textContent = `Gasto personal, no cuenta en el presupuesto de pareja. A ${nom(r)} le quedarían ${cop(libre(r, form) - monto)} este mes.`;
    return;
  }
  $('#vista').innerHTML = `${esc(cats.find(c => c.id === id)?.nombre)}: presupuesto ${cop(t)}, gastado ${cop(g)}, disponible ${cop(t - g)}<br>` +
    (monto ? (queda < 0 ? `<b class="mal">Te pasas por ${cop(-queda)}</b>` : `Quedarían ${cop(queda)}`) + '<br>' : '') +
    (p ? `José ${cop(p.parte_jose)}, Marilin ${cop(p.parte_marilin)}` : '<span class="mal">Registra ingresos de ese mes para repartir proporcionalmente.</span>');
}

async function cargar() {
  const m = $('#mes').value;
  let s;
  [cats, ingresos, s, visto] = await Promise.all([
    q(db.from('categorias').select().order('id')), q(db.from('ingresos').select().order('fecha')),
    q(db.from('saldo').select().single()), mesDatos(m)]);
  saldo = Number(s.valor); form = null;
  $('#balance').textContent = saldo ? `${saldo > 0 ? 'Marilin le debe a José' : 'José le debe a Marilin'} ${cop(Math.abs(saldo))}` : 'Están a paz y salvo';
  $('#saldar').hidden = !saldo;
  const sel = G.categoria.value;
  G.categoria.innerHTML = '<option value="">Categoría</option>' + cats.map(c => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('');
  G.categoria.value = sel;
  $('#presupuesto').innerHTML = cats.map(c => {
    const t = tope(visto, c.id), g = gastado(visto, c.id);
    const e = g > t ? 'mal' : g > t * .8 ? 'medio' : 'bien';
    return `<li class="${e}">${esc(c.nombre)}: gastado ${cop(g)} de ${cop(t)}, disponible ${cop(t - g)}<progress max="${t || 1}" value="${Math.min(g, t || g)}"></progress>
    <button data-a="monto" data-id="${c.id}">Monto</button> <button data-a="nombre" data-id="${c.id}">Renombrar</button> <button data-a="borrar" data-t="categorias" data-id="${c.id}">Eliminar</button></li>`;
  }).join('');
  const j = ingresosDe('jose', m), ma = ingresosDe('marilin', m), t = j + ma, pt = suma(visto.pres);
  $('#total').textContent = `Presupuestado ${cop(pt)}, gastado ${cop(suma(visto.gastos.filter(comun)))}. Ingresos ${cop(t)}, sobra para ahorro ${cop(t - pt)}.`;
  $('#proporcion').textContent = t ? `José ${Math.round(j * 100 / t)}%, Marilin ${100 - Math.round(j * 100 / t)}%` : 'Sin ingresos este mes.';
  const borrar = (tabla, id) => `<button data-a="borrar" data-t="${tabla}" data-id="${id}">Eliminar</button>`;
  $('#ingresos').innerHTML = ingresos.filter(i => i.fecha.startsWith(m)).map(i => `<li>${i.quien === 'jose' ? 'José' : 'Marilin'}: ${esc(i.fuente)} ${cop(i.monto)} (${dmy(i.fecha)}) ${borrar('ingresos', i.id)}</li>`).join('');
  await extra();
  await vista();
}

document.addEventListener('input', e => {
  if (e.target.matches('.cop')) e.target.value = num(e.target.value) ? num(e.target.value).toLocaleString('de-DE') : '';
  if (e.target.closest('#gasto')) vista();
});
$('#mes').onchange = cargar;
G.onsubmit = async e => {
  e.preventDefault();
  const monto = num(G.monto.value), p = partes(monto, G.fecha.value.slice(0, 7));
  if (!monto || !p) return alert('Revisa el monto y los ingresos del mes.');
  const b = e.submitter; b.disabled = true;
  try {
    await q(db.from('gastos').insert({ monto, fecha: G.fecha.value, categoria_id: +G.categoria.value, nota: G.nota.value, pagado_por: G.pagado_por.value, reparto: G.reparto.value, ...p }));
    if (deLista.length) await q(db.from('compras').delete().in('id', deLista));
    soltar();
    G.monto.value = G.nota.value = ''; await cargar();
  } finally { b.disabled = false; }
};
$('#ingreso').onsubmit = async e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  await q(db.from('ingresos').insert({ ...d, monto: num(d.monto) }));
  e.target.monto.value = e.target.fuente.value = ''; cargar();
};
$('#app').addEventListener('click', async e => {
  const { a, t, id } = e.target.dataset;
  if (a === 'borrar') { if (!confirm('¿Eliminar?')) return; await q(db.from(t).delete().eq('id', id)); }
  else if (a === 'monto') { const v = prompt('Presupuesto del mes (COP)'); if (v === null) return; await q(db.from('presupuestos').upsert({ categoria_id: +id, mes: visto.m + '-01', monto: num(v) })); }
  else if (a === 'nombre') { const v = prompt('Nuevo nombre')?.trim(); if (!v) return; await q(db.from('categorias').update({ nombre: v }).eq('id', id)); }
  else return;
  cargar();
});
$('#nueva').onclick = async () => { const nombre = prompt('Nombre de la categoría')?.trim(); if (nombre) { await q(db.from('categorias').insert({ nombre })); cargar(); } };
$('#copiar').onclick = async () => {
  const [a, m] = visto.m.split('-').map(Number);
  const antes = await mesDatos(new Date(Date.UTC(a, m - 2)).toISOString().slice(0, 7));
  if (!antes.pres.length) return alert('El mes anterior no tiene presupuesto.');
  if (!confirm('Se reemplazan los montos de este mes. ¿Continuar?')) return;
  await q(db.from('presupuestos').upsert(antes.pres.map(p => ({ ...p, mes: visto.m + '-01' })))); cargar();
};
$('#saldar').onclick = async () => {
  if (!confirm('¿Registrar el pago completo?')) return;
  await q(db.from('pagos').insert({ de: saldo > 0 ? 'marilin' : 'jose', monto: Math.abs(saldo) })); cargar();
};
$('#login').onsubmit = async e => {
  e.preventDefault();
  await q(db.auth.signInWithPassword({ email: e.target.email.value, password: e.target.clave.value }));
  location.reload();
};
$('#salir').onclick = async () => { await db.auth.signOut(); location.reload(); };

(async () => {
  const { data: { session } } = await db.auth.getSession();
  if (!session) return;
  const yo = await q(db.from('perfiles').select().eq('id', session.user.id).single());
  $('#login').hidden = true; $('#app').hidden = false;
  $('#yo').textContent = yo.nombre; $('#yo').style.color = yo.color;
  G.pagado_por.value = $('#ingreso').quien.value = yo.clave;
  G.fecha.value = $('#ingreso').fecha.value = $('#aporte').fecha.value = $('#ref').value = hoy(); $('#mes').value = hoy().slice(0, 7);
  await cargar();
  let espera;
  db.channel('cambios').on('postgres_changes', { event: '*', schema: 'public' }, () => { clearTimeout(espera); espera = setTimeout(cargar, 400); }).subscribe();
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
