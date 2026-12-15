import { useCallback, useEffect, useState } from 'react'
import { getErrorMessage } from './errors'

interface Settled<T> {
  key: string
  data: T | undefined
  error: string | null
}

// Bağımlılıklar değişince async yükleyiciyi çalıştırır. Yeniden yüklerken önceki veriyi korur
// ve yerine yenisi gelen isteklerin sonuçlarını yok sayar. `loading` türetilir:
// son gelen sonuç, şimdikinden daha eski bir anahtara aitse yükleme sürüyordur.
export function useAsync<T>(load: () => Promise<T>, deps: (string | number | boolean | null | undefined)[]) {
  const [nonce, setNonce] = useState(0)
  const key = JSON.stringify([...deps, nonce])
  const [settled, setSettled] = useState<Settled<T>>({ key: '', data: undefined, error: null })

  useEffect(() => {
    let alive = true
    load()
      .then((data) => alive && setSettled({ key, data, error: null }))
      .catch((e) => alive && setSettled((s) => ({ key, data: s.data, error: getErrorMessage(e) })))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const reload = useCallback(() => setNonce((n) => n + 1), [])
  return {
    data: settled.data,
    error: settled.key === key ? settled.error : null,
    loading: settled.key !== key,
    reload,
  }
}
