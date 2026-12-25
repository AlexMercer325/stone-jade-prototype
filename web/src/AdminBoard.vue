<script setup lang="ts">
import { computed, onUnmounted, ref, shallowRef, watch } from 'vue'
import { ArrowRight, ExternalLink, KeyRound, LogOut, Menu, Plus, Search, X } from '@lucide/vue'
import {
  api,
  broadcast,
  halls,
  kinds,
  listen,
  logout,
  message,
  price,
  title,
  user,
  type AdminState,
  type Kind,
} from './api'
import {
  db,
  hall,
  items,
  inquiries,
  status,
  pages,
  tone,
  mask,
  type Editor,
  type Page,
} from './adminModel'
import ItemTable from './ItemTable.vue'
import AdminEditor from './AdminEditor.vue'
import AuthForm from './AuthForm.vue'

const current = (): Page =>
  Object.hasOwn(pages, location.hash.slice(1)) ? (location.hash.slice(1) as Page) : 'home'
const page = ref<Page>(current())
const editor = shallowRef<Editor>()
const password = ref<HTMLDialogElement>()
const filter = ref(''),
  query = ref(''),
  menu = ref(false),
  account = ref(false),
  error = ref(''),
  notice = ref('')
const allHalls = { all: '全部展馆', ...halls }
const kind = computed(() => (Object.hasOwn(kinds, page.value) ? (page.value as Kind) : 'product'))
const filters = computed(() =>
  page.value === 'inbox'
    ? ['待处理', '跟进中', '已完成']
    : page.value === 'sales'
      ? ['系列', '单品']
      : page.value === 'raw'
        ? ['展示中', '已下架']
        : page.value === 'series'
          ? ['在售', '已售出', '已下架', '暂停展示']
          : ['在售', '已售出', '已下架'],
)
const preview = computed(() =>
  hall.value === 'all'
    ? '/'
    : 'gallery.html?hall=' +
      hall.value +
      (({ series: '#spotlight', product: '#mall', raw: '#raw' } as Record<string, string>)[page.value] ||
        ''),
)
const stats = computed(() => {
  const visible = items.value.filter((v) => !['已下架', '暂停展示'].includes(status(v)))
  return (['series', 'product', 'raw', 'sales'] as const).map((key, i) => ({
    key,
    label: ['上架系列', '上架单品', '在展原石', '已售展品'][i],
    count:
      key === 'sales'
        ? items.value.filter((v) => v.buyer).length
        : visible.filter((v) => v.kind === key).length,
  }))
})
const match = (text: unknown[]) =>
  text.join(' ').toLowerCase().includes(query.value.trim().toLowerCase())
const filtered = computed(() => {
  const sale = page.value === 'sales'
  const list = items.value.filter((v) => {
    if (sale ? !v.buyer : v.kind !== kind.value) return false
    if (filter.value && filter.value !== (sale ? kinds[v.kind] : status(v))) return false
    return match([v.name, v.origin, v.category, v.certNo, v.buyer?.nickname, v.buyer?.contact])
  })
  return sale ? list.sort((a, b) => b.buyer!.date!.localeCompare(a.buyer!.date!)) : list
})
const inbox = computed(() =>
  inquiries.value.filter(
    (q) =>
      (!filter.value || q.status === filter.value) &&
      match([q.itemName, q.nickname, q.message, q.contact]),
  ),
)
const pending = computed(() => inquiries.value.filter((q) => q.status !== '已完成'))
let timer = 0,
  disposed = false
async function refresh() {
  if (!user.value || disposed) return
  try {
    const state = await api<AdminState>('admin/state')
    if (!disposed) db.value = state
    error.value = ''
  } catch (e) {
    error.value = message(e)
  }
}
function saved(text: string) {
  editor.value = undefined
  notice.value = text
  clearTimeout(timer)
  timer = window.setTimeout(() => {
    notice.value = ''
  }, 2600)
  broadcast()
  void refresh()
}
function change() {
  page.value = current()
  query.value = filter.value = ''
  editor.value = undefined
  menu.value = account.value = false
  document.title = pages[page.value].name + ' · 太璞展馆管理'
  window.scrollTo(0, 0)
}
function showPassword() {
  account.value = false
  password.value?.showModal()
}
async function exit() {
  try {
    await logout()
  } catch (e) {
    error.value = message(e)
  }
}
function key(e: KeyboardEvent) {
  if (e.key === 'Escape') menu.value = account.value = false
}
watch(menu, (v) => document.body.classList.toggle('menu-open', v))
window.addEventListener('keydown', key)
window.addEventListener('hashchange', change)
const unsubscribe = listen(refresh)
onUnmounted(() => {
  disposed = true
  document.body.classList.remove('menu-open')
  window.removeEventListener('keydown', key)
  window.removeEventListener('hashchange', change)
  unsubscribe()
})
change()
void refresh()
</script>
<template>
  <aside id="sidebar">
    <a class="logo" href="#home" @click="menu = false">
      太璞
      <small>展馆管理</small>
    </a>
    <nav id="navigation" aria-label="后台导航">
      <template v-for="(v, k) in pages" :key="k">
        <small v-if="k === 'series'">展陈管理</small>
        <small v-if="k === 'sales'">客户与服务</small>
        <a :href="'#' + k" :aria-current="page === k ? 'page' : undefined" @click="menu = false">
          <component :is="v.icon" />
          {{ v.name }}
          <b v-if="k === 'inbox' && inquiries.some((x) => x.status === '待处理')">
            {{ inquiries.filter((x) => x.status === '待处理').length }}
          </b>
        </a>
      </template>
    </nav>
    <div class="mountains" aria-hidden="true">
      <svg viewBox="0 0 215 170" preserveAspectRatio="none">
        <path
          v-for="i in 28"
          :key="i"
          :d="
            'M-20 ' +
            (100 + i * 2.8) +
            ' Q24 ' +
            (25 + i * 3.5) +
            ' 62 ' +
            (76 + i * 2.9) +
            ' T141 ' +
            (64 + i * 3.4) +
            ' T240 ' +
            (42 + i * 2.9)
          "
        />
        <path
          v-for="i in 19"
          :key="'b' + i"
          :d="
            'M-16 ' +
            (65 + i * 4) +
            ' Q17 ' +
            (132 + i * 2.1) +
            ' 60 ' +
            (109 + i * 2.6) +
            ' T146 ' +
            (109 + i * 3.2) +
            ' T240 ' +
            (90 + i * 3.2)
          "
        />
      </svg>
    </div>
    <button class="local" @click="exit">
      <LogOut />
      退出登录
    </button>
  </aside>
  <div id="workspace" @click="account = false">
    <header class="topbar">
      <button class="mobile menu" aria-label="打开导航" :aria-expanded="menu" @click="menu = true">
        <Menu />
      </button>
      <div class="halls" role="group" aria-label="展馆范围">
        <button v-for="(v, k) in allHalls" :key="k" :aria-pressed="hall === k" @click="hall = k">
          {{ v }}
        </button>
      </div>
      <a class="preview" :href="preview" target="_blank" rel="noopener">
        预览展馆
        <ExternalLink />
      </a>
      <div class="profile-menu" @click.stop>
        <button
          class="avatar"
          aria-label="管理员账号"
          :aria-expanded="account"
          @click="account = !account"
        >
          管
        </button>
        <div class="account-actions" v-if="account">
          <strong>{{ user?.nickname }}</strong>
          <button @click="showPassword">
            <KeyRound />
            修改密码
          </button>
          <button @click="exit">
            <LogOut />
            退出登录
          </button>
        </div>
      </div>
    </header>
    <main>
      <header id="pageHead">
        <h1>{{ pages[page].name }}</h1>
        <div class="head-actions">
          <button
            v-if="page === 'home' || page === 'sales'"
            :class="page === 'home' ? 'secondary' : 'primary'"
            @click="editor = { type: 'sale' }"
          >
            登记售出
          </button>
          <button v-if="page === 'service'" class="primary" @click="editor = { type: 'service' }">
            编辑客服
          </button>
          <button
            v-if="page === 'home' || page in kinds"
            class="primary"
            @click="editor = { type: 'item', kind }"
          >
            <Plus />
            新增{{ kinds[kind] }}
          </button>
        </div>
      </header>
      <p v-if="error" role="alert">
        {{ error }}　
        <button @click="refresh">重试</button>
      </p>
      <template v-if="page === 'home'">
        <div class="stats">
          <a v-for="s in stats" :key="s.key" :href="'#' + s.key">
            <span>
              {{ s.label }}
              <strong>{{ s.count }}</strong>
            </span>
            <i><component :is="pages[s.key].icon" /></i>
          </a>
        </div>
        <div class="overview">
          <section class="panel">
            <header>
              <h2>单品一览</h2>
              <a href="#product">
                全部单品
                <ArrowRight />
              </a>
            </header>
            <ItemTable
              kind="product"
              :rows="items.filter((v) => v.kind === 'product').slice(0, 6)"
              compact
              @edit="editor = $event"
            />
          </section>
          <section class="panel queue">
            <header>
              <h2>待跟进咨询</h2>
              <a href="#inbox">
                全部咨询
                <ArrowRight />
              </a>
            </header>
            <button
              v-for="m in pending.slice(0, 4)"
              :key="m.id"
              class="task"
              @click="editor = { type: 'answer', msg: m }"
            >
              <span class="task-top">
                <strong>{{ m.nickname }}</strong>
                <span class="pill" :class="tone(m.status)">{{ m.status }}</span>
              </span>
              <span class="muted-text">
                {{ m.itemName }} · {{ kinds[m.kind] }}
                <time>{{ m.created.slice(5, 10).replace('-', '月') }}日</time>
              </span>
              <span class="message">{{ m.message }}</span>
            </button>
            <p v-if="!pending.length" class="empty">暂无待跟进咨询</p>
          </section>
        </div>
      </template>
      <section v-else-if="page === 'service'" class="panel settings">
        <header><h2>前台客服信息</h2></header>
        <dl>
          <dt>客服名称</dt>
          <dd>{{ db.service.name }}</dd>
          <dt>服务时间</dt>
          <dd>{{ db.service.hours }}</dd>
          <dt>联系方式</dt>
          <dd>{{ db.service.contact }}</dd>
        </dl>
        <p>两馆共用客服信息，会员可在「我的咨询」中查看回复。</p>
      </section>
      <section v-else class="panel">
        <div class="tools">
          <label class="search">
            <Search />
            <input
              v-model="query"
              type="search"
              aria-label="搜索"
              :placeholder="
                page === 'inbox' || page === 'sales'
                  ? '搜索展品、昵称或联系方式'
                  : '搜索名称、分类或产地'
              "
            />
          </label>
          <select v-model="filter" aria-label="筛选">
            <option value="">{{ page === 'sales' ? '全部分类' : '全部状态' }}</option>
            <option v-for="v in filters" :key="v">{{ v }}</option>
          </select>
          <span id="count">
            共 {{ page === 'inbox' ? inbox.length : filtered.length }}
            {{ page === 'sales' || page === 'inbox' ? '条' : '件' }}
          </span>
        </div>
        <ItemTable
          v-if="page !== 'inbox' && page !== 'sales'"
          :rows="filtered"
          :kind="kind"
          @edit="editor = $event"
        />
        <p v-else-if="!(page === 'inbox' ? inbox.length : filtered.length)" class="empty">
          暂无匹配的记录
        </p>
        <div v-else-if="page === 'inbox'" class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>咨询人</th>
                <th>相关展品</th>
                <th>咨询内容</th>
                <th>提交时间</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="m in inbox" :key="m.id">
                <td>
                  {{ m.nickname }}
                  <small>{{ mask(m.contact) }}</small>
                </td>
                <td>
                  {{ m.itemName }}
                  <small>{{ halls[m.realm] }} · {{ kinds[m.kind] }}</small>
                </td>
                <td class="excerpt">{{ m.message }}</td>
                <td>{{ m.created }}</td>
                <td>
                  <span class="pill" :class="tone(m.status)">{{ m.status }}</span>
                </td>
                <td>
                  <button class="text-btn" @click="editor = { type: 'answer', msg: m }">
                    {{ m.status === '已完成' ? '查看' : '处理' }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-else class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>展品</th>
                <th>分类</th>
                <th>售价</th>
                <th>买家昵称</th>
                <th>联系方式</th>
                <th>售出日期</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="v in filtered" :key="v.id">
                <td>
                  <div class="item-name">
                    <img :src="v.image" alt="" />
                    <strong>{{ title(v) }}</strong>
                  </div>
                </td>
                <td>{{ halls[v.realm] }} · {{ kinds[v.kind] }}</td>
                <td class="amount">{{ price(v) }}</td>
                <td>{{ v.buyer?.nickname }}</td>
                <td>{{ mask(v.buyer!.contact) }}</td>
                <td>{{ v.buyer?.date }}</td>
                <td>
                  <button class="text-btn" @click="editor = { type: 'sale', item: v }">
                    查看与编辑
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </main>
  </div>
  <button id="shade" aria-label="关闭导航" @click="menu = false" />
  <AdminEditor v-if="editor" :editor="editor" @close="editor = undefined" @saved="saved" />
  <dialog ref="password" class="pass-dialog">
    <button class="close" aria-label="关闭" @click="password?.close()"><X /></button>
    <AuthForm initial="password" />
  </dialog>
  <div v-if="notice" id="notice" role="status">{{ notice }}</div>
</template>
<style scoped>
.profile-menu {
  position: relative;
}
.avatar {
  display: grid;
}
.account-actions {
  position: absolute;
  right: 0;
  top: calc(100% + 12px);
  z-index: 3;
  display: grid;
  width: 160px;
  box-shadow: 0 12px 38px #122e2221;
  background: white;
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 8px;
}
.account-actions button,
.account-actions strong {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 10px;
  font-size: 14px;
}
.account-actions button:hover {
  background: #f4f7f4;
}
.account-actions svg {
  width: 16px;
}
.local:hover {
  color: white;
}
.pass-dialog {
  padding: 36px;
  width: min(420px, 94vw);
}
.pass-dialog .close {
  position: absolute;
  right: 14px;
  top: 14px;
}
@media (max-width: 650px) {
  .avatar {
    width: 28px;
    height: 28px;
  }
  .preview {
    font-size: 12px;
  }
  .topbar {
    gap: 8px;
  }
}
@media (max-width: 395px) {
  .preview {
    font-size: 0;
    gap: 0;
  }
  .preview svg {
    display: block;
  }
  .halls button {
    padding-inline: 5px;
  }
}
</style>
