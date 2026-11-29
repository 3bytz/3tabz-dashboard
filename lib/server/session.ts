import 'server-only'
import { cookies } from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'
import crypto from 'node:crypto'
import axios from 'axios'

const PROD = process.env.NODE_ENV === 'production'
const PREFIX = PROD ? '__Host-' : ''
export const SESSION_COOKIE = `${PREFIX}3tabz_admin`
export const PENDING_COOKIE = `${PREFIX}3tabz_pending`
export const CSRF_COOKIE = `${PREFIX}3tabz_csrf`

export const API_URL = (process.env.ADMIN_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'https://api.3tabz.com/v1').replace(/\/$/, '')

const base = { httpOnly: true, secure: PROD, sameSite: 'strict' as const, path: '/' }

export function setSession(res: NextResponse, accessToken: string, maxAgeSeconds = 8 * 3600) {
  res.cookies.set(SESSION_COOKIE, accessToken, { ...base, maxAge: maxAgeSeconds })
  res.cookies.set(PENDING_COOKIE, '', { ...base, maxAge: 0 })
  setCsrf(res)
}

export function setPending(res: NextResponse, kind: 'totp' | 'setup', token: string) {
  res.cookies.set(PENDING_COOKIE, `${kind}.${token}`, { ...base, maxAge: 10 * 60 })
}

export function clearAll(res: NextResponse) {
  for (const n of [SESSION_COOKIE, PENDING_COOKIE]) res.cookies.set(n, '', { ...base, maxAge: 0 })
  res.cookies.set(CSRF_COOKIE, '', { ...base, httpOnly: false, maxAge: 0 })
}

export function setCsrf(res: NextResponse) {
  res.cookies.set(CSRF_COOKIE, crypto.randomBytes(24).toString('base64url'), { ...base, httpOnly: false, maxAge: 8 * 3600 })
}

export async function getSessionToken(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value || null
}

export async function getPending(): Promise<{ kind: 'totp' | 'setup'; token: string } | null> {
  const raw = (await cookies()).get(PENDING_COOKIE)?.value
  if (!raw) return null
  const i = raw.indexOf('.')
  const kind = raw.slice(0, i)
  if (kind !== 'totp' && kind !== 'setup') return null
  return { kind, token: raw.slice(i + 1) }
}

export function checkCsrf(req: NextRequest): string | null {
  const origin = req.headers.get('origin')
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  if (!origin || !host) return 'Missing origin'
  try {
    if (new URL(origin).host !== host) return 'Cross-site request blocked'
  } catch {
    return 'Bad origin'
  }
  if (req.method === 'POST' && req.nextUrl.pathname.startsWith('/api/session/')) return null
  const header = req.headers.get('x-csrf-token') ?? ''
  const cookie = req.cookies.get(CSRF_COOKIE)?.value ?? ''
  if (!header || !cookie || header.length !== cookie.length) return 'CSRF token missing'
  if (!crypto.timingSafeEqual(Buffer.from(header), Buffer.from(cookie))) return 'CSRF token mismatch'
  return null
}

export async function callApi(path: string, init: { method?: string; body?: string; headers?: Record<string, string>; token?: string | null } = {}) {
  const { token, ...rest } = init
  const headers: Record<string, string> = { Accept: 'application/json', ...(rest.headers ?? {}) }
  if (rest.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  try {
    const res = await axios.request({
      url: `${API_URL}${path}`,
      method: (rest.method ?? 'GET') as any,
      data: rest.body,
      headers,
      timeout: 30_000,
      maxRedirects: 0,
      responseType: 'text',
      transformResponse: [(d: unknown) => d],
      validateStatus: () => true,
    })
    const text = typeof res.data === 'string' ? res.data : ''
    let json: any = null
    try {
      json = text ? JSON.parse(text) : null
    } catch {
      json = { message: text.slice(0, 200) }
    }
    return { status: res.status, ok: res.status >= 200 && res.status < 300, json, data: json?.data ?? json }
  } catch (e: any) {
    return { status: 502, ok: false, json: { message: 'The API could not be reached. Please try again.' }, data: null }
  }
}

export function jsonError(status: number, message: string) {
  return NextResponse.json({ message }, { status })
}
