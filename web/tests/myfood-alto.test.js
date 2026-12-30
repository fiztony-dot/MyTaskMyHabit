// El Resumen de MyFood cabe en una pantalla. Arranca la app con datos inventados en un Edge o Chrome sin ventana y
// sin salida a internet, y mide. Con CAPTURAS=<carpeta> deja además las capturas.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const NAVEGADOR = [process.env.NAVEGADOR,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((r) => r && existsSync(r))
const PUERTO = 5199
const ORIGEN = `http://localhost:${PUERTO}`
const espera = (ms) => new Promise((r) => setTimeout(r, ms))

// ---- datos inventados -----------------------------------------------------------------------
const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
const antes = (d) => new Date(Date.parse(`${hoy}T12:00:00Z`) - d * 86_400_000).toISOString().slice(0, 10)
const ALIMENTOS = ['Pollo de ejemplo a la plancha', 'Pescado inventado', 'Frutos secos de prueba', 'Arroz de muestra', 'Verduras de ejemplo', 'Yogur inventado']
function envio(dias) {
  return {
    hoy, generado: new Date().toISOString(), metaKg: 75, comidas: [],
    // un día sí y otro no, para que haya días sin dato
    ejercicio: Array.from({ length: dias }, (_, d) => [antes(d), 300 + (d % 3) * 100, 0]).filter((_, d) => d % 2),
    pesos: dias > 1 ? [[antes(20), 80], [antes(1), 79]] : [[antes(0), 80]],
    objetivos: [1, 2, 3, 4, 5, 6, 7].map((dia) => ({ desde: '2000-01-01', dia, kcal: 2000, proteinas: 150, hidratos: 200, grasas: 67, fibra: 30, saturadas: null, sal: 5 })),
    alimentos: ALIMENTOS.map((n, i) => [n, n.toLowerCase(), false, 2, ['CAR', 'PES', 'SEC', 'CER', 'HOR', 'LAC'][i], 1]),
    apuntes: Array.from({ length: dias }, (_, d) => ALIMENTOS.map((_, a) =>
      [antes(d), 0, a, 100, ...[420 - a * 50 + (d % 5) * 20, 20, 6, 22, 5, 3, 21, 1]])).flat(),
  }
}
let actual = envio(400)

// ---- servidor y navegador -------------------------------------------------------------------
const falso = {
  name: 'api-inventada',
  configureServer(s) {
    s.middlewares.use((req, res, next) => {
      if (!/^\/(api|auth)\//.test(req.url)) return next()
      const cuerpo = req.url.startsWith('/auth/me') ? { user: { id: 1, username: 'prueba', myfood: true } }
        : req.url.startsWith('/api/myfood/datos') ? actual
          : req.url.startsWith('/api/myfood/correcciones') ? { correcciones: [{ id: 1, estado: 'pendiente', ficha: 'x', nombre: 'Alimento de prueba', cambios: { nombre: 'Otro' }, antes: { nombre: 'Uno' } }, { id: 2, estado: 'aplicada', ficha: 'y', nombre: 'Otro de prueba', cambios: { nombre: 'B' }, antes: { nombre: 'A' } }] }
            : {}
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify(cuerpo))
    })
  },
}

async function arrancar() {
  process.env.VITE_BACKEND_URL = ORIGEN
  const { createServer } = await import('vite')
  const raiz = fileURLToPath(new URL('..', import.meta.url))
  // su propia caché y sin recarga en caliente: otro test arranca Vite a la vez
  const cache = mkdtempSync(join(tmpdir(), 'mf-alto-vite-'))
  const vite = await createServer({ root: raiz, logLevel: 'silent', cacheDir: cache, plugins: [falso], server: { port: PUERTO, strictPort: true, hmr: false } })
  await vite.listen()
  const perfil = mkdtempSync(join(tmpdir(), 'mf-alto-'))
  const proceso = spawn(NAVEGADOR, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--no-first-run', '--hide-scrollbars=false',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost', 'about:blank'], { stdio: 'ignore' })
  const fichero = join(perfil, 'DevToolsActivePort')
  for (let i = 0; i < 200 && !existsSync(fichero); i++) await espera(100)
  await espera(200)
  const puerto = readFileSync(fichero, 'utf8').split('\n')[0]
  const paginas = await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json()
  const ws = new WebSocket(paginas.find((p) => p.type === 'page').webSocketDebuggerUrl)
  await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = mal })
  let n = 0
  const pendientes = new Map()
  ws.onmessage = (e) => { const m = JSON.parse(e.data); pendientes.get(m.id)?.(m); pendientes.delete(m.id) }
  const cdp = (method, params = {}) => new Promise((ok, mal) => {
    pendientes.set(++n, (m) => (m.error ? mal(new Error(m.error.message)) : ok(m.result)))
    ws.send(JSON.stringify({ id: n, method, params }))
  })
  const js = async (expression) => (await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value
  const cerrar = async () => {
    await cdp('Browser.close').catch(() => {})
    ws.close()
    proceso.kill()
    await vite.close()
    await espera(500)
    try { rmSync(perfil, { recursive: true, force: true }) } catch { /* Windows tarda en soltarlo */ }
  }
  return { cdp, js, cerrar }
}

const MEDIR = `(() => {
  const r = document.querySelector('.mf-raiz')
  const cortadas = [...document.querySelectorAll('.mf-resumen .tarjeta:not(.mf-res-balance)')].filter((t) => t.scrollHeight > t.clientHeight + 1).map((t) => t.className)
  const g = document.querySelector('.mf-res-grafica .grafica')
  return {
    sobra: Math.max(r.scrollHeight - r.clientHeight, document.scrollingElement.scrollHeight - innerHeight),
    ancho: r.scrollWidth - r.clientWidth, cortadas, grafica: g.clientHeight,
    cabecera: document.querySelector('.cm').offsetHeight,
    filas: [...document.querySelectorAll('.mf-res-aporta .mf-fila-enlace')].filter((f) => f.offsetHeight > 0).length,
  }
})()`

test('el Resumen y el Análisis de MyFood se ven enteros, sin scroll', { skip: !NAVEGADOR && 'no hay Edge ni Chrome', timeout: 180_000 }, async (t) => {
  const { cdp, js, cerrar } = await arrancar()
  t.after(cerrar)
  await cdp('Page.enable')
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('mtmh_token','prueba'); localStorage.setItem('mtmh_theme', location.hash === '#oscuro' ? 'dark' : 'light')` })
  const hasta = async (expr) => {
    for (let i = 0; i < 300; i++) { if (await js(expr)) return; await espera(100) }
    throw new Error(`no llega: ${expr}`)
  }
  const abrir = async (ancho, alto, dias, oscuro) => {
    actual = envio(dias)
    await cdp('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: 1, mobile: false })
    await cdp('Page.navigate', { url: 'about:blank' })
    await cdp('Page.navigate', { url: `${ORIGEN}/myfood${oscuro ? '#oscuro' : ''}` })
    await hasta(`!!document.querySelector('.mf-res-grafica')`)
    await js('document.fonts.ready.then(() => true)')
    await espera(300)
  }
  const pulsar = async (sel) => { await js(`document.querySelector('${sel}').click()`); await espera(150) }
  const mirar = async (nombre) => {
    const m = await js(MEDIR)
    if (process.env.CAPTURAS) {
      const { data } = await cdp('Page.captureScreenshot', { format: 'png' })
      writeFileSync(join(process.env.CAPTURAS, `${nombre}.png`), Buffer.from(data, 'base64'))
      console.log(nombre, JSON.stringify(m))
    }
    assert.ok(m.sobra <= 0, `${nombre}: sobran ${m.sobra} px (cabecera ${m.cabecera})`)
    assert.ok(m.ancho <= 0, `${nombre}: scroll horizontal de ${m.ancho} px`)
    assert.deepEqual(m.cortadas, [], nombre)
    assert.ok(m.grafica >= 70, `${nombre}: gráfica de ${m.grafica} px`)
    return m
  }

  for (const [ancho, alto] of [[1887, 906], [1280, 720]]) {
    await abrir(ancho, alto, 400)
    // mes: al mes anterior, que está completo
    await pulsar('[data-mover="-1"]')
    const lleno = await mirar(`${alto}-mes-completo`)
    assert.equal(lleno.filas, alto > 820 ? 5 : 3)
    // los macros salen en %, y en gramos también cabe; la elección se recuerda
    assert.equal(await js(`document.querySelectorAll('.mf-res-macros .mf-con-marca').length`), 3)
    const suman = await js(`[...document.querySelectorAll('.mf-res-macros .macro b')].reduce((s, b) => s + parseInt(b.textContent), 0)`)
    assert.equal(suman, 100)
    await pulsar('[data-macros="g"]')
    await mirar(`${alto}-macros-g`)
    assert.equal(await js(`localStorage.getItem('mf-macros')`), 'g')
    await pulsar('[data-macros="pct"]')
    await pulsar('[data-mover="1"]')
    await mirar(`${alto}-mes-en-curso`)
    for (const periodo of ['semana', 'trimestre', 'anio']) {
      await pulsar(`[data-periodo="${periodo}"]`)
      await mirar(`${alto}-${periodo}`)
    }
    // el desglose se abre encima, sin mover nada
    await pulsar('[data-periodo="mes"]')
    const arriba = () => js(`document.querySelector('.mf-res-medio').getBoundingClientRect().top`)
    const y = await arriba()
    await pulsar('.mf-res-balance summary')
    assert.equal(await arriba(), y)
    assert.ok(await js(`document.querySelector('.mf-res-desglose').getBoundingClientRect().bottom <= innerHeight`))
    await mirar(`${alto}-desglose`)
    // cabe entero, con la tabla y la gráfica, y cada día dice sus cifras
    assert.ok(await js(`(() => { const d = document.querySelector('.mf-res-desglose'); return d.scrollHeight <= d.clientHeight && d.getBoundingClientRect().top >= 0 })()`))
    assert.equal(await js(`document.querySelectorAll('.mf-bal-tabla tbody tr').length`), 6)
    await js(`document.querySelector('.mf-bal-dia').dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))`)
    assert.match(await js(`document.querySelector('.mf-bal-lectura').textContent`), /Comido .* neto .* objetivo/)
    await pulsar('.mf-bal-cerrar')
    assert.equal(await js(`document.querySelector('.mf-res-balance').open`), false)
    // el año entero también cabe
    await pulsar('[data-periodo="anio"]')
    await pulsar('.mf-res-balance summary')
    assert.ok(await js(`(() => { const d = document.querySelector('.mf-res-desglose'); return d.scrollHeight <= d.clientHeight && d.scrollWidth <= d.clientWidth })()`))
    await mirar(`${alto}-desglose-anio`)
    await pulsar('[data-periodo="mes"]')
    await abrir(ancho, alto, 2)
    await mirar(`${alto}-un-dia`)
    await pulsar('[data-mover="-1"]')
    await pulsar('[data-mover="-1"]')
    await mirar(`${alto}-vacio`)
    await abrir(ancho, alto, 400, true)
    await mirar(`${alto}-oscuro`)
  }
  // Análisis: la pirámide y las seis filas, a la vista y sin scroll; el detalle se abre encima y dice lo mismo que la fila
  for (const [ancho, alto] of [[1887, 906], [1280, 720]]) {
    // solo hoy anotado: no hay día terminado, se dice y no se dan estados
    await abrir(ancho, alto, 1)
    await js(`[...document.querySelectorAll('.mf-pestanas button')].find((b) => b.textContent === 'Análisis').click()`)
    await hasta(`document.body.innerText.includes('días terminados') || document.body.innerText.includes('día terminado')`)
    assert.equal(await js(`document.querySelectorAll('.an-pildora, .an-piramide').length`), 0)
    for (const dias of [400, 2]) {
      await abrir(ancho, alto, dias)
      await js(`[...document.querySelectorAll('.mf-pestanas button')].find((b) => b.textContent === 'Análisis').click()`)
      await espera(200)
      for (const periodo of ['semana', 'mes', 'anio']) {
        await pulsar(`[data-periodo="${periodo}"]`)
        // en lunes o en día 1 el periodo en curso aún no tiene días terminados
        if (!(await js(`!!document.querySelector('.an-dos')`))) await pulsar('[data-mover="-1"]')
        const m = await js(`(() => { const r = document.querySelector('.mf-raiz'); return {
          sobra: r.scrollHeight - r.clientHeight, ancho: r.scrollWidth - r.clientWidth,
          pie: document.querySelector('.an-pie').getBoundingClientRect().bottom - innerHeight,
          niveles: document.querySelectorAll('.an-piramide .nivel').length, filas: document.querySelectorAll('.an-fila').length } })()`)
        const donde = `Análisis ${alto}, ${dias} días, ${periodo}`
        assert.ok(m.sobra <= 0 && m.ancho <= 0 && m.pie <= 0, `${donde}: ${JSON.stringify(m)}`)
        assert.deepEqual([m.niveles, m.filas], [9, 6], donde)
        // cada bloque lleva su nombre entero y, a su altura, sus cifras, sin salirse ni montarse
        assert.equal(await js(`JSON.stringify([...document.querySelectorAll('.an-piramide .an-bloque, .an-piramide .an-media, .an-piramide .an-rec')].filter((e) => !e.textContent || e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map((e) => [e.textContent, e.scrollWidth, e.clientWidth, e.scrollHeight, e.clientHeight]))`), '[]', donde)
        assert.equal(await js(`[...document.querySelectorAll('.an-piramide .nivel')].filter((n) => { const c = n.getBoundingClientRect()
          return [...n.querySelectorAll('.an-bloque, .an-valores > *')].some((e) => { const r = e.getBoundingClientRect(); return r.top < c.top - 1 || r.bottom > c.bottom + 1 }) }).length`), 0, donde)
        // cada cifra de los niveles de dos líneas dice de qué es, en una sola línea
        const rotulos = await js(`[...document.querySelectorAll('.an-piramide .an-rec')].map((e) => [e.textContent, e.getClientRects().length, e.offsetHeight < 1.8 * parseFloat(getComputedStyle(e).lineHeight)])`)
        for (const t of ['frutos secos, 3 o más /semana', 'aceite, al día', 'verdura, 3 o más /día', 'fruta, de 2 a 3 /día']) assert.ok(rotulos.some(([x]) => x === t), `${donde} falta ${t}`)
        assert.ok(rotulos.every(([, , una]) => una), `${donde} ${JSON.stringify(rotulos)}`)
        // escalonada: de la mitad del ancho de la base a la base
        const anchos = await js(`[...document.querySelectorAll('.an-piramide .an-bloque')].map((e) => e.getBoundingClientRect().width)`)
        assert.ok(anchos.every((a, i) => i === 0 || a > anchos[i - 1]) && Math.abs(anchos[0] / anchos[8] - 0.5) < 0.02, `${donde} ${anchos}`)
        // el estado no se escribe en la pirámide, pero sí se dice
        assert.equal(await js(`document.querySelectorAll('.an-piramide .an-pildora').length`), 0, donde)
        assert.match(await js(`document.querySelector('.an-piramide .nivel').getAttribute('aria-label')`), /, (Bien|Poco|Por encima|Mejor menos|Faltan datos)\./)
        if (process.env.CAPTURAS && dias === 400 && periodo === 'semana') {
          await pulsar('[data-mover="-1"]')
          const { data } = await cdp('Page.captureScreenshot', { format: 'png' })
          writeFileSync(join(process.env.CAPTURAS, `analisis-${ancho}x${alto}.png`), Buffer.from(data, 'base64'))
          await pulsar('[data-mover="1"]')
        }
      }
      const fila = await js(`document.querySelector('[data-detalle="saturadas"] .an-cifra').textContent`)
      await pulsar('[data-detalle="saturadas"]')
      assert.equal(await js(`document.querySelector('.mf-detalle .destacado').textContent`), fila)
      await pulsar('.mf-detalle-cerrar')
      assert.equal(await js(`!!document.querySelector('.mf-detalle')`), false)
    }
  }
  // Inicio y el módulo dicen lo mismo de hoy
  await abrir(1280, 720, 30)
  const hoyModulo = await js(`document.querySelector('.mf-res-hoy b').textContent`)
  const [comido, meta] = hoyModulo.match(/[\d.]+/g).map((x) => Number(x.replaceAll('.', '')))
  await cdp('Page.navigate', { url: `${ORIGEN}/` })
  await hasta(`/kcal (te quedan de|por encima de)/.test(document.body.innerText)`)
  const inicio = (await js('document.body.innerText')).match(/([\d.]+)\s*kcal (te quedan de|por encima de) ([\d.]+)/)
  assert.equal(Number(inicio[1].replaceAll('.', '')), Math.abs(meta - comido), `Inicio: ${inicio[0]}; módulo: ${hoyModulo}`)
  assert.equal(Number(inicio[3].replaceAll('.', '')), meta)
  // correcciones: una línea en cualquier pestaña y, en Alimentos, la lista con deshacer
  await abrir(1280, 720, 30)
  assert.equal(await js(`document.querySelectorAll('.mf-cifra').length`), 4)
  assert.match(await js(`document.querySelector('.mf-aviso-linea').textContent`), /^1 corrección pendiente de llegar al móvil$/)
  assert.equal(await js(`!!document.querySelector('.mf-enlace-correcciones, .mf-correcciones')`), false)
  await js(`[...document.querySelectorAll('.mf-pestanas button')].find((b) => b.textContent === 'Alimentos').click()`)
  await hasta(`!!document.querySelector('.mf-enlace-correcciones')`)
  await pulsar('.mf-enlace-correcciones')
  assert.match(await js(`document.querySelector('.mf-correcciones').textContent`), /Cancelar.*Deshacer/s)
})
