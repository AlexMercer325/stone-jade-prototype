import { computed, ref } from 'vue'
import {
  LayoutDashboard,
  Layers3,
  Gem,
  Mountain,
  ClipboardList,
  MessagesSquare,
  Headset,
} from '@lucide/vue'
import {
  emptyCatalog,
  pieces,
  title,
  type AdminState,
  type Item,
  type Kind,
  type Inquiry,
  type Realm,
} from './api'
export const pages = {
  home: { name: '工作台', icon: LayoutDashboard },
  series: { name: '系列管理', icon: Layers3 },
  product: { name: '单品管理', icon: Gem },
  raw: { name: '原石管理', icon: Mountain },
  sales: { name: '售出记录', icon: ClipboardList },
  inbox: { name: '咨询管理', icon: MessagesSquare },
  service: { name: '客服设置', icon: Headset },
}
export type Page = keyof typeof pages
export type Editor =
  | { type: 'item'; kind: Kind; item?: Item }
  | { type: 'sale'; item?: Item }
  | { type: 'answer'; msg: Inquiry }
  | { type: 'service' }
  | { type: 'toggle'; item: Item }
export const db = ref<AdminState>(emptyCatalog())
export const hall = ref<Realm | 'all'>('all')
export const inHall = (v: { realm: Realm }) => hall.value === 'all' || v.realm === hall.value
export const items = computed(() => db.value.items.filter(inHall))
export const inquiries = computed(() => (db.value.inquiries || []).filter(inHall))
export const linked = (v: Item) => pieces(v, db.value.items)
export function status(v: Item) {
  if (!v.published) return '已下架'
  if (v.kind === 'series' && linked(v).some((m) => !m.published)) return '暂停展示'
  return v.buyer ? '已售出' : v.kind === 'raw' ? '展示中' : '在售'
}
export const related = (p: Item) =>
  db.value.items.filter((v) => v.members.includes(p.id) && v.published).map(title)
export const tone = (s: string) =>
  ['已售出', '待处理'].includes(s) ? 'amber' : ['已下架', '暂停展示'].includes(s) ? 'muted' : ''
export const mask = (s: string) =>
  s.length >= 10
    ? s.slice(0, 3) + '****' + s.slice(-4)
    : s.length >= 6
      ? s.slice(0, 2) + '****' + s.slice(-2)
      : '****'
