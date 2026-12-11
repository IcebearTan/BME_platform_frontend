import { expect, test } from '@playwright/test'

const ADMIN = 'http://127.0.0.1:15173/admin'
const API = 'http://127.0.0.1:5001'

test('中央认证核对、整体同步和受限账号手动同步', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 920 })
  await page.addInitScript(() => {
    localStorage.setItem('bme-admin-token', 'e2e-mock-token')
    localStorage.setItem('bme-admin-state', JSON.stringify({
      user: { role: 'super_admin', User_Name: '管理测试账号', permissions: [] }, isDarkMode: false,
    }))
  })
  const rows = [
    { id: 1, username: '标准账号', email: 'active@example.com', account_kind: 'standard', enabled: true, status: 'unchecked' },
    { id: 2, username: '受限账号', email: 'disabled@example.com', account_kind: 'service', enabled: false, status: 'existing',
      checked_at: '2026-12-11T08:00:00Z', bulk_skip_reason: 'restricted_account' },
  ]
  const submitted = []
  let job = null
  let failList = true
  await page.route(`${API}/**`, (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/auth/session/config') {
      return route.fulfill({ json: { code: 200, refresh_cookie_enabled: false } })
    }
    if (url.pathname === '/user/user_index') {
      return route.fulfill({ json: { code: 200, role: 'super_admin', User_Name: '管理测试账号', permissions: [] } })
    }
    if (url.pathname === '/admin/central-auth-sync/users') {
      if (failList) return route.fulfill({ status: 503, json: { message: '测试列表请求失败' } })
      const q = url.searchParams.get('q')
      const items = q ? rows.filter(row => row.email.includes(q)) : rows
      return route.fulfill({ json: { configured: true, items, total: items.length, job } })
    }
    if (url.pathname === '/admin/central-auth-sync/jobs') {
      const request = route.request().postDataJSON()
      submitted.push(request)
      job = { id: submitted.length, ...request, total: 1, status: 'queued', results: {} }
      return route.fulfill({ status: 202, json: job })
    }
    if (url.pathname.startsWith('/admin/central-auth-sync/jobs/')) {
      const result = job.operation === 'check' ? 'pending' : 'created'
      job = { ...job, status: 'completed', results: { [result]: 1 } }
      if (job.operation !== 'user') rows[0].status = job.operation === 'check' ? 'pending' : 'synced'
      return route.fulfill({ json: job })
    }
    return route.fulfill({ json: { code: 200, data: [] } })
  })
  await page.goto(`${ADMIN}/system/central-auth-sync`)
  await expect(page.getByRole('heading', { name: '中央用户认证同步' })).toBeVisible()
  await expect(page.getByText('测试列表请求失败')).toBeVisible()
  failList = false
  await page.getByRole('button', { name: '重试', exact: true }).click()
  await expect(page.getByRole('cell', { name: '中央已存在', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '核对状态' }).click()
  await expect(page.getByText('只读核对 · 已完成')).toBeVisible()
  await expect(page.getByRole('cell', { name: '待同步', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '一键整体同步' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '确认同步' }).click()
  await expect(page.getByRole('cell', { name: '已同步', exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('desktop-light.png'), animations: 'disabled' })

  await page.getByTitle('切换到夜间模式').click()
  await page.setViewportSize({ width: 768, height: 1024 })
  await expect(page.locator('body')).toHaveClass(/theme-dark/)
  await page.screenshot({ path: testInfo.outputPath('tablet-dark.png'), animations: 'disabled' })
  await page.getByPlaceholder('用户名或邮箱').fill('disabled')
  await page.getByRole('button', { name: '搜索', exact: true }).click()
  await expect(page.getByText('active@example.com')).toHaveCount(0)
  await page.getByRole('row', { name: /disabled@example.com/ }).getByRole('button', { name: '同步', exact: true }).click()
  await page.setViewportSize({ width: 390, height: 844 })
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('此账号当前受限，中央账号将创建为禁用。')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('mobile-dark.png'), animations: 'disabled' })
  await dialog.getByRole('button', { name: '确认同步' }).click()
  await expect(page.getByText('单用户同步 · 已完成 · 用户 #2')).toBeVisible()
  expect(submitted).toEqual([{ operation: 'check' }, { operation: 'bulk' }, { operation: 'user', user_id: 2 }])
})

test('管理端注册向同一接口发送原密码与 MD5', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'isSecureContext', { value: false }))
  await page.route(`${API}/**`, (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/auth/register') return route.fulfill({ json: { code: 200 } })
    return route.fulfill({ json: { code: 200, refresh_cookie_enabled: false } })
  })
  await page.goto(`${ADMIN}/register`)
  const form = page.locator('.register-form')
  await form.getByPlaceholder('3-15 个字符').fill('测试管理员')
  await form.locator('input[type=password]').nth(0).fill('sample-password')
  await form.locator('input[type=password]').nth(1).fill('sample-password')
  await form.locator('input[type=email]').fill('admin@example.com')
  await form.locator('.el-form-item').filter({ hasText: '验证码' }).locator('input').fill('123456')
  const posted = page.waitForRequest(`${API}/auth/register`)
  await page.getByRole('button', { name: '注册', exact: true }).click()
  const payload = (await posted).postDataJSON()
  expect(payload.User_Password_Raw).toBe('sample-password')
  expect(payload.User_Password).toMatch(/^[0-9a-f]{32}$/)
  await expect(page).toHaveURL(/\/login$/)
})
