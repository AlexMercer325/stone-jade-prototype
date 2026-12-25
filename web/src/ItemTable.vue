<script setup lang="ts">
import { halls, kinds, price, subtitle, title, type Item, type Kind } from './api'
import { linked, status, tone, type Editor } from './adminModel'
defineProps<{ rows: Item[]; kind: Kind; compact?: boolean }>()
defineEmits<{ edit: [editor: Editor] }>()
</script>
<template>
  <div v-if="rows.length" class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>{{ kinds[kind] }}名称</th>
          <th>展馆</th>
          <th>{{ kind === 'raw' ? '重量' : '价格' }}</th>
          <th>状态</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="v in rows" :key="v.id">
          <td>
            <div class="item-name">
              <img loading="lazy" :src="v.image" alt="" />
              <div>
                <strong>{{ title(v) }}</strong>
                <small>{{ kind === 'series' ? linked(v).map(title).join('、') : subtitle(v) }}</small>
              </div>
            </div>
          </td>
          <td>{{ halls[v.realm] }}</td>
          <td class="amount">{{ kind === 'raw' ? v.weight || '未填写' : price(v) }}</td>
          <td>
            <span class="pill" :class="tone(status(v))">{{ status(v) }}</span>
          </td>
          <td>
            <div class="actions">
              <button class="text-btn" @click="$emit('edit', { type: 'item', item: v, kind })">
                编辑
              </button>
              <template v-if="!compact">
                <button
                  v-if="kind !== 'raw'"
                  class="text-btn"
                  @click="$emit('edit', { type: 'sale', item: v })"
                >
                  {{ v.buyer ? '买家信息' : '登记售出' }}
                </button>
                <button class="text-btn quiet" @click="$emit('edit', { type: 'toggle', item: v })">
                  {{ v.published ? '下架' : '上架' }}
                </button>
              </template>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
  <p v-else class="empty">暂无匹配的记录</p>
</template>
