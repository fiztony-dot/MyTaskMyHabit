export function Barras({ barras, apretadas, anio, color, onElegir }) {
  return (
    <div className={`ej-barras${apretadas ? ' ej-barras--apretadas' : ''}${anio ? ' ej-barras--anio' : ''}`} style={{ '--c': color }}>
      {barras.map((b, i) => (
        <button key={i} className="ej-barra ej-pulsable" aria-label={b.alt} disabled={!b.alto} onClick={() => onElegir(b)}>
          <span className="ej-barra-v">{b.corto ? <><span className="ej-largo">{b.v}</span><span className="ej-corto">{b.corto}</span></> : b.v}</span>
          <span className={`ej-barra-m${b.alto ? ' ej-barra-m--dato' : ''}${b.alto && b.mejor ? ' ej-barra-m--mejor' : ''}`}
            style={b.alto ? { height: `${Math.round(b.alto * 105)}px` } : undefined} />
          <span className="ej-barra-l">{b.l}</span>
        </button>
      ))}
    </div>
  )
}

export function SinSesiones({ texto = 'Sin sesiones en este periodo.', onIr }) {
  return (
    <p className="ej-apagado">
      {texto} {onIr && <button className="ej-enlace" onClick={onIr}>Ir al último periodo con datos</button>}
    </p>
  )
}

// Las tarjetas tienen siempre las mismas filas y la misma altura, haya datos o no
function Tarjeta({ d, onElegir }) {
  return (
    <button className="ej-tarjeta ej-pulsable" style={{ '--c': d.color }} title={d.titulo} onClick={onElegir}>
      <span className="ej-tarjeta-nombre">
        <span className="ej-punto" /><span className="ej-corta">{d.nombre}</span><span className="ej-tarjeta-parte">{d.parte} %</span>
      </span>
      <span className="ej-numero ej-tarjeta-n">{d.cuantas} <small>{d.unidad}</small></span>
      <span className="ej-tarjeta-datos">
        {d.datos.map((x) => <span key={x.l}><span className="ej-tarjeta-l">{x.l}</span><span className="ej-corta">{x.v}</span></span>)}
      </span>
      <span className="ej-mini" aria-hidden="true">
        {d.mini.map((v, i) => <span key={i} className={v > 0 ? 'ej-mini--dato' : undefined} style={v > 0 ? { height: `${Math.max(16, Math.round(v * 100))}%` } : undefined} />)}
      </span>
      <span className="ej-tarjeta-pie">
        <span className="ej-corta">{d.ultima}</span>
        {d.cambio && <span className={`ej-cambio${d.cambio.signo < 0 ? ' ej-cambio--baja' : d.cambio.signo > 0 ? ' ej-cambio--sube' : ''}`}>{d.cambio.texto}</span>}
      </span>
    </button>
  )
}

function Meses({ anio, onMes }) {
  return (
    <div className="ej-anio">
      <div className="ej-meses">
        {anio.meses.map((m) => (
          <button key={m.l} className="ej-mes ej-pulsable" aria-label={m.alt} disabled={m.desplazamiento == null} onClick={() => onMes(m.desplazamiento)}>
            <span className="ej-mes-v">{m.v}</span>
            <span className="ej-mes-pila">
              {m.segmentos.length === 0 ? <span className="ej-mes-nada" title="Sin datos" />
                : m.segmentos.map((g) => <span key={g.sp} title={g.titulo} style={{ '--c': g.color, '--parte': g.parte }} />)}
            </span>
            <span className="ej-barra-l">{m.l}</span>
          </button>
        ))}
      </div>
      <div className="ej-leyenda ej-leyenda--anio">
        {anio.leyenda.map((d) => <span key={d.sp} style={{ '--c': d.color }}><span className="ej-punto" />{d.nombre}</span>)}
        <span className="ej-leyenda-ayuda">Tiempo por mes y deporte. Pulsa un mes para verlo en detalle.</span>
      </div>
    </div>
  )
}

export default function Resumen({ vista, tipo, onDeporte, onDia, onMes, onSesion, onIrADatos }) {
  const { heroe, deportes, ayuda, celdas, hueco, anio, lateral } = vista
  return (
    <>
      <div className="ej-heroe ej-heroe--resumen">
        <div>
          <div className="ej-numero ej-heroe-n">{heroe.n}</div>
          <div className="ej-apagado">{heroe.etiqueta}</div>
        </div>
        <div className="ej-cifras">
          {heroe.cifras.map((c) => <div key={c.l}><div className="ej-numero">{c.v}</div><div>{c.l}</div></div>)}
        </div>
      </div>
      <p className="ej-nota ej-bajo-heroe" title={heroe.nota || undefined}>{heroe.nota}</p>

      <section aria-labelledby="ej-por-deporte">
        <div className="ej-encabezado">
          <h2 id="ej-por-deporte">Por deporte</h2>
          <span className="ej-nota">{ayuda}</span>
        </div>
        {deportes.length === 0 ? <div className="ej-sin-deportes"><SinSesiones onIr={onIrADatos} /></div> : (
          <div className="ej-deportes">
            {deportes.map((d) => <Tarjeta key={d.sp} d={d} onElegir={() => onDeporte(d.sp)} />)}
          </div>
        )}
      </section>

      {anio ? <Meses anio={anio} onMes={onMes} /> : (
        <div className="ej-bajos">
          {celdas.length > 0 && (
            <div className="ej-izquierda">
              <div className={`ej-calendario${tipo === 'semana' ? ' ej-semana' : ' ej-mensual'}`}>
                {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => <div key={d} className="ej-dow" aria-hidden="true">{d}</div>)}
                {Array.from({ length: hueco }, (_, i) => <div key={`h${i}`} />)}
                {celdas.map((c) => (
                  <button key={c.fecha} aria-pressed={c.elegido} aria-label={c.alt} onClick={() => onDia(c.fecha)}
                    className={`ej-dia ej-pulsable${c.hoy ? ' ej-dia--hoy' : ''}${c.futuro ? ' ej-dia--futuro' : ''}`}>
                    {tipo === 'mes' ? (
                      <>
                        <span className="ej-dia-fila">
                          <span className="ej-dia-num">{c.num}</span>
                          <span className="ej-puntos">{c.items.map((i) => <span key={i.id} className="ej-punto" style={{ '--c': i.color }} />)}</span>
                        </span>
                        {c.total && <span className="ej-dia-total">{c.total}</span>}
                      </>
                    ) : (
                      <>
                        <span className="ej-dia-num">{c.num}</span>
                        <span className="ej-chips">
                          {c.items.map((i) => <span key={i.id} className="ej-chip-dia" style={{ '--c': i.color }}><span className="ej-punto" />{i.texto}</span>)}
                        </span>
                      </>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
          <aside className="ej-lateral" aria-live="polite">
            <h2>{lateral.titulo}</h2>
            {lateral.items.length === 0 ? <p className="ej-apagado">{lateral.vacio}</p> : (
              <div className="ej-lista">
                {lateral.items.map((i) => (
                  <button key={i.id} className="ej-fila ej-pulsable" style={{ '--c': i.color }} onClick={() => onSesion(i.sesion)}>
                    <span className="ej-punto" />
                    <span className="ej-detalle"><strong style={{ fontWeight: 500 }}>{i.nombre}</strong><span className="ej-nota">{i.detalle}</span></span>
                    <span className="ej-mas ej-apagado" aria-hidden="true">›</span>
                  </button>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  )
}
