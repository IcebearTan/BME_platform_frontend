<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { DewButton, DewCard, DewDialog, DewSkeleton, DewTag } from '@bme/dew-ui'
import { getSyncJob, listSyncUsers, startSyncJob } from './centralAuthSyncService'

const statuses = {
  unchecked: ['未核对', 'neutral'],
  pending: ['待同步', 'info'],
  synced: ['已同步', 'success'],
  existing: ['中央已存在', 'info'],
  conflict: ['冲突', 'warning'],
  failed: ['同步失败', 'danger'],
}
const kinds = { standard: '标准', management_aux: '管理辅助', test: '测试', service: '服务' }
const reasons = {
  restricted_account: '账号受限，整体同步跳过',
  account_kind: '此类型仅支持手动同步',
  registration_pending: '等待注册同步完成',
  registration_interrupted: '注册同步中断，可手动核对或补建',
  invalid_email: '邮箱格式不受支持',
  duplicate_platform_email: '平台邮箱重复',
  duplicate_central_email: '中央邮箱重复',
  central_account_changed: '已记录的中央账号与当前邮箱不一致',
  username_taken: '中央用户名已被占用',
  unavailable: '中央认证服务暂时不可用',
  tls_verification: '中央认证 HTTPS 验证失败，请核对 CA 证书与域名',
  ca_bundle_invalid: '中央认证 CA 文件不可读取，请检查配置',
  token_rejected: '中央认证令牌申请失败，请核对客户端配置',
  admin_unauthorized: '中央认证管理接口返回 401，请检查 kc-admin-api 默认作用域',
  admin_forbidden: '中央认证管理接口返回 403，请检查服务账号角色',
  authorization: '中央服务账号认证或授权失败',
  invalid_response: '中央认证服务响应异常',
  lookup_rejected: '中央认证服务拒绝核对',
  creation_rejected: '中央认证服务拒绝建号，请检查密码和用户资料策略',
}
const jobs = { check: '只读核对', bulk: '整体同步', user: '单用户同步' }
const jobStates = { queued: '等待执行', running: '执行中', completed: '已完成' }
const resultLabels = {
  created: '新建', existing: '已存在', pending: '待同步',
  skipped: '跳过', conflict: '冲突', failed: '失败',
}
const formatDate = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' })

const rows = ref([])
const total = ref(0)
const page = ref(1)
const keyword = ref('')
const status = ref('')
const appliedKeyword = ref('')
const configured = ref(false)
const job = ref(null)
const loading = ref(true)
const loaded = ref(false)
const listError = ref('')
const pollError = ref('')
const actionError = ref('')
const submitting = ref(false)
const dialogOpen = ref(false)
const selectedUser = ref(null)
const jobActive = computed(() => ['queued', 'running'].includes(job.value?.status))
const actionsDisabled = computed(() => !configured.value || jobActive.value || submitting.value)
const processed = computed(() => Object.values(job.value?.results ?? {}).reduce((sum, n) => sum + n, 0))
const progress = computed(() => job.value?.total
  ? Math.min(100, Math.floor(processed.value * 100 / job.value.total))
  : job.value?.status === 'completed' ? 100 : 0)

let timer
let listRequest
let pollRequest
let disposed = false

function errorMessage(error, fallback) {
  const message = error.response?.data?.message
  return typeof message === 'string' ? message : fallback
}

function updateJob(next) {
  if (!next || (job.value && next.id < job.value.id)) return
  if (next.id === job.value?.id && (
    job.value.status === 'completed' ||
    (job.value.status === 'running' && next.status === 'queued') ||
    Object.values(next.results).reduce((sum, n) => sum + n, 0) < processed.value
  )) return
  job.value = next
  schedulePoll()
}

async function loadRows() {
  listRequest?.abort()
  const request = new AbortController()
  listRequest = request
  loading.value = true
  listError.value = ''
  try {
    const data = await listSyncUsers({
      page: page.value, page_size: 20, q: appliedKeyword.value, status: status.value,
    }, request.signal)
    if (request.signal.aborted) return
    rows.value = data.items
    total.value = data.total
    configured.value = data.configured
    loaded.value = true
    if (data.configured) {
      updateJob(data.job)
    } else {
      job.value = null
      pollRequest?.abort()
      clearTimeout(timer)
    }
    const lastPage = Math.max(1, Math.ceil(total.value / 20))
    if (page.value > lastPage) {
      page.value = lastPage
      void loadRows()
    }
  } catch (error) {
    if (!request.signal.aborted) listError.value = errorMessage(error, '同步列表加载失败')
  } finally {
    if (listRequest === request && !disposed) loading.value = false
  }
}

function schedulePoll() {
  clearTimeout(timer)
  if (jobActive.value && !disposed) timer = setTimeout(pollJob, 1800)
}

async function pollJob() {
  clearTimeout(timer)
  pollRequest?.abort()
  const request = new AbortController()
  pollRequest = request
  try {
    const data = await getSyncJob(job.value.id, request.signal)
    if (request.signal.aborted) return
    pollError.value = ''
    updateJob(data)
    if (data.status === 'completed') await loadRows()
  } catch (error) {
    if (request.signal.aborted) return
    pollError.value = errorMessage(error, '任务进度暂时无法读取')
    if (error.response?.status === 503 || error.response?.status === 404) await loadRows()
    else schedulePoll()
  }
}

function applyFilters() {
  appliedKeyword.value = keyword.value.trim()
  page.value = 1
  void loadRows()
}

function changePage(value) {
  page.value = value
  void loadRows()
}

function confirmSync(user = null) {
  selectedUser.value = user
  actionError.value = ''
  dialogOpen.value = true
}

async function submitJob(operation) {
  if (actionsDisabled.value) return
  submitting.value = true
  actionError.value = ''
  pollError.value = ''
  try {
    const next = await startSyncJob(operation, operation === 'user' ? selectedUser.value?.id : undefined)
    if (disposed) return
    dialogOpen.value = false
    updateJob(next)
  } catch (error) {
    if (disposed) return
    actionError.value = errorMessage(error, '任务提交失败，请稍后重试')
    if (error.response?.status === 409) {
      dialogOpen.value = false
      await loadRows()
    }
  } finally {
    submitting.value = false
  }
}

onMounted(loadRows)
onBeforeUnmount(() => {
  disposed = true
  clearTimeout(timer)
  listRequest?.abort()
  pollRequest?.abort()
})
</script>

<template>
  <section class="selectable central-auth-sync" aria-labelledby="central-auth-title">
    <div class="page-header">
      <h1 id="central-auth-title" class="page-title">中央用户认证同步</h1>
      <div class="header-actions">
        <DewButton :disabled="actionsDisabled" @click="submitJob('check')">核对状态</DewButton>
        <DewButton active :disabled="actionsDisabled" @click="confirmSync()">一键整体同步</DewButton>
      </div>
    </div>

    <el-alert v-if="loaded && !configured" title="中央用户认证同步未配置或未启用" type="info" :closable="false" />
    <el-alert v-if="actionError && !dialogOpen" :title="actionError" type="error" :closable="false" />
    <DewCard v-if="job" variant="flat" no-hover>
      <div class="central-auth-job" role="status">
        <strong>{{ jobs[job.operation] }} · {{ jobStates[job.status] }}<template v-if="job.user_id"> · 用户 #{{ job.user_id }}</template></strong>
        <span>已处理 {{ processed }} / {{ job.total }}</span>
        <el-progress v-if="jobActive" :percentage="progress" :show-text="false" aria-label="任务进度" />
        <div class="central-auth-results">
          <span v-for="(label, key) in resultLabels" :key="key">{{ label }} {{ job.results[key] ?? 0 }}</span>
        </div>
        <div v-if="pollError" class="central-auth-feedback">
          <span>{{ pollError }}</span>
          <DewButton size="sm" @click="pollJob">刷新进度</DewButton>
        </div>
      </div>
    </DewCard>

    <DewCard variant="flat" no-hover class="table-card">
      <div class="central-auth-filters">
        <el-form :inline="true" class="form-inline central-auth-filter-form" @submit.prevent="applyFilters">
          <el-form-item label="用户查询">
            <el-input v-model="keyword" placeholder="用户名或邮箱" clearable @clear="applyFilters" />
          </el-form-item>
          <el-form-item label="同步状态">
            <el-select v-model="status" class="central-auth-status-filter" placeholder="全部" @change="applyFilters">
              <el-option label="全部" value="" />
              <el-option v-for="([label], value) in statuses" :key="value" :label="label" :value="value" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <DewButton size="sm" @click="applyFilters">搜索</DewButton>
          </el-form-item>
        </el-form>
        <span v-if="loading" role="status">正在读取账号</span>
      </div>
      <div v-if="listError" class="central-auth-feedback" role="alert">
        <span>{{ listError }}</span>
        <DewButton size="sm" @click="loadRows">重试</DewButton>
      </div>
      <div v-if="!loaded && loading" class="central-auth-feedback">
        <DewSkeleton :lines="6" width="100%" :height="30" />
      </div>
      <template v-if="loaded">
        <el-table :data="rows" row-key="id" stripe :aria-busy="loading" empty-text="未找到符合条件的账号">
          <el-table-column prop="id" label="用户 ID" width="85" />
          <el-table-column prop="username" label="用户名" min-width="130" />
          <el-table-column prop="email" label="邮箱" min-width="215" />
          <el-table-column label="账号类型" min-width="105">
            <template #default="{ row }">{{ kinds[row.account_kind] || row.account_kind }}<span v-if="!row.enabled"> · 受限</span></template>
          </el-table-column>
          <el-table-column label="同步状态" width="118">
            <template #default="{ row }">
              <DewTag :type="statuses[row.status][1]" size="sm">{{ statuses[row.status][0] }}</DewTag>
            </template>
          </el-table-column>
          <el-table-column label="最近核对" min-width="160">
            <template #default="{ row }">{{ row.checked_at ? formatDate.format(new Date(row.checked_at)) : '—' }}</template>
          </el-table-column>
          <el-table-column label="说明" min-width="205">
            <template #default="{ row }">
              <div>{{ reasons[row.reason] || reasons[row.bulk_skip_reason] || '—' }}</div>
              <small v-if="row.status === 'failed' && row.attempted_at" class="central-auth-attempt">
                尝试于 {{ formatDate.format(new Date(row.attempted_at)) }}
              </small>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="86" fixed="right">
            <template #default="{ row }">
              <DewButton type="ghost" size="sm" :disabled="actionsDisabled" @click="confirmSync(row)">同步</DewButton>
            </template>
          </el-table-column>
        </el-table>
        <div v-if="total" class="pagination-wrapper">
          <el-pagination :current-page="page" :page-size="20" :total="total" :pager-count="5"
            layout="prev, pager, next" @current-change="changePage" />
        </div>
      </template>
    </DewCard>

    <DewDialog v-model="dialogOpen" :title="selectedUser ? '同步此账号' : '一键整体同步'"
      :close-on-click-modal="!submitting" :close-on-press-escape="!submitting" :show-close="!submitting">
      <template v-if="selectedUser">
        <p>将核对 {{ selectedUser.email }}，缺失时创建中央账号。</p>
        <p v-if="!selectedUser.enabled">此账号当前受限，中央账号将创建为禁用。</p>
      </template>
      <p v-else>将核对全平台启用且未封禁的标准账号，并创建缺失的中央账号。其他账号可逐个手动同步。</p>
      <p>已有中央账号保留原密码。新建账号使用随机密码，用户可按需自行重设。</p>
      <el-alert v-if="actionError" :title="actionError" type="error" :closable="false" />
      <template #footer>
        <div class="dialog-footer">
          <DewButton :disabled="submitting" @click="dialogOpen = false">取消</DewButton>
          <DewButton active :loading="submitting" :disabled="actionsDisabled"
            @click="submitJob(selectedUser ? 'user' : 'bulk')">确认同步</DewButton>
        </div>
      </template>
    </DewDialog>
  </section>
</template>

<style scoped>
.central-auth-sync,
.central-auth-job {
  display: grid;
  gap: var(--spacing-md);
  min-width: 0;
}

.central-auth-filters,
.central-auth-feedback,
.central-auth-results {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--spacing-md);
}

.central-auth-filters,
.central-auth-feedback {
  padding: var(--spacing-md);
}

.central-auth-status-filter {
  min-width: 8rem;
}

.central-auth-filter-form {
  gap: var(--spacing-sm) var(--spacing-md);
}

.central-auth-attempt {
  color: var(--dew-text-muted);
}
</style>
