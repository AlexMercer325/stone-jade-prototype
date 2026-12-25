<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  api,
  cert,
  halls,
  kinds,
  message,
  pieces,
  price,
  title,
  user,
  type Catalog,
  type Item,
  type MemberState,
  type Realm,
} from './api'
const props = defineProps<{
  mode: 'detail' | 'contact' | 'wishlist' | 'search' | 'inquiries' | 'orders'
  item?: Item
  piece?: Item
  db: Catalog
  mine: MemberState
  hall: Realm
}>()
const emit = defineEmits<{
  close: []
  inspect: [item: Item]
  consult: [item: Item]
  wish: [item: Item]
  submitted: []
}>()
const dialog = ref<HTMLDialogElement>()
const zoom = ref(false),
  query = ref(''),
  busy = ref(false),
  error = ref('')
const drawer = computed(() => ['wishlist', 'inquiries', 'orders'].includes(props.mode))
const heading = computed(
  () =>
    ({
      detail: '藏品详览',
      contact: props.item?.buyer ? '委托客服联系买家' : '联系客服',
      search: '搜索藏品',
      orders: '我的藏单',
      inquiries: '我的咨询',
      wishlist: '心仪珍藏',
    })[props.mode],
)
const rows = computed(() => {
  const p = props.item
  if (!p) return []
  return [
    ['产地', p.origin],
    ['品类', p.kind === 'raw' ? p.category : ''],
    ['质地', p.grade],
    ['尺寸', p.dimensions],
    ['重量', p.weight],
    ['配件', p.mounting],
  ].filter((v) => v[1])
})
const links = computed(() => (props.item ? pieces(props.item, props.db.items) : []))
const photo = computed(() => props.piece || links.value[0] || props.item)
const favorites = computed(() => props.db.items.filter((v) => props.mine.favorites.includes(v.id)))
const results = computed(() => {
  const q = query.value.trim().toLowerCase()
  return props.db.items.filter((v) =>
    q
      ? [v.name, v.origin, v.category, v.grade, v.certNo, cert(v), kinds[v.kind]]
          .join(' ')
          .toLowerCase()
          .includes(q)
      : v.realm === props.hall,
  )
})
const form = ref({
  nickname: user.value?.nickname || '',
  contact: '',
  message: props.item?.buyer ? '想请客服代为联系「' + title(props.item) + '」的买家。' : '',
})
async function submit() {
  if (busy.value || !props.item) return
  busy.value = true
  error.value = ''
  try {
    await api('member/inquiries', 'POST', { itemId: props.item.id, ...form.value })
    emit('submitted')
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
onMounted(() => {
  dialog.value?.showModal()
  dialog.value?.querySelector('input')?.focus()
})
</script>
<template>
  <dialog
    ref="dialog"
    class="gallery-modal"
    :class="drawer ? 'drawer-backdrop' : 'modal-backdrop'"
    :aria-label="heading"
    @cancel.prevent="emit('close')"
    @click.self="emit('close')"
  >
    <div v-if="mode === 'detail' && item && photo" class="modal-dialog modal-product">
      <button class="modal-close floating-close" aria-label="关闭" @click="emit('close')">✕</button>
      <div class="product-modal-body" :data-sold="item.buyer ? '' : null">
        <div
          class="pm-visual"
          :class="{ 'is-zoomed': zoom }"
          :style="{ '--artwork': 'url(' + photo.image + ')' }"
          :data-cutout="item.realm === 'jade' ? '' : null"
          :data-rock="item.realm === 'stone' && item.kind === 'raw' ? '' : null"
          :data-sold="photo.buyer ? '' : null"
        >
          <img :src="photo.image" :alt="photo.name" />
          <span v-if="item.buyer || photo.buyer" class="sold-stamp">
            {{ item.buyer ? '已售出' : '单品已售出' }}
          </span>
          <div class="pm-tools">
            <button type="button" class="pm-tool-btn" @click="zoom = !zoom">
              {{ zoom ? '还原' : '放大' }}
            </button>
          </div>
        </div>
        <div class="pm-info">
          <span class="section-kicker">
            {{ item.certNo ? '编号 ' + cert(item) : halls[item.realm] + ' · ' + kinds[item.kind] }}
          </span>
          <h2>{{ item.name }}</h2>
          <div v-if="item.kind !== 'raw'" class="pm-price-row">
            <strong class="pm-price">{{ price(item) }}</strong>
            <span>
              {{
                item.buyer
                  ? '已售出'
                  : item.kind === 'series'
                    ? '全系列'
                    : item.stock === 1
                      ? '孤品'
                      : '库存 ' + item.stock + ' 件'
              }}
            </span>
          </div>
          <div v-if="item.buyer" class="buyer-block">
            <span>买家昵称</span>
            <strong>{{ item.buyer.nickname }}</strong>
            <span>联系方式</span>
            <strong>{{ item.buyer.contact }}</strong>
          </div>
          <div v-if="item.kind === 'series'" class="piece-list">
            <button
              v-for="p in links"
              :key="p.id"
              :data-sold="p.buyer ? '' : null"
              @click="emit('inspect', p)"
            >
              <img :src="p.image" alt="" />
              <span>{{ title(p) }}{{ p.buyer ? ' · 已售出' : '' }}</span>
              <span>查看详情　›</span>
            </button>
          </div>
          <div v-else-if="rows.length" class="pm-specs-table">
            <template v-for="[label, value] in rows" :key="label">
              <span>{{ label }}</span>
              <strong>{{ value }}</strong>
            </template>
          </div>
          <p class="pm-note">{{ item.summary }}</p>
          <div class="pm-actions">
            <button class="btn btn-primary" @click="emit('consult', item)">
              {{ item.buyer ? '委托客服联系' : '联系客服' }}
            </button>
            <button
              class="btn btn-ghost"
              :aria-pressed="mine.favorites.includes(item.id)"
              @click="emit('wish', item)"
            >
              {{ mine.favorites.includes(item.id) ? '已收藏' : '收藏' }}
            </button>
          </div>
        </div>
      </div>
    </div>
    <div
      v-else
      :class="
        drawer
          ? 'drawer-panel'
          : mode === 'search'
            ? 'modal-dialog modal-search'
            : 'modal-dialog contact-dialog'
      "
    >
      <div :class="drawer ? 'drawer-header' : 'modal-header'">
        <h3>{{ heading }}</h3>
        <button class="modal-close" aria-label="关闭" @click="emit('close')">✕</button>
      </div>
      <template v-if="mode === 'contact' && item">
        <div id="contactContext">
          <div class="consult-item">
            <span class="small-image" :data-sold="item.buyer ? '' : null">
              <img :src="item.image" alt="" />
              <span v-if="item.buyer" class="sold-stamp">已售出</span>
            </span>
            <div>
              {{ title(item) }}
              <small>{{ halls[item.realm] }} · {{ kinds[item.kind] }}</small>
            </div>
          </div>
          <p>
            {{ db.service.name }}　{{ db.service.hours }}
            <br />
            {{ db.service.contact }}
          </p>
        </div>
        <form class="consult-form" @submit.prevent="submit">
          <label>
            您的昵称
            <input v-model.trim="form.nickname" required maxlength="32" placeholder="如何称呼您" />
          </label>
          <label>
            联系方式
            <input
              v-model.trim="form.contact"
              required
              minlength="3"
              maxlength="64"
              placeholder="手机号或微信号"
            />
          </label>
          <label>
            咨询内容
            <textarea
              v-model.trim="form.message"
              rows="3"
              required
              maxlength="500"
              placeholder="想了解哪些细节？"
            />
          </label>
          <p class="small-note">回复可在「我的咨询」中查看。</p>
          <p v-if="error" role="alert">{{ error }}</p>
          <button type="submit" class="btn btn-primary" :disabled="busy">
            {{ busy ? '正在提交…' : '提交咨询' }}
          </button>
        </form>
      </template>
      <template v-else-if="mode === 'search'">
        <div class="search-modal-input-wrap">
          <input
            v-model="query"
            type="search"
            placeholder="名称、产地或编号"
            aria-label="搜索全部藏品"
          />
        </div>
        <div class="search-quick-tags">
          <button
            v-for="q in ['灵璧', '帝王绿', '戈壁', '冰种']"
            :key="q"
            class="quick-tag"
            @click="query = q"
          >
            {{ q }}
          </button>
        </div>
        <div class="search-results-list">
          <button
            v-for="v in results"
            :key="v.id"
            class="search-result-item"
            @click="emit('inspect', v)"
          >
            <span class="small-image" :data-sold="v.buyer ? '' : null">
              <img :src="v.image" alt="" />
              <span v-if="v.buyer" class="sold-stamp">已售出</span>
            </span>
            <span class="search-meta">
              {{ v.name }}
              <small>{{ halls[v.realm] }} · {{ kinds[v.kind] }}{{ v.buyer ? ' · 已售出' : '' }}</small>
            </span>
            <strong>{{ price(v) }}</strong>
          </button>
          <p v-if="!results.length" class="empty-state">未找到相关馆藏</p>
        </div>
      </template>
      <div v-else class="drawer-body">
        <template v-if="mode === 'inquiries'">
          <article v-for="m in mine.inquiries" :key="m.id" class="inquiry-entry">
            <div>
              <strong>{{ m.itemName }}</strong>
              <span>{{ m.status }}</span>
            </div>
            <small>{{ halls[m.realm] }} · {{ m.created }}</small>
            <p>{{ m.message }}</p>
            <div v-if="m.reply" class="service-reply">
              <strong>客服回复</strong>
              <p>{{ m.reply }}</p>
            </div>
          </article>
          <p v-if="!mine.inquiries.length" class="empty-state">暂无咨询，可在展品详情中联系客服。</p>
        </template>
        <template v-if="mode === 'wishlist'">
          <div class="cart-item" v-for="v in favorites" :key="v.id">
            <span class="small-image" :data-sold="v.buyer ? '' : null">
              <img :src="v.image" alt="" />
              <span v-if="v.buyer" class="sold-stamp">已售出</span>
            </span>
            <div class="cart-item-info">
              <div class="cart-item-top">
                <span class="cart-item-title">{{ title(v) }}</span>
                <button class="remove-btn" @click="emit('wish', v)">取消</button>
              </div>
              <span class="small-note">
                {{ halls[v.realm] }} · {{ kinds[v.kind] }}{{ v.buyer ? ' · 已售出' : '' }}
              </span>
              <div class="cart-item-bottom">
                <strong>{{ price(v) }}</strong>
                <button class="card-btn" @click="emit('inspect', v)">查看详情</button>
              </div>
            </div>
          </div>
          <p v-if="!favorites.length" class="empty-state">还没有收藏的展品。</p>
        </template>
        <template v-if="mode === 'orders'">
          <article v-for="o in mine.orders" :key="o.id" class="inquiry-entry">
            <div>
              <strong>{{ o.name }}</strong>
              <span>{{ price(o) }}</span>
            </div>
            <small>{{ o.date }} · {{ kinds[o.kind] }}</small>
          </article>
          <p v-if="!mine.orders.length" class="empty-state">暂无藏单。</p>
        </template>
      </div>
    </div>
  </dialog>
</template>
<style scoped>
.gallery-modal {
  width: 100%;
  height: 100%;
  max-height: none;
  max-width: none;
  margin: 0;
  color: inherit;
  border: none;
}
.gallery-modal:not([open]) {
  display: none;
}
.gallery-modal::backdrop {
  background: transparent;
}
.drawer-backdrop {
  padding: 0;
}
</style>
