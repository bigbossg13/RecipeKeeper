import { createContext, useContext } from 'react'

export const ToastContext = createContext(() => {})

// showToast({ message, actionLabel, onAction })
export function useToast() {
  return useContext(ToastContext)
}
