<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import { watch } from 'vue'
import { session, user, sessionReady, role } from './api'
import AuthForm from './AuthForm.vue'
import AdminBoard from './AdminBoard.vue'
void session()
window.addEventListener('focus', () => {
  void session()
})
watch(user, (v) => {
  if (!v) document.title = '管理员登录 · 太璞'
})
</script>
<template>
  <AdminBoard v-if="user && role === 'admin'" />
  <main v-else-if="sessionReady" class="login-page">
    <section class="login-art">
      <img :src="'/assets/images/stone-landscape.webp'" alt="" />
      <div class="masthead">
        <a href="/">太璞</a>
        <span>展馆管理</span>
      </div>
      <div class="engraving" aria-hidden="true">
        <svg viewBox="0 0 780 180" preserveAspectRatio="none">
          <path
            v-for="n in 32"
            :key="n"
            :d="
              'M-25 ' +
              (46 + n * 3) +
              ' Q110 ' +
              (4 + n * 6) +
              ' 230 ' +
              (88 + n * 2) +
              ' T480 ' +
              (87 + n * 1.8) +
              ' T810 ' +
              (62 + n * 4.6)
            "
          />
        </svg>
      </div>
    </section>
    <section class="login-side">
      <a class="return" href="/">
        <ArrowLeft />
        返回展馆
      </a>
      <div class="login-form"><AuthForm initial="login" /></div>
    </section>
  </main>
</template>
<style scoped>
.login-page {
  padding: 0;
  margin: 0;
  max-width: none;
  min-height: 100dvh;
  display: grid;
  grid-template-columns: 55% 1fr;
  background: white;
}
.login-art {
  position: relative;
  overflow: hidden;
  background: #111916;
  isolation: isolate;
}
.login-art img,
.login-art::after {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: -2;
  object-position: 44% center;
}
.login-art::after {
  content: '';
  z-index: -1;
  background: linear-gradient(157deg, #061d1be6 0%, #1126223d 45%, #08252230 68%, #071f1ce6 100%);
}
.masthead {
  display: flex;
  align-items: center;
  gap: 20px;
  color: #fff;
  padding: clamp(32px, 5vw, 90px);
}
.masthead a {
  font:
    500 38px/1 '太璞宋体',
    SimSun,
    serif;
  letter-spacing: 0.15em;
  color: #fff;
}
.masthead span {
  letter-spacing: 0.25em;
  padding-left: 20px;
  border-left: 1px solid #e6dfc590;
  font-size: 15px;
  color: #ece9dd;
}
.engraving {
  position: absolute;
  left: 0;
  right: 0;
  bottom: -30px;
}
.engraving svg {
  width: 100%;
  height: 170px;
  stroke: #ead3a1;
  opacity: 0.32;
  stroke-width: 0.55;
}
.login-side {
  position: relative;
  display: grid;
  place-items: center;
  padding: 100px 28px 80px;
}
.return {
  display: flex;
  gap: 9px;
  align-items: center;
  position: absolute;
  right: 8%;
  top: 36px;
  color: #446155;
  font-size: 13px;
}
.return svg {
  width: 16px;
}
.login-form {
  width: min(354px, 100%);
}
.login-form::before {
  content: '';
  width: 36px;
  height: 2px;
  background: #af9154;
  display: block;
  margin-bottom: 24px;
}
.login-form :deep(h2) {
  font:
    500 31px/1.5 'Microsoft YaHei',
    sans-serif;
  letter-spacing: 0.075em;
  margin-bottom: 14px;
}
@media (max-width: 800px) {
  .login-page {
    display: flex;
    flex-direction: column;
  }
  .login-art {
    height: clamp(128px, 27dvh, 230px);
  }
  .masthead {
    padding: 27px 24px;
    gap: 13px;
  }
  .masthead a {
    font-size: 29px;
  }
  .masthead span {
    font-size: 13px;
    padding-left: 13px;
  }
  .engraving svg {
    height: 85px;
  }
  .login-side {
    padding: 42px 32px 70px;
    flex: 1;
  }
  .return {
    top: auto;
    right: auto;
    bottom: 22px;
  }
  .login-form :deep(h2) {
    font-size: 26px;
  }
}
</style>
