let _worldTopo = null
let _worldPromise = null

export function getWorldTopo() {
  if (_worldTopo) return Promise.resolve(_worldTopo)
  if (_worldPromise) return _worldPromise
  _worldPromise = fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json')
    .then(r => r.json())
    .then(d => { _worldTopo = d; _worldPromise = null; return d })
  return _worldPromise
}
