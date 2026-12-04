// Ask the browser not to clear our data when the phone is low on space.
export async function requestPersist() {
  try {
    if (!navigator.storage?.persist) return 'unsupported'
    if (await navigator.storage.persisted()) return 'granted'
    return (await navigator.storage.persist()) ? 'granted' : 'denied'
  } catch { return 'unsupported' }
}

export async function storageInfo() {
  const out = { persisted: null, usage: null, quota: null }
  try {
    if (navigator.storage?.persisted) out.persisted = await navigator.storage.persisted()
    if (navigator.storage?.estimate) Object.assign(out, await navigator.storage.estimate())
  } catch { /* ignore */ }
  return out
}
