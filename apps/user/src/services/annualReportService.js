import api from '../api'

/**
 * 2026 个人年度报告。
 * 端点：GET /annual_report/2026（仅登录用户看自己）。
 * 返回业务响应体 { code, data }；data 里 attendance / camp / community / harvest / print3d
 * 各带 has 布尔，前端按需出卡；has_data=false 时页面走空态。
 * 失败直接抛错——不要 .catch 成空对象，否则「拉取失败」会被伪装成「你还没有数据」。
 */
export const annualReportService = {
  fetch2026: () => api.get('/annual_report/2026').then((res) => res.data),
}
