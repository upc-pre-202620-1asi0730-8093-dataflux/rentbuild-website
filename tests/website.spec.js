import { test, expect } from '@playwright/test'

async function openSignup(page) {
  await page.locator('.pricing-card .btn').first().click()
  await expect(page.locator('dialog')).toBeVisible()
}
async function signup(page, name = 'Josue Test') {
  await openSignup(page)
  await page.locator('#signup-name').fill(name)
  await page.locator('#signup-email').fill('josue@example.com')
  await page.locator('#signup-company').fill('RentBuild')
  await page.locator('#signup-password').fill('test1234')
  await page.locator('dialog [type="submit"]').click()
  await expect(page.locator('.dashboard-shell')).toBeVisible()
}

test('production page retains all sections, artwork and external app links', async ({ page }) => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await expect(page.locator('main section[id]')).toHaveCount(9)
  await expect(page.locator('h1')).toHaveText('Manage your machinery with total control.')
  await expect(page.locator('.team-card')).toHaveCount(5)
  await expect(page.locator('.navbar__actions a').first()).toHaveAttribute('href', 'https://dataflux-webapp-eight.vercel.app/iam/sign-in')
  await page.locator('img').evaluateAll(images => images.forEach(img => { img.loading = 'eager' }))
  await page.locator('#contact').scrollIntoViewIfNeeded()
  await expect.poll(() => page.locator('img').evaluateAll(images => images.every(img => img.complete && img.naturalWidth > 0))).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  expect(errors).toEqual([])
})

test('language switches, preserves entered contact values and persists after reload', async ({ page }) => {
  await page.goto('/')
  await page.locator('#contact-name').fill('Josue')
  await page.locator('.language-switch').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  await expect(page.locator('#contact-name')).toHaveValue('Josue')
  await expect(page.locator('h1')).toHaveText('Gestiona tu maquinaria con control total.')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  await expect(page.locator('h1')).toHaveText('Gestiona tu maquinaria con control total.')
})

test('access and pricing buttons open the configured webapp in both languages', async ({ page }) => {
  const webapp = 'https://webapp.rentbuild.test'
  const landing = 'http://127.0.0.1:4183'
  await page.route(`${webapp}/**`, route => route.fulfill({ contentType: 'text/html', body: '<h1>RentBuild Webapp</h1>' }))

  const links = [
    ['.navbar__actions a[href*="sign-in"]', 'sign-in'],
    ['.navbar__actions a[href*="sign-up"]', 'sign-up'],
    ['.hero__copy .btn', 'sign-up'],
    ['.pricing-card .btn', 'sign-up'],
  ]

  for (const [selector, route] of links) {
    await page.goto(landing)
    await page.locator(selector).first().click()
    await expect(page).toHaveURL(`${webapp}/iam/${route}`)
  }

  await page.goto(landing)
  await page.locator('.language-switch').click()
  await page.getByRole('link', { name: 'Ingresar', exact: true }).click()
  await expect(page).toHaveURL(`${webapp}/iam/sign-in`)
})

test('accordion, billing selection and accessible dialogs work', async ({ page }) => {
  await page.goto('/')
  const buttons = page.locator('.showcase__item button')
  await buttons.first().click()
  await expect(buttons.first()).toHaveAttribute('aria-expanded', 'true')
  await buttons.nth(1).click()
  await expect(buttons.first()).toHaveAttribute('aria-expanded', 'false')
  await expect(buttons.nth(1)).toHaveAttribute('aria-expanded', 'true')
  await page.locator('.billing-switch button').first().click()
  await openSignup(page)
  await expect(page.locator('.access-dialog__plan')).toContainText('Monthly')
  await expect(page.locator('body')).toHaveClass(/dialog-open/)
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).not.toBeVisible()
  await expect(page.locator('.pricing-card .btn').first()).toBeFocused()
  await page.locator('.site-footer__bottom button').first().click()
  await expect(page.locator('dialog')).toBeVisible()
  await expect(page.locator('dialog form')).toHaveCount(0)
})

test('demo signup, session reload and logout retain their original flow', async ({ page }) => {
  await page.goto('/')
  await signup(page)
  await expect(page.locator('.profile-info')).toContainText('josue@example.com')
  await page.reload()
  await expect(page.locator('.dashboard-shell')).toBeVisible()
  await page.locator('.dashboard-logout').click()
  await expect(page.locator('.landing-page')).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.getItem('rentbuild-user'))).toBeNull()
})

test('demo login is available from the signup dialog', async ({ page }) => {
  await page.goto('/')
  await openSignup(page)
  await page.locator('[data-switch]').click()
  await page.locator('#login-email').fill('josue@example.com')
  await page.locator('#login-password').fill('test1234')
  await page.locator('dialog [type="submit"]').click()
  await expect(page.locator('.dashboard-shell')).toBeVisible()
})

test('machinery validation, details and catalog search preserve user text safely', async ({ page }) => {
  await page.goto('/')
  await signup(page)
  await page.locator('[data-tab="register"]').click()
  await page.locator('#register-name').fill('<img src=x onerror=alert(1)>')
  await page.locator('#register-category').fill('Test')
  await page.locator('#register-available').fill('2')
  await page.locator('.register-form button').click()
  await expect(page.locator('.register-form [role="status"]')).toContainText('between 0 and the total')
  await page.locator('#register-total').fill('3')
  await page.locator('.register-form button').click()
  await expect(page.locator('.register-form [role="status"]')).toContainText('successfully')
  await page.locator('[data-tab="inventory"]').click()
  await expect(page.locator('tbody tr')).toHaveCount(7)
  await page.locator('tbody tr').last().focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('#machine-title')).toHaveText('<img src=x onerror=alert(1)>')
  await expect(page.locator('.machine-dialog img')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.locator('[data-tab="catalog"]').click()
  await page.locator('#catalog-search').fill('onerror')
  await expect(page.locator('.catalog-item')).toHaveCount(1)
  await page.locator('#catalog-status').selectOption('rented')
  await expect(page.locator('.catalog-item')).toHaveCount(0)
})

test('maintenance updates inventory, details and filtered history', async ({ page }) => {
  await page.goto('/')
  await signup(page)
  await page.locator('[data-tab="maintenance"]').click()
  await page.locator('#maintenance-machine').selectOption('excavator')
  await page.locator('#maintenance-description').fill('Inspection by member 4')
  await page.locator('.register-form button').click()
  await expect(page.locator('#maintenance-log')).toContainText('Inspection by member 4')
  await page.locator('[data-tab="history"]').click()
  await page.locator('#history-machine-filter').selectOption('excavator')
  await expect(page.locator('#history-results')).toContainText('Inspection by member 4')
  await page.locator('[data-tab="inventory"]').click()
  await expect(page.locator('tbody tr').first()).toContainText('Maintenance')
  await page.locator('tbody tr').first().click()
  await expect(page.locator('.machine-dialog')).toContainText(new Date().toISOString().slice(0, 10))
})

test('unconfigured contact and newsletter report unavailable instead of success', async ({ page }) => {
  await page.goto('/')
  await page.locator('#contact-name').fill('Josue')
  await page.locator('#contact-email').fill('josue@example.com')
  await page.locator('#contact-message').fill('Test message')
  await page.locator('.contact-form button').click()
  await expect(page.locator('.contact-form__status')).toContainText('not been sent or saved')
  await page.locator('#newsletter-email').fill('josue@example.com')
  await page.locator('.newsletter button').click()
  await expect(page.locator('#newsletter-status')).toContainText('not')
})

test('mobile navigation closes on Escape and on selecting a section', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const toggle = page.locator('.navbar__toggle')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(toggle).toBeFocused()
  await toggle.click()
  await page.locator('.navbar__links a').last().click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('configured contact, newsletter and authentication send JSON and handle failures', async ({ page }) => {
  const requests = []
  await page.route('**/test-api/*', async route => {
    requests.push({ url: route.request().url(), body: route.request().postDataJSON() })
    await route.fulfill({ status: route.request().url().endsWith('/login') ? 401 : 200, contentType: 'application/json', body: '{}' })
  })
  await page.goto('http://127.0.0.1:4182')
  await expect(page.locator('.contact__email')).toHaveAttribute('href', 'mailto:contact@example.com')
  await page.locator('#contact-name').fill('Josue')
  await page.locator('#contact-email').fill('josue@example.com')
  await page.locator('#contact-message').fill('Test message')
  await page.locator('.contact-form button').click()
  await expect(page.locator('.contact-form__status')).toContainText('received your message')
  await page.locator('#newsletter-email').fill('josue@example.com')
  await page.locator('.newsletter button').click()
  await expect(page.locator('#newsletter-status')).toContainText('Thank')
  await openSignup(page)
  await page.locator('[data-switch]').click()
  await page.locator('#login-email').fill('josue@example.com')
  await page.locator('#login-password').fill('test1234')
  await page.locator('dialog [type="submit"]').click()
  await expect(page.locator('.login-form__status')).toContainText('try again')
  await expect(page.locator('dialog')).toBeVisible()
  await page.locator('[data-switch]').click()
  await page.locator('#signup-name').fill('Josue')
  await page.locator('#signup-email').fill('josue@example.com')
  await page.locator('#signup-company').fill('RentBuild')
  await page.locator('#signup-password').fill('test1234')
  await page.locator('dialog [type="submit"]').click()
  await expect(page.locator('.dashboard-shell')).toBeVisible()
  expect(requests).toHaveLength(4)
  expect(requests[0].body).toEqual({ name: 'Josue', email: 'josue@example.com', message: 'Test message' })
  expect(requests[3].body.plan).toBeTruthy()
  expect(requests[3].body.period).toBe('annual')
})
