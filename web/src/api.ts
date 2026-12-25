import { ref } from 'vue'

export type Role = 'admin' | 'member'
export type Mode = 'login' | 'register' | 'password'
export interface User {
  id: number
  username: string
  nickname: string
}
export const halls = { stone: '奇石馆', jade: '翡翠馆' }
export const kinds = { series: '系列', product: '单品', raw: '原石' }
export type Realm = keyof typeof halls
export type Kind = keyof typeof kinds
export interface Buyer {
  nickname: string
  contact: string
  date?: string
  userId?: number
}
export interface Item {
  id: string
  kind: Kind
  realm: Realm
  name: string
  published: boolean
  price?: number
  buyer?: Buyer
  members: string[]
  summary: string
  image: string
  scene?: string
  category: string
  origin: string
  weight: string
  dimensions: string
  grade: string
  mounting: string
  certNo: string
  stock: number
  featured: boolean
}
export interface Inquiry {
  id: string
  itemId: string
  itemName: string
  realm: Realm
  kind: Kind
  nickname: string
  contact: string
  message: string
  reply: string
  created: string
  status: '待处理' | '跟进中' | '已完成'
}
export interface Service {
  name: string
  contact: string
  hours: string
}
export interface Catalog {
  items: Item[]
  service: Service
}
export interface AdminState extends Catalog {
  inquiries?: Inquiry[]
  members?: User[]
}
export interface MemberState {
  favorites: string[]
  inquiries: Inquiry[]
  orders: { id: string; name: string; kind: Kind; price: number; date: string }[]
}

export const emptyCatalog = (): Catalog => ({ items: [], service: { name: '', contact: '', hours: '' } })
export const title = (v: { name: string }) => v.name.split(' · ')[0]
export const subtitle = (v: Item) => v.name.split(' · ')[1] || v.category
export const price = (v: { price?: number }) =>
  v.price == null ? '联系客服' : '¥ ' + v.price.toLocaleString('zh-CN')
export const cert = (v: Item) => v.certNo.replace(/^TP-ST-/, '太璞石字').replace(/^NGTC-JD-/, '太璞玉字')
export const pieces = (v: Item, items: Item[]) =>
  v.members.map((id) => items.find((m) => m.id === id)).filter((p): p is Item => !!p)
export const message = (err: unknown) => (err instanceof Error ? err.message : '操作失败，请重试')
export const role: Role = location.pathname.endsWith('/admin.html') ? 'admin' : 'member'
export const user = ref<User | null>(null)
export const sessionReady = ref(false)
export const sessionError = ref('')
export const invalidated = ref(false)
export const passwordChanged = ref(false)
const updates = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('taipu-data')
export function broadcast() {
  updates?.postMessage('refresh')
}

export async function api<T = void>(url: string, method = 'GET', data?: unknown): Promise<T> {
  const file = data instanceof Blob
  let res: Response
  try {
    res = await fetch('/api/' + url, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: data === undefined || file ? {} : { 'Content-Type': 'application/json' },
      body: file ? data : JSON.stringify(data),
      signal: AbortSignal.timeout(20000),
    })
  } catch {
    throw Error('暂时无法连接服务，请稍后重试')
  }
  const result = await res.json().catch(() => null)
  if (!res.ok) {
    if (res.status === 401 && !url.endsWith('/login')) {
      user.value = null
      invalidated.value = true
    }
    throw Error(result?.error || '请求失败，请重试')
  }
  if (!result) throw Error('服务未返回有效数据')
  return result
}

export async function session() {
  try {
    const previous = user.value?.id
    const result = await api<{ user: User | null }>(role + '/session')
    if (previous !== result.user?.id) user.value = result.user
    sessionError.value = ''
  } catch (e) {
    sessionError.value = message(e)
  } finally {
    sessionReady.value = true
  }
}
export async function logout() {
  await api(role + '/logout', 'POST')
  user.value = null
  broadcast()
}
export function listen(refresh: () => Promise<void>) {
  let busy = false
  async function sync() {
    if (busy || document.hidden) return
    busy = true
    try {
      await session()
      await refresh()
    } finally {
      busy = false
    }
  }
  updates?.addEventListener('message', sync)
  window.addEventListener('focus', sync)
  document.addEventListener('visibilitychange', sync)
  const timer = window.setInterval(sync, 30000)
  return () => {
    window.clearInterval(timer)
    updates?.removeEventListener('message', sync)
    window.removeEventListener('focus', sync)
    document.removeEventListener('visibilitychange', sync)
  }
}
