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

export default function Resumen({ vista, tipo, onDeporte, onDia, onMes, onSesion, onIrADatos }) {
  const { heroe, deportes, celdas, hueco, meses, lateral } = vista
  return (
    <>
      <div className="ej-heroe">
        <div>
          <div className="ej-numero ej-heroe-n">{heroe.n}</div>
          <div className="ej-apagado">{heroe.etiqueta}</div>
        </div>
        <div className="ej-cifras">
          {heroe.cifras.map((c) => <div key={c.l}><div className="ej-numero">{c.v}</div><div>{c.l}</div></div>)}
        </div>
      </div>
      {heroe.nota && <p className="ej-nota ej-bajo-heroe">{heroe.nota}</p>}

      <section aria-labelledby="ej-por-deporte">
        <div className="ej-encabezado">
          <h2 id="ej-por-deporte">Por deporte</h2>
          <span className="ej-nota">Ordenado por tiempo. Pulsa uno para ver su evolución.</span>
        </div>
        {deportes.length === 0 ? <SinSesiones onIr={onIrADatos} /> : (
          <div className="ej-deportes">
            {deportes.map((d) => (
              <button key={d.sp} className="ej-tarjeta ej-pulsable" style={{ '--c': d.color }} onClick={() => onDeporte(d.sp)}>
                <span className="ej-tarjeta-nombre"><span className="ej-punto" />{d.nombre}</span>
                <span className="ej-numero ej-tarjeta-n">{d.cuantas} <small>{d.unidad}</small></span>
                <span className="ej-tarjeta-clave">{d.tiempo} · {d.clave}</span>
                <span className="ej-parte"><span style={{ width: `${d.parte}%` }} /></span>
                <span className="ej-tarjeta-pie"><span>{d.ultima}</span><span>{d.parte} % del tiempo</span></span>
              </button>
            ))}
          </div>
        )}
      </section>

      <div className="ej-bajos">
        {(celdas.length > 0 || meses.length > 0) && (
          <div className="ej-izquierda">
            {celdas.length > 0 && (
              <div className={`ej-calendario${tipo === 'semana' ? ' ej-semana' : ''}`}>
                {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => <div key={d} className="ej-dow" aria-hidden="true">{d}</div>)}
                {Array.from({ length: hueco }, (_, i) => <div key={`h${i}`} />)}
                {celdas.map((c) => (
                  <button key={c.fecha} aria-pressed={c.elegido} aria-label={c.alt} onClick={() => onDia(c.fecha)}
                    className={`ej-dia ej-pulsable${c.hoy ? ' ej-dia--hoy' : ''}${c.futuro ? ' ej-dia--futuro' : ''}`}>
                    <span className="ej-dia-num">{c.num}</span>
                    {tipo === 'mes' ? (
                      <span className="ej-puntos">{c.items.map((i) => <span key={i.id} className="ej-punto" style={{ '--c': i.color }} />)}</span>
                    ) : (
                      <span className="ej-chips">
                        {c.items.map((i) => <span key={i.id} className="ej-chip-dia" style={{ '--c': i.color }}><span className="ej-punto" />{i.texto}</span>)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
            {meses.length > 0 && (
              <Barras anio color="var(--rd-acento)" onElegir={(m) => onMes(m.desplazamiento)}
                barras={meses.map((m) => ({ ...m, mejor: false }))} />
            )}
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
    </>
  )
}
