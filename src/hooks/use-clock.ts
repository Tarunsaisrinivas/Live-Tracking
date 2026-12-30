import { useCallback, useState } from 'react'
import { useFocusEffect } from 'expo-router'

export function useClock() {
  const [time, setTime] = useState(Date.now)
  useFocusEffect(
    useCallback(() => {
      const tick = () => setTime(Date.now())
      tick()
      const timer = setInterval(tick, 1000)
      return () => clearInterval(timer)
    }, []),
  )
  return time
}
