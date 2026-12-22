let aportes = [], compras = [], deLista = [];
const nom = c => c === 'jose' ? 'José' : 'Marilin';
const libre = (c, d) => ingresosDe(c, d.m) - suma(d.gastos, 'parte_' + c) - suma(aportes.filter(a => a.quien === c && a.fecha.startsWith(d.m)));
const boton = (t, id) => `<button data-a="borrar" data-t="${t}" data-id="${id}">Eliminar</button>`;
const ir = v => document.querySelectorAll('[data-v]').forEach(s => s.hidden = s.dataset.v !== v);
document.querySelectorAll('[data-ir]').forEach(b => b.onclick = () => ir(b.dataset.ir));

async function lista() {
  const f = $('#ref').value, p = $('#periodo').value;
  if (!f) return;
  const d = new Date(f + 'T00:00Z'), iso = x => x.toISOString().slice(0, 10);
  let a = f, b = f;
  if (p === 'semana') { d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); a = iso(d); d.setUTCDate(d.getUTCDate() + 6); b = iso(d); }
  if (p === 'mes') { a = f.slice(0, 7) + '-01'; b = iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))); }
  const todos = await q(db.from('gastos').select().gte('fecha', a).lte('fecha', b).order('fecha', { ascending: false }));
  const c = $('#fq').value, cat = +$('#fc').value, r = $('#fr').value;
  const ver = todos.filter(g => (!c || g['parte_' + c] > 0) && (!cat || g.categoria_id === cat) && (!r || (r === 'comun' ? comun(g) : g.reparto === r)));
  $('#resumen').textContent = `${dmy(a)}${a === b ? '' : ' a ' + dmy(b)}. ${c ? 'Parte de ' + nom(c) : 'Total'}: ${cop(suma(ver, c ? 'parte_' + c : 'monto'))}`;
  $('#gastos').innerHTML = ver.map(g => `<li>${dmy(g.fecha)} ${esc(cats.find(x => x.id === g.categoria_id)?.nombre)} ${cop(g.monto)} ${esc(g.nota)}<br>Pagó ${nom(g.pagado_por)}. José ${cop(g.parte_jose)}, Marilin ${cop(g.parte_marilin)} ${boton('gastos', g.id)}</li>`).join('') || '<li>No hay gastos con estos filtros.</li>';
}

async function extra() {
  let metas;
  [metas, aportes, compras] = await Promise.all(['metas', 'aportes', 'compras'].map(t => q(db.from(t).select().order('id'))));
  const opciones = (el, primera, datos) => { const v = el.value; el.innerHTML = `<option value="">${primera}</option>` + datos.map(x => `<option value="${x.id}">${esc(x.nombre)}</option>`).join(''); el.value = v; };
  opciones($('#fc'), 'Toda categoría', cats);
  opciones($('#aporte').meta_id, 'Meta', metas);
  $('#personas').innerHTML = ['jose', 'marilin'].map(c => `<li><b>${nom(c)}</b>: ingresos ${cop(ingresosDe(c, visto.m))}, parte compartida ${cop(suma(visto.gastos.filter(comun), 'parte_' + c))}, personales ${cop(suma(visto.gastos.filter(g => g.reparto === c)))}, ahorro ${cop(suma(aportes.filter(a => a.quien === c && a.fecha.startsWith(visto.m))))}. <b class="${libre(c, visto) < 0 ? 'mal' : 'bien'}">Disponible ${cop(libre(c, visto))}</b></li>`).join('');
  const de = c => cop(suma(aportes.filter(a => a.quien === c)));
  $('#ahorrado').textContent = `Total ahorrado ${cop(suma(aportes))} (José ${de('jose')}, Marilin ${de('marilin')})`;
  $('#metas').innerHTML = metas.map(m => {
    const suyos = aportes.filter(a => a.meta_id === m.id), v = suma(suyos);
    return `<li><b>${esc(m.nombre)}</b>: ${cop(v)} de ${cop(m.objetivo)}${m.limite ? ', para el ' + dmy(m.limite) : ''}<progress max="${m.objetivo}" value="${v}"></progress>${boton('metas', m.id)}
    <details><summary>Aportes</summary>${suyos.map(a => `<p>${dmy(a.fecha)} ${nom(a.quien)} ${cop(a.monto)} ${boton('aportes', a.id)}</p>`).join('')}</details></li>`;
  }).join('') || '<li>Crea la primera meta.</li>';
  $('#compras').innerHTML = compras.map(i => `<li><label><input type="checkbox" style="width:auto" data-c="${i.id}" ${i.comprado ? 'checked' : ''}> ${esc(i.nombre)} ${i.estimado ? cop(i.estimado) : ''}</label> ${boton('compras', i.id)}</li>`).join('') || '<li>La lista está vacía.</li>';
  $('#estimado').textContent = `Estimado pendiente: ${cop(suma(compras.filter(i => !i.comprado), 'estimado'))}`;
  await lista();
}

$('#filtros').onchange = lista;
$('#compras').onchange = async e => { await q(db.from('compras').update({ comprado: e.target.checked }).eq('id', e.target.dataset.c)); cargar(); };
const enviar = (id, fn) => $(id).onsubmit = async e => {
  e.preventDefault();
  const f = e.target, b = e.submitter; b.disabled = true;
  try { await fn(Object.fromEntries(new FormData(f))); f.querySelectorAll('input:not([type=date])').forEach(i => i.value = ''); await cargar(); }
  finally { b.disabled = false; }
};
enviar('#item', d => q(db.from('compras').insert({ nombre: d.nombre, estimado: num(d.estimado) })));
enviar('#meta', d => q(db.from('metas').insert({ nombre: d.nombre, objetivo: num(d.objetivo), limite: d.limite || null })));
enviar('#aporte', async d => {
  const monto = num(d.monto), base = { meta_id: +d.meta_id, fecha: d.fecha };
  let filas = [{ ...base, quien: d.quien, monto }];
  if (d.quien === 'ambos') {
    const m = d.fecha.slice(0, 7), j = ingresosDe('jose', m), t = j + ingresosDe('marilin', m);
    if (!t) return alert('Registra los ingresos de ese mes primero.');
    const x = Math.round(monto * j / t);
    filas = [{ ...base, quien: 'jose', monto: x }, { ...base, quien: 'marilin', monto: monto - x }].filter(f => f.monto);
  }
  if (monto) await q(db.from('aportes').insert(filas));
});
function soltar() { deLista = []; $('#delista').hidden = true; }
$('#soltar').onclick = soltar;
$('#agasto').onclick = () => {
  const m = compras.filter(i => i.comprado);
  if (!m.length) return alert('Marca primero lo que compraron.');
  deLista = m.map(i => i.id);
  const t = suma(m, 'estimado');
  G.monto.value = t ? t.toLocaleString('de-DE') : '';
  G.nota.value = m.map(i => i.nombre).join(', ');
  G.categoria.value = cats.find(c => c.nombre === 'Mercado')?.id ?? '';
  $('#delista').hidden = false; ir('inicio'); vista();
};
