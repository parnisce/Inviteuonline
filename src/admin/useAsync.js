import { useCallback, useEffect, useRef, useState } from 'react'

/** Runs an async loader; returns {data, error, loading, reload}. */
export default function useAsync(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true })
  const fnRef = useRef(fn)
  fnRef.current = fn
  const run = useCallback(() => {
    let alive = true
    setState((s) => ({ ...s, loading: true, error: null }))
    Promise.resolve(fnRef.current()).then(
      (data) => alive && setState({ data, error: null, loading: false }),
      (error) => alive && setState({ data: null, error, loading: false }),
    )
    return () => { alive = false }
  }, [])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(run, deps)
  return { ...state, reload: run }
}

/** Unwraps a Supabase response or throws its error. */
export const unwrap = ({ data, error }) => { if (error) throw error; return data }
