import { createContext, useCallback, useContext, useRef, useState } from 'react'

const Ctx = createContext(() => {})
export const useToast = () => useContext(Ctx)

export function ToastProvider({ children }) {
  const [msg, setMsg] = useState(null)
  const timer = useRef()
  const show = useCallback((text, kind = 'ok') => {
    clearTimeout(timer.current)
    setMsg({ text, kind })
    timer.current = setTimeout(() => setMsg(null), kind === 'err' ? 5000 : 2200)
  }, [])
  return (
    <Ctx.Provider value={show}>
      {children}
      {msg && <div className={'toast no-print ' + msg.kind} role="status">{msg.text}</div>}
    </Ctx.Provider>
  )
}
