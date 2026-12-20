<template>
  <main class="annual-report dew-page-background" aria-label="2026 年度报告"
    @click.capture="tryOnGesture" @touchend.capture.passive="tryOnGesture">
    <header class="ar-top">
      <span class="ar-brand"><img :src="logo" alt="" /> AMEII <span>训练营</span></span>
      <div class="ar-controls">
        <audio ref="music" loop preload="none" @playing="playing = true" @pause="playing = false"
          @error="musicFailed" />
        <DewButton class="ar-music" size="sm" :active="playing"
          :aria-label="musicLabel" :title="musicLabel" @click="toggleMusic">
          <span class="ar-eq" :class="{ 'is-playing': playing }" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
          <span>{{ musicError ? '重试' : playing ? '暂停' : '音乐' }}</span>
        </DewButton>
        <span v-if="musicError" class="ar-audio-error" role="status">音乐暂时无法播放</span>
        <DewButton type="ghost" aria-label="关闭年度报告，返回首页" @click="goHome">
          <el-icon><Close /></el-icon> 关闭
        </DewButton>
      </div>
    </header>

    <div v-if="loading || error" class="ar-page">
      <DewCard glass no-hover class="ar-sheet">
        <div v-if="loading" class="ar-layout" aria-busy="true" aria-label="正在读取年度报告">
          <div class="ar-stack">
            <DewSkeleton variant="text" :lines="1" width="40%" />
            <DewSkeleton variant="rect" height="110px" rounded="20px" />
            <DewSkeleton variant="text" :lines="2" />
          </div>
          <DewSkeleton variant="rect" height="220px" rounded="50%" />
        </div>
        <div v-else class="ar-stack" role="alert">
          <h2>暂时无法加载报告</h2>
          <p>{{ error }}</p>
          <DewButton active @click="load"><el-icon><Refresh /></el-icon> 重试</DewButton>
        </div>
      </DewCard>
    </div>

    <template v-else-if="report">
      <div ref="deckRef" class="ar-deck" tabindex="0" role="region" aria-label="我的年度报告" @scroll.passive="onScroll">
        <section v-for="page in sections" :key="page.key" class="ar-page"
          :class="'ar-' + page.key" :aria-label="page.label" tabindex="-1">
          <DewCard glass no-hover class="ar-sheet">
            <div v-if="page.key === 'cover'" class="ar-layout ar-bookend">
              <div class="ar-stack">
                <h1><span>2026</span>年度报告</h1>
                <div>
                  <p class="ar-name">{{ report.user.name }}，你好</p>
                  <p>{{ introduction }}</p>
                </div>
                <DewButton active size="lg" @click="goTo(1)">翻开这一年 <el-icon><ArrowDown /></el-icon></DewButton>
              </div>
              <AnnualReportScene />
            </div>

            <div v-else-if="page.key === 'end' || page.key === 'empty'" class="ar-layout ar-bookend">
              <div v-if="page.key === 'empty'" class="ar-stack">
                <h2>还没有年度记录</h2>
                <p>第一次自习打卡，或是第一次加入训练营，都可以成为这份报告的开头。</p>
                <div class="ar-actions">
                  <DewButton active @click="goHome">去自习室</DewButton>
                  <DewButton @click="router.push('/camp')">看看营期</DewButton>
                </div>
              </div>
              <div v-else class="ar-stack">
                <span class="ar-label">{{ report.range.start }} 至 {{ report.range.end }}</span>
                <h2>2027，继续同行</h2>
                <p>谢谢你和我们一起度过这一年。<br v-if="report.misc?.notifications" />
                  <template v-if="report.misc?.notifications">今年平台给你发了 {{ fmt(report.misc.notifications) }} 条通知。</template>
                </p>
                <div class="ar-actions">
                  <DewButton active @click="goTo(0)">再看一遍</DewButton>
                  <DewButton @click="goHome">回首页</DewButton>
                </div>
              </div>
              <AnnualReportScene />
            </div>

            <div v-else class="ar-content">
              <div class="ar-heading">
                <el-icon><component :is="page.icon" /></el-icon>
                <h2>{{ page.label }}</h2>
              </div>
              <div v-if="page.key === 'study'" class="ar-layout">
                <div class="ar-stack">
                  <div>
                    <p>你在自习室度过了</p>
                    <div class="ar-value">{{ fmt(study.hours) }}<small>小时</small></div>
                  </div>
                  <p v-if="study.percentile > 0">自习时长超过了 <b>{{ study.percentile }}%</b> 的打卡同学</p>
                  <dl class="ar-stats">
                    <div><dt>打卡次数</dt><dd>{{ fmt(study.checkins) }}</dd></div>
                    <div><dt>出勤天数</dt><dd>{{ fmt(study.days) }}</dd></div>
                    <div><dt>最长连续</dt><dd>{{ fmt(study.longest_streak) }} 天</dd></div>
                  </dl>
                </div>
                <div class="ar-chart" v-if="slotMax">
                  <p>{{ favorite ? '你最常在' + favorite + '打卡' : '打卡时段' }}</p>
                  <div class="ar-bars">
                    <div v-for="slot in slotList" :key="slot.key" :class="{ 'is-fav': slot.key === study.favorite_slot }">
                      <b>{{ fmt(slot.count) }}</b>
                      <i :style="{ height: slot.count / slotMax * 76 + '%' }"></i>
                      <span>{{ slot.label }}</span>
                    </div>
                  </div>
                  <p v-if="study.earliest_time" class="ar-caption">最早 {{ study.earliest_time }}　最晚 {{ study.latest_time }}</p>
                </div>
              </div>

              <div v-else-if="page.key === 'camp'" class="ar-layout">
                <div class="ar-stack">
                  <div v-if="report.camp.sessions.length">
                    <p>你参与的营期</p>
                    <div class="ar-value">{{ report.camp.sessions.length }}<small>期</small></div>
                  </div>
                  <dl class="ar-stats" v-if="campStats.length">
                    <div v-for="item in campStats" :key="item.label"><dt>{{ item.label }}</dt><dd>{{ fmt(item.value) }}</dd></div>
                  </dl>
                </div>
                <ul class="ar-list">
                  <li v-for="session in report.camp.sessions" :key="session.id">
                    <span>{{ session.name }}</span><b>{{ roleLabel(session.role) }}</b>
                  </li>
                </ul>
              </div>

              <dl v-else-if="page.key === 'harvest'" class="ar-stats ar-rewards">
                <div v-for="item in harvestItems" :key="item.label"><dt>{{ item.label }}</dt><dd>{{ fmt(item.value) }}</dd></div>
              </dl>

              <div v-else-if="page.key === 'keywords'" class="ar-words">
                <div v-for="(keyword, n) in keywords" :key="keyword.label">
                  <span>0{{ n + 1 }}</span><h3>{{ keyword.label }}</h3><p>{{ keyword.desc }}</p>
                </div>
              </div>

              <div v-else class="ar-layout">
                <div>
                  <p>{{ page.headline.label }}</p>
                  <div class="ar-value">{{ fmt(page.headline.value) }}<small>{{ page.headline.unit }}</small></div>
                </div>
                <ul v-if="page.stats.length" class="ar-list">
                  <li v-for="item in page.stats" :key="item.label"><span>{{ item.label }}</span><b>{{ fmt(item.value) }}</b></li>
                </ul>
                <AnnualReportScene v-else class="ar-small" />
              </div>
            </div>
          </DewCard>
        </section>
      </div>

      <nav class="ar-nav" aria-label="报告页码">
        <DewButton size="sm" :disabled="!activeIndex" aria-label="上一页" @click="goTo(activeIndex - 1)">
          <el-icon><ArrowUp /></el-icon>
        </DewButton>
        <div class="ar-dots">
          <button v-for="(page, n) in sections" :key="page.key" type="button"
            :aria-label="'第 ' + (n + 1) + ' 页，' + page.label" :title="page.label"
            :aria-current="n === activeIndex ? 'page' : undefined" @click="goTo(n)"></button>
        </div>
        <span aria-live="polite" class="ar-count">{{ activeIndex + 1 }} / {{ sections.length }}</span>
        <DewButton size="sm" :disabled="activeIndex === sections.length - 1" aria-label="下一页" @click="goTo(activeIndex + 1)">
          <el-icon><ArrowDown /></el-icon>
        </DewButton>
      </nav>
    </template>
  </main>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowDown, ArrowUp, ChatLineRound, Close, Collection, Box, Medal, Refresh, Reading, Star } from '@element-plus/icons-vue'
import { DewButton, DewCard, DewSkeleton } from '@bme/dew-ui'
import AnnualReportScene from '../components/AnnualReportScene.vue'
import dawnTrack from '../assets/annual-dawn.mp3'
import logo from '../assets/New_Logo1.png'
import { annualReportService } from '../services/annualReportService'
import '../styles/annual-report.css'

const router = useRouter()

const music = ref(null)
const playing = ref(false)
const musicError = ref(false)
const musicLabel = computed(() => musicError.value ? '重试播放《晨光》'
  : playing.value ? '暂停背景音乐《晨光》' : '播放背景音乐《晨光》')

// 浏览器可能要求页面内有一次真实手势。只在自动播放受限时等待交互。
let waitingForGesture = false

function musicFailed() {
  waitingForGesture = false
  playing.value = false
  musicError.value = true
}

async function startMusic(automatic = false) {
  const audio = music.value
  if (!audio) return
  waitingForGesture = false
  if (document.hidden) {
    waitingForGesture = automatic
    return
  }
  if (!audio.src || musicError.value) audio.src = dawnTrack
  musicError.value = false
  try {
    await audio.play()
  } catch (err) {
    if (music.value !== audio || err.name === 'AbortError') return
    if (automatic && err.name === 'NotAllowedError') {
      waitingForGesture = true
      return
    }
    musicFailed()
  }
}

function toggleMusic() {
  waitingForGesture = false
  if (music.value.paused) startMusic()
  else music.value.pause()
}

function tryOnGesture(event) {
  if (!waitingForGesture || !event.isTrusted || event.target.closest('.ar-controls')) return
  startMusic(true)
}

function pauseWhenHidden() {
  if (document.hidden) music.value?.pause()
}

const deckRef = ref(null)
const report = ref(null)
const loading = ref(true)
const error = ref('')
const activeIndex = ref(0)

const SLOT_LABELS = {
  dawn: '清晨',
  morning: '上午',
  afternoon: '下午',
  evening: '晚上',
  night: '深夜',
}

const study = computed(() => report.value?.attendance)
const favorite = computed(() => SLOT_LABELS[study.value?.favorite_slot])
const keywords = computed(() => (report.value?.keywords || []).filter((k) => k.label !== '潜力新人'))

// 后端摘要没有覆盖仅有项目或打印的同学，封面优先展示实际存在的记录。
const introduction = computed(() => {
  const r = report.value
  if (r.attendance.days) return '这一年，你有 ' + fmt(r.attendance.days) + ' 天来过自习室。'
  if (r.attendance.has) return r.summary
  if (r.camp.sessions?.length) return '这一年，你参加了 ' + r.camp.sessions.length + ' 期训练营。'
  if (r.community.has) return '翻一翻你在社区里留下的发帖和回复。'
  if (r.print3d.has) return '今年，你在打印农场做出了 ' + fmt(r.print3d.pieces) + ' 件模型。'
  return r.has_data ? '一起回顾你在训练营的收获。' : '欢迎打开你的第一份年度报告。'
})

function fmt(value) {
  if (value === null || value === undefined) return '0'
  const num = Number(value)
  if (!Number.isFinite(num)) return String(value)
  return Number.isInteger(num) ? num.toLocaleString('zh-CN') : num.toLocaleString('zh-CN', { maximumFractionDigits: 1 })
}

function roleLabel(role) {
  if (role === 'mentor') return '导生'
  if (role === 'student') return '学员'
  if (role === 'member') return '成员'
  return role || '成员'
}

const slotList = computed(() => {
  const slots = report.value?.attendance?.slots || {}
  return Object.keys(SLOT_LABELS).map((key) => ({
    key,
    label: SLOT_LABELS[key],
    count: slots[key] || 0,
  }))
})

const communityHeadline = computed(() => {
  const community = report.value?.community || {}
  if (community.likes > 0) return { key: 'likes', value: community.likes, unit: '个', label: '收到的赞' }
  if (community.threads > 0) return { key: 'threads', value: community.threads, unit: '帖', label: '今年发的帖子' }
  return { key: 'replies', value: community.replies, unit: '条', label: '今年回的帖' }
})

// 统计格只放「有数的」项：0 章节认证这类空格子在年度报告里只会扫兴
const communityStats = computed(() => {
  const community = report.value?.community || {}
  const head = communityHeadline.value.key
  return [
    { key: 'threads', label: '发帖', value: community.threads },
    { key: 'replies', label: '回复', value: community.replies },
    { key: 'likes', label: '获赞', value: community.likes },
    { key: 'views', label: '被浏览', value: community.views },
  ].filter((item) => item.key !== head && item.value > 0)
})

const slotMax = computed(() => Math.max(...slotList.value.map((slot) => slot.count)))

const campStats = computed(() => {
  const camp = report.value.camp
  return [
    { label: '章节认证', value: camp.certs },
    { label: '学习课时', value: camp.lessons },
    { label: '主持组会', value: camp.meetings_led },
    { label: '提交任务', value: camp.task_submissions },
  ].filter((item) => item.value > 0)
})

const printStats = computed(() => {
  const { orders, grams } = report.value.print3d
  const items = [{ label: '已打印订单', value: orders }]
  if (grams > 0) items.push(grams >= 1000
    ? { label: '预估耗材（千克）', value: grams / 1000 }
    : { label: '预估耗材（克）', value: grams })
  return items
})

const harvestItems = computed(() => {
  const harvest = report.value?.harvest || {}
  const items = [
    { label: '积分', value: harvest.points },
    { label: '收到感谢信', value: harvest.gratitude_received },
    { label: '写出的感谢信', value: harvest.gratitude_sent },
    { label: 'XLAB 项目', value: harvest.projects },
    { label: '项目记录', value: harvest.project_records },
    { label: '展示成果', value: harvest.showcase },
    { label: '社团任职', value: harvest.club_roles },
    { label: '勋章', value: harvest.medals },
  ]
  return items.filter((item) => item.value > 0)
})

const sections = computed(() => {
  const r = report.value
  if (!r) return []
  const list = [{ key: 'cover', label: '封面' }]
  if (!r.has_data) return [...list, { key: 'empty', label: '还没有记录' }]
  if (r.attendance.has) list.push({ key: 'study', label: '自习室', icon: Reading })
  if (r.camp.has) list.push({ key: 'camp', label: '训练营', icon: Collection })
  if (r.community.has) list.push({
    key: 'community', label: '社区广场', icon: ChatLineRound,
    headline: communityHeadline.value, stats: communityStats.value,
  })
  if (r.harvest.has) list.push({ key: 'harvest', label: '这一年的收获', icon: Medal })
  if (r.print3d.has) list.push({
    key: 'print3d', label: '3D 打印农场', icon: Box,
    headline: { label: '今年打印的模型', value: r.print3d.pieces, unit: '件' }, stats: printStats.value,
  })
  if (keywords.value.length) list.push({ key: 'keywords', label: '年度关键词', icon: Star })
  list.push({ key: 'end', label: '结尾' })
  return list
})

// 长名单或小屏横向时一页可能超过一屏。根据实际位置计算页码，允许在页内继续滚动。
function onScroll() {
  const deck = deckRef.value
  if (!deck) return
  const middle = deck.scrollTop + deck.clientHeight / 2
  const i = Array.from(deck.children).findIndex((page) => page.offsetTop + page.offsetHeight > middle)
  if (i !== -1) activeIndex.value = i
}

function goTo(index) {
  const deck = deckRef.value
  const target = deck?.children[index]
  if (!target) return
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (deck.contains(document.activeElement)) target.focus({ preventScroll: true })
  deck.scrollTo({ top: target.offsetTop, behavior: reduced ? 'auto' : 'smooth' })
}

function onKeydown(event) {
  const deck = deckRef.value
  if (!deck || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
  if (event.target.closest('input,textarea,select,[contenteditable]')) return
  if (event.key === ' ' && event.target.closest('button,a')) return
  const i = activeIndex.value
  const page = deck.children[i]
  if (!page) return
  const down = ['ArrowDown', 'PageDown'].includes(event.key) || (event.key === ' ' && !event.shiftKey)
  const up = ['ArrowUp', 'PageUp'].includes(event.key) || (event.key === ' ' && event.shiftKey)
  if ((down || up || event.key === 'Home' || event.key === 'End') && !event.repeat) tryOnGesture(event)
  if (down || up) {
    event.preventDefault()
    const edge = page.offsetTop + (down ? page.offsetHeight - deck.clientHeight : 0)
    const remaining = edge - deck.scrollTop
    if (down ? remaining > 2 : remaining < -2) {
      deck.scrollTop += Math.sign(remaining) * Math.min(Math.abs(remaining), deck.clientHeight * .8)
    } else {
      goTo(i + (down ? 1 : -1))
    }
  } else if (event.key === 'Home' || event.key === 'End') {
    event.preventDefault()
    goTo(event.key === 'Home' ? 0 : sections.value.length - 1)
  }
}

function goHome() {
  router.push('/home')
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const body = await annualReportService.fetch2026()
    report.value = typeof body?.data?.has_data === 'boolean' ? body.data : null
    if (!report.value) error.value = body?.message || '报告内容暂时不可用，请稍后重试。'
  } catch (e) {
    report.value = null
    error.value = e?.response?.data?.message || '网络开小差了，稍后再试'
  } finally {
    loading.value = false
    activeIndex.value = 0
    if (deckRef.value) deckRef.value.scrollTop = 0
  }
}

onMounted(() => {
  // 沉浸页期间隐藏全局反馈气泡（它在 App.vue 里渲染，z-index 最高）
  document.body.classList.add('ar-open')
  document.addEventListener('visibilitychange', pauseWhenHidden)
  window.addEventListener('keydown', onKeydown)
  startMusic(true)
  load()
})

onBeforeUnmount(() => {
  document.body.classList.remove('ar-open')
  document.removeEventListener('visibilitychange', pauseWhenHidden)
  music.value?.pause()
  window.removeEventListener('keydown', onKeydown)
})
</script>
