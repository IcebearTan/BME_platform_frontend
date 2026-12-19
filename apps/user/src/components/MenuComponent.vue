<script>
import { useStore } from 'vuex'
import { authSession } from '../api';
import { Sunny, Moon } from '@element-plus/icons-vue'
import NotificationBell from './Notification/NotificationBell.vue'

export default {
    components: {
        NotificationBell
    },

    computed: {
        // 根据当前路由高亮对应一级菜单；
        // 服务类子页面（服务台 / AI 大模型服务）统一高亮「服务台」
        activeIndex() {
            const path = this.$route.path
            // XLAB 域（2026-10-05 入口直连广场）：/lab 及全部子页（广场 / 发布 / 我的
            // / 详情 query）与 /projects 旧链接一律钉在 XLAB 标签上，绝不回退到其他一级导航
            if (path === '/lab' || path.startsWith('/lab/') || path.startsWith('/projects')) {
                return '/lab'
            }
            // 营期域统一高亮当前学期营入口
            if (path.startsWith('/camp-home') || path.startsWith('/camp')) {
                return '/camp-home'
            }
            if (path === '/service-hall' || path.startsWith('/ai-service')) {
                return '/service-hall'
            }
            // 课程相关高亮「课程」：课程列表 / 详情 / 章节页
            if (path.startsWith('/study') || path.startsWith('/course')) {
                return '/study'
            }
            // 学习中心
            if (path.startsWith('/home')) {
                return '/home'
            }
            if (path.startsWith('/lab') || path.startsWith('/projects')) return '/lab'
            return path
        }
    },

    methods: {
        handleSelect(key, keyPath) {
            // console.log(key, keyPath);
        }
    },

};
</script>

<script setup>
import { onMounted, ref, nextTick, onBeforeMount, computed } from 'vue'
import { ClickOutside as vClickOutside } from 'element-plus'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Calendar, User, SwitchButton, Coin } from '@element-plus/icons-vue'
import api, { session } from '../api'
import { assetUrl } from '../services/campService'
import NotificationBell from './Notification/NotificationBell.vue'
import campLogo from '../assets/秋季学期营.png'
import { DewPopover, DewButton } from '@bme/dew-ui'
import { usePoints } from '../composables/usePoints'
import {useProjectAccess} from '../composables/useProjectAccess'
import { usePointsStore } from '../composables/usePointsStore'
import PointsHelp from './Points/PointsHelp.vue'
const { summary: pointsSummary, balanceLabel, failed: pointsFailed, refresh: refreshPoints } = usePoints()
const { pointsStoreLoading, openPointsStore } = usePointsStore()
const goPoints = (tab = 'earn') => router.push({ path: '/user-center/points', query: { tab } })

const buttonRef = ref()
const popoverRef = ref()
const store = useStore()
const router = useRouter()
const route = useRoute()
const {available:projectAccess,detect:detectProjectAccess}=useProjectAccess()
onMounted(()=>detectProjectAccess())

// 内部工作台快速入口（feature/work-collab）：位于头像下拉（与营期中心/个人资料
// 同组，属个人域操作），仅已开通工作人员可见；待办徽标随探测与下拉打开（@show）刷新。
// 单例探测 /work/me（与服务台卡/组织页按钮/个人中心分组/通知工作 tab 共用）
import { watch } from 'vue'
watch(()=>store.state.isLogin,()=>detectProjectAccess())
import { Briefcase } from '@element-plus/icons-vue'
import { useWorkAccess } from '../composables/useWorkAccess'
import { useWorkData } from '../composables/useWorkData'
const { hasAccess: workAccess, detect: detectWorkAccess } = useWorkAccess()
const { todoCounts, refreshSummary } = useWorkData()
if (!!authSession.getToken()) detectWorkAccess()
watch(workAccess, (v) => { if (v) refreshSummary().catch(() => {}) })
// 徽标口径 = 工作台摘要条五桶之和（待回复/待接手/待验收/即将到期/已逾期），与 /work 首页一致
const workTodoTotal = computed(() =>
  (todoCounts.value.pending_responses || 0)
  + (todoCounts.value.pending_transfers || 0)
  + (todoCounts.value.to_review || 0)
  + (todoCounts.value.due_soon || 0)
  + (todoCounts.value.overdue || 0))
// 下拉每次打开即刷新计数（挂机会话徽标不再长期陈旧）；无资格者不额外发请求
const onAvatarPopShow = () => {
  refreshPoints(true)
  if (workAccess.value) refreshSummary().catch(() => {})
}
const goWorkbench = () => {
  refreshSummary().catch(() => {})          // 打开下拉后的下一次计数保持新鲜
  router.push('/work')
}

const DEFAULT_AVATAR = 'https://cube.elemecdn.com/0/88/03b0d39583f48206768a7534e55bcpng.png'

// 登录态：直接读取本地 token（与 api 拦截器 / 路由守卫一致的真相源），同步判定，无闪烁
const isLogin = !!authSession.getToken()
// 鉴权类页面（登录 / 注册 / 找回密码）隐藏头像与登录注册入口，由路由 meta 驱动
const isAuthRoute = computed(() => !!route.meta.authPage)
// 头像：优先取持久化的 store 头像，同步渲染无闪烁
const User_Avatar = computed(() => store.state.avatar || DEFAULT_AVATAR)

// 后台静默刷新头像（写入 store，由 User_Avatar 计算属性自动同步）；失败交给全局 401 拦截器
// 09-15 起优先 avatar_path 相对路径（assetUrl 拼全，走 /media 强缓存），base64 仅过渡期兜底
const refreshAvatar = () => {
  api({ url: '/user/user_avatars', method: 'get' })
    .then((res) => {
      if (res.data.code === 200 && res.data.avatar_path) {
        store.commit('setAvatar', assetUrl(res.data.avatar_path))
      } else if (res.data.code === 200 && res.data.User_Avatar) {
        store.commit('setAvatar', `data:image/png;base64,${res.data.User_Avatar}`)
      } else {
        store.commit('setAvatar', DEFAULT_AVATAR)
      }
    })
    .catch(() => { /* 头像刷新失败静默；401 由全局拦截器处理 */ })
}

// 等级徽标：super_admin 显示「超管」标识（管理员无等级语义，别让人误读成 LV1 普通用户），
// 普通用户显示 LV1-4；同步读 store（登录响应已写入），首帧无闪烁
const levelLabel = computed(() =>
  store.getters.role === 'super_admin' ? '超管' : `LV${store.getters.level}`)

// 后台静默校准等级（user_index 回包 level，写入 store 由 levelLabel 自动同步）；失败静默
const refreshUserLevel = () => {
  api({ url: '/user/user_index', method: 'get' })
    .then((res) => {
      if (res.data.code === 200 && res.data.level != null) {
        store.commit('setLevel', res.data.level)
      }
    })
    .catch(() => { /* 等级刷新失败静默；401 由全局拦截器处理 */ })
}

const isExpanded = ref(false)

const isSearchInputExpand = () => {
    if (!isExpanded.value) {
        isExpanded.value = true
        searchInputClass.value ='search-input-expanded'
    } else {
        if (!searchInput.value) {
            isExpanded.value = false
            searchInputClass.value = 'search-input'
        }
    }
}

const searchInputClass = ref('search-input')
const searchInput = ref(null)

// 全站搜索入口（B.2 第一步：用户域）：回车跳 /search，URL 带关键词
const goSearch = () => {
    const kw = (searchInput.value || '').trim()
    if (!kw) return
    router.push({ path: '/search', query: { kw } })
}

// 主题状态管理
const isDarkMode = computed(() => store.getters.isDarkMode)

// 检查当前时间来决定主题（初始化时使用）
const checkTimeTheme = () => {
  const now = new Date()
  const hour = now.getHours()
  
  // 6点到18点为白天模式，其他时间为黑夜模式
  const isDay = hour >= 6 && hour < 18
  const shouldBeDark = !isDay
  
  // 只在首次访问时自动设置主题
  if (!localStorage.getItem('themeInitialized')) {
    store.commit('setTheme', shouldBeDark)
    localStorage.setItem('themeInitialized', 'true')
  }
}

// 手动切换主题
const toggleTheme = () => {
  store.commit('toggleTheme')
}

onMounted(() => {
    // 初始化主题
    checkTimeTheme()

    // 已登录则后台静默刷新头像与等级（不阻塞渲染，避免闪烁）
    if (isLogin) {
        refreshAvatar()
        refreshUserLevel()
        refreshPoints()
    }
})

const onClickOutside = () => {
  unref(popoverRef).popperRef?.delayHide?.()
}

const logOut = () => {
    // 后端吊销 access+refresh（fire-and-forget）+ 本地双清，再整页重置
    session.revoke()
    store.dispatch('logout')
    window.location.reload()
}

const goUserCenter = () => router.push('/user')
const goCamp = () => router.push('/camp')

const handleUserInfo = () => {
    if (router.currentRoute.value.path != '/user-center/user-info') {
        setTimeout(() => {
            window.location.reload()
        }, 200)
        router.push('/user-center/user-info')
    }else {
        window.location.reload()
    }
}
</script>

<template>
    <el-menu 
        :default-active="activeIndex" 
        :class="['el-menu-demo', { 'theme-dark': isDarkMode, 'theme-light': !isDarkMode }]" 
        mode="horizontal" 
        :ellipsis="false"
        @select="handleSelect" 
        router
    >
        <div class="menu-content-wrapper">
            <!-- 左侧导航区域 -->
            <div class="menu-left-section">
                <el-menu-item index="/" class="home-menu-item" style="margin: 0;">
                    <img style="width: 50px" src="../assets/New_Logo1.png" />
                    <span class="ameii-text">AMEII</span>
                </el-menu-item>
                <el-menu-item index="/home" class="study-center-item">
                    学习中心
                </el-menu-item>
                <el-menu-item index="/study">
                    课程
                </el-menu-item>
                <!-- 09-20 调序：秋季训练营与社区广场对换（营期提前，社区收尾） -->
                <el-menu-item index="/camp-home" class="camp-nav-item">
                    <img :src="campLogo" alt="秋季学期营" class="camp-nav-logo" />
                </el-menu-item>
                <el-menu-item index="/lab" class="xlab-nav-item">
                    <span class="xlab-nav-logo">XLAB</span>
                </el-menu-item>
                <el-menu-item index="/service-hall">
                    服务台
                </el-menu-item>
                <el-menu-item index="/community">
                    社区广场
                </el-menu-item>
                <el-menu-item index="/annual-report-2026">
                    年度报告
                </el-menu-item>
            </div>
            
            <!-- 右侧功能区域 -->
            <div class="menu-right-section">
                <el-input
                     v-model="searchInput"
                    placeholder="搜索"
                    suffix-icon="Search"
                    @focus="isSearchInputExpand()"
                    @blur="isSearchInputExpand()"
                    @keyup.enter="goSearch"
                    :class="searchInputClass"
                />

        <!-- 通知铃铛（仅登录后显示） -->
        <el-menu-item v-if="isLogin && !isAuthRoute" class="custom-menu-item notification-menu-item" :class="{ 'theme-dark': isDarkMode, 'theme-light': !isDarkMode }">
            <NotificationBell />
        </el-menu-item>

        <button v-if="isLogin && !isAuthRoute" type="button" class="points-nav" aria-label="我的积分" @click="goPoints()">
            <el-icon><Coin /></el-icon><span>{{ balanceLabel }}</span>
        </button>

        <!-- 主题切换按钮 -->
        <el-menu-item class="custom-menu-item theme-menu-item" :class="{ 'theme-dark': isDarkMode, 'theme-light': !isDarkMode }">
            <button type="button"
              class="theme-toggle-wrapper"
              @click.stop="toggleTheme"
              :title="isDarkMode ? '切换到白天模式' : '切换到夜间模式'"
              :aria-label="isDarkMode ? '切换到白天模式' : '切换到夜间模式'"
            >
              <div class="theme-toggle-button" :class="{ 'theme-dark': isDarkMode }">
                <el-icon class="theme-icon">
                  <Sunny v-if="!isDarkMode" />
                  <Moon v-else />
                </el-icon>
              </div>
            </button>
        </el-menu-item>

        <el-menu-item v-if="isLogin && !isAuthRoute" class="custom-menu-item theme-menu-item" :class="{ 'theme-dark': isDarkMode, 'theme-light': !isDarkMode }">
            <div class="user-avatar" style="cursor: pointer;">
                <DewPopover trigger="click" placement="bottom" :width="320" :offset="6" :show-arrow="true" @show="onAvatarPopShow">
                    <template #trigger>
                        <el-avatar :src="User_Avatar" alt="头像" />
                    </template>
                    <div class="avatar-pop">
                        <div class="avatar-pop__head" @click="goUserCenter">
                            <el-avatar :src="User_Avatar" alt="头像" :size="44" />
                            <div class="avatar-pop__info">
                                <div class="avatar-pop__name">{{ $store.state.user?.User_Name }}</div>
                                <div class="avatar-pop__role"
                                    :class="levelLabel === '超管' ? 'avatar-pop__role--admin' : ['lv-badge', `lv-${store.getters.level || 1}`]">
                                    {{ levelLabel }}
                                </div>
                            </div>
                        </div>
                        <div class="avatar-pop__wallet">
                            <div class="avatar-pop__wallet-head"><span>可用积分</span><PointsHelp text="积分与商城共用，等级不受兑换影响。待到账奖励不计入余额。" /><button type="button" @click="goPoints('records')">收支明细</button></div>
                            <strong class="avatar-pop__balance">{{ balanceLabel }}</strong>
                            <span v-if="pointsFailed" class="avatar-pop__points-state">暂未更新</span>
                            <span v-else-if="pointsSummary?.status === 'unlinked'" class="avatar-pop__points-state">未关联积分账户</span>
                            <div class="avatar-pop__wallet-actions"><DewButton size="sm" @click="goPoints()">我的积分</DewButton><DewButton size="sm" :loading="pointsStoreLoading" @click="openPointsStore">去商城</DewButton></div>
                        </div>
                        <div class="avatar-pop__actions">
                            <div v-if="workAccess" class="avatar-pop__action" @click="goWorkbench">
                                <el-icon><Briefcase /></el-icon>
                                <span>内部工作台</span>
                                <span v-if="workTodoTotal > 0" class="avatar-pop__badge">
                                    {{ workTodoTotal }} 项待办
                                </span>
                            </div>
                            <div class="avatar-pop__action" @click="goCamp">
                                <el-icon><Calendar /></el-icon>
                                <span>营期中心</span>
                            </div>
                            <div v-if="projectAccess" class="avatar-pop__action" @click="router.push('/my-projects')"><el-icon><Calendar /></el-icon><span>我的项目</span></div>
                            <div class="avatar-pop__action" @click="handleUserInfo">
                                <el-icon><User /></el-icon>
                                <span>个人资料</span>
                            </div>
                            <div class="avatar-pop__action avatar-pop__action--danger" @click="logOut">
                                <el-icon><SwitchButton /></el-icon>
                                <span>退出登录</span>
                            </div>
                        </div>
                    </div>
                </DewPopover>
                
            </div>
        </el-menu-item>
        
        <el-menu-item v-else-if="!isAuthRoute" class="custom-menu-item auth-menu-item">
            <a @click="$router.push('/login')" class="custom-link">登录</a>
            <span class="auth-separator">或</span>
            <a @click="$router.push('/register')" class="custom-link">注册</a>
        </el-menu-item>
            </div> <!-- 关闭 menu-right-section -->
        </div> <!-- 关闭 menu-content-wrapper -->
    </el-menu>
</template>


<style scoped>

.el-menu-demo{
    width: 100% !important;
    border: none !important;
    transition: all 0.3s ease;
    display: flex !important;
    justify-content: center !important;
    padding: 0 20px;
    box-sizing: border-box;
    position: fixed !important;
    top: 0 !important;
    left: 0 !important;
    right: 0 !important;
    z-index: 1000 !important;
    backdrop-filter: blur(10px);
}

.menu-content-wrapper {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    max-width: 1200px;
    margin: 0 auto;
    height: 100%;
}

.menu-left-section {
    display: flex;
    align-items: center;
    gap: 0;
}

.menu-right-section {
    display: flex;
    align-items: center;
    gap: 10px;
}

/* 响应式调整 */
@media (max-width: 1400px) {
    .menu-content-wrapper {
        max-width: 1000px;
    }
}

@media (max-width: 1200px) {
    .menu-content-wrapper {
        max-width: 900px;
        padding: 0 15px;
    }
    
    .menu-right-section {
        gap: 8px;
    }
}

@media (max-width: 1024px) {
    .menu-content-wrapper {
        max-width: 100%;
        padding: 0 10px;
    }
    
    .menu-right-section {
        gap: 6px;
    }
}

.el-menu-demo.theme-light {
    background-color: rgba(255, 255, 255, 0.85);
    color: #333333;
}

.el-menu-demo.theme-dark {
    background-color: rgba(0, 0, 0, 0.85);
    color: #ecf0f1;
}

/* 确保菜单项在新布局中正确显示 */
.el-menu-demo :deep(.el-menu-item) {
    height: 60px;
    line-height: 60px;
}

.el-menu-demo :deep(.menu-content-wrapper) {
    width: 100%;
}
/* 菜单项主题适配 - 优化版 */
.el-menu-demo.theme-light :deep(.el-menu-item) {
    color: #555555;
    border-bottom: 2px solid transparent;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    font-size: 14px;
    position: relative;
}

.el-menu-demo.theme-dark :deep(.el-menu-item) {
    color: #bdc3c7;
    border-bottom: 2px solid transparent;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    font-size: 14px;
    position: relative;
}

.el-menu-demo.theme-light :deep(.el-menu-item:hover) {
    background-color: transparent;
    color: #3498db;
    transform: translateY(-1px);
}

.el-menu-demo.theme-dark :deep(.el-menu-item:hover) {
    background-color: transparent;
    color: #5dade2;
    transform: translateY(-1px);
}

.el-menu-demo.theme-light :deep(.el-menu-item.is-active) {
    background: transparent;
    color: #2980b9;
    border-bottom: none;
    font-weight: 700;
    font-size: 16px;
    position: relative;
}

.el-menu-demo.theme-light :deep(.el-menu-item.is-active::after) {
    content: '';
    position: absolute;
    bottom: 0;
    left: 50%;
    transform: translateX(-50%);
    width: 30px;
    height: 3px;
    background-color: #3498db;
    border-radius: 2px;
    animation: slideInBottom 0.3s ease-out;
    box-shadow: 0 1px 3px rgba(52, 152, 219, 0.4);
}

.el-menu-demo.theme-dark :deep(.el-menu-item.is-active) {
    background: transparent;
    color: #ffffff;
    border-bottom: none;
    font-weight: 700;
    font-size: 16px;
    position: relative;
}

.el-menu-demo.theme-dark :deep(.el-menu-item.is-active::after) {
    content: '';
    position: absolute;
    bottom: 0;
    left: 50%;
    transform: translateX(-50%);
    width: 30px;
    height: 3px;
    background-color: #f39c12;
    border-radius: 2px;
    animation: slideInBottom 0.3s ease-out;
    box-shadow: 0 1px 3px rgba(243, 156, 18, 0.4);
}

@keyframes slideInBottom {
    from {
        width: 0;
        opacity: 0;
    }
    to {
        width: 30px;
        opacity: 1;
    }
}

.el-menu-demo.theme-light :deep(.el-menu-item.is-disabled) {
    color: #bdc3c7;
    opacity: 0.6;
}

.el-menu-demo.theme-dark :deep(.el-menu-item.is-disabled) {
    color: #95a5a6;
    opacity: 0.8;
}

/* 移除原有的自动margin，使用新的flex布局 */
.menu-left-section .el-menu-item {
    margin-right: 0;
}

.menu-right-section .el-menu-item {
    margin-left: 0;
}

/* 确保菜单项在新布局中正常显示 */
.menu-content-wrapper .el-menu-item {
    position: relative;
    display: flex;
    align-items: center;
}

/* 首页菜单项特殊样式 */
.home-menu-item {
    display: flex;
    align-items: center;
    gap: 12px;
}

.ameii-text {
    font-size: 18px;
    font-weight: bold;
    letter-spacing: 1px;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    transform-origin: center;
}

.theme-light .ameii-text {
    background: linear-gradient(135deg, #f39c12, #e67e22);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    text-shadow: 0 1px 3px rgba(243, 156, 18, 0.3);
}

.theme-dark .ameii-text {
    background: linear-gradient(135deg, #f1c40f, #f39c12);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    text-shadow: 0 1px 5px rgba(241, 196, 15, 0.4);
}

/* 首页项在激活状态下不显示特殊样式 */
.el-menu-demo :deep(.home-menu-item.is-active) {
    background: transparent !important;
    border-bottom: none !important;
    font-weight: normal !important;
    font-size: inherit !important;
}

.el-menu-demo :deep(.home-menu-item.is-active::after) {
    display: none !important;
}

/* 首页项悬停时只改变cursor，AMEII发光 */
.el-menu-demo :deep(.home-menu-item:hover) {
    background-color: transparent !important;
    color: inherit !important;
    transform: none !important;
    cursor: pointer;
}

.home-menu-item:hover .ameii-text {
    filter: drop-shadow(0 0 8px rgba(243, 156, 18, 0.8)) drop-shadow(0 0 16px rgba(243, 156, 18, 0.4));
    transform: scale(1.08);
    animation: glow-pulse 2s ease-in-out infinite alternate;
}

.theme-dark .home-menu-item:hover .ameii-text {
    filter: drop-shadow(0 0 12px rgba(241, 196, 15, 0.9)) drop-shadow(0 0 24px rgba(241, 196, 15, 0.5));
    transform: scale(1.08);
    animation: glow-pulse-dark 2s ease-in-out infinite alternate;
}

@keyframes glow-pulse {
    from {
        filter: drop-shadow(0 0 8px rgba(243, 156, 18, 0.8)) drop-shadow(0 0 16px rgba(243, 156, 18, 0.4));
    }
    to {
        filter: drop-shadow(0 0 12px rgba(243, 156, 18, 1)) drop-shadow(0 0 24px rgba(243, 156, 18, 0.6));
    }
}

@keyframes glow-pulse-dark {
    from {
        filter: drop-shadow(0 0 12px rgba(241, 196, 15, 0.9)) drop-shadow(0 0 24px rgba(241, 196, 15, 0.5));
    }
    to {
        filter: drop-shadow(0 0 16px rgba(241, 196, 15, 1)) drop-shadow(0 0 32px rgba(241, 196, 15, 0.7));
    }
}

.user-avatar {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
}
/* 移除固定样式，使用主题适配 */
.custom-menu-item {
  cursor: auto !important;
  background-color: transparent !important;
  transition: color 0.3s ease, border-color 0.3s ease;
}

.theme-light .custom-menu-item {
  color: #777 !important;
}

.theme-dark .custom-menu-item {
  color: #bdc3c7 !important;
}

.notification-menu-item {
  padding: 0 !important;
}

.theme-menu-item {
  padding: 0 10px !important;
}

.theme-toggle-wrapper {
  border: 0;
  background: transparent;
  font: inherit;
  cursor: pointer;
  transition: background-color 0.3s ease, color 0.3s ease;
  padding: 4px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.theme-toggle-wrapper:hover {
  background-color: transparent;
}

/* 最高优先级覆盖 - 确保主题按钮不被任何悬停效果影响 */
/* 白天模式 - 菜单项悬停时按钮保持原色 */
.el-menu-demo.theme-light :deep(.el-menu-item:hover .theme-toggle-button:not(.theme-dark)) {
  background: linear-gradient(135deg, #f3bf12, #e6b222) !important;
}

/* 夜间模式 - 菜单项悬停时按钮保持原色 */
.el-menu-demo.theme-dark :deep(.el-menu-item:hover .theme-toggle-button.theme-dark) {
  background: linear-gradient(135deg, #2e3338, #313941) !important;
}

/* 当按钮本身悬停时的效果 */
/* 白天模式 - 按钮悬停效果 */
.el-menu-demo.theme-light :deep(.el-menu-item .theme-toggle-button:not(.theme-dark):hover) {
  background: linear-gradient(135deg, #f3bf12, #e6b222) !important;
}

/* 夜间模式 - 按钮悬停效果 */
.el-menu-demo.theme-dark :deep(.el-menu-item .theme-toggle-button.theme-dark:hover) {
  background: linear-gradient(135deg, #2e3338, #313941) !important;
}

.theme-toggle-button {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  transition: background 0.3s ease, border-color 0.3s ease, box-shadow 0.3s ease, transform 0.3s ease;
  background: linear-gradient(135deg, #f3bf12, #e6b222);
  border: 1px solid rgba(243, 156, 18, 0.3);
  box-shadow: 0 3px 12px rgba(243, 156, 18, 0.2);
}

.theme-toggle-button.theme-dark {
  background: linear-gradient(135deg, #2e3338, #313941);
  border: 1px solid rgba(189, 195, 199, 0.2);
  box-shadow: 0 3px 12px rgba(0, 0, 0, 0.3);
}

.theme-light .theme-toggle-button:hover {
  transform: scale(1.08) rotate(15deg);
  box-shadow: 0 6px 20px rgba(243, 156, 18, 0.35);
  background: linear-gradient(135deg, #f3bf12, #e6b222) !important;
}

.theme-toggle-button.theme-dark:hover {
  transform: scale(1.08) rotate(-15deg);
  box-shadow: 0 6px 20px rgba(52, 73, 94, 0.4);
  background: linear-gradient(135deg, #2e3338, #313941) !important;
}

.theme-toggle-button .theme-icon {
  transition: color 0.3s ease, transform 0.3s ease;
  color: #fff;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  margin: auto;
}

.theme-toggle-button .theme-icon :deep(.el-icon) {
  font-size: 16px !important;
  width: 16px !important;
  height: 16px !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  text-align: center !important;
}

.theme-toggle-button .theme-icon :deep(svg) {
  width: 16px !important;
  height: 16px !important;
  margin: 0 auto !important;
}

.theme-toggle-button.theme-dark .theme-icon {
  color: #ffd700;
}

.notification-wrapper {
  cursor: pointer;
  transition: background-color 0.3s ease, color 0.3s ease;
  padding: 4px;
  border-radius: 4px;
}

.theme-light .notification-wrapper:hover {
  background-color: transparent;
}

.theme-dark .notification-wrapper:hover {
  background-color: transparent;
}

/* 用户头像菜单项悬停效果 - 移除白天模式背景 */
.el-menu-demo.theme-light :deep(.theme-menu-item:hover) {
  background-color: transparent !important;
}

/* 更精确地定位头像容器的悬停效果 */
.theme-light .user-avatar:hover {
  background-color: transparent !important;
}

.el-menu-demo.theme-light :deep(.el-menu-item):has(.user-avatar):hover {
  background-color: transparent !important;
}

/* Element Plus 头像组件悬停效果覆盖 */
.theme-light :deep(.el-avatar):hover {
  background-color: transparent !important;
}

/* 强制覆盖所有可能的头像悬停背景 - 白天模式 */
.el-menu-demo.theme-light :deep(.el-menu-item.theme-menu-item):hover,
.el-menu-demo.theme-light :deep(.el-menu-item.theme-menu-item):hover *,
.theme-light .el-menu-item.theme-menu-item:hover,
.theme-light .el-menu-item.theme-menu-item:hover * {
  background-color: transparent !important;
  background: transparent !important;
}

/* 强制覆盖所有可能的头像悬停背景 - 夜间模式 */
.el-menu-demo.theme-dark :deep(.el-menu-item.theme-menu-item):hover,
.el-menu-demo.theme-dark :deep(.el-menu-item.theme-menu-item):hover *,
.theme-dark .el-menu-item.theme-menu-item:hover,
.theme-dark .el-menu-item.theme-menu-item:hover * {
  background-color: transparent !important;
  background: transparent !important;
}

/* 学习中心菜单项特殊样式 - 文字渐变和放大 */
.el-menu-demo :deep(.study-center-item) {
  font-size: 16px !important;
  font-weight: 700 !important;
  position: relative;
}

/* 白天模式学习中心文字渐变 */
.el-menu-demo.theme-light :deep(.study-center-item) {
  background: linear-gradient(135deg, #3498db 0%, #9b59b6 50%, #e74c3c 100%) !important;
  background-clip: text !important;
  -webkit-background-clip: text !important;
  -webkit-text-fill-color: transparent !important;
  color: transparent !important;
}

/* 深色模式学习中心文字渐变 */
.el-menu-demo.theme-dark :deep(.study-center-item) {
  background: linear-gradient(135deg, #5dade2 0%, #bb8fce 50%, #f1948a 100%) !important;
  background-clip: text !important;
  -webkit-background-clip: text !important;
  -webkit-text-fill-color: transparent !important;
  color: transparent !important;
}

/* 学习中心悬停效果 - 文字放大和渐变变化 */
.el-menu-demo.theme-light :deep(.study-center-item:hover) {
  background-color: transparent !important;
  background: linear-gradient(135deg, #2980b9 0%, #8e44ad 50%, #c0392b 100%) !important;
  background-clip: text !important;
  -webkit-background-clip: text !important;
  -webkit-text-fill-color: transparent !important;
  transform: scale(1.1) !important;
  transition: all 0.3s ease !important;
}

.el-menu-demo.theme-dark :deep(.study-center-item:hover) {
  background-color: transparent !important;
  background: linear-gradient(135deg, #85c1e9 0%, #d2b4de 50%, #fadbd8 100%) !important;
  background-clip: text !important;
  -webkit-background-clip: text !important;
  -webkit-text-fill-color: transparent !important;
  transform: scale(1.1) !important;
  transition: all 0.3s ease !important;
}

/* 学习中心激活状态 */
.el-menu-demo.theme-light :deep(.study-center-item.is-active) {
  background: linear-gradient(135deg, #1f4e79 0%, #6c3483 50%, #922b21 100%) !important;
  background-clip: text !important;
  -webkit-background-clip: text !important;
  -webkit-text-fill-color: transparent !important;
  transform: scale(1.05) !important;
}

.el-menu-demo.theme-dark :deep(.study-center-item.is-active) {
  background: linear-gradient(135deg, #a9cce3 0%, #e8daef 50%, #f9ebea 100%) !important;
  background-clip: text !important;
  -webkit-background-clip: text !important;
  -webkit-text-fill-color: transparent !important;
  transform: scale(1.05) !important;
}

/* 自定义菜单项主题适配 - 移除背景色，跟随导航栏背景 */
.theme-light .custom-menu-item {
  background-color: transparent;
}

.theme-dark .custom-menu-item {
  background-color: transparent;
}

.theme-light .custom-menu-item:hover {
  background-color: rgba(64, 158, 255, 0.1);
}

.theme-dark .custom-menu-item:hover {
  background-color: rgba(64, 158, 255, 0.2);
}

/* 登录/注册菜单项特殊处理 - 取消整个菜单项的悬停效果 */
.auth-menu-item:hover {
  background-color: transparent !important;
}

.auth-separator {
  margin-left: 10px; 
  margin-right: 10px;
  transition: none;
}

/* 主题切换按钮区域适配 */
.theme-menu-item {
  transition: background-color 0.3s ease, color 0.3s ease;
}

.theme-light .theme-menu-item {
  background-color: transparent;
}

.theme-dark .theme-menu-item {
  background-color: transparent;
}

.theme-light .theme-menu-item:hover {
  background-color: transparent !important;
}

.theme-dark .theme-menu-item:hover {
  background-color: transparent !important;
}

/* 主题切换按钮包装器适配 */
.theme-toggle-wrapper {
  padding: 4px;
  border-radius: 4px;
  transition: all 0.3s ease;
}

.theme-light .theme-toggle-wrapper:hover {
  background-color: transparent;
}

.theme-dark .theme-toggle-wrapper:hover {
  background-color: transparent;
}

/* 消息提示区域适配 */
.notification-menu-item {
  transition: all 0.3s ease;
}

.theme-light .notification-menu-item {
  background-color: transparent;
}

.theme-dark .notification-menu-item {
  background-color: transparent;
}

.theme-light .notification-menu-item:hover {
  background-color: rgba(64, 158, 255, 0.1);
}

.theme-dark .notification-menu-item:hover {
  background-color: rgba(64, 158, 255, 0.2);
}

/* 用户头像区域适配 */
.user-avatar {
  transition: all 0.3s ease;
  padding: 4px;
  border-radius: 4px;
}

.theme-light .user-avatar:hover {
  background-color: rgba(64, 158, 255, 0.1);
}

.theme-dark .user-avatar:hover {
  background-color: rgba(64, 158, 255, 0.2);
}

.custom-link{
    text-decoration: none;
    transition: all 0.3s ease;
    padding: 2px 4px;
    border-radius: 4px;
    display: inline-block;
}

/* 主题适配 */
.theme-light .custom-link {
    color: #333333;
}

.theme-dark .custom-link {
    color: #ffffff;
}

.theme-light .custom-link:hover {
    color: #409eff !important;
    text-shadow: 0 0 3px rgba(64, 158, 255, 0.3);
    /* background-color: rgba(64, 158, 255, 0.05); */
    transform: translateY(-1px);
}

.theme-dark .custom-link:hover {
    color: #409eff !important;
    text-shadow: 0 0 3px rgba(64, 158, 255, 0.5);
    /* background-color: rgba(64, 158, 255, 0.1); */
    transform: translateY(-1px);
}
/* 搜索框主题适配 */
.theme-light :deep(.search-input .el-input__wrapper) {
    border-radius: 20px;
    width: 100px;
    transition: all 0.2s ease-in-out;
    background-color: #ffffff;
    border-color: #dcdfe6;
    color: #333333;
}

.theme-dark :deep(.search-input .el-input__wrapper) {
    border-radius: 20px;
    width: 100px;
    transition: all 0.2s ease-in-out;
    background-color: #565758;
    border-color: #9b9b9b;
    color: #ecf0f1;
    box-shadow: 0 0 0 1px #606366 inset;
}

.theme-light :deep(.search-input-expanded .el-input__wrapper) {
    border-radius: 20px;
    width: 200px;
    transition: all 0.2s ease-in-out;
    background-color: #ffffff;
    border-color: #3498db;
    box-shadow: 0 2px 8px rgba(52, 152, 219, 0.15);
}

.theme-dark :deep(.search-input-expanded .el-input__wrapper) {
    border-radius: 20px;
    width: 200px;
    transition: all 0.2s ease-in-out;
    background-color: #838383;
    border-color: #ffffff;
    box-shadow: 0 0 0 1px #ffffff inset, 0 2px 8px rgba(93, 173, 226, 0.2);
}

.theme-dark :deep(.el-input__inner) {
    color: #ecf0f1;
    background-color: transparent;
}

.theme-dark :deep(.el-input__inner::placeholder) {
    color: #cccccc;
}

.points-nav { display: inline-flex; align-items: center; gap: 6px; padding: 7px 10px; border: 0; border-radius: var(--radius-full); color: var(--color-warning); background: var(--color-warning-light); font: 600 13px var(--dew-font); font-variant-numeric: tabular-nums; cursor: pointer; }
.avatar-pop__wallet { margin: 12px 0 6px; padding: 14px; border-radius: var(--radius-md); background: var(--color-warning-light); }
.avatar-pop__wallet-head { display: flex; align-items: center; font-size: 12px; color: var(--dew-text-muted); }
.avatar-pop__wallet-head > button { margin-left: auto; padding: 0; border: 0; background: transparent; color: var(--dew-text-muted); font: inherit; cursor: pointer; }
.avatar-pop__balance { display: block; margin: 8px 0 12px; font-size: 28px; color: var(--dew-text-heading); font-variant-numeric: tabular-nums; }
.avatar-pop__points-state { display: block; margin: -8px 0 10px; font-size: 12px; color: var(--dew-text-muted); }
.avatar-pop__wallet-actions { display: flex; gap: 8px; }
.avatar-pop__wallet-actions > * { flex: 1; }
/* ── 头像弹窗（DewPopover 内容，浮层本体由 DewPopover 提供） ── */
.avatar-pop {
  padding: 8px;
  font-family: var(--dew-font, inherit);
  color: var(--dew-popover-text, var(--dew-text));
}
.avatar-pop__head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px;
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: background 0.2s ease;
}
.avatar-pop__head:hover { background: var(--dew-ghost-hover-bg); }
.avatar-pop__info { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.avatar-pop__name {
  font-size: 15px;
  font-weight: 700;
  color: var(--dew-text-heading);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.avatar-pop__role {
  align-self: flex-start;
  font-size: 11px;
  font-weight: 600;
  padding: 1px 8px;
  border-radius: var(--radius-full);
}
/* 等级徽标（LV1-4 色阶走全局 .lv-badge，见 @bme/styles/tokens.css）；超管变体换醒目色防误读 */
.avatar-pop__role--admin { color: var(--color-warning); background: var(--color-warning-light); }
.avatar-pop__actions {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid var(--dew-card-divider);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.avatar-pop__action {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 8px;
  border-radius: var(--radius-md);
  font-size: 13px;
  font-weight: 500;
  color: var(--dew-text);
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;
}
.avatar-pop__action:hover { background: var(--dew-ghost-hover-bg); }
.avatar-pop__badge {
    margin-left: auto;
    padding: 2px 8px;
    border-radius: var(--radius-full, 999px);
    font-size: 11px;
    font-weight: 600;
    color: var(--el-color-danger, #f56c6c);
    background: var(--el-color-danger-light-9, rgba(245, 108, 108, 0.1));
}
.avatar-pop__action .el-icon { font-size: 16px; color: var(--dew-text-muted); }
.avatar-pop__action--danger { color: var(--color-danger); }
.avatar-pop__action--danger:hover { background: var(--color-danger-light); }
.avatar-pop__action--danger .el-icon { color: var(--color-danger); }

/* XLAB 导航字标：沿用主题文字色，悬停使用全站强调色。 */
.xlab-nav-item { display:flex; align-items:center; }
.xlab-nav-logo { font-size:21px; font-weight:850; font-style:italic; letter-spacing:-.06em; color:var(--dew-text-heading); transition:color .2s ease; }
.xlab-nav-item:hover .xlab-nav-logo, .xlab-nav-item.is-active .xlab-nav-logo { color:var(--color-primary); }

/* === 暑期训练营 艺术字导航项 === */
.camp-nav-item {
  display: flex;
  align-items: center;
}

.camp-nav-logo {
  height: 30px;
  width: auto;
  display: block;
  /* 鹅黄色发光：多层 drop-shadow 贴着字形（透明底 PNG 用 drop-shadow 而非 box-shadow） */
  filter:
    drop-shadow(0 0 5px rgba(255, 225, 110, 0.70))
    drop-shadow(0 0 12px rgba(255, 214, 90, 0.42));
  transition:
    filter 0.3s ease,
    transform 0.3s var(--dew-bounce);
}

/* hover：上浮 + 发光增强 */
.camp-nav-item:hover .camp-nav-logo {
  transform: translateY(-1px) scale(1.04);
  filter:
    drop-shadow(0 0 7px rgba(255, 232, 120, 0.90))
    drop-shadow(0 0 18px rgba(255, 214, 90, 0.60));
}

/* 选中（已进入营期页面）：保留 EP 默认的蓝色下划线指示条，
   再叠加 logo 放大 + 更强鹅黄发光 */
.camp-nav-item.is-active .camp-nav-logo {
  transform: scale(1.06);
  filter:
    drop-shadow(0 0 8px rgba(255, 235, 125, 0.95))
    drop-shadow(0 0 20px rgba(255, 214, 90, 0.68));
}
</style>

<style>
</style>
