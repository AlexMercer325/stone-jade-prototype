<script setup lang="ts">
import { ref, computed } from 'vue'
import { Eye, EyeOff } from '@lucide/vue'
import {
  api,
  role,
  user,
  broadcast,
  message,
  invalidated,
  passwordChanged,
  sessionError,
  type Mode,
  type User,
} from './api'

const props = defineProps<{ initial: Mode }>()
const emit = defineEmits<{ done: [] }>()
const mode = ref<Mode>(props.initial)
const admin = role === 'admin'
const fields = ref({ username: '', nickname: '', password: '', confirm: '', old: '' })
const reveal = ref(false),
  busy = ref(false),
  error = ref('')
const heading = computed(() =>
  mode.value === 'password'
    ? '修改密码'
    : admin
      ? '管理员登录'
      : mode.value === 'login'
        ? '会员登录'
        : '注册会员',
)
function switchMode(next: Mode) {
  mode.value = next
  fields.value.password = fields.value.confirm = fields.value.old = ''
  reveal.value = false
  error.value = ''
  passwordChanged.value = false
}
async function submit() {
  const { username, nickname, password, confirm, old } = fields.value
  if (busy.value) return
  if (mode.value !== 'login' && password !== confirm) {
    error.value = '两次输入的密码不一致'
    return
  }
  busy.value = true
  error.value = ''
  passwordChanged.value = false
  try {
    if (mode.value === 'password') {
      await api(role + '/password', 'PUT', { old, password })
      fields.value.username = user.value?.username || ''
      user.value = null
      switchMode('login')
      passwordChanged.value = true
    } else {
      user.value = await api<User>(role + '/' + mode.value, 'POST', {
        username: username.trim(),
        nickname: nickname.trim(),
        password,
      })
      invalidated.value = false
      fields.value.password = fields.value.confirm = ''
      sessionError.value = ''
      emit('done')
    }
    broadcast()
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form class="auth" @submit.prevent="submit">
    <h2>{{ heading }}</h2>
    <p v-if="passwordChanged || sessionError || invalidated" role="status">
      {{ passwordChanged ? '密码已更新，请使用新密码登录' : sessionError || '登录已过期，请重新登录' }}
    </p>
    <label v-if="mode !== 'password'">
      用户名
      <input
        v-model="fields.username"
        autocomplete="username"
        name="username"
        required
        maxlength="32"
        :placeholder="mode === 'register' ? '3 至 32 位字母、数字或下划线' : '请输入用户名'"
      />
    </label>
    <label v-else>
      原密码
      <input
        v-model="fields.old"
        name="old"
        autocomplete="current-password"
        type="password"
        required
        placeholder="请输入原密码"
      />
    </label>
    <label v-if="mode === 'register'">
      昵称
      <input
        v-model="fields.nickname"
        maxlength="24"
        autocomplete="nickname"
        placeholder="选填，默认使用用户名"
      />
    </label>
    <label>
      {{ mode === 'password' ? '新密码' : '密码' }}
      <span class="password-input">
        <input
          v-model="fields.password"
          :aria-label="mode === 'password' ? '新密码' : '密码'"
          name="password"
          :type="reveal ? 'text' : 'password'"
          :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
          :placeholder="mode === 'login' ? '请输入密码' : '至少 8 个字符'"
          required
          :minlength="mode === 'login' ? 1 : 8"
          maxlength="72"
        />
        <button type="button" :aria-label="reveal ? '隐藏密码' : '显示密码'" @click="reveal = !reveal">
          <component :is="reveal ? EyeOff : Eye" :size="18" />
        </button>
      </span>
    </label>
    <label v-if="mode !== 'login'">
      确认密码
      <input
        v-model="fields.confirm"
        name="confirm"
        autocomplete="new-password"
        type="password"
        required
        maxlength="72"
        placeholder="请再次输入密码"
      />
    </label>
    <p v-if="error" role="alert">{{ error }}</p>
    <button class="submit" type="submit" :disabled="busy">
      {{
        busy
          ? '请稍候…'
          : mode === 'password'
            ? '保存新密码'
            : mode === 'register'
              ? '注册并登录'
              : '登录'
      }}
    </button>
    <div class="auth-links" v-if="!admin && mode !== 'password'">
      {{ mode === 'login' ? '还没有账号？' : '已有账号？' }}
      <button type="button" @click="switchMode(mode === 'login' ? 'register' : 'login')">
        {{ mode === 'login' ? '立即注册' : '直接登录' }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.auth {
  width: 100%;
  display: grid;
  gap: 19px;
  font:
    14px/1.5 'Microsoft YaHei',
    system-ui,
    sans-serif;
  text-align: left;
  color: #1e372f;
  box-sizing: border-box;
}
.auth * {
  box-sizing: border-box;
  min-width: 0;
}
h2 {
  font:
    500 29px/1.4 '太璞宋体',
    SimSun,
    serif;
  letter-spacing: 0.08em;
  margin: 0 0 9px;
}
label {
  display: grid;
  gap: 7px;
  font-size: 13px;
  letter-spacing: 0.04em;
}
input {
  padding: 12px 14px;
  border: 1px solid #d8e0db;
  border-radius: 4px;
  background: #fff;
  line-height: 1.4;
  font-family: inherit;
  font-size: 15px;
  color: #172c24;
  width: 100%;
  height: 46px;
  outline: none;
}
input:focus {
  border-color: #26614d;
  box-shadow: 0 0 0 2px #26614d11;
}
input::placeholder {
  color: #909a95;
  font-size: 14px;
}
.auth button {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  border: 0;
  padding: 0;
  font: inherit;
  cursor: pointer;
  background: transparent;
  color: #145541;
}
.password-input {
  position: relative;
  display: block;
}
.password-input input {
  padding-right: 48px;
}
.password-input button {
  width: 44px;
  height: 100%;
  position: absolute;
  right: 0;
  top: 0;
  color: #71837c;
}
.auth .submit {
  background: #145541;
  border-radius: 4px;
  color: #fff;
  min-height: 48px;
  letter-spacing: 0.16em;
  padding-left: 0.16em;
  margin-top: 4px;
  font-weight: 500;
}
.auth .submit:hover {
  background: #0c4031;
}
.auth .submit:disabled {
  opacity: 0.65;
}
.auth-links {
  text-align: center;
  color: #71837c;
  font-size: 13px;
}
.auth-links button {
  font-weight: 600;
}
p {
  margin: 0;
  font-size: 13px;
  color: #145541;
}
p[role='alert'] {
  color: #a33528;
}
</style>
