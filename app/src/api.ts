import type { Micros } from '../shared/nutrients.ts'
import type { Food, ParsedItem, Status } from '../shared/types.ts'
import type { Heard } from './live.ts'
import { toWav } from './wav.ts'

const unreachable = 'Cannot reach the app server. Is it running?'

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, init)
  } catch (error) {
    if (init?.signal?.aborted) throw error
    throw new Error(unreachable)
  }
  const body = await response.json().catch(() => null)
  if (!response.ok || !body) throw new Error(body?.error ?? unreachable)
  return body as T
}

export const getStatus = () => call<Status>('/api/status')

export async function transcribe(recording: Blob, signal: AbortSignal) {
  const audio = await toWav(recording).catch(() => {
    throw new Error('Could not read the recording. Try again, or type it instead.')
  })
  return call<Heard>('/api/transcribe', { method: 'POST', headers: { 'Content-Type': audio.type }, body: audio, signal })
}

export const parseText = (text: string, signal: AbortSignal) =>
  call<{ items: ParsedItem[] }>('/api/parse', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }), signal })

export const lookupMicros = (ids: string[]) =>
  call<{ micros: Record<string, Micros> }>('/api/foods/nutrients', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) })

/** named: only foods that carry the name asked for, for when nobody chooses from the list. */
export const searchFoods = (query: string, brand: string | null, signal: AbortSignal, named = false) =>
  call<{ foods: Food[] }>(`/api/foods/search?${new URLSearchParams({ q: query, ...(brand ? { brand } : {}), ...(named ? { named: 'true' } : {}) })}`, { signal })
