<script setup lang="ts">
import { ref, nextTick } from 'vue'
import { UserRound, X, LogOut, KeyRound } from '@lucide/vue'
import { user, logout, message, type Mode } from './api'
import AuthForm from './AuthForm.vue'
defineProps<{ home?: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const modal = ref<HTMLDialogElement>()
const mode = ref<Mode | 'profile'>('login')
const error = ref('')
let resume: (() => void) | undefined
async function show(next: Mode | 'profile', callback?: () => void) {
  resume = callback
  error.value = ''
  mode.value = next
  await nextTick()
  modal.value?.showModal()
  modal.value?.querySelector('input')?.focus()
}
function requireLogin(fn: () => void) {
  if (user.value) fn()
  else show('login', fn)
}
defineExpose({ requireLogin })
async function signOut() {
  try {
    await logout()
    modal.value?.close()
    emit('changed')
  } catch (e) {
    error.value = message(e)
  }
}
function done() {
  modal.value?.close()
  emit('changed')
  resume?.()
  resume = undefined
}
</script>
<template>
  <div class="account-control" :class="{ home }">
    <button v-if="user" class="user-link" aria-label="我的账号" @click="show('profile')">
      <UserRound :size="17" />
      <span>{{ user.nickname }}</span>
    </button>
    <template v-else>
      <button @click="show('login')">登录</button>
      <i />
      <button @click="show('register')">注册</button>
    </template>
  </div>
  <Teleport to="body">
    <dialog
      ref="modal"
      class="user-dialog"
      aria-label="会员中心"
      @click.self="modal?.close()"
      @close="resume = undefined"
    >
      <div class="user-content">
        <button class="close-account" aria-label="关闭" @click="modal?.close()"><X :size="19" /></button>
        <div v-if="mode === 'profile' && user" class="profile">
          <UserRound :size="32" />
          <h2>{{ user.nickname }}</h2>
          <small>账号　{{ user.username }}</small>
          <button @click="show('password')">
            <KeyRound :size="16" />
            修改密码
          </button>
          <button @click="signOut">
            <LogOut :size="16" />
            退出登录
          </button>
          <p role="alert" v-if="error">{{ error }}</p>
        </div>
        <AuthForm v-else :key="mode" :initial="mode === 'profile' ? 'login' : mode" @done="done" />
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.account-control {
  display: flex;
  align-items: center;
  gap: 12px;
  position: absolute;
  left: calc(var(--edge-left) + 26px);
  top: 30px;
  color: inherit;
  z-index: 1;
  pointer-events: auto;
  white-space: nowrap;
}
.account-control.home {
  left: auto;
  right: clamp(16px, 3vw, 54px);
  top: 24px;
  color: white;
  text-shadow: 0 1px 6px #0009;
}
.account-control.home {
  isolation: isolate;
}
.account-control.home::before {
  content: '';
  position: absolute;
  inset: -9px -16px;
  z-index: -1;
  background: #150d0844;
  border: 1px solid #ffffff42;
  border-radius: 24px;
  backdrop-filter: blur(9px);
}
.account-control button,
.user-dialog button {
  background: none;
  border: 0;
  padding: 0;
  margin: 0;
  color: inherit;
  cursor: pointer;
  font:
    14px/1.6 'Microsoft YaHei',
    sans-serif;
  text-shadow: inherit;
}
.account-control i {
  height: 12px;
  width: 1px;
  background: currentColor;
  opacity: 0.46;
}
.account-control button:hover {
  text-decoration: underline;
  text-underline-offset: 5px;
}
.user-link,
.profile button {
  display: flex;
  align-items: center;
  gap: 7px;
}
.user-link span {
  max-width: 9em;
  overflow: hidden;
  text-overflow: ellipsis;
}
.user-dialog {
  padding: 0;
  width: min(420px, 92vw);
  max-height: 94dvh;
  overflow: auto;
  overscroll-behavior: contain;
  background: #fff;
  color: #183a2c;
  color-scheme: light;
  border: none;
  border-radius: 8px;
  margin: auto;
  box-shadow: 0 22px 80px #081e2140;
}
.user-dialog::backdrop {
  background: #09141170;
  backdrop-filter: blur(8px);
}
.user-content {
  padding: 40px clamp(22px, 5vw, 40px);
  position: relative;
}
.user-dialog .close-account {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  position: absolute;
  right: 12px;
  top: 12px;
  color: #455850;
}
.profile {
  display: grid;
  justify-items: center;
  text-align: center;
  gap: 10px;
  overflow-wrap: anywhere;
}
.profile h2 {
  margin: 0;
  font:
    26px/1.5 SimSun,
    serif;
}
.profile small {
  margin-bottom: 20px;
  font:
    14px/1.5 'Microsoft YaHei',
    sans-serif;
  color: #67796f;
}
.profile button {
  width: 100%;
  justify-content: center;
  padding: 10px 0;
  border-top: 1px solid #e7ece9;
}
@media (max-width: 680px) {
  .account-control.home {
    right: 26px;
    top: 20px;
  }
  .account-control:not(.home) {
    left: calc(var(--edge-left) + 10px);
    top: 21px;
    gap: 6px;
  }
  .account-control button {
    font-size: 12px;
  }
  .user-link span {
    max-width: 5em;
  }
  .inside .account-control:not(.home) {
    top: 41px;
    left: auto;
    right: calc(var(--edge-right) + 13px);
  }
  .inside .account-control .user-link span {
    display: none;
  }
}
@media (max-width: 390px) {
  .inside .account-control:not(.home) {
    right: calc(var(--edge-right) + 5px);
    gap: 3px;
  }
  .inside .account-control button {
    font-size: 11px;
  }
  .account-control .user-link span {
    max-width: 3em;
  }
}
</style>
