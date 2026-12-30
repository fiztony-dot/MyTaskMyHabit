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
const SIN_DIAS = 'Las medias empiezan mañana.';

export const nuevaVista = (dia) => ({ periodo: 'mes', ancla: dia, dia: null, nivel: null, nutriente: 'kcal', buscar: '', alimento: null });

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
          ${b.partes.map((p) => `<span class="${p[1]}" style="flex-grow:${p[0]}"></span>`).join('')}</div>` : ''}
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
    const estado = valor === null ? 'sin anotar' : `${entero(valor)} kcal${marca ? `, objetivo ${entero(marca)}${t.enCurso ? '' : `, ${fuera ? 'por encima' : 'dentro'}`}` : ''}`;
    return {
      partes: valor === null ? [] : [[valor, !marca ? 'neutro' : !fuera ? 'dentro' : 'por-encima']], marca, etiqueta: t.etiqueta, enCurso: t.enCurso,
      titulo: `${t.titulo}${t.enCurso ? ', en curso' : ''}: ${estado}`, signo: fuera ? '▲' : '',
    };
  });
  return `${grafica(barras, `Calorías ${vista.periodo === 'anio' ? 'por mes' : vista.periodo === 'trimestre' ? 'por semana' : 'por día'}`)}
    <p class="leyenda"><span><i class="dentro"></i>Cumplido (hasta +5 %)</span><span><i class="por-encima"></i>Por encima ▲</span><span><i class="neutro"></i>Sin objetivo</span><span>— Objetivo</span>${leyendaHoy(l)}</p>`;
}

/** Sin ningún día terminado: se dice y se enseña lo de hoy. */
function soloHoy(r, p) {
  const h = r.deHoy;
  const aviso = tarjeta('', `<p class="aviso-caja">${SIN_DIAS}</p>`);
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
    .filter((x) => x.m > 0 && !C.macroDentro(x.m + x.d, x.m));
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
      : d === hoy ? ['hoy', 'hoy'] : !meta ? ['neutro', 'sin objetivo'] : C.cumplido(kcal, meta) ? ['dentro', 'dentro'] : ['por-encima', 'por encima'];
    celdas.push(`<button class="celda ${clase}${d === vista.dia ? ' elegido' : ''}" data-dia="${d}" aria-pressed="${d === vista.dia}"
      aria-label="${fmt(d, { day: 'numeric', month: 'long' })}: ${kcal === null ? '' : `${entero(kcal)} kilocalorías, `}${estado}">
      <span>${+d.slice(8)}</span><b>${kcal === null ? '' : entero(kcal)}</b><small>${estado}</small></button>`);
  }
  const calendario = tarjeta('calendario', `<div class="semana">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => `<span>${x}</span>`).join('')}</div>
    <div class="dias">${celdas.join('')}</div>
    <p class="leyenda"><span><i class="dentro suave"></i>Dentro del objetivo</span><span><i class="por-encima suave"></i>Por encima</span></p>`);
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
        ${l.map((a) => {
          const k = `${d}-${r.apuntes.indexOf(a)}`;
          const texto = `${esc(a.alimento.nombre)} <span class="gris">${decimal(a.cantidad)} ${a.alimento.ml ? 'ml' : 'g'}</span>`;
          const fichas = fichasDe([a]);
          return `<tr><td>${fichas.length ? `<button class="mf-apunte" data-fila="${k}" aria-expanded="${vista.fila === k}">${texto}</button>` : texto}${
            fichas.some((f) => datos.pendientes?.has(f.ref)) ? ' <span class="mf-pendiente">pendiente</span>' : ''}</td>
          <td>${cifra([a], 'kcal')}</td><td>${cifra([a], 'proteinas')}</td><td>${cifra([a], 'hidratos')}</td><td>${cifra([a], 'grasas')}</td></tr>${
            fichas.length && vista.fila === k ? `<tr><td colspan="5" class="mf-editar">${botonesEditar(fichas)}</td></tr>` : ''}`;
        }).join('')}</tbody>`;
    }).join('')}</table>`);
}

// ---- Alimentos ----------------------------------------------------------------------------
export const EXPLICA_ANADIDOS = 'Son los que se añaden al elaborar un alimento, más los de miel, jarabes y zumos. Fruta, verdura, carne, pescado, huevo, arroz, legumbres, leche y yogur natural tienen 0. En los elaborados se miran los ingredientes; si además tienen azúcar propio, la parte añadida es una estimación (≈). Sin ingredientes ni forma de saberlo, queda sin dato.';

export const cantidadDe = (campo, v) => (v === null ? '–' : campo === 'kcal' ? `${entero(v)} kcal` : `${gramos(v)} g`);
const veces = (n) => (n === 1 ? '1 vez' : `${n} veces`);
const medida = (l) => `${entero(l.reduce((s, a) => s + a.cantidad, 0))} ${l.every((a) => a.alimento.ml) ? 'ml' : 'g'}`;

/** Las fichas de mi lista a las que corresponden esos apuntes; solo donde se puede editar (la PWA). */
const fichasDe = (apuntes) => (datos.editable ? (datos.fichas ?? []).filter((f) => apuntes.some((a) => f.en.includes(a.alimento.indice))) : []);
const botonesEditar = (fichas) => fichas.map((f) => `<button class="mf-boton" data-editar="${esc(f.ref)}">Editar${fichas.length > 1 ? ` «${esc(f.nombre)}»` : ''}</button>${
  datos.pendientes?.has(f.ref) ? '<span class="mf-pendiente">Pendiente de llegar al móvil</span>' : ''}`).join(' ');

/** Los de mi lista con un valor imposible o dudoso que no he dado por bueno. */
const fichasPorRevisar = () => (datos.fichas ?? []).map((f) => {
  const problemas = C.revisar(Object.fromEntries(C.CAMPOS.map((c, i) => [c, f.n[i]])), f.nombre, f.grupo, f.porMl).filter((p) => p.imposible || !f.ok);
  return { f, problemas, mal: C.anotadoMal(f, problemas, datos.apuntes.filter((a) => f.en.includes(a.alimento.indice))) };
}).filter((x) => x.problemas.length || x.mal.length);
const dichoMal = (f, mal) => (mal.length ? [`Lo anotado tiene un valor raro; la ficha dice ${mal.map((c) => `${c} ${decimal(f.n[C.CAMPOS.indexOf(c)], 2)}`).join(', ')} por 100.`] : []);
function avisoPorRevisar() {
  const l = fichasPorRevisar();
  if (!l.length) return '';
  return `<details class="por-revisar"><summary>${l.length === 1 ? '1 alimento por revisar' : `${l.length} alimentos por revisar`}</summary>
    <ul>${l.map(({ f, problemas, mal }) => `<li><span><b>${esc(f.nombre)}</b><br>${[...problemas.map((p) => p.texto), ...dichoMal(f, mal)].map(esc).join('<br>')}</span><span>${
    datos.editable ? `${mal.length && !datos.pendientes?.has(f.ref) ? `<button class="mf-boton" data-anotado="${esc(f.ref)}" data-campos="${mal.join(' ')}">Corregir lo anotado</button> ` : ''}${botonesEditar([f]).replace(/ «[^»]*»/, '')}` : '<small class="gris">Corrígelo en el móvil</small>'}</span></li>`).join('')}</ul></details>`;
}

/** Los alimentos a los que les falta el dato en algún apunte, con cuánto se tomó de cada uno. */
export function sinElDato(r, campo) {
  const m = new Map();
  for (const a of r.apuntes) if (a.n[campo] === null) m.set(a.alimento.clave, [...(m.get(a.alimento.clave) ?? []), a]);
  return [...m.entries()].map(([clave, l]) => ({ clave, nombre: l.at(-1).alimento.nombre, apuntes: l }));
}

export const botonesNutriente = (lista, elegido) => `<div class="chips" role="group" aria-label="Nutriente">${lista.map(([c, n]) =>
  `<button data-nutriente="${c}" aria-pressed="${c === elegido}">${n}</button>`).join('')}</div>`;

/** Los macros se ven con su barra partida y sus gramos; el resto de nutrientes, en la lista de siempre. */
function filasDesglose(d) {
  const maximo = d.filas[0].gramos;
  const parte = (valor, clase) => (valor > 0 ? `<i class="${clase}" style="width:${((valor * 100) / maximo).toFixed(1)}%"></i>` : '');
  return d.filas.map((f) => `<li data-clave="${esc(f.clave)}"><button data-alimento="${esc(f.clave)}" aria-pressed="${f.clave === vista.alimento}" class="con-barra">
      <span class="linea"><span class="crece">${esc(f.nombre)}</span><b>${f.cifra}</b></span>
      <span class="partes">${parte(f.fuerte, 'p-fuerte')}${parte(f.suave, 'p-suave')}${parte(f.neutro, 'p-neutro')}</span>
      <small class="gris">${f.detalle ? `${f.detalle} · ` : ''}${veces(f.veces)}</small></button>
    ${f.muchas ? `<details class="muchas"><summary>muchas saturadas</summary><p class="nota">${f.muchas}</p></details>` : ''}</li>`).join('');
}

function alimentosPantalla(r) {
  const campo = vista.nutriente;
  const nombre = C.NUTRIENTES.find(([c]) => c === campo)[1];
  const filas = r.aportaciones(campo);
  const sin = sinElDato(r, campo);
  const total = r.total(campo).valor;
  const d = ['proteinas', 'hidratos', 'grasas'].includes(campo) ? C.desglose(r, campo) : null;
  if (![...filas, ...sin].some((f) => f.clave === vista.alimento)) vista.alimento = filas[0]?.clave ?? sin[0]?.clave ?? null;
  const fila = (clave, texto, cifras) => `<li data-clave="${esc(clave)}"><button data-alimento="${esc(clave)}" aria-pressed="${clave === vista.alimento}">
      <span class="crece">${esc(texto)}</span>${cifras}</button></li>`;
  const lista = tarjeta('tabla', `<div class="fila entre"><h2>${nombre} del periodo</h2><b>${cantidadDe(campo, total)}</b></div>
    ${r.enCurso && r.porDia.has(r.hoy) ? nota('Incluye hoy, en curso.') : ''}
    ${campo === 'anadidos' ? `<details class="explica"><summary>Qué son los azúcares añadidos</summary><p class="nota">${EXPLICA_ANADIDOS}</p></details>` : ''}
    <input type="search" id="buscar" placeholder="Buscar alimento" aria-label="Buscar alimento" value="${esc(vista.buscar)}">
    ${d ? `<p class="cabecera-desglose">${d.cabecera}</p>` : ''}
    ${d?.leyenda.length ? `<details class="explica leyenda de-${campo}"><summary><span class="p-fuerte">${d.leyenda[0]}</span><span class="p-suave">${d.leyenda[1]}</span></summary>
      <p class="nota">${d.explica ?? EXPLICA_ANADIDOS}</p></details>` : ''}
    <ul class="alimentos${d ? ` desglose de-${campo}` : ''}">${d ? filasDesglose(d) : filas.map((f) => fila(f.clave, f.nombre, `<b>${cantidadDe(campo, f.valor)}</b><span class="pct">${f.pct} %</span><small class="gris">${veces(f.apuntes.length)}</small>`)).join('')}</ul>
    ${filas.length ? '' : nota(r.apuntes.length ? `Ningún alimento aporta ${nombre.toLowerCase()} en este periodo.` : 'No hay nada anotado en este periodo.')}
    ${sin.length ? `<details class="sin-dato"><summary>${sin.length === 1 ? '1 alimento sin este dato' : `${sin.length} alimentos sin este dato`}</summary>
      <ul class="alimentos">${sin.map((f) => fila(f.clave, f.nombre, `<small class="gris">${medida(f.apuntes)} · ${veces(f.apuntes.length)}</small>`)).join('')}</ul></details>` : ''}`);
  const apuntes = r.apuntes.filter((a) => a.alimento.clave === vista.alimento);
  let lado = '';
  if (apuntes.length) {
    const dias = [...new Set(apuntes.map((a) => a.fecha))].sort().reverse();
    lado = tarjeta('lado', `<h2 class="titulo">${esc(apuntes.at(-1).alimento.nombre)}</h2><p class="gris">${veces(apuntes.length)}, ${medida(apuntes)} en total</p>
      ${fichasDe(apuntes).length ? `<p class="mf-editar">${botonesEditar(fichasDe(apuntes))}</p>` : ''}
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
  return `${avisoPorRevisar()}${botonesNutriente(C.NUTRIENTES, campo)}<div class="tabla-y-lado">${lista}${lado}</div>`;
}

// ---- Análisis -----------------------------------------------------------------------------
const ALTO = 100;

/** La porción [i] de la pirámide: conserva siempre su forma y se llena de izquierda a derecha. */
function porcion(i, total, estado, fraccion) {
  const ancho = (k) => 6 + (94 * k) / total;
  const [a, b] = [ancho(i), ancho(i + 1)];
  const puntos = `${50 - a / 2},0 ${50 + a / 2},0 ${50 + b / 2},${ALTO} ${50 - b / 2},${ALTO}`;
  const corte = 50 - b / 2 + Math.max(0, Math.min(1, fraccion)) * b;
  const x = (izq, w) => Math.max(izq, Math.min(corte, izq + w));
  const lleno = estado === 'falta' && fraccion > 0
    ? `<polygon class="lleno" points="${50 - a / 2},0 ${x(50 - a / 2, a)},0 ${x(50 - b / 2, b)},${ALTO} ${50 - b / 2},${ALTO}"/>` : '';
  return `<span class="forma"><svg viewBox="0 0 100 ${ALTO}" preserveAspectRatio="none" aria-hidden="true"><polygon class="${estado}" points="${puntos}"/>${lleno}</svg></span>`;
}

const deLaPiramide = (cuando) => cuando.replace(/^en /, 'de ').replace(/^el /, 'del ');
const lista = (l) => `<ul class="aportan">${l.map((x) => `<li><span>${esc(x.nombre)}</span><b>${x.texto}</b></li>`).join('')}</ul>`;
const desplegable = (titulo, cuerpoHtml) => `<details><summary>${titulo}</summary>${cuerpoHtml}</details>`;
const cuantos = (n, uno, varios) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);

function detalleNivel(n) {
  const grupos = [...new Set(n.detalle.map((x) => x.grupo))];
  return `<div class="detalle-nivel" id="detalle-nivel"><h3>${n.nombre}</h3><p>${n.texto}</p>
    ${(n.partes ?? []).map((t) => `<p>${t}</p>`).join('')}
    ${n.detalle.length ? grupos.map((g) => `${grupos.length > 1 ? `<h4>${C.GRUPOS.find(([c]) => c === g)[1]}</h4>` : ''}
      ${lista(n.detalle.filter((x) => x.grupo === g).map((x) => ({ nombre: `${x.nombre}${x.estimado ? ' (estimación)' : ''}`, texto: x.texto })))}`).join('') : nota('No hay alimentos de este grupo en el periodo.')}
    <p class="nota">${n.nota}</p></div>`;
}

function piramide(b) {
  if (!b.niveles.some((n) => n.id === vista.nivel)) vista.nivel = null;
  const elegido = b.niveles.find((n) => n.id === vista.nivel);
  return tarjeta('piramide', `<h2 class="titulo">Tu pirámide ${deLaPiramide(b.cuando)}</h2><p class="nota">${b.subtitulo}</p>
    ${b.espera ? `<p class="aviso-caja">${b.espera}</p>` : ''}
    <div class="niveles">${b.niveles.map((n, i) => `<button class="nivel ${n.estado}" data-nivel="${n.id}" aria-expanded="${n.id === vista.nivel}">
      ${porcion(i, b.niveles.length, n.estado, n.fraccion)}<span class="texto"><b>${n.nombre}</b><span>${n.texto}</span></span></button>`).join('')}</div>
    ${b.espera ? '' : '<p class="leyenda"><span><i class="verde"></i>Cumplido</span><span><i class="falta"></i>Falta</span><span><i class="demas"></i>De más</span></p>'}
    <p>${b.huevos}</p>
    ${elegido ? detalleNivel(elegido) : nota('Toca un nivel para ver los alimentos contados y la recomendación.')}
    ${b.sinClasificar.length ? desplegable(`${cuantos(b.sinClasificar.length, 'alimento sin clasificar: no cuenta', 'alimentos sin clasificar: no cuentan')} en la pirámide`,
      `<ul>${b.sinClasificar.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>${nota('El grupo se cambia en el móvil, en la ficha del alimento.')}`) : ''}`);
}

function tarjetaUltra(u) {
  return tarjeta('ultra', `<h2>Ultraprocesados</h2>${u.frases.map((f, i) => `<p${i === 0 ? ' class="destacado"' : ''}>${f}</p>`).join('')}
    ${u.principales.length ? `<h3>Los que más aportan</h3>${lista(u.principales)}` : ''}
    ${u.sinClasificar?.length ? desplegable(cuantos(u.sinClasificar.length, 'alimento sin clasificar', 'alimentos sin clasificar'), `<ul>${u.sinClasificar.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`) : ''}`);
}

/** El detalle por días (media al día en las barras de una semana o de un mes). */
function porDias(r, t, unidad) {
  const l = tramos(r.conHoy(), vista.periodo);
  const valores = new Map(t.porDia.map((d) => [d.fecha, d]));
  const barras = l.map((x) => {
    const dias = [...valores.keys()].filter((d) => d >= x.t && (vista.periodo === 'semana' || vista.periodo === 'mes' ? d === x.t : d < C.mover(vista.periodo === 'anio' ? 'mes' : 'semana', x.t, 1)));
    const v = media(dias.map((d) => valores.get(d).valor));
    const limite = media(dias.map((d) => valores.get(d).limite));
    const pasa = v !== null && t.minimo !== true && v > limite;
    return {
      partes: v === null ? [] : [[v, pasa ? 'fuera' : 'dentro']], marca: limite, etiqueta: x.etiqueta, signo: pasa ? '▲' : '', enCurso: x.t === r.hoy,
      titulo: `${x.titulo}: ${v === null ? 'sin anotar' : `${unidad(v)}, ${t.minimo ? 'mínimo' : 'límite'} ${unidad(limite)}`}`,
    };
  });
  const porTramo = vista.periodo === 'anio' || vista.periodo === 'trimestre';
  return desplegable('Ver por días', `${grafica(barras, `${t.nombre} por día`)}<p class="nota">${porTramo ? 'Media al día. ' : ''}La línea marca ${t.minimo ? 'el mínimo' : 'el límite'} de cada día.</p>`);
}

const decir = (v) => `${gramos(v)} g`;
const barraLimite = (t) => (t.fraccion === null ? '' : `<div class="medida ${t.estado}" role="img" aria-label="${Math.round(t.fraccion * 100)} %"><span style="width:${Math.min(100, t.fraccion * 100)}%"></span></div>`);
const estadoTexto = { bien: ['bien', 'Dentro'], encima: ['encima', 'Por encima'], falta: ['encima', 'Falta'], sin: ['', 'Sin comparar'] };

// ---- completar datos ----------------------------------------------------------------------
const NOMBRE_DATO = { grupo: 'Grupo', nova: 'Procesado', saturadas: 'Saturadas', fibra: 'Fibra', azucares: 'Azúcares', sal: 'Sal', epa: 'EPA', dha: 'DHA', ala: 'ALA (omega 3 vegetal)' };
const PROCESADO = [null, 'Sin procesar', 'Ingrediente de cocina', 'Procesado', 'Ultraprocesado'];
const valorDato = (k, v) => (k === 'grupo' ? C.GRUPOS.find(([c]) => c === v)?.[1] : k === 'nova' ? PROCESADO[v]
  : typeof v === 'number' ? `${v.toLocaleString('es-ES', { maximumFractionDigits: v < 1 ? 2 : 1 })} g` : null) ?? 'No está claro';

/** Los alimentos que esperan respuesta, primero los que más calorías ponen. */
export function porCompletar(d) {
  const total = d.apuntes.reduce((s, a) => s + (a.n.kcal ?? 0), 0);
  return (d.fichas ?? []).filter((f) => f.c && (Object.keys(f.c.propuesta).length || f.c.foto))
    .map((f) => {
      const en = new Set(f.en);
      const kcal = d.apuntes.reduce((s, a) => s + (en.has(a.alimento.indice) ? a.n.kcal ?? 0 : 0), 0);
      return { f, kcal, pct: total > 0 ? Math.round((kcal * 100) / total) : 0 };
    })
    .sort((a, b) => b.kcal - a.kcal);
}

function tarjetaCompletar({ f, pct }) {
  const p = f.c.propuesta;
  const filas = ['grupo', 'nova', 'saturadas', 'fibra', 'azucares', 'sal', 'ala', 'epa', 'dha'].filter((k) => p[k]).map((k) => [NOMBRE_DATO[k], valorDato(k, p[k].v)]);
  if (f.c.foto && !p.nova) filas.push([NOMBRE_DATO.nova, 'No está claro']);
  const motivo = f.c.foto ? 'Con una foto de los ingredientes se sabría: hazla en el móvil.' : `${[...new Set(Object.values(p).map((x) => x.de))].join('. ')}.`;
  return tarjeta('limite', `<h2>${esc(f.nombre)}</h2><p class="nota">${pct} % de tus calorías</p>
    ${filas.map(([n, v]) => `<div class="fila entre"><span class="gris">${n}</span><span>${v}</span></div>`).join('')}
    <p class="nota">${esc(motivo)}</p>
    <div class="fila">${Object.keys(p).length ? `<button class="mf-boton principal" data-responder="aceptar" data-ficha="${esc(f.ref)}">Aceptar</button>` : ''}
    <button class="mf-boton" data-editar="${esc(f.ref)}">Corregir</button>
    <button class="mf-enlace" data-responder="nose" data-ficha="${esc(f.ref)}">No lo sé</button></div>`);
}

function completarPantalla() {
  const lista = porCompletar(datos);
  const seguros = lista.filter((x) => x.f.c.seguro && Object.keys(x.f.c.propuesta).length);
  return `<div><button class="mf-enlace" data-completar="no">‹ Volver al análisis</button></div>
    <h2 class="bloque">Completar datos</h2>
    ${nota(lista.length ? 'He buscado lo que falta. Revisa y acepta: primero salen los que más pesan en lo que comes.' : 'No queda nada por responder. Lo demás se completa solo en el móvil.')}
    <div class="tres-tarjetas">${lista.map(tarjetaCompletar).join('')}</div>
    ${seguros.length ? `<div><button class="mf-boton principal" data-responder="aceptar" data-ficha="${esc(seguros.map((x) => x.f.ref).join(' '))}">${seguros.length === 1 ? 'Aceptar el seguro' : `Aceptar los ${seguros.length} seguros`}</button></div>` : ''}`;
}

function avisoCompletar(b) {
  if (b.completos >= C.COMPLETOS_BASTA) return '';
  return tarjeta('limite', `<div class="fila entre"><div><h3>Datos completos: ${b.completos}&nbsp;%</h3>
    <p class="nota">${cuantos(b.porCompletar, 'alimento por completar', 'alimentos por completar')}</p></div>
    <button class="mf-boton" data-completar="si">Completar ›</button></div>
    ${desplegable('Cómo se calcula', nota('De cada alimento del periodo se miran ocho datos: fibra, sal, azúcares, grasas saturadas, omega 3 de pescado, omega 3 vegetal, grupo y procesado. El porcentaje es la parte que se conoce, pesando cada alimento por las calorías que te ha dado.'))}`);
}

function cuerpoTarjeta(r, t, minimo) {
  const unidad = t.id === 'omega_pescado' ? (v) => `${entero(v * 1000)} mg` : decir;
  return `${t.lineas.map((l, i) => `<p${i === 0 ? ' class="destacado"' : ''}>${esc(l)}</p>`).join('')}${barraLimite(t)}
    ${t.avisos.map((a) => `<p class="nota">${esc(a)}</p>`).join('')}
    ${t.principales.length ? `<h3>${t.id === 'azucares' ? 'De dónde vienen los añadidos' : 'Lo que más aporta'}</h3>${lista(t.principales)}` : ''}
    ${t.sinDato.length ? desplegable(cuantos(t.sinDato.length, 'alimento sin este dato', 'alimentos sin este dato'), `<ul>${t.sinDato.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`) : ''}
    ${t.porDia.length > 1 ? porDias(r, { ...t, minimo }, unidad) : ''}`;
}

const pildora = (t) => {
  const clase = t.etiqueta === 'Casi' ? '' : estadoTexto[t.estado][0];
  return t.estado === 'sin' ? `<span class="gris">${t.etiqueta}</span>` : `<span class="pildora ${clase}">${t.etiqueta}</span>`;
};

function analisisPantalla(r) {
  if (vista.completar && datos.editable) return completarPantalla();
  const b = C.balance(r, vista.periodo);
  if (!b.dias) return tarjeta('', nota('No hay nada anotado en este periodo.'));
  // las de «A limitar» dicen en la segunda línea si estoy dentro: título corto y sin fechas
  const una = (t, minimo, extra = '') => tarjeta('limite', `${minimo ? `<div class="fila entre"><h2>${t.nombre} ${b.cuando}</h2>${pildora(t)}</div>` : `<h2>${t.nombre}</h2>`}${cuerpoTarjeta(r, t, minimo)}${extra}`);
  const [fibra, pescado, vegetal] = b.asegurar;
  const omega = tarjeta('limite', `<h2>Omega 3 ${b.cuando}</h2>
    ${[[pescado, 'De pescado (EPA y DHA)'], [vegetal, 'Vegetal (ALA)']].map(([t, n]) => `<div class="fila entre"><h3>${n}</h3>${pildora(t)}</div>${cuerpoTarjeta(r, t, true)}`).join('')}`);
  return `${datos.editable ? avisoCompletar(b) : ''}${b.avisos.map((a) => `<p class="nota">${a}</p>`).join('')}
    <h2 class="bloque">A limitar</h2><div class="tres-tarjetas">${b.limitar.map((t) => una(t, false, t.id === 'azucares' ? desplegable('Qué son los azúcares añadidos', nota(EXPLICA_ANADIDOS)) : '')).join('')}</div>
    <h2 class="bloque">A asegurar</h2><div class="dos-iguales">${una(fibra, true)}${omega}</div>
    <h2 class="bloque">Cómo comes</h2><div class="dos-columnas">${piramide(b)}${tarjetaUltra(b.ultra)}</div>
    ${nota('Referencias: raciones de la AESAN (2022); azúcares añadidos, saturadas y sal, de la OMS. Es orientativo, no un consejo médico.')}`;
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
  if (p !== 'analisis') vista.completar = false;
  else if (vista.completar && datos.editable) return completarPantalla();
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
  else if (d.completar) v.completar = d.completar === 'si';
  else if (d.nutriente) v.nutriente = d.nutriente;
  else if (d.nivel) v.nivel = v.nivel === d.nivel ? null : d.nivel;
  else if (d.alimento !== undefined) v.alimento = d.alimento;
  else if (d.fila) v.fila = v.fila === d.fila ? null : d.fila;
  else if (d.ir) { v.dia = d.ir; v.ancla = d.ir; return 'diario'; }
  else return null;
  return d.fila ? `[data-fila="${d.fila}"]` : d.nivel ? `[data-nivel="${d.nivel}"]` : d.nutriente ? `[data-nutriente="${d.nutriente}"]` : d.dia ? `[data-dia="${d.dia}"]` : d.periodo ? `[data-periodo="${d.periodo}"]` : d.mover ? `[data-mover="${d.mover}"]` : true;
}

export function filtrar(raiz, buscar) {
  const t = buscar.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase().trim();
  raiz.querySelectorAll('.alimentos li').forEach((li) => { li.hidden = !li.dataset.clave.includes(t); });
}
