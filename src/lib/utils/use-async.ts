/* Ejecuta un cálculo asíncrono (por ejemplo, en el Web Worker de rutas) y vuelve a correrlo
 * cuando cambia `key`. Devuelve null mientras calcula por primera vez. */
import { useEffect, useRef, useState } from 'react';

export function useAsync<T>(key: string, run: () => Promise<T>): { value: T | null; key: string | null; ms: number } {
  const [state, setState] = useState<{ value: T | null; key: string | null; ms: number }>({ value: null, key: null, ms: 0 });
  const runRef = useRef(run);
  runRef.current = run;
  useEffect(() => {
    let alive = true;
    const t0 = performance.now();
    runRef.current().then((value) => { if (alive) setState({ value, key, ms: performance.now() - t0 }); }).catch((e) => console.error(e));
    return () => { alive = false; };
  }, [key]);
  return state;
}
