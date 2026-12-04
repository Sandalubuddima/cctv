import { getMeta, setMeta, db } from './db'

// PIN is never stored. Only a salted PBKDF2 hash is kept in this browser.
const ITER = 150000

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
const unhex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)))

async function hashPin(pin, saltHex) {
  if (!globalThis.crypto?.subtle) throw new Error('PIN needs a secure (https) page.')
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(saltHex), iterations: ITER }, key, 256)
  return hex(bits)
}

export const isValidPin = (pin) => /^\d{4}$/.test(pin)

export async function getPinRecord() {
  return getMeta('pin')
}

export async function setPin(pin) {
  if (!isValidPin(pin)) throw new Error('PIN must be 4 numbers.')
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)))
  const hash = await hashPin(pin, salt)
  await setMeta('pin', { salt, hash, iter: ITER })
}

export async function checkPin(pin) {
  const rec = await getPinRecord()
  if (!rec) return true
  return (await hashPin(pin, rec.salt)) === rec.hash
}

export async function removePin() {
  await db.meta.delete('pin')
}
