// COPIA GENERADA por scripts/sync-myfood.mjs desde el proyecto MyFood. No editar aquí.
// Las pantallas de MyFood a partir de los datos enviados. Las usan la web de MyFood y la sección MyFood de
// MyTaskMyHabit (que lleva una copia generada: allí no se edita).
import * as C from './calc.js';

export const PESTANAS = [['resumen', 'Resumen'], ['diario', 'Diario'], ['alimentos', 'Alimentos'], ['analisis', 'Análisis']];
const PERIODOS = [['semana', 'Semana'], ['mes', 'Mes'], ['trimestre', '3 meses'], ['anio', 'Año']];

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---- formatos, como en la app -------------------------------------------------------------
const entero = (v) => Math.round(v).toLocaleString('es-ES', { useGrouping: 'always' });
const decimal = (v, d = 1) => (+v.toFixed(d)).toLocaleString('es-ES', { maximumFractionDigits: d, useGrouping: 'always' });
const gramos = (v) => (v < 9.95 ? decimal(v) : entero(v));
const conSigno = (v, f) => (Math.round(v * 10) > 0 ? '+' : Math.round(v * 10) < 0 ? '−' : '±') + f(Math.abs(v));
const fmt = (t, o) => C.fecha(t).toLocaleDateString('es-ES', { timeZone: 'UTC', ...o });
const mayuscula = (t) => t[0].toUpperCase() + t.slice(1);
const corta = (t) => fmt(t, { day: 'numeric', month: 'short' }).replace('.', '');

// ---- estado: lo pone cuerpo() antes de pintar ----------------------------------------------
let datos = null;
let hoy = '';
let vista = null;
const SIN_DIAS = 'Las medias empiezan mañana, cuando termine el primer día.';

export const nuevaVista = (dia) => ({ periodo: 'mes', ancla: dia, dia: null, nutriente: 'kcal', buscar: '', alimento: null });

export function tituloPeriodo(periodo, t) {
  const [a, b] = C.rango(periodo, t);
  const anio = b.slice(0, 4) === hoy.slice(0, 4) ? '' : ` ${b.slice(0, 4)}`;
  if (periodo === 'semana') return (a.slice(5, 7) === b.slice(5, 7) ? `${+a.slice(8)}–${corta(b)}` : `${corta(a)} – ${corta(b)}`) + anio;
  if (periodo === 'mes') return `${mayuscula(fmt(a, { month: 'long' }))} de ${b.slice(0, 4)}`;
  if (periodo === 'trimestre') return `${mayuscula(fmt(a, { month: 'long' }))} – ${fmt(b, { month: 'long' })}${anio}`;
  return b.slice(0, 4);
}

const nombreAnterior = () =>
  ({ semana: 'la semana anterior', mes: fmt(C.rango('mes', C.mover('mes', vista.ancla, -1))[0], { month: 'long' }), trimestre: 'los 3 meses anteriores', anio: 'el año anterior' })[vista.periodo];

// ---- gráfica de barras por día, semana o mes ---------------------------------------------
function tramos(r, periodo) {
  return C.tramos(r, periodo).map((x) => ({
    ...x,
    etiqueta: periodo === 'anio' ? fmt(x.t, { month: 'narrow' }) : periodo === 'trimestre' ? corta(x.t) : periodo === 'semana' ? fmt(x.t, { weekday: 'short' }) : String(+x.t.slice(8)),
    titulo: periodo === 'anio' ? fmt(x.t, { month: 'long' }) : periodo === 'trimestre' ? `semana del ${corta(x.t)}` : corta(x.t),
  }));
}

const media = (l) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null);

// barras: [{partes:[[valor, clase]], marca, etiqueta, titulo, signo}]
function grafica(barras, descripcion) {
  const maximo = Math.max(1, ...barras.map((b) => Math.max(b.marca ?? 0, b.partes.reduce((s, p) => s + p[0], 0)))) * 1.08;
  const cada = Math.ceil(barras.length / 31);
  return `<div class="grafica" role="img" aria-label="${esc(descripcion)}">${barras.map((b, i) => `
    <div class="col${b.enCurso ? ' en-curso' : ''}" title="${esc(b.titulo)}">
      <div class="zona">
        ${b.partes.length ? `<div class="barra" style="height:${(b.partes.reduce((s, p) => s + p[0], 0) / maximo) * 100}%">
          ${b.signo ? `<i class="signo">${b.signo}</i>` : ''}
          ${b.partes.map((p) => `<span class="${p[1]}" style="flex-grow:${p[0]}"></span>`).join('')}</div>` : '<div class="nada"></div>'}
        ${b.marca ? `<div class="marca" style="bottom:${(b.marca / maximo) * 100}%"></div>` : ''}
      </div>
      <small>${i % cada === 0 ? esc(b.etiqueta) : '&nbsp;'}</small>
    </div>`).join('')}</div>`;
}

const leyendaHoy = (l) => (l.some((t) => t.enCurso) ? '<span><i class="neutro en-curso"></i>Hoy, en curso (más claro)</span>' : '');

const relleno = (fraccion, clase) => `<div class="fina"><span class="${clase}" style="width:${Math.min(100, Math.max(0, fraccion * 100))}%"></span></div>`;
const tarjeta = (cls, html) => `<section class="tarjeta ${cls}">${html}</section>`;
const nota = (t) => `<p class="nota">${t}</p>`;
const faltan = (r, campo, nombre) => {
  const n = r.sinDato(campo);
  return n ? nota(`${n === 1 ? 'A 1 alimento le falta' : `A ${n} alimentos les falta`} el dato de ${nombre}: el total real puede ser mayor.`) : '';
};

// ---- Resumen ------------------------------------------------------------------------------
function graficaCalorias(r) {
  const l = tramos(r, vista.periodo);
  const barras = l.map((t) => {
    const valor = media(t.dias.map((d) => t.origen.kcalDe(d)));
    const marca = media((t.dias.length ? t.dias : [t.t]).map((d) => r.meta(d).kcal).filter((v) => v > 0));
    const fuera = !t.enCurso && valor !== null && marca && !C.cumplido(valor, marca);
    const estado = valor === null ? 'sin anotar' : `${entero(valor)} kcal${marca ? `, objetivo ${entero(marca)}${t.enCurso ? '' : `, ${fuera ? 'fuera' : 'dentro'}`}` : ''}`;
    return {
      partes: valor === null ? [] : [[valor, !marca ? 'neutro' : fuera ? 'fuera' : 'dentro']], marca, etiqueta: t.etiqueta, enCurso: t.enCurso,
      titulo: `${t.titulo}${t.enCurso ? ', en curso' : ''}: ${estado}`, signo: fuera ? (valor > marca ? '▲' : '▼') : '',
    };
  });
  return `${grafica(barras, `Calorías ${vista.periodo === 'anio' ? 'por mes' : vista.periodo === 'trimestre' ? 'por semana' : 'por día'}`)}
    <p class="leyenda"><span><i class="dentro"></i>Dentro (±10 %)</span><span><i class="fuera"></i>Fuera (▲ de más, ▼ de menos)</span><span><i class="neutro"></i>Sin objetivo</span><span>— Objetivo</span>${leyendaHoy(l)}</p>`;
}

/** Sin ningún día terminado: se dice y se enseña lo de hoy. */
function soloHoy(r, p) {
  const h = r.deHoy;
  const aviso = tarjeta('', `<p class="aviso-caja">${SIN_DIAS}</p>`);
  if (p === 'analisis') return aviso + (h.dias ? `<div class="dos-iguales">${tarjetaSaturadas(h)}${tarjetaAzucares(h)}</div>` : tarjeta('', nota('Hoy aún no hay nada anotado.')));
  const porDia = vista.periodo === 'semana' || vista.periodo === 'mes';
  return `${aviso}<h2 class="sub">Hoy, en curso</h2>${detalleDia(hoy)}${porDia ? tarjeta('', `<h2>Calorías por día</h2>${graficaCalorias(r)}`) : ''}${pesoTarjeta(r)}`;
}

function resumenPantalla(r, previo) {
  const kcal = r.media('kcal');
  const objetivo = r.objetivo('kcal');
  const cumplidos = r.cumplidos();
  const antes = previo.media('kcal');
  const grafico = graficaCalorias(r);
  const calorias = tarjeta('ancha', `
    <div class="fila entre"><div><h2 class="sub">Calorías, media diaria</h2>
      <p><b class="grande">${kcal === null ? '–' : entero(kcal)}</b> kcal ${objetivo ? `<span class="gris">objetivo ${entero(objetivo)}</span>` : '<span class="gris">sin objetivo</span>'}</p></div>
      <div class="cifras">
        <div><b>${cumplidos.de ? `${cumplidos.dentro} de ${cumplidos.de}` : '–'}</b><small>días cumplidos</small></div>
        <div><b>${kcal !== null && antes !== null ? `${conSigno(kcal - antes, entero)} kcal` : '–'}</b><small>frente ${nombreAnterior().startsWith('el ') ? `al ${nombreAnterior().slice(3)}` : `a ${nombreAnterior()}`}</small></div>
      </div></div>
    ${grafico}`);

  const macros = [['Hidratos', 'hidratos'], ['Proteínas', 'proteinas'], ['Grasas', 'grasas']];
  const real = C.reparto(...macros.map(([, c]) => r.total(c).valor ?? 0));
  const meta = C.reparto(...macros.map(([, c]) => r.objetivo(c) ?? 0));
  const desvio = macros.map(([n, c]) => ({ n: n.toLowerCase(), d: r.objetivo(c) > 0 && r.media(c) !== null ? r.media(c) - r.objetivo(c) : 0, m: r.objetivo(c) }))
    .filter((x) => x.m > 0 && Math.abs(x.d) > x.m * 0.1);
  const cortos = desvio.filter((x) => x.d < 0).map((x) => `${x.n} (${entero(-x.d)} g menos al día)`);
  const pasados = desvio.filter((x) => x.d > 0).map((x) => `${x.n} (${entero(x.d)} g más)`);
  const frase = !meta ? 'Sin objetivo de macros.' : !desvio.length ? 'Vas cerca de tus objetivos de macros.'
    : [cortos.length ? `Vas corto de ${cortos.join(' y ')}` : '', pasados.length ? `${cortos.length ? 'y pasado' : 'Vas pasado'} de ${pasados.join(' y ')}` : ''].filter(Boolean).join(' ') + '.';
  const macrosT = tarjeta('', `<div class="fila entre"><h2>Macros</h2><span class="gris">media diaria</span></div>
    <div class="apiladas">${real ? macros.map(([n, c]) => `<span class="${c}" style="flex-grow:${real[c]}" title="${n} ${real[c]} % de las calorías"></span>`).join('') : ''}</div>
    ${macros.map(([n, c]) => `<div class="macro"><div class="fila"><span class="crece">${n}</span>
      <b>${r.media(c) === null ? '–' : `${entero(r.media(c))} g`}</b><span class="gris">${r.objetivo(c) > 0 ? `de ${entero(r.objetivo(c))} g` : ''}</span>
      <b class="pct">${real ? `${real[c]} %` : '–'}</b><span class="gris pct">${meta ? `obj. ${meta[c]} %` : ''}</span></div>
      ${relleno(r.objetivo(c) > 0 ? (r.media(c) ?? 0) / r.objetivo(c) : 0, c)}</div>`).join('')}
    <p class="aviso-caja">${frase}</p>`);

  const otros = [['Fibra', 'fibra', 'mín.'], ['Azúcares', 'azucares', 'máx.'], ['Saturadas', 'saturadas', 'máx.'], ['Sal', 'sal', 'máx.']];
  const otrosT = tarjeta('', `<div class="fila entre"><h2>Otros nutrientes</h2><span class="gris">media diaria</span></div>
    ${otros.map(([n, c, tipo]) => {
      const v = r.media(c);
      const m = r.objetivo(c) > 0 ? r.objetivo(c) : null;
      const mal = m !== null && v !== null && (tipo === 'mín.' ? m - v >= 0.5 : v > m * 1.001);
      const estado = m === null ? 'sin objetivo' : `${tipo === 'mín.' ? 'mínimo' : 'máximo'} ${decimal(m)} g${mal ? (tipo === 'mín.' ? ' · falta' : ' · por encima') : ''}`;
      return `<div class="macro"><div class="fila"><span class="crece">${n}</span><b>${v === null ? '–' : `${decimal(v, c === 'sal' ? 1 : 0)} g`}</b>
        <span class="${mal ? 'ambar' : 'gris'}">${estado}</span></div>${relleno(m && v !== null ? v / m : 0, mal ? 'fuera' : 'suave')}</div>`;
    }).join('')}`);

  const top = r.aportaciones('kcal').slice(0, 5);
  const topT = tarjeta('', `<div class="fila entre"><h2>Alimentos con más calorías</h2><span class="gris">del periodo</span></div>
    ${top.map((a) => `<div class="macro"><div class="fila"><span class="crece">${esc(a.nombre)}</span><b>${entero(a.valor)}</b><span class="gris">${a.pct} %</span></div>${relleno(a.valor / top[0].valor, 'suave')}</div>`).join('') || nota('Sin datos.')}`);

  return `<div class="rejilla-resumen">${calorias}${macrosT}${otrosT}${topT}${pesoTarjeta(r)}</div>`;
}

function pesoTarjeta(r) {
  const l = datos.pesos.filter(([f]) => f >= r.desde && f <= r.hasta);
  const ultimo = l.at(-1) ?? datos.pesos.filter(([f]) => f <= r.hasta).at(-1);
  const cabecera = `<div class="fila entre"><h2>Peso</h2><span class="gris">${datos.metaKg ? `meta ${decimal(datos.metaKg)} kg` : ''}</span></div>`;
  if (!ultimo) return tarjeta('', `${cabecera}${nota('No hay peso anotado.')}`);
  const cambio = l.length > 1 ? `${conSigno(l.at(-1)[1] - l[0][1], (v) => decimal(v))} kg en el periodo` : `el ${corta(ultimo[0])}`;
  let dibujo = nota('Con un solo registro en el periodo no hay gráfica.');
  if (l.length > 1) {
    const recta = C.tendencia(l);
    const valores = [...l.map((p) => p[1]), ...(recta ? [recta.inicio, recta.fin] : [])];
    const min = Math.min(...valores) - 0.3;
    const max = Math.max(...valores) + 0.3;
    const span = (C.fecha(l.at(-1)[0]) - C.fecha(l[0][0])) || 1;
    const x = (f) => 6 + ((C.fecha(f) - C.fecha(l[0][0])) / span) * 288;
    const y = (kg) => 6 + ((max - kg) / (max - min)) * 88;
    dibujo = `<svg viewBox="0 0 300 100" class="peso" role="img" aria-label="Peso: de ${decimal(l[0][1])} a ${decimal(l.at(-1)[1])} kg">
      ${recta ? `<line x1="${x(l[0][0])}" y1="${y(recta.inicio)}" x2="${x(l.at(-1)[0])}" y2="${y(recta.fin)}"/>` : ''}
      ${l.map(([f, kg]) => `<circle cx="${x(f)}" cy="${y(kg)}" r="3"><title>${corta(f)}: ${decimal(kg)} kg</title></circle>`).join('')}</svg>
      <div class="fila entre"><small class="gris">${corta(l[0][0])}</small><small class="gris">${corta(l.at(-1)[0])}</small></div>`;
  }
  return tarjeta('', `${cabecera}<p><b class="grande">${decimal(ultimo[1])}</b> kg <span class="gris">${cambio}</span></p>${dibujo}`);
}

// ---- Diario -------------------------------------------------------------------------------
/** El Diario va por semanas o por meses: con «3 meses» o «Año» elegidos, enseña el mes. */
const periodoDiario = (v) => (v.periodo === 'semana' ? 'semana' : 'mes');

function diarioPantalla() {
  const [a, b] = C.rango(periodoDiario(vista), vista.ancla);
  const conDatos = datos.apuntes.filter((x) => x.fecha >= a && x.fecha <= b);
  if (!vista.dia || vista.dia < a || vista.dia > b) vista.dia = hoy >= a && hoy <= b ? hoy : conDatos.map((x) => x.fecha).sort().at(-1) ?? a;
  const celdas = [];
  for (let i = 1; i < C.diaSemana(a); i++) celdas.push('<span></span>');
  for (let d = a; d <= b; d = C.masDias(d, 1)) {
    const r = C.resumen(datos, d, d, hoy);
    const kcal = r.kcalDe(d);
    const meta = r.meta(d).kcal;
    const [clase, estado] = d > hoy ? ['futuro', ''] : kcal === null ? ['sin', d === hoy ? 'hoy' : 'sin anotar']
      : d === hoy ? ['hoy', 'hoy'] : !meta ? ['neutro', 'sin objetivo'] : C.cumplido(kcal, meta) ? ['dentro', 'dentro'] : ['fuera', kcal > meta ? 'fuera ▲' : 'fuera ▼'];
    celdas.push(`<button class="celda ${clase}${d === vista.dia ? ' elegido' : ''}" data-dia="${d}" aria-pressed="${d === vista.dia}"
      aria-label="${fmt(d, { day: 'numeric', month: 'long' })}: ${kcal === null ? '' : `${entero(kcal)} kilocalorías, `}${estado}">
      <span>${+d.slice(8)}</span><b>${kcal === null ? '' : entero(kcal)}</b><small>${estado}</small></button>`);
  }
  const calendario = tarjeta('calendario', `<div class="semana">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => `<span>${x}</span>`).join('')}</div>
    <div class="dias">${celdas.join('')}</div>
    <p class="leyenda"><span><i class="dentro suave"></i>Dentro del objetivo</span><span><i class="fuera suave"></i>Fuera</span></p>`);
  return `<div class="dos-columnas">${calendario}${detalleDia(vista.dia)}</div>`;
}

function detalleDia(d) {
  const r = C.resumen(datos, d, d, hoy);
  const meta = r.meta(d);
  const titulo = mayuscula(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }));
  if (!r.apuntes.length) return tarjeta('', `<h2 class="sub">${titulo}</h2>${nota(d > hoy ? 'Todavía no ha llegado.' : 'No hay nada anotado.')}`);
  const cifra = (l, c) => { const v = l.map((a) => a.n[c]).filter((x) => x !== null); return v.length ? entero(v.reduce((s, x) => s + x, 0)) : '–'; };
  const macros = [['Proteínas', 'proteinas'], ['Hidratos', 'hidratos'], ['Grasas', 'grasas']];
  return tarjeta('detalle', `<h2 class="sub">${titulo}</h2>
    <p><b class="grande">${entero(r.kcalDe(d))}</b> kcal <span class="gris">${meta.kcal ? `de ${entero(meta.kcal)}` : 'sin objetivo'}</span></p>
    <div class="tres">${macros.map(([n, c]) => `<div><span class="gris">${n}</span><p><b>${cifra(r.apuntes, c)} g</b> <span class="gris">${meta[c] ? `de ${entero(meta[c])}` : ''}</span></p>
      ${relleno(meta[c] ? (r.total(c).valor ?? 0) / meta[c] : 0, c)}</div>`).join('')}</div>
    <table><thead class="oculto"><tr><th>Alimento</th><th>kcal</th><th>Proteínas</th><th>Hidratos</th><th>Grasas</th></tr></thead>
    ${C.COMIDAS.map((nombre, i) => {
      const l = r.apuntes.filter((a) => a.comida === i);
      if (!l.length) return '';
      return `<tbody><tr class="comida"><th scope="rowgroup">${nombre}</th><td>${cifra(l, 'kcal')} kcal</td><td>P ${cifra(l, 'proteinas')} g</td><td>H ${cifra(l, 'hidratos')} g</td><td>G ${cifra(l, 'grasas')} g</td></tr>
        ${l.map((a) => `<tr><td>${esc(a.alimento.nombre)} <span class="gris">${decimal(a.cantidad)} ${a.alimento.ml ? 'ml' : 'g'}</span></td>
          <td>${cifra([a], 'kcal')}</td><td>${cifra([a], 'proteinas')}</td><td>${cifra([a], 'hidratos')}</td><td>${cifra([a], 'grasas')}</td></tr>`).join('')}</tbody>`;
    }).join('')}</table>`);
}

// ---- Alimentos ----------------------------------------------------------------------------
export const EXPLICA_ANADIDOS = 'Incluye los azúcares de miel, siropes y zumos. Es una estimación por el tipo de alimento: la etiqueta solo da los azúcares totales.';

export const cantidadDe = (campo, v) => (v === null ? '–' : campo === 'kcal' ? `${entero(v)} kcal` : `${gramos(v)} g`);
const veces = (n) => (n === 1 ? '1 vez' : `${n} veces`);
const medida = (l) => `${entero(l.reduce((s, a) => s + a.cantidad, 0))} ${l.every((a) => a.alimento.ml) ? 'ml' : 'g'}`;

/** Los alimentos a los que les falta el dato en algún apunte, con cuánto se tomó de cada uno. */
export function sinElDato(r, campo) {
  const m = new Map();
  for (const a of r.apuntes) if (a.n[campo] === null) m.set(a.alimento.clave, [...(m.get(a.alimento.clave) ?? []), a]);
  return [...m.entries()].map(([clave, l]) => ({ clave, nombre: l.at(-1).alimento.nombre, apuntes: l }));
}

export const botonesNutriente = (lista, elegido) => `<div class="chips" role="group" aria-label="Nutriente">${lista.map(([c, n]) =>
  `<button data-nutriente="${c}" aria-pressed="${c === elegido}">${n}</button>`).join('')}</div>`;

function alimentosPantalla(r) {
  const campo = vista.nutriente;
  const nombre = C.NUTRIENTES.find(([c]) => c === campo)[1];
  const filas = r.aportaciones(campo);
  const sin = sinElDato(r, campo);
  const total = r.total(campo).valor;
  if (![...filas, ...sin].some((f) => f.clave === vista.alimento)) vista.alimento = filas[0]?.clave ?? sin[0]?.clave ?? null;
  const fila = (clave, texto, cifras) => `<li data-clave="${esc(clave)}"><button data-alimento="${esc(clave)}" aria-pressed="${clave === vista.alimento}">
      <span class="crece">${esc(texto)}</span>${cifras}</button></li>`;
  const lista = tarjeta('tabla', `<div class="fila entre"><h2>${nombre} del periodo</h2><b>${cantidadDe(campo, total)}</b></div>
    ${r.enCurso && r.porDia.has(r.hoy) ? nota('Incluye hoy, en curso.') : ''}
    ${campo === 'anadidos' ? `<details class="explica"><summary>Qué son los azúcares añadidos</summary><p class="nota">${EXPLICA_ANADIDOS}</p></details>` : ''}
    <input type="search" id="buscar" placeholder="Buscar alimento" aria-label="Buscar alimento" value="${esc(vista.buscar)}">
    <ul class="alimentos">${filas.map((f) => fila(f.clave, f.nombre, `<b>${cantidadDe(campo, f.valor)}</b><span class="pct">${f.pct} %</span><small class="gris">${veces(f.apuntes.length)}</small>`)).join('')}</ul>
    ${filas.length ? '' : nota(r.apuntes.length ? `Ningún alimento aporta ${nombre.toLowerCase()} en este periodo.` : 'No hay nada anotado en este periodo.')}
    ${sin.length ? `<details class="sin-dato"><summary>${sin.length === 1 ? '1 alimento sin este dato' : `${sin.length} alimentos sin este dato`}</summary>
      <ul class="alimentos">${sin.map((f) => fila(f.clave, f.nombre, `<small class="gris">${medida(f.apuntes)} · ${veces(f.apuntes.length)}</small>`)).join('')}</ul></details>` : ''}`);
  const apuntes = r.apuntes.filter((a) => a.alimento.clave === vista.alimento);
  let lado = '';
  if (apuntes.length) {
    const dias = [...new Set(apuntes.map((a) => a.fecha))].sort().reverse();
    lado = tarjeta('lado', `<h2 class="titulo">${esc(apuntes.at(-1).alimento.nombre)}</h2><p class="gris">${veces(apuntes.length)}, ${medida(apuntes)} en total</p>
      <h2>Cuándo lo tomaste</h2>
      <ul class="dias-lista">${dias.map((d) => {
        const l = apuntes.filter((a) => a.fecha === d).sort((a, b) => a.comida - b.comida);
        return `<li><a href="#diario" data-ir="${d}">${mayuscula(fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }))}</a>
          <span class="gris">${l.map((a) => `${C.COMIDAS[a.comida].toLowerCase()} (${entero(a.cantidad)} ${a.alimento.ml ? 'ml' : 'g'})`).join(', ')}</span></li>`;
      }).join('')}</ul>
      <h2>Qué parte del periodo aporta</h2>
      ${C.NUTRIENTES.map(([c, n]) => {
        const t = r.total(c).valor;
        const v = apuntes.map((a) => a.n[c]).filter((x) => x !== null);
        const pct = t > 0 && v.length ? Math.round((v.reduce((s, x) => s + x, 0) * 100) / t) : null;
        return `<div class="aporte"><span>${n}</span>${relleno((pct ?? 0) / 100, 'suave')}<b>${pct === null ? '–' : `${pct} %`}</b></div>`;
      }).join('')}`);
  }
  return `${botonesNutriente(C.NUTRIENTES, campo)}<div class="tabla-y-lado">${lista}${lado}</div>`;
}

// ---- Análisis -----------------------------------------------------------------------------
function analisisPantalla(r) {
  const referencias = nota('Referencias de la OMS. La etiqueta no separa los azúcares libres: es una estimación según el tipo de alimento. Las grasas trans no se pueden calcular, porque no figuran en las etiquetas. Es orientativo, no un consejo médico.');
  if (!r.dias) return (r.enCurso ? soloHoy(r, 'analisis') : tarjeta('', nota('No hay nada anotado en este periodo.'))) + referencias;
  const pocos = r.dias < 3 ? `<p class="aviso-caja"><b>Hay pocos datos: ${r.dias} ${r.dias === 1 ? 'día anotado' : 'días anotados'}. Con menos de 3, tómalo con cautela.</b></p>` : '';
  return `${pocos}<div class="dos-iguales">${tarjetaSaturadas(r)}${tarjetaAzucares(r)}</div>${referencias}`;
}

const cabecera = (titulo, v) => `<div class="fila entre"><h2>${titulo}</h2>${v ? `<span class="pildora ${v.porEncima ? 'encima' : 'bien'}">${v.porEncima ? 'Por encima' : 'Dentro'}</span>` : ''}</div>`;
const superados = (v) => ` Lo superaste ${v.diasEncima} de ${v.dias} ${v.dias === 1 ? 'día' : 'días'}.`;
const nombres = (l) => l.map((n) => n[0].toLowerCase() + n.slice(1)).join(' y ');
const propuesta = (v) => {
  const c = v.cambio;
  if (!c) return '';
  return `<p class="aviso-caja">${esc(c.basta
    ? `Con la mitad de ${nombres(c.nombres)} te quedarías en ${gramos(c.media)} g al día.`
    : `Ni con la mitad de ${nombres(c.nombres)} bajarías del máximo: te quedarías en ${gramos(c.media)} g al día ${gramos(c.maximo) === gramos(v.maximo)
      ? `(máximo ${gramos(c.maximo)} g).` : `(al comer menos calorías, el máximo bajaría a ${gramos(c.maximo)} g).`}`)}</p>`;
};
const partes = (l) => l.map((a) => `<div class="aporte"><span>${esc(a.nombre)}</span>${relleno(a.pct / 100, 'fuera')}<b>${a.pct} %</b></div>`).join('');

function barrasDiarias(r, valores, descripcion) {
  if (r.desde === r.hasta) return '';
  const lista = tramos(r, vista.periodo);
  return grafica(lista.map((t) => {
    const l = t.dias.map((d) => valores(t.origen, d));
    const media_ = (i) => media(l.map((x) => x.partes[i][0])) ?? 0;
    const maximo = media(l.map((x) => x.maximo).filter((v) => v > 0));
    const p = l.length ? l[0].partes.map((x, i) => [media_(i), x[1]]) : [];
    const total = p.reduce((s, x) => s + x[0], 0);
    const encima = !t.enCurso && l.length && maximo && media(l.map((x) => x.vigilado)) > maximo;
    if (p.length === 1) p[0][1] = encima ? 'fuera' : 'dentro';
    return { partes: p, marca: maximo, etiqueta: t.etiqueta, signo: encima ? '▲' : '', enCurso: t.enCurso,
      titulo: `${t.titulo}${t.enCurso ? ', en curso' : ''}: ${l.length ? `${gramos(total)} g${maximo ? `, máximo ${gramos(maximo)} g${encima ? ', por encima' : ''}` : ''}` : 'sin anotar'}` };
  }), descripcion) + (lista.some((t) => t.enCurso) ? `<p class="leyenda">${leyendaHoy(lista)}</p>` : '');
}

function tarjetaSaturadas(r) {
  const v = C.saturadas(r);
  if (!v) return tarjeta('', `${cabecera('Grasas saturadas', null)}${nota('Ningún alimento de este periodo tiene el dato de saturadas.')}${faltan(r, 'saturadas', 'saturadas')}`);
  const propio = r.objetivo('saturadas') > 0;
  return tarjeta('', `${cabecera('Grasas saturadas', v)}
    <p><b class="grande">${gramos(v.media)}</b> g al día, ${v.pctKcal} % de tus calorías</p>
    <p class="gris">${propio ? `Tu máximo: ${gramos(v.maximo)} g.` : `Máximo recomendado: ${gramos(v.maximo)} g (10 %).`}${superados(v)}</p>
    ${barrasDiarias(r, (origen, d) => { const x = (origen === r ? v : C.saturadas(origen)).porDia.get(d); return { partes: [[x.valor, 'dentro']], vigilado: x.valor, maximo: x.maximo }; }, 'Grasas saturadas por día')}
    <h2>De dónde vienen</h2>${partes(v.principales)}${propuesta(v)}${faltan(r, 'saturadas', 'saturadas')}`);
}

function tarjetaAzucares(r) {
  const v = C.libres(r);
  if (!r.apuntes.some((a) => a.n.azucares !== null)) return tarjeta('', `${cabecera('Azúcares', v)}${nota('Ningún alimento de este periodo tiene el dato de azúcares.')}`);
  const clases = C.porClase(r);
  const total = clases[0] + clases[1] + clases[2];
  const nombresClase = ['propios del alimento', 'probables libres', 'sin clasificar'];
  const grafico = barrasDiarias(r, (origen, d) => {
    const l = origen.porDia.get(d);
    const de = (c) => l.filter((a) => a.alimento.clase === c).reduce((s, a) => s + (a.n.azucares ?? 0), 0);
    return { partes: [[de(1), 'libre'], [de(0), 'propio'], [de(2), 'sinclase']], vigilado: de(1), maximo: (origen === r ? v : C.libres(origen))?.porDia.get(d).maximo };
  }, 'Azúcares por día');
  const dudosos = new Map();
  for (const a of r.apuntes) if (a.alimento.clase === C.SIN && (a.n.azucares ?? 0) >= 0.5) dudosos.set(a.alimento.clave, [a.alimento.nombre, (dudosos.get(a.alimento.clave)?.[1] ?? 0) + a.n.azucares]);
  const meta = r.objetivo('azucares');
  return tarjeta('', `${cabecera('Azúcares', v)}
    <p><b class="grande">${gramos(total)}</b> g al día${v ? `, <span class="gris">máximo de libres: ${gramos(v.maximo)} g</span>` : ''}</p>
    ${v ? `<p class="gris">Máximo de libres: 10 % de las calorías (${v.pctKcal} % en este periodo).${superados(v)} La línea marca ese máximo.</p>` : ''}
    ${grafico}
    <p class="leyenda">${[1, 0, 2].filter((c) => clases[c] > 0 || c !== 2).map((c) => `<span><i class="${['propio', 'libre', 'sinclase'][c]}"></i>${gramos(clases[c])} g ${nombresClase[c]}</span>`).join('')}</p>
    ${v?.principales.length ? `<h2>De dónde vienen los libres</h2>${partes(v.principales)}` : ''}${v ? propuesta(v) : ''}
    ${dudosos.size ? `<p class="gris">Sin clasificar: ${[...dudosos.values()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, t]) => `${esc(n)} (${gramos(t / r.dias)} g al día)`).join(', ')}. Se cambia en el móvil.</p>` : ''}
    ${meta > 0 ? `<p>Tu máximo de azúcares totales: ${gramos(meta)} g. ${total > meta ? 'Por encima' : 'Dentro'} (${gramos(total)} g).</p>` : ''}
    ${faltan(r, 'azucares', 'azúcares')}`);
}

// ---- marco --------------------------------------------------------------------------------
function cuando(generado) {
  const d = new Date(generado);
  const hora = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const local = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return `${local === hoy ? 'hoy' : local === C.masDias(hoy, -1) ? 'ayer' : corta(local)}, ${hora}`;
}

/** «Datos del móvil: …» y los avisos que dependen de la fecha de los datos. */
export function fechaDatos(d, dia) {
  hoy = dia;
  return d ? cuando(d.generado) : '';
}

export function avisosDatos(d, dia) {
  const l = [];
  if (d?.hoy < dia) l.push(`Los datos son del ${corta(d.hoy)}: ese día ya cuenta como terminado y puede faltar información.`);
  if (d && Date.now() - Date.parse(d.generado) > 2 * 86_400_000) l.push('<b>Atención:</b> estos datos tienen más de 2 días. Abre MyFood en el móvil o pulsa «Enviar ahora».');
  return l;
}

/** La barra del periodo y la pestaña [p]. [v] es la vista (se completa al pintar) y [dia] el día en curso. */
export function cuerpo(d, v, dia, p) {
  datos = d;
  vista = v;
  hoy = dia;
  const enDiario = p === 'diario';
  const periodo = enDiario ? periodoDiario(vista) : vista.periodo;
  const [a, b] = C.rango(periodo, vista.ancla);
  const r = C.resumen(datos, a, b, hoy);
  const barra = `<div class="periodo">
      <button class="flecha" data-mover="-1" aria-label="Periodo anterior">‹</button><h2>${tituloPeriodo(periodo, vista.ancla)}</h2>
      <button class="flecha" data-mover="1" aria-label="Periodo siguiente" ${b >= hoy ? 'disabled' : ''}>›</button>
      <span class="gris">${C.textoFechas(a, b, hoy)} · ${C.recuento(r)}</span>
      <div class="selector" role="group" aria-label="Periodo">${PERIODOS.filter(([k]) => !enDiario || k === 'semana' || k === 'mes').map(([k, n]) => `<button data-periodo="${k}" aria-pressed="${k === periodo}">${n}</button>`).join('')}</div></div>`;
  if (p === 'resumen') {
    const [x, y] = C.rango(periodo, C.mover(periodo, vista.ancla, -1));
    return barra + (!r.dias && r.enCurso ? soloHoy(r, p) : resumenPantalla(r, C.resumen(datos, x, y, hoy)));
  }
  return barra + (p === 'diario' ? diarioPantalla() : p === 'alimentos' ? alimentosPantalla(r.conHoy()) : analisisPantalla(r));
}

/**
 * Lo pulsado (sus `data-*`) cambia la vista. Devuelve el selector que recupera el foco, `true` si hay que
 * repintar sin foco, `'diario'` si hay que ir a esa pestaña, o `null` si no era nada de esto.
 */
export function pulsar(v, d, pestana) {
  if (d.periodo) v.periodo = d.periodo;
  else if (d.mover) v.ancla = C.moverHasta(pestana === 'diario' ? periodoDiario(v) : v.periodo, v.ancla, +d.mover, hoy);
  else if (d.dia) v.dia = d.dia;
  else if (d.nutriente) v.nutriente = d.nutriente;
  else if (d.alimento !== undefined) v.alimento = d.alimento;
  else if (d.ir) { v.dia = d.ir; v.ancla = d.ir; return 'diario'; }
  else return null;
  return d.nutriente ? `[data-nutriente="${d.nutriente}"]` : d.dia ? `[data-dia="${d.dia}"]` : d.periodo ? `[data-periodo="${d.periodo}"]` : d.mover ? `[data-mover="${d.mover}"]` : true;
}

export function filtrar(raiz, buscar) {
  const t = buscar.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase().trim();
  raiz.querySelectorAll('.alimentos li').forEach((li) => { li.hidden = !li.dataset.clave.includes(t); });
}
