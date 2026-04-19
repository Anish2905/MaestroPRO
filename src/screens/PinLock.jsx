import { useState, useCallback } from 'react'
import { api } from '../api'

export default function PinLock({ onUnlock }) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(false)

  const handleKey = useCallback(async (digit) => {
    if (loading) return
    setError(false)

    const newPin = pin + digit
    setPin(newPin)

    if (newPin.length >= 4) {
      setLoading(true)
      try {
        await api.verifyPin(newPin)
        onUnlock()
      } catch {
        setError(true)
        setPin('')
        setTimeout(() => setError(false), 600)
      } finally {
        setLoading(false)
      }
    }
  }, [pin, loading, onUnlock])

  const handleBack = () => setPin(p => p.slice(0, -1))

  return (
    <div className="pin-screen">
      <div className="pin-logo">◈</div>
      <div className="pin-title">Maestro Pro</div>
      <div className="pin-subtitle">Enter PIN to continue</div>

      <div className="pin-dots">
        {[0, 1, 2, 3].map(i => (
          <div
            key={i}
            className={`pin-dot ${i < pin.length ? (error ? 'error' : 'filled') : ''}`}
          />
        ))}
      </div>

      <div className="pin-keypad">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '←'].map((key, i) => (
          <button
            key={i}
            className={`pin-key ${key === '' ? 'hidden' : ''} ${key === '←' ? 'accent' : ''}`}
            style={key === '' ? { visibility: 'hidden' } : {}}
            onClick={() => key === '←' ? handleBack() : handleKey(String(key))}
            disabled={loading || key === ''}
          >
            {key}
          </button>
        ))}
      </div>

      {error && (
        <div style={{ marginTop: 16, color: 'var(--red)', fontSize: 12 }}>
          Incorrect PIN. Try again.
        </div>
      )}
    </div>
  )
}
