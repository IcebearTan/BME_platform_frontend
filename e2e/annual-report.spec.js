import { test, expect } from '@playwright/test'

const url = 'http://127.0.0.1:18081/AMEII/annual-report-2026'
const report = {
  year: 2026, has_data: true, user: { name: '小满' }, range: { start: '2026-01-01', end: '2026-12-19' },
  summary: '这一年，你在自习室留下了 386 小时的身影。',
  attendance: { has: true, hours: 386, checkins: 127, days: 96, longest_streak: 18, percentile: 85,
    earliest_time: '07:12', latest_time: '23:16', favorite_slot: 'evening',
    slots: { dawn: 5, morning: 24, afternoon: 38, evening: 51, night: 9 } },
  camp: { has: true, sessions: [
    { name: '2026 暑期训练营', id: 1, role: 'student' },
    { name: '2026 秋季 C 语言训练营', id: 2, role: 'mentor' },
    { name: '2026 大二大三秋季训练营', id: 3, role: 'student' },
  ], certs: 16, lessons: 23, meetings_led: 9, task_submissions: 5 },
  community: { has: true, threads: 8, likes: 37, replies: 26, views: 1357 },
  harvest: { has: true, points: 1030, gratitude_received: 3, gratitude_sent: 2, projects: 2, project_records: 12, showcase: 1, club_roles: 1, medals: 4 },
  print3d: { has: true, orders: 4, pieces: 12, grams: 1360 }, misc: { notifications: 86 },
  keywords: [{label:'自律铁人', desc:'最长连续打卡 18 天'}, {label:'带组导生', desc:'主持了 9 场组会'}, {label:'造物主', desc:'3D 打印了 12 件'}],
}
const empty = {
  ...report, has_data: false, attendance: {has:false}, camp: {has:false, sessions:[]}, community: {has:false},
  print3d: {has:false}, harvest: {has:false}, keywords: [],
}

async function setup(page, getReport, dark = false, entry = url) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript((isDarkMode) => {
    const token = 'e2e-mock-token'
    localStorage.setItem('bme-user-token', token)
    localStorage.setItem('bme-user-state', JSON.stringify({
      token, isLogin: true, isDarkMode, user: {role:'user', verification_status:'verified'}, checkinInfo:{},
    }))
  }, dark)
  await page.route('http://127.0.0.1:5001/**', (route) => {
    if (route.request().url().includes('/annual_report/2026')) {
      expect(route.request().method()).toBe('GET')
      return route.fulfill({ json: getReport() })
    }
    return route.fulfill({ json: {code:200, refresh_cookie_enabled:false, data:{}} })
  })
  await page.goto(entry)
}

test('年度报告按实际章节翻页，同时保留导生和学员记录', async ({ page }) => {
  await setup(page, () => ({code:200, data:report}))
  const count = page.locator('.ar-count')
  await expect(count).toHaveText('1 / 8')
  await page.locator('.ar-cover button').click()
  await expect(count).toHaveText('2 / 8')
  await expect(page.locator('.ar-bars .is-fav')).toContainText('51')
  await page.keyboard.press('PageDown')
  await expect(count).toHaveText('3 / 8')
  await expect(page.locator('.ar-camp')).toContainText('主持组会9')
  await expect(page.locator('.ar-camp')).toContainText('提交任务5')
  await page.keyboard.press('End')
  await expect(count).toHaveText('8 / 8')
  await page.locator('.ar-end button').first().click()
  await expect(count).toHaveText('1 / 8')
  await page.getByRole('button', { name: '关闭年度报告，返回首页' }).click()
  await expect(page).toHaveURL(/\/home/)
  await expect(page.locator('body')).not.toHaveClass(/ar-open/)
})

test('深色窄屏仅有打印记录，页码连续且封面不误报空白', async ({ page }) => {
  await page.setViewportSize({width: 360, height: 640})
  await setup(page, () => ({code:200, data: {
    ...empty, has_data:true, print3d:report.print3d, keywords:[{label:'潜力新人', desc:'还没留下记录'}],
  }}), true)
  await expect(page.locator('.theme-dark .ar-cover')).toContainText('12 件模型')
  await expect(page.locator('.ar-dots button')).toHaveCount(3)
  await page.getByRole('button', {name:'下一页'}).click()
  await expect(page.locator('.ar-dots [aria-current]')).toHaveAttribute('aria-label', /打印/)
  await expect(page.locator('.ar-print3d')).toContainText('预估耗材（千克）1.4')
  await expect(page.locator('.ar-print3d')).toBeInViewport()
})

test('失败后重试可以进入真实空态', async ({ page }) => {
  let calls = 0
  await setup(page, () => ++calls === 1 ? {code:500, message:'请重试'} : {code:200, data:empty})
  await expect(page.locator('.ar-empty')).toHaveCount(0)
  await page.locator('.annual-report [role=alert] button').click()
  await expect(page.locator('.ar-dots button')).toHaveCount(2)
  await page.keyboard.press('End')
  await expect(page.locator('.ar-empty')).toBeInViewport()
})

for (const width of [820, 390]) {
  test(`首页导航能完整展示并打开年度报告（${width}px）`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 })
    await setup(page, () => ({ code: 200, data: report }), false, new URL('home', url).href)
    const mobile = width <= 768
    if (mobile) await page.locator('.hamburger-icon').click()
    const link = page.locator(mobile ? '.mobile-menu-list a' : '.annual-report-entry').filter({ hasText: '年度报告' })
    await expect(link).toBeInViewport({ ratio: 0.99 })
    await expect(link.locator('.ar-ink')).toHaveCSS('animation-name', 'none')
    await link.click()
    await expect(page).toHaveURL(url)
    await expect(page.locator('.ar-cover')).toBeVisible()
  })
}

test('点首页入口后自动有声播放，手动暂停后不被翻页唤醒，退出停止', async ({ page }) => {
  const requests = []
  page.on('request', req => { if (req.resourceType() === 'media' && req.url().includes('.mp3')) requests.push(req.url()) })
  await setup(page, () => ({ code: 200, data: report }), false, new URL('home', url).href)
  await page.locator('.annual-report-entry').click()
  const player = await page.locator('.ar-controls audio').elementHandle()
  const play = page.getByRole('button', { name: '播放背景音乐《晨光》' })
  const pause = page.getByRole('button', { name: '暂停背景音乐《晨光》' })
  await expect(pause).toBeVisible()
  await expect.poll(() => player.evaluate(a => a.currentTime)).toBeGreaterThan(.3)
  expect(requests.length).toBeGreaterThan(0)
  expect(await player.evaluate(a => !a.muted && a.volume > 0 && a.loop && a.duration > 60)).toBe(true)
  await page.getByRole('button', { name: '下一页' }).click()
  await expect(page.locator('.ar-count')).toHaveText('2 / 8')
  await pause.click()
  const at = await player.evaluate(a => a.currentTime)
  expect(at).toBeGreaterThan(.3)
  await page.getByRole('button', { name: '下一页' }).click()
  await expect(page.locator('.ar-count')).toHaveText('3 / 8')
  expect(await player.evaluate(a => a.paused)).toBe(true)
  await play.click()
  await expect.poll(() => player.evaluate(a => a.currentTime)).toBeGreaterThan(at)
  await page.getByRole('button', { name: '关闭年度报告，返回首页' }).click()
  await expect(page).toHaveURL(/\/home/)
  await expect.poll(() => player.evaluate(a => a.paused)).toBe(true)
})

test('直达年报若被限制，第一次翻开时再播放，主动暂停后保持安静', async ({ page }) => {
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play
    let firstAttempt = true
    HTMLMediaElement.prototype.play = function () {
      if (this.closest('.ar-controls') && firstAttempt) {
        firstAttempt = false
        return Promise.reject(new DOMException('Gesture required', 'NotAllowedError'))
      }
      return play.call(this)
    }
  })
  await setup(page, () => ({ code: 200, data: report }))
  await expect(page.locator('.ar-cover')).toBeVisible()
  await expect(page.locator('.ar-audio-error')).toHaveCount(0)
  const audio = page.locator('.ar-controls audio')
  expect(await audio.evaluate(a => a.paused)).toBe(true)
  await page.locator('.ar-cover button').click()
  await expect.poll(() => audio.evaluate(a => a.currentTime)).toBeGreaterThan(.1)
  await page.locator('.ar-music').click()
  await page.keyboard.press('PageDown')
  await expect(page.locator('.ar-count')).toHaveText('3 / 8')
  expect(await audio.evaluate(a => a.paused)).toBe(true)
})

test('自动播放时音乐文件加载失败可重试，不影响看报告', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await setup(page, () => ({ code: 200, data: report }), true, new URL('home', url).href)
  await page.locator('.hamburger-icon').click()
  await page.route('**/*.mp3*', route => route.request().resourceType() === 'media' ? route.abort() : route.continue())
  await page.locator('.mobile-menu-list a').filter({ hasText: '年度报告' }).click()
  await expect(page.locator('.ar-audio-error')).toBeVisible()
  await page.getByRole('button', { name: '下一页' }).click()
  await expect(page.locator('.ar-count')).toHaveText('2 / 8')
  await page.unroute('**/*.mp3*')
  await page.getByRole('button', { name: '重试播放《晨光》' }).click()
  await expect(page.getByRole('button', { name: '暂停背景音乐《晨光》' })).toBeVisible()
})
