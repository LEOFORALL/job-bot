import puppeteer from 'puppeteer-extra'
import StealthPlugin from 'puppeteer-extra-plugin-stealth'
import { FilterCriteria } from './config.js'

puppeteer.use(StealthPlugin())

export interface Job {
  id: string
  title: string
  company: string
  location: string
  salary?: string
  link: string
  posted: string
  description?: string
}

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:123.0) Gecko/20100101 Firefox/123.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.3.1 Safari/605.1.15'
]

function getRandomUserAgent(): string {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)]
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export async function scrapeIndeed(query: string, location: string, pages: number = 3): Promise<Job[]> {
  const browser = await puppeteer.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-zygote',
      '--disable-gpu'
    ]
  })

  const allJobs: Job[] = []

  try {
    const page = await browser.newPage()

    await page.setUserAgent(getRandomUserAgent())
    await page.setViewport({ width: 1920, height: 1080 })
    await page.setExtraHTTPHeaders({
      'Accept-Language': 'en-US,en;q=0.9'
    })

    for (let pageNum = 0; pageNum < pages; pageNum++) {
      const start = pageNum * 10
      // Added radius=50 for 50km radius
      const url = `https://ca.indeed.com/jobs?q=${encodeURIComponent(query)}&l=${encodeURIComponent(location)}&radius=50&start=${start}&fromage=1`

      console.log(`Scraping page ${pageNum + 1}: ${url}`)

      await page.goto(url, {
        waitUntil: 'networkidle2',
        timeout: 30000
      })

      await delay(2000 + Math.random() * 3000)

      const blocked = await page.$('iframe[title="reCAPTCHA"]')
      if (blocked) {
        console.error('Got blocked by CAPTCHA, stopping scrape')
        break
      }

      await page.waitForSelector('.job_seen_beacon, .jobsearch-ResultsList', { timeout: 10000 }).catch(() => null)

      const jobs = await page.evaluate(() => {
        const cards = document.querySelectorAll('.job_seen_beacon')

        return Array.from(cards).map(card => {
          const titleEl = card.querySelector('h2.jobTitle a, h2 a')
          const companyEl = card.querySelector('[data-testid="company-name"], .companyName')
          const locationEl = card.querySelector('[data-testid="text-location"], .companyLocation')
          const salaryEl = card.querySelector('.salary-snippet-container, .salaryOnly, [data-testid="attribute_snippet_testid"]')
          const dateEl = card.querySelector('.date, [data-testid="myJobsStateDate"]')
          const linkEl = card.querySelector('h2.jobTitle a, h2 a') as HTMLAnchorElement | null

          const href = linkEl?.getAttribute('href') || ''
          const jobKey = href.match(/jk=([a-f0-9]+)/)?.[1] || ''

          return {
            id: jobKey,
            title: titleEl?.textContent?.trim() || '',
            company: companyEl?.textContent?.trim() || '',
            location: locationEl?.textContent?.trim() || '',
            salary: salaryEl?.textContent?.trim() || undefined,
            link: href.startsWith('http') ? href : `https://ca.indeed.com${href}`,
            posted: dateEl?.textContent?.trim() || ''
          }
        }).filter(job => job.id && job.title)
      })

      allJobs.push(...jobs)
      console.log(`Found ${jobs.length} jobs on page ${pageNum + 1}`)

      if (pageNum < pages - 1) {
        await delay(3000 + Math.random() * 5000)
      }
    }
  } catch (err) {
    console.error('Scrape error:', err)
  } finally {
    await browser.close()
  }

  const seen = new Set<string>()
  return allJobs.filter(job => {
    if (seen.has(job.id)) return false
    seen.add(job.id)
    return true
  })
}

export function filterJobs(jobs: Job[], criteria: FilterCriteria): Job[] {
  return jobs.filter(job => {
    const text = `${job.title} ${job.company} ${job.location} ${job.description || ''}`.toLowerCase()

    const hasKeyword = criteria.keywords.length === 0 ||
      criteria.keywords.some(kw => text.includes(kw.toLowerCase()))
    if (!hasKeyword) return false

    const hasExcluded = criteria.excludeKeywords.some(kw => text.includes(kw.toLowerCase()))
    if (hasExcluded) return false

    if (criteria.remote) {
      const isRemote = text.includes('remote') || text.includes('work from home')
      if (!isRemote) return false
    }

    if (criteria.minSalary && job.salary) {
      const salaryNum = parseSalary(job.salary)
      if (salaryNum && salaryNum < criteria.minSalary) return false
    }

    if (criteria.maxSalary && job.salary) {
      const salaryNum = parseSalary(job.salary)
      if (salaryNum && salaryNum > criteria.maxSalary) return false
    }

    return true
  })
}

function parseSalary(salaryStr: string): number | null {
  const matches = salaryStr.match(/\$?([\d,]+)/g)
  if (!matches || matches.length === 0) return null

  const firstNum = matches[0].replace(/[$,]/g, '')
  let salary = parseInt(firstNum)

  if (salaryStr.toLowerCase().includes('hour') || salary < 500) {
    salary = salary * 40 * 52
  }

  return salary
}