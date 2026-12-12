import { useState, useEffect, useCallback } from 'react'
import * as api from '../api/lugares'

export function useLugares() {
  const [lugares, setLugares] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError]   = useState(null)

  const cargar = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api.getLugares()
      setLugares(data || [])
      setError(null)
    } catch (e) {
      setError(e.response?.data?.error || 'Error cargando lugares')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  const crear = async (body) => {
    const nuevo = await api.postLugar(body)
    setLugares(prev => [nuevo, ...prev])
    return nuevo
  }

  const editar = async (id, body) => {
    const actualizado = await api.putLugar(id, body)
    setLugares(prev => prev.map(l => l.id === id ? actualizado : l))
    return actualizado
  }

  const eliminar = async (id) => {
    await api.deleteLugar(id)
    setLugares(prev => prev.filter(l => l.id !== id))
  }

  return { lugares, loading, error, recargar: cargar, crear, editar, eliminar }
}
