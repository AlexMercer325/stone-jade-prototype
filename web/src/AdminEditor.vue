<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { X } from '@lucide/vue'
import { api, halls, kinds, message, title, type Item, type Buyer } from './api'
import { db, items, hall, status, related, type Editor } from './adminModel'

const { editor } = defineProps<{ editor: Editor }>()
const emit = defineEmits<{ close: []; saved: [text: string] }>()
const original = 'item' in editor ? editor.item : undefined
const kind = editor.type === 'item' ? editor.kind : original?.kind || 'product'
const dialog = ref<HTMLDialogElement>()
const deleting = ref(false),
  busy = ref(false),
  error = ref('')
const v = ref<Item>(
  original
    ? { ...original, members: [...original.members] }
    : {
        id: '',
        kind,
        realm: hall.value === 'all' ? 'stone' : hall.value,
        published: true,
        name: '',
        price: undefined,
        members: [],
        image: '',
        summary: '',
        category: '',
        weight: '',
        dimensions: '',
        grade: '',
        origin: '',
        mounting: '',
        stock: 1,
        certNo: '',
        featured: false,
      },
)
const name = ref(title(v.value)),
  sub = ref(v.value.name.split(' · ')[1] || '')
const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
const buyer = ref<Buyer>({ userId: 0, nickname: '', contact: '', date: today, ...original?.buyer })
const candidates = computed(() =>
  original ? [original] : items.value.filter((p) => p.kind !== 'raw' && !p.buyer),
)
const saleId = ref(original?.id || candidates.value[0]?.id || '')
const reply = ref(editor.type === 'answer' ? editor.msg.reply : '')
const stage = ref(editor.type === 'answer' ? editor.msg.status : '待处理')
const service = ref({ ...db.value.service })
const options = computed(() =>
  db.value.items.filter((p) => p.realm === v.value.realm && p.kind === 'product'),
)
const presets: Record<string, string[]> = {
  'jade-product': [
    'jade-bangle-white.webp',
    'jade-cabochon-white.webp',
    'jade-plaque-white.webp',
    'jade-qingshui-white.webp',
  ],
  'stone-product': ['stone-lingbi.jpg', 'stone-taihu.jpg', 'stone-gobi.jpg', 'stone-xuanpeak.jpg'],
  'jade-raw': ['raw-jade-moss.webp', 'raw-jade-ice.webp'],
  'stone-raw': ['raw-stone-ink.webp', 'raw-stone-amber.webp'],
}
const images = computed(() => {
  const preset = (presets[v.value.realm + '-' + kind] || []).map((n) => '/assets/images/' + n)
  return [
    ...new Set(
      [
        ...preset,
        ...db.value.items
          .filter((p) => p.realm === v.value.realm && p.kind === kind)
          .map((p) => p.image),
        v.value.image,
      ].filter(Boolean),
    ),
  ]
})
const file = ref<Blob>(),
  preview = ref('')
function clearFile() {
  if (preview.value) URL.revokeObjectURL(preview.value)
  file.value = undefined
  preview.value = ''
}
watch(
  () => v.value.realm,
  () => {
    v.value.image = ''
    v.value.members = []
    clearFile()
  },
)
function upload(e: Event) {
  const selected = (e.target as HTMLInputElement).files?.[0]
  if (!selected) return
  clearFile()
  error.value = ''
  if (selected.size > 5 * 1024 * 1024) {
    error.value = '图片不能大于 5 兆字节'
    return
  }
  file.value = selected
  preview.value = URL.createObjectURL(selected)
}
function selectImage(src: string) {
  clearFile()
  v.value.image = src
}
function confirmRemoval() {
  deleting.value = true
  error.value = ''
}
function selectMember() {
  const u = db.value.members?.find((p) => p.id === buyer.value.userId)
  if (u) buyer.value.nickname = u.nickname
}
const action = computed(() => {
  if (deleting.value) return editor.type === 'sale' ? '撤销售出' : '删除' + kinds[kind]
  switch (editor.type) {
    case 'item':
      return (original ? '编辑' : '新增') + kinds[kind]
    case 'sale':
      return original?.buyer ? '买家信息' : '登记售出'
    case 'service':
      return '编辑客服信息'
    case 'answer':
      return '处理咨询'
    case 'toggle':
      return (editor.item.published ? '下架' : '上架') + kinds[kind]
  }
})
const confirm = computed(() => {
  if (deleting.value) return editor.type === 'sale' ? '确认撤销' : '确认删除'
  if (editor.type === 'toggle') return editor.item.published ? '确认下架' : '确认上架'
  if (editor.type === 'sale' && !original?.buyer) return '确认售出'
  if (editor.type === 'answer') return '保存处理'
  return original || editor.type === 'service' ? '保存修改' : '保存'
})
onMounted(() => dialog.value?.showModal())
async function submit() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  const prefix = 'admin/items/'
  try {
    if (deleting.value && original) {
      await api(prefix + original.id + (editor.type === 'sale' ? '/sale' : ''), 'DELETE')
    } else if (editor.type === 'item') {
      const item = { ...v.value }
      delete item.buyer
      if (!name.value.trim() || name.value.includes(' · ')) throw Error('请填写有效名称')
      item.name =
        name.value.trim() + (kind === 'product' && sub.value.trim() ? ' · ' + sub.value.trim() : '')
      if (kind === 'series' && !item.members.length) throw Error('请至少选择一件关联单品')
      if (kind === 'raw') delete item.price
      if (kind === 'product' || kind === 'raw') {
        if (file.value) {
          const res = await api<{ url: string }>('admin/media', 'POST', file.value)
          item.image = v.value.image = res.url
          clearFile()
        }
        if (!item.image) throw Error('请选择或上传图片')
        if (item.image !== original?.image) delete item.scene
      }
      await api(original ? prefix + original.id : 'admin/items', original ? 'PUT' : 'POST', item)
    } else if (editor.type === 'toggle') {
      await api(prefix + editor.item.id + '/publication', 'PUT', { published: !editor.item.published })
    } else if (editor.type === 'sale') {
      if (!saleId.value) throw Error('暂无可登记的展品')
      await api(prefix + saleId.value + '/sale', original?.buyer ? 'PUT' : 'POST', buyer.value)
    } else if (editor.type === 'answer') {
      await api('admin/inquiries/' + editor.msg.id, 'PUT', { reply: reply.value, status: stage.value })
    } else if (editor.type === 'service') {
      await api('admin/service', 'PUT', service.value)
    }
    clearFile()
    emit(
      'saved',
      deleting.value
        ? editor.type === 'sale'
          ? '已撤销售出'
          : '已删除'
        : editor.type === 'toggle'
          ? editor.item.published
            ? '已下架'
            : '已上架'
          : '已保存',
    )
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
function close() {
  if (!busy.value) {
    clearFile()
    emit('close')
  }
}
</script>
<template>
  <dialog
    ref="dialog"
    id="editor"
    aria-labelledby="editorTitle"
    @cancel.prevent="close"
    @click.self="close"
  >
    <form id="editForm" @submit.prevent="submit">
      <div class="editor-top">
        <h2 id="editorTitle">{{ action }}</h2>
        <button type="button" class="close" aria-label="关闭" @click="close"><X /></button>
      </div>
      <div class="fields">
        <p class="wide" v-if="deleting && original">
          {{
            editor.type === 'sale'
              ? '确认撤销「' + title(original) + '」的售出记录并移除买家信息？'
              : '确认删除「' + title(original) + '」？删除后无法恢复。'
          }}
        </p>
        <template v-else-if="editor.type === 'item'">
          <label>
            展馆
            <select v-model="v.realm" :disabled="!!original">
              <option v-for="(label, key) in halls" :key="key" :value="key">{{ label }}</option>
            </select>
          </label>
          <label>
            展示状态
            <select v-model="v.published">
              <option :value="true">已上架</option>
              <option :value="false">已下架</option>
            </select>
          </label>
          <label>
            {{ kinds[kind] }}名称
            <input v-model="name" maxlength="18" required placeholder="请输入名称" />
          </label>
          <label v-if="kind !== 'raw'">
            价格（元）
            <input
              v-model.number="v.price"
              type="number"
              min="0.01"
              step="0.01"
              max="999999999999.99"
              required
            />
          </label>
          <fieldset v-if="kind === 'series'">
            <legend>关联单品</legend>
            <p class="note">按勾选顺序排列，第一件作为系列封面。单品下架后，关联系列会暂停展示。</p>
            <div id="members">
              <label class="member" v-for="p in options" :key="p.id">
                <input type="checkbox" v-model="v.members" :value="p.id" />
                <img :src="p.image" alt="" />
                <span>
                  {{ title(p) }}
                  <small>{{ status(p) }}</small>
                </span>
                <b>{{ v.members.includes(p.id) ? v.members.indexOf(p.id) + 1 : '' }}</b>
              </label>
              <p v-if="!options.length" class="note">请先新增单品。</p>
            </div>
          </fieldset>
          <template v-else>
            <label>
              分类
              <input v-model.trim="v.category" maxlength="24" required />
            </label>
            <label>
              产地
              <input v-model.trim="v.origin" maxlength="40" />
            </label>
            <label>
              重量
              <input v-model.trim="v.weight" maxlength="20" placeholder="例如 2.3 千克" />
            </label>
            <label>
              尺寸
              <input v-model.trim="v.dimensions" maxlength="36" />
            </label>
            <template v-if="kind === 'product'">
              <label>
                副标题
                <input v-model.trim="sub" maxlength="36" placeholder="例如 灵璧立峰" />
              </label>
              <label>
                编号
                <input v-model.trim="v.certNo" maxlength="32" placeholder="留空自动生成" />
              </label>
              <label>
                质地
                <input v-model.trim="v.grade" maxlength="60" />
              </label>
              <label>
                配件
                <input v-model.trim="v.mounting" maxlength="60" />
              </label>
              <label>
                库存
                <input v-model.number="v.stock" type="number" min="1" max="9999" required />
              </label>
              <label>
                精选排序
                <select v-model="v.featured">
                  <option :value="false">普通</option>
                  <option :value="true">精选</option>
                </select>
              </label>
              <p v-if="original && !v.published && related(original).length" class="note wide">
                下架后将暂停展示「{{ related(original).join('、') }}」。
              </p>
            </template>
            <fieldset>
              <legend>展示图片</legend>
              <div id="choices">
                <button
                  v-for="(src, i) in images"
                  :key="src"
                  type="button"
                  :aria-label="'图片 ' + (i + 1)"
                  :aria-pressed="!preview && src === v.image"
                  @click="selectImage(src)"
                >
                  <img :src="src" alt="" />
                </button>
                <button v-if="preview" type="button" aria-pressed="true">
                  <img :src="preview" alt="上传预览" />
                </button>
              </div>
              <label class="upload">
                上传图片
                <input type="file" accept="image/jpeg,image/png,image/webp" @change="upload" />
              </label>
              <p class="note">支持相片和透明底图片，大小不超过 5 兆字节。</p>
            </fieldset>
          </template>
          <label class="wide">
            介绍
            <textarea v-model.trim="v.summary" maxlength="500" rows="3" />
          </label>
          <p v-if="kind === 'raw'" class="note wide">原石仅接受咨询，前台不显示价格。</p>
        </template>
        <template v-else-if="editor.type === 'toggle'">
          <p class="wide">确认{{ action.slice(0, 2) }}「{{ title(editor.item) }}」？</p>
          <p v-if="editor.item.published && related(editor.item).length" class="wide note">
            关联的「{{ related(editor.item).join('、') }}」将暂停展示，重新上架全部单品后会自动恢复。
          </p>
        </template>
        <template v-else-if="editor.type === 'sale'">
          <label class="wide">
            展品
            <select v-model="saleId" required>
              <option v-for="p in candidates" :key="p.id" :value="p.id">
                {{ halls[p.realm] }} · {{ kinds[p.kind] }} · {{ title(p) }}
              </option>
            </select>
          </label>
          <p v-if="!candidates.length" class="note wide">暂无可登记的展品</p>
          <label class="wide">
            关联会员
            <select v-model="buyer.userId" @change="selectMember">
              <option :value="0">不关联会员</option>
              <option v-for="m in db.members" :key="m.id" :value="m.id">
                {{ m.nickname }}（{{ m.username }}）
              </option>
            </select>
          </label>
          <label>
            买家昵称
            <input v-model.trim="buyer.nickname" maxlength="32" required />
          </label>
          <label>
            售出日期
            <input type="date" required v-model="buyer.date" :max="today" />
          </label>
          <label class="wide">
            联系方式
            <input
              v-model.trim="buyer.contact"
              placeholder="手机或微信号"
              minlength="3"
              maxlength="64"
              required
            />
          </label>
          <p class="note wide">
            系列和单品分别登记。公开详情显示昵称及部分联系方式。关联后会显示在该会员的「我的藏单」。
          </p>
        </template>
        <template v-else-if="editor.type === 'answer'">
          <div class="summary wide">
            <strong>{{ editor.msg.itemName }} · {{ halls[editor.msg.realm] }}</strong>
            <small>{{ editor.msg.created }}　{{ editor.msg.nickname }}　{{ editor.msg.contact }}</small>
            <p>{{ editor.msg.message }}</p>
          </div>
          <label>
            跟进状态
            <select v-model="stage">
              <option>待处理</option>
              <option>跟进中</option>
              <option>已完成</option>
            </select>
          </label>
          <label class="wide">
            客服回复
            <textarea
              v-model.trim="reply"
              rows="4"
              maxlength="500"
              placeholder="回复会显示在会员的「我的咨询」中"
            />
          </label>
        </template>
        <template v-else>
          <label class="wide">
            客服名称
            <input v-model.trim="service.name" maxlength="32" required />
          </label>
          <label class="wide">
            服务时间
            <input v-model.trim="service.hours" maxlength="64" required />
          </label>
          <label class="wide">
            联系方式
            <input v-model.trim="service.contact" maxlength="120" required />
          </label>
        </template>
      </div>
      <div class="editor-foot">
        <p id="formError" role="alert">{{ error }}</p>
        <button
          v-if="
            !deleting &&
            original &&
            (editor.type === 'item' || (editor.type === 'sale' && original.buyer))
          "
          type="button"
          class="danger"
          :disabled="busy"
          @click="confirmRemoval"
        >
          {{ editor.type === 'sale' ? '撤销售出' : '删除' }}
        </button>
        <button type="button" class="secondary" :disabled="busy" @click="close">取消</button>
        <button class="primary" type="submit" :disabled="busy || (editor.type === 'sale' && !saleId)">
          {{ busy ? '正在保存…' : confirm }}
        </button>
      </div>
    </form>
  </dialog>
</template>
