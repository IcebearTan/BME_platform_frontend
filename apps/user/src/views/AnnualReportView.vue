<template>
  <div class="annual-report">
    <header class="ar-top">
      <button type="button" class="ar-close" aria-label="关闭年度报告，返回首页" @click="goHome">
        <el-icon><Close /></el-icon><span>关闭</span>
      </button>
      <div v-if="sections.length > 1" class="ar-dots" role="tablist" aria-label="报告页码">
        <button
          v-for="(section, index) in sections"
          :key="section.key"
          type="button"
          class="ar-dot"
          :class="{ 'is-active': index === activeIndex }"
          :aria-label="`第 ${index + 1} 页，共 ${sections.length} 页：${section.label}`"
          :aria-current="index === activeIndex ? 'true' : undefined"
          @click="goTo(index)"
        ></button>
      </div>
    </header>

    <div
      ref="deckRef"
      class="ar-deck"
      tabindex="0"
      role="region"
      aria-label="2026 年度报告"
      @scroll.passive="onScroll"
    >
      <!-- 加载态：骨架形状对齐封面卡，数据到达不跳版 -->
      <section v-if="loading" class="ar-card ar-card--empty" aria-busy="true">
        <div class="ar-panel ar-state">
          <DewSkeleton variant="text" :lines="1" width="40%" />
          <DewSkeleton variant="rect" height="92px" rounded="20px" style="margin-top: 18px" />
          <DewSkeleton variant="text" :lines="3" style="margin-top: 22px" />
        </div>
      </section>

      <!-- 失败态：说清原因 + 重试，不能用「暂无数据」冒充成功 -->
      <section v-else-if="error" class="ar-card ar-card--empty">
        <div class="ar-panel ar-state">
          <h2 class="ar-title">报告没生成出来</h2>
          <p class="ar-note">{{ error }}</p>
          <div class="ar-actions">
            <button type="button" class="ar-btn" @click="load">
              <el-icon><Refresh /></el-icon>
              <span>重试</span>
            </button>
          </div>
        </div>
      </section>

      <template v-else-if="report">
        <!-- 封面 -->
        <section class="ar-card ar-card--cover" aria-label="封面">
          <ArConfetti class="ar-deco ar-deco--tl" />
          <div class="ar-panel">
            <div class="ar-kicker">AMEII · 2026</div>
            <h1 class="ar-cover-title">年度报告</h1>
            <div class="ar-cover-name">Hi，{{ report.user.name }}</div>
            <p class="ar-note">{{ report.summary }}</p>
            <div class="ar-swipe">
              <el-icon><ArrowDown /></el-icon>
              <span>上滑，看你的一年</span>
            </div>
          </div>
        </section>

        <!-- 自习室 -->
        <section v-if="report.attendance.has" class="ar-card ar-card--study" aria-label="自习室">
          <div class="ar-panel">
            <div class="ar-kicker">01 · 自习室</div>
            <h2 class="ar-title">自习室</h2>
            <div class="ar-big">
              <span class="num">{{ fmt(report.attendance.hours) }}</span>
              <span class="unit">小时</span>
            </div>
            <div class="ar-big-label">累计自习时长</div>
            <div class="ar-stats">
              <div class="ar-stat">
                <span class="v">{{ fmt(report.attendance.checkins) }}</span>
                <span class="k">打卡次数</span>
              </div>
              <div class="ar-stat">
                <span class="v">{{ fmt(report.attendance.days) }}</span>
                <span class="k">出勤天数</span>
              </div>
              <div class="ar-stat">
                <span class="v">{{ fmt(report.attendance.longest_streak) }}</span>
                <span class="k">最长连续（天）</span>
              </div>
            </div>
            <div class="ar-slots">
              <span
                v-for="slot in slotList"
                :key="slot.key"
                class="ar-slot"
                :class="{ 'is-fav': slot.key === report.attendance.favorite_slot }"
              >
                {{ slot.label }} <b>{{ slot.count }}</b>
              </span>
            </div>
            <p v-if="report.attendance.earliest_time" class="ar-note">
              最早 {{ report.attendance.earliest_time }} · 最晚 {{ report.attendance.latest_time }}
            </p>
            <p v-if="report.attendance.percentile !== null" class="ar-note ar-note--hl">
              自习时长超过了全平台 {{ report.attendance.percentile }}% 的同学
            </p>
          </div>
        </section>

        <!-- 营期 -->
        <section v-if="report.camp.has" class="ar-card ar-card--camp" aria-label="营期">
          <div class="ar-panel">
            <div class="ar-kicker">02 · 营期</div>
            <h2 class="ar-title">营期</h2>
            <div v-if="report.camp.sessions.length" class="ar-camps">
              <div v-for="session in report.camp.sessions" :key="session.id" class="ar-camp">
                <span class="name">{{ session.name }}</span>
                <span class="role">{{ roleLabel(session.role) }}</span>
              </div>
            </div>
            <div v-if="campStats.length" class="ar-stats ar-stats--wrap">
              <div v-for="item in campStats" :key="item.label" class="ar-stat">
                <span class="v">{{ fmt(item.value) }}</span>
                <span class="k">{{ item.label }}</span>
              </div>
            </div>
            <p class="ar-note">{{ campNote }}</p>
          </div>
        </section>

        <!-- 社区 -->
        <section v-if="report.community.has" class="ar-card ar-card--community" aria-label="社区">
          <div class="ar-panel">
            <div class="ar-kicker">03 · 社区</div>
            <h2 class="ar-title">社区广场</h2>
            <div class="ar-big">
              <span class="num">{{ fmt(communityHeadline.value) }}</span>
              <span class="unit">{{ communityHeadline.unit }}</span>
            </div>
            <div class="ar-big-label">{{ communityHeadline.label }}</div>
            <div v-if="communityStats.length" class="ar-stats ar-stats--wrap">
              <div v-for="item in communityStats" :key="item.key" class="ar-stat">
                <span class="v">{{ fmt(item.value) }}</span>
                <span class="k">{{ item.label }}</span>
              </div>
            </div>
          </div>
        </section>

        <!-- 收获 -->
        <section v-if="report.harvest.has" class="ar-card ar-card--harvest" aria-label="收获">
          <div class="ar-panel">
            <div class="ar-kicker">04 · 收获</div>
            <h2 class="ar-title">这一年的收获</h2>
            <div class="ar-stats ar-stats--wrap">
              <div v-for="item in harvestItems" :key="item.label" class="ar-stat">
                <span class="v">{{ fmt(item.value) }}</span>
                <span class="k">{{ item.label }}</span>
              </div>
            </div>
            <p class="ar-note">{{ harvestNote }}</p>
          </div>
        </section>

        <!-- 3D 打印 -->
        <section v-if="report.print3d.has" class="ar-card ar-card--print" aria-label="3D 打印">
          <div class="ar-panel">
            <div class="ar-kicker">05 · 3D 打印农场</div>
            <h2 class="ar-title">造物</h2>
            <div class="ar-big">
              <span class="num">{{ fmt(report.print3d.pieces) }}</span>
              <span class="unit">件</span>
            </div>
            <div class="ar-big-label">今年打印的模型</div>
            <div class="ar-stats ar-stats--wrap">
              <div v-for="item in printStats" :key="item.label" class="ar-stat">
                <span class="v">{{ fmt(item.value) }}</span>
                <span class="k">{{ item.label }}</span>
              </div>
            </div>
          </div>
        </section>

        <!-- 空态：2026 没有任何记录（现有 200+ 同学是这种） -->
        <section v-if="!report.has_data" class="ar-card ar-card--empty" aria-label="还没有记录">
          <div class="ar-panel ar-state">
            <div class="ar-kicker">2026</div>
            <h2 class="ar-title">你的 2026 还是一张白纸</h2>
            <p class="ar-note">
              这一年还没有留下打卡、营期或社区的记录。
              2027 年从第一次打卡开始，年度报告会在这里等你。
            </p>
            <div class="ar-actions">
              <button type="button" class="ar-btn" @click="router.push('/home')">去自习室打卡</button>
              <button type="button" class="ar-btn ar-btn--ghost" @click="router.push('/camp')">看看营期</button>
            </div>
          </div>
        </section>

        <!-- 年度关键词 -->
        <section v-else class="ar-card ar-card--keywords" aria-label="年度关键词">
          <div class="ar-panel">
            <div class="ar-kicker">年度关键词</div>
            <h2 class="ar-title">你的 2026 关键词</h2>
            <div class="ar-keywords">
              <div
                v-for="(keyword, index) in report.keywords"
                :key="keyword.label"
                class="ar-keyword"
                :style="{ '--tone': toneColors[index % toneColors.length] }"
              >
                <span class="label">{{ keyword.label }}</span>
                <p class="desc">{{ keyword.desc }}</p>
              </div>
            </div>
          </div>
        </section>

        <!-- 结尾 -->
        <section class="ar-card ar-card--end" aria-label="结尾">
          <ArConfetti class="ar-deco ar-deco--br" />
          <div class="ar-panel">
            <div class="ar-kicker">AMEII · {{ report.range.start }} ~ {{ report.range.end }}</div>
            <h2 class="ar-cover-title">2027，继续发光</h2>
            <p class="ar-note">谢谢你这一年留下的每一个记录。</p>
            <p v-if="report.misc.notifications > 0" class="ar-note">
              这一年，平台给你发了 {{ fmt(report.misc.notifications) }} 条通知
            </p>
            <div class="ar-actions">
              <button type="button" class="ar-btn" @click="goTo(0)">再看一遍</button>
              <button type="button" class="ar-btn ar-btn--ghost" @click="goHome">回首页</button>
            </div>
          </div>
        </section>
      </template>
    </div>
  </div>
</template>

<script setup>
import { computed, h, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowDown, Close, Refresh } from '@element-plus/icons-vue'
import { DewSkeleton } from '@bme/dew-ui'
import { annualReportService } from '../services/annualReportService'
import '../styles/annual-report.css'

const router = useRouter()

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
const toneColors = ['#ff6b4a', '#12a892', '#1c7ed6', '#f0657f', '#f5a700']

// 装饰：内联 SVG 彩纸（不新增 emoji）
const ArConfetti = () => h('svg', {
  viewBox: '0 0 200 200',
  fill: 'none',
  'aria-hidden': 'true',
}, [
  h('circle', { cx: 44, cy: 48, r: 9, fill: '#ffffff', opacity: 0.55 }),
  h('circle', { cx: 138, cy: 30, r: 6, fill: '#ffffff', opacity: 0.4 }),
  h('rect', { x: 88, y: 84, width: 22, height: 8, rx: 4, fill: '#ffffff', opacity: 0.45, transform: 'rotate(-18 99 88)' }),
  h('rect', { x: 24, y: 120, width: 18, height: 7, rx: 3.5, fill: '#ffffff', opacity: 0.35, transform: 'rotate(24 33 123)' }),
  h('circle', { cx: 160, cy: 118, r: 11, fill: '#ffffff', opacity: 0.3 }),
  h('path', { d: 'M118 150l4 9 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z', fill: '#ffffff', opacity: 0.45 }),
])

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

const campStats = computed(() => {
  const camp = report.value?.camp || {}
  return [
    { label: '章节认证', value: camp.certs },
    { label: '完成课时', value: camp.lessons },
    {
      label: camp.is_mentor ? '主持组会' : '提交任务',
      value: camp.is_mentor ? camp.meetings_led : camp.task_submissions,
    },
  ].filter((item) => item.value > 0)
})

const printStats = computed(() => {
  const print = report.value?.print3d || {}
  const items = [
    { label: '完成订单', value: print.orders },
    { label: '耗材（克）', value: print.grams },
  ]
  if (print.grams >= 1000) {
    items.push({ label: '折合（千克）', value: Math.round(print.grams / 100) / 10 })
  }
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

const harvestNote = computed(() => {
  const harvest = report.value?.harvest || {}
  if (harvest.points > 0) return '积分是平台任务和营期成果一起攒出来的。'
  return '每一点都是自己挣的。'
})

const campNote = computed(() => {
  const camp = report.value?.camp || {}
  if (camp.is_mentor) return '带组这一年，辛苦啦。'
  if (camp.certs > 0) return '一章一章啃下来的。'
  return '营期还在继续，故事还没写完。'
})

// 页码与 DOM 顺序一一对应：goTo 用 deck.children[index]，不依赖 sections 的计算
const sections = computed(() => {
  if (!report.value) return []
  const r = report.value
  const list = [{ key: 'cover', label: '封面' }]
  if (r.attendance.has) list.push({ key: 'study', label: '自习室' })
  if (r.camp.has) list.push({ key: 'camp', label: '营期' })
  if (r.community.has) list.push({ key: 'community', label: '社区' })
  if (r.harvest.has) list.push({ key: 'harvest', label: '收获' })
  if (r.print3d.has) list.push({ key: 'print3d', label: '3D 打印' })
  list.push(r.has_data ? { key: 'keywords', label: '年度关键词' } : { key: 'empty', label: '空白' })
  list.push({ key: 'end', label: '结尾' })
  return list
})

function onScroll() {
  const deck = deckRef.value
  if (!deck || !deck.clientHeight) return
  activeIndex.value = Math.round(deck.scrollTop / deck.clientHeight)
}

function goTo(index) {
  const deck = deckRef.value
  if (!deck) return
  const target = deck.children[index]
  if (!target) return
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  deck.scrollTo({ top: target.offsetTop, behavior: reduced ? 'auto' : 'smooth' })
  activeIndex.value = index
}

function goHome() {
  router.push('/home')
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const body = await annualReportService.fetch2026()
    report.value = body?.data || null
    if (!report.value) error.value = '接口没有返回报告数据'
  } catch (e) {
    report.value = null
    error.value = e?.response?.data?.message || '网络开小差了，稍后再试'
  } finally {
    loading.value = false
    activeIndex.value = 0
    if (deckRef.value) deckRef.value.scrollTop = 0
  }
}

function onKeydown(event) {
  if (loading.value || error.value || !report.value) return
  const total = deckRef.value?.children.length || 0
  if (!total) return
  if (['ArrowDown', 'PageDown', ' '].includes(event.key)) {
    event.preventDefault()
    goTo(Math.min(total - 1, activeIndex.value + 1))
  } else if (['ArrowUp', 'PageUp'].includes(event.key)) {
    event.preventDefault()
    goTo(Math.max(0, activeIndex.value - 1))
  } else if (event.key === 'Home') {
    event.preventDefault()
    goTo(0)
  } else if (event.key === 'End') {
    event.preventDefault()
    goTo(total - 1)
  }
}

onMounted(() => {
  // 沉浸页期间隐藏全局反馈气泡（它在 App.vue 里渲染，z-index 最高）
  document.body.classList.add('ar-open')
  window.addEventListener('keydown', onKeydown)
  load()
})

onBeforeUnmount(() => {
  document.body.classList.remove('ar-open')
  window.removeEventListener('keydown', onKeydown)
})
</script>
