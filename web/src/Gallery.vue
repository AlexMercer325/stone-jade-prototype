<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Heart,
  Search,
  NotebookText,
  MessageCircleMore,
} from '@lucide/vue'
import AccountControl from './AccountControl.vue'
import GalleryModal from './GalleryModal.vue'
import {
  user,
  api,
  broadcast,
  cert,
  emptyCatalog,
  halls,
  listen,
  message,
  pieces,
  price,
  session,
  subtitle,
  title,
  type Catalog,
  type Item,
  type Kind,
  type MemberState,
  type Realm,
} from './api'
import { usePages } from './usePages'

const hall: Realm = new URLSearchParams(location.search).get('hall') === 'jade' ? 'jade' : 'stone'
const other: Realm = hall === 'jade' ? 'stone' : 'jade'
document.body.dataset.realm = hall
document.title = '太璞 · ' + halls[hall]
const db = ref(emptyCatalog()),
  loading = ref(true),
  error = ref(''),
  toast = ref('')
const blank = (): MemberState => ({ favorites: [], inquiries: [], orders: [] })
const mine = ref(blank())
const account = ref<InstanceType<typeof AccountControl>>()
const overlay = ref<'detail' | 'contact' | 'wishlist' | 'search' | 'inquiries' | 'orders' | ''>('')
const selectedId = ref('')
const selected = computed(() => db.value.items.find((v) => v.id === selectedId.value))
const list = (kind: Kind) => db.value.items.filter((v) => v.realm === hall && v.kind === kind)
const products = computed(() => list('product')),
  groups = computed(() => list('series')),
  raw = computed(() => list('raw'))
const works = computed(() => products.value.slice(0, 4)),
  chosen = ref('')
const active = computed(() => works.value.find((v) => v.id === chosen.value) || works.value[0])
const cover = computed(() => db.value.items.find((v) => v.realm === other && v.kind === 'product'))
const switching = ref(false)
async function changeHall(e: MouseEvent) {
  if (
    e.ctrlKey ||
    e.metaKey ||
    e.shiftKey ||
    e.altKey ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return
  e.preventDefault()
  if (switching.value) return
  const el = e.currentTarget as HTMLAnchorElement
  switching.value = true
  await nextTick()
  await el
    .getAnimations()
    .find((a) => a instanceof CSSTransition && a.transitionProperty === 'width')
    ?.finished.catch(() => {})
  location.assign(el.href)
}
window.addEventListener('pageshow', () => (switching.value = false))
const seriesId = ref(''),
  pieceId = ref('')
const series = computed(() => groups.value.find((v) => v.id === seriesId.value) || groups.value[0])
const members = computed(() => (series.value ? pieces(series.value, db.value.items) : []))
const piece = computed(() => members.value.find((v) => v.id === pieceId.value) || members.value[0])
function cycle(dir: number) {
  const all = groups.value
  if (!all.length) return
  seriesId.value = all[(all.indexOf(series.value) + dir + all.length) % all.length].id
  pieceId.value = ''
}
let start: Touch | undefined
function swipe(e: TouchEvent) {
  if (!start) return
  const x = e.changedTouches[0].clientX - start.clientX,
    y = e.changedTouches[0].clientY - start.clientY
  if (Math.abs(x) > 55 && Math.abs(x) > 1.5 * Math.abs(y)) cycle(x < 0 ? 1 : -1)
  start = undefined
}

const category = ref('全部'),
  search = ref(''),
  range = ref(''),
  sort = ref('featured')
const categories = computed(() => ['全部', ...new Set(products.value.map((v) => v.category))])
const filtered = computed(() => {
  const term = search.value.trim().toLowerCase()
  const rows = products.value.filter((v) => {
    if (category.value !== '全部' && v.category !== category.value) return false
    const n = v.price || 0
    if (
      (range.value === 'low' && n >= 100000) ||
      (range.value === 'medium' && (n < 100000 || n > 300000)) ||
      (range.value === 'high' && n <= 300000)
    )
      return false
    return [v.name, v.category, v.origin, v.grade, v.certNo, cert(v), v.summary]
      .join(' ')
      .toLowerCase()
      .includes(term)
  })
  return rows.sort((a, b) => {
    const delta = (a.price || 0) - (b.price || 0)
    return sort.value === 'asc'
      ? delta
      : sort.value === 'desc'
        ? -delta
        : sort.value === 'unique'
          ? a.stock - b.stock || -delta
          : Number(b.featured) - Number(a.featured)
  })
})
const grid = ref<HTMLElement>(),
  sentinel = ref<HTMLElement>(),
  mall = ref<HTMLElement>()
const limit = ref(4)
const columns = () =>
  Number(grid.value && getComputedStyle(grid.value).getPropertyValue('--columns')) || 4
const more = computed(() => limit.value < filtered.value.length)
const page = usePages(() => more.value, append)
let observer: IntersectionObserver
function observe() {
  observer?.disconnect()
  nextTick(() => {
    if (more.value && sentinel.value) observer?.observe(sentinel.value)
  })
}
function append() {
  limit.value += columns() - (limit.value % columns())
  observe()
}
onMounted(() => {
  limit.value = columns()
  if ('IntersectionObserver' in window)
    observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && more.value) append()
    })
  observe()
})
watch([category, search, range, sort], () => {
  if (mall.value) mall.value.scrollTop = 0
  limit.value = columns()
  observe()
})
watch(filtered, observe)
function reset() {
  category.value = '全部'
  range.value = search.value = ''
  sort.value = 'featured'
}
function inspect(v: Item) {
  selectedId.value = v.id
  overlay.value = 'detail'
}
function contact(v: Item) {
  account.value?.requireLogin(() => {
    selectedId.value = v.id
    overlay.value = 'contact'
  })
}
function drawer(kind: 'inquiries' | 'wishlist' | 'orders') {
  account.value?.requireLogin(() => {
    overlay.value = kind
  })
}
let timer = 0,
  memberRequest = 0
function notify(msg: string) {
  toast.value = msg
  clearTimeout(timer)
  timer = window.setTimeout(() => (toast.value = ''), 2800)
}
async function loadMember() {
  const request = ++memberRequest
  if (!user.value) {
    mine.value = blank()
    return
  }
  try {
    const next = await api<MemberState>('member/state')
    if (request === memberRequest && user.value) mine.value = next
  } catch (e) {
    notify(message(e))
  }
}
watch(user, (u, old) => {
  if (u?.id !== old?.id) {
    mine.value = blank()
    if (old && ['contact', 'inquiries', 'wishlist', 'orders'].includes(overlay.value)) overlay.value = ''
    void loadMember()
  }
})
async function refresh() {
  try {
    const next = await api<Catalog>('catalog')
    db.value = next
    if (!categories.value.includes(category.value)) category.value = '全部'
    if (!selected.value && ['detail', 'contact'].includes(overlay.value)) overlay.value = ''
    error.value = ''
  } catch (e) {
    error.value = message(e)
  } finally {
    loading.value = false
  }
  await loadMember()
}
const wished = (v: Item) => mine.value.favorites.includes(v.id)
function toggle(v: Item) {
  account.value?.requireLogin(async () => {
    try {
      const remove = wished(v)
      await api('member/favorites/' + v.id, remove ? 'DELETE' : 'PUT')
      await loadMember()
      broadcast()
      if (!overlay.value) notify(remove ? '已取消收藏' : '已收藏')
    } catch (e) {
      notify(message(e))
    }
  })
}
function submitted() {
  overlay.value = 'inquiries'
  void loadMember()
  broadcast()
}
const art = (src: string) => ({ '--artwork': "url('" + src + "')" })
const pad = (i: number) => String(i).padStart(2, '0')
const nav = ['hero', 'spotlight', 'mall', 'raw']
void session()
void refresh()
listen(refresh)
</script>

<template>
  <header id="siteHeader" class="site-header" :class="{ inside: page > 0 }">
    <AccountControl ref="account" />
    <a class="brand" href="/" aria-label="太璞，返回首页">太璞</a>
    <nav class="main-nav" aria-label="展馆导航">
      <a
        v-for="(name, i) in ['展厅', '系列', '单品', '原石']"
        :key="name"
        :href="'#' + nav[i]"
        :class="{ 'back-to-hero': i === 0 }"
        :aria-current="page === i ? 'location' : undefined"
        @click="i === 2 && mall?.scrollTo(0, 0)"
      >
        {{ name }}
      </a>
    </nav>
    <div class="header-actions">
      <button class="icon-btn" aria-label="搜索藏品" title="搜索藏品" @click="overlay = 'search'">
        <Search />
      </button>
      <button class="icon-btn" aria-label="心仪藏品" title="心仪藏品" @click="drawer('wishlist')">
        <Heart />
        <span v-if="mine.favorites.length" class="action-badge">{{ mine.favorites.length }}</span>
      </button>
      <button
        id="openOrdersBtn"
        class="icon-btn"
        aria-label="我的藏单"
        title="我的藏单"
        @click="drawer('orders')"
      >
        <NotebookText />
        <span v-if="mine.orders.length" class="action-badge">{{ mine.orders.length }}</span>
      </button>
      <button class="icon-btn" aria-label="我的咨询" title="我的咨询" @click="drawer('inquiries')">
        <MessageCircleMore />
        <span v-if="mine.inquiries.length" class="action-badge">{{ mine.inquiries.length }}</span>
      </button>
    </div>
    <a
      id="galleryEdge"
      class="gallery-edge"
      :class="{ 'is-switching': switching }"
      :href="'gallery.html?hall=' + other"
      :aria-label="'切换到' + halls[other]"
      @click="changeHall"
    >
      <span class="edge-preview" :data-sold="cover?.buyer ? '' : null">
        <img
          class="edge-picture"
          :src="cover?.scene || cover?.image || '/assets/images/entrance-' + other + '.webp'"
          alt=""
        />
      </span>
      <span class="edge-hint">
        <span class="edge-label">{{ halls[other] }}</span>
        <ChevronRight />
      </span>
    </a>
  </header>
  <main>
    <section id="hero" class="hero-section" :aria-label="halls[hall]">
      <div class="work-scenes" aria-hidden="true" :data-sold="active?.buyer ? '' : null">
        <img
          v-for="v in works"
          :key="v.id"
          :class="{ 'is-active': active === v }"
          :src="v.scene || v.image"
          alt=""
        />
        <span v-if="active?.buyer" class="sold-stamp hero-stamp">已售出</span>
      </div>
      <div class="work-controls">
        <div id="workIndex" class="work-index" role="group" aria-label="藏品特写">
          <button
            v-for="v in works"
            :key="v.id"
            :data-sold="v.buyer ? '' : null"
            :aria-pressed="active === v"
            :aria-label="title(v) + (v.buyer ? '，已售出' : '')"
            @pointerenter="$event.pointerType === 'mouse' && (chosen = v.id)"
            @focus="($event.target as HTMLElement).matches(':focus-visible') && (chosen = v.id)"
            @click="active === v ? inspect(v) : (chosen = v.id)"
          >
            {{ title(v) }}
          </button>
        </div>
        <button v-if="active" class="work-caption" id="workCaption" @click="inspect(active)">
          查看详情
        </button>
        <span v-else>{{ loading ? '载入中…' : '暂无展品' }}</span>
      </div>
    </section>
    <section
      id="spotlight"
      class="spotlight-section"
      aria-label="系列"
      :data-sold="series?.buyer ? '' : null"
      @keydown.left.prevent="cycle(-1)"
      @keydown.right.prevent="cycle(1)"
    >
      <template v-if="series && piece">
        <div
          class="spotlight-media"
          :style="art(piece.image)"
          :data-cutout="hall === 'jade' ? '' : null"
          :data-sold="!series.buyer && piece.buyer ? '' : null"
          @touchstart.passive="start = $event.touches[0]"
          @touchend.passive="swipe"
        >
          <img :key="piece.id" class="spotlight-img" :src="piece.image" :alt="piece.name" />
          <span v-if="series.buyer || piece.buyer" class="sold-stamp">
            {{ series.buyer ? '已售出' : '单品已售出' }}
          </span>
        </div>
        <div class="spotlight-body">
          <div v-if="groups.length > 1" class="series-switch" role="group" aria-label="切换系列">
            <button aria-label="上一个系列" @click="cycle(-1)"><ArrowLeft /></button>
            <span>{{ pad(groups.indexOf(series) + 1) }} / {{ pad(groups.length) }}</span>
            <button aria-label="下一个系列" @click="cycle(1)"><ArrowRight /></button>
          </div>
          <h2 class="spotlight-title" aria-live="polite">{{ series.name }}</h2>
          <div class="spotlight-meta">{{ title(piece) }}　{{ subtitle(piece) }}</div>
          <p class="spotlight-story">{{ series.summary }}</p>
          <div class="series-pieces" role="group" aria-label="系列作品">
            <button
              v-for="p in members"
              :key="p.id"
              :aria-label="'展示' + title(p)"
              :aria-pressed="piece.id === p.id"
              :data-sold="p.buyer ? '' : null"
              @click="pieceId = p.id"
            >
              <img :src="p.image" alt="" />
              <span v-if="!series.buyer && p.buyer" class="sold-stamp">已售出</span>
            </button>
          </div>
          <div class="spotlight-footer">
            <strong class="price-value">{{ price(series) }}</strong>
            <button class="btn btn-primary" id="spotlightInspectBtn" @click="inspect(series)">
              查看详情
            </button>
          </div>
        </div>
      </template>
      <p v-else class="empty-state">暂无系列</p>
    </section>
    <section id="mall" ref="mall" class="mall-section" aria-label="单品">
      <div class="container">
        <h2 class="section-title">单品</h2>
        <div class="mall-toolbar">
          <div class="category-pills">
            <button
              v-for="cat in categories"
              :key="cat"
              class="cat-pill"
              :aria-pressed="category === cat"
              @click="category = cat"
            >
              {{ cat.split('/')[0] }}
            </button>
          </div>
          <div class="toolbar-right">
            <div class="search-box">
              <Search />
              <input
                v-model="search"
                type="search"
                placeholder="名称、产地或编号"
                aria-label="搜索本馆单品"
              />
            </div>
            <select v-model="range" class="luxury-select" aria-label="价位筛选">
              <option value="">全部价位</option>
              <option value="low">10万以内</option>
              <option value="medium">10万 - 30万</option>
              <option value="high">30万以上</option>
            </select>
            <select v-model="sort" class="luxury-select" aria-label="排序方式">
              <option value="featured">精选排序</option>
              <option value="desc">价格由高到低</option>
              <option value="asc">价格由低到高</option>
              <option value="unique">孤品优先</option>
            </select>
          </div>
        </div>
        <div class="mall-result-bar" role="status">共 {{ filtered.length }} 件</div>
        <div id="productGrid" ref="grid" class="product-grid">
          <article
            v-for="v in filtered.slice(0, limit)"
            :key="v.id"
            class="product-card"
            :data-sold="v.buyer ? '' : null"
          >
            <button
              class="product-media"
              :data-cutout="hall === 'jade' ? '' : null"
              :style="art(v.image)"
              @click="inspect(v)"
            >
              <span v-if="v.buyer" class="sold-stamp">已售出</span>
              <img :src="v.image" :alt="v.name" loading="lazy" />
            </button>
            <div class="product-body">
              <h3>
                <button @click="inspect(v)">{{ title(v) }}</button>
              </h3>
              <p>{{ subtitle(v) }}</p>
              <button
                class="wish-btn"
                :aria-pressed="wished(v)"
                :aria-label="'收藏' + title(v)"
                @click="toggle(v)"
              >
                {{ wished(v) ? '已收藏' : '收藏' }}
              </button>
              <div class="product-footer">
                <strong class="product-price">{{ price(v) }}</strong>
                <button class="card-btn" @click="inspect(v)">查看详情</button>
              </div>
            </div>
          </article>
          <div v-if="!filtered.length" class="empty-mall">
            <p>没有匹配的单品。</p>
            <button class="btn btn-ghost" @click="reset">重置筛选</button>
          </div>
        </div>
        <button ref="sentinel" class="catalog-more" :hidden="!more" @click="append">加载更多</button>
      </div>
    </section>
    <section id="raw" class="raw-section" aria-label="原石">
      <div class="container">
        <h2 class="section-title">原石</h2>
        <div class="raw-grid">
          <article class="raw-card" v-for="v in raw" :key="v.id">
            <button
              class="raw-visual"
              :data-cutout="hall === 'jade' ? '' : null"
              :data-rock="hall === 'stone' ? '' : null"
              @click="inspect(v)"
            >
              <img loading="lazy" :src="v.image" :alt="v.name + ' · 查看原石详情'" />
            </button>
            <div class="raw-info">
              <div>
                <h3>
                  <button @click="inspect(v)">{{ v.name }}</button>
                </h3>
                <p>{{ [v.category, v.origin, v.weight].filter(Boolean).join(' · ') }}</p>
              </div>
              <button class="btn btn-ghost" @click="contact(v)">联系客服</button>
            </div>
          </article>
          <p v-if="!raw.length" class="empty-mall">暂无原石</p>
        </div>
      </div>
    </section>
  </main>
  <GalleryModal
    v-if="overlay"
    :key="overlay + selectedId"
    :mode="overlay"
    :item="selected"
    :piece="selected?.id === series?.id ? piece : undefined"
    :db="db"
    :mine="mine"
    :hall="hall"
    @close="overlay = ''"
    @inspect="inspect"
    @consult="contact"
    @wish="toggle"
    @submitted="submitted"
  />
  <div v-if="error || toast" class="toast-container" role="status">
    <div class="toast">
      {{ error || toast }}
      <button v-if="error" @click="refresh">重试</button>
    </div>
  </div>
</template>

<style>
html:has(dialog[open]) {
  overflow: hidden;
}
.spotlight-img {
  animation: piece-appear 0.35s ease-out;
}
@keyframes piece-appear {
  from {
    opacity: 0.35;
  }
}
.gallery-edge {
  z-index: 3;
}
@media (max-width: 680px) {
  .site-header.inside .main-nav {
    gap: 10px;
  }
}
@media (max-width: 385px) {
  .site-header.inside .main-nav {
    gap: 6px;
    font-size: 11px;
  }
}
</style>
