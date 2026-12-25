<script setup lang="ts">
import AccountControl from './AccountControl.vue'
import { session, listen } from './api'
void session()
listen(async () => {})
</script>
<template>
  <main class="entrance" aria-label="太璞展馆">
    <a
      v-for="hall in ['stone', 'jade'] as const"
      :key="hall"
      :class="'hall hall-' + hall"
      :href="'gallery.html?hall=' + hall"
      :aria-label="hall === 'stone' ? '进入奇石馆' : '进入翡翠馆'"
    >
      <picture>
        <source
          media="(max-aspect-ratio: 3/2)"
          :srcset="'/assets/images/entrance-' + hall + '-tall.webp'"
        />
        <img
          class="hall-image"
          :src="'/assets/images/entrance-' + hall + '.webp'"
          alt=""
          fetchpriority="high"
        />
      </picture>
      <span class="hall-name">{{ hall === 'stone' ? '奇石' : '翡翠' }}</span>
      <span class="hall-enter">进入展馆</span>
    </a>
  </main>
  <AccountControl home />
</template>
