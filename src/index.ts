import cron from 'node-cron'
import { readFileSync, writeFileSync, existsSync } from 'fs'
import { scrapeIndeed, filterJobs, Job } from './scraper.js'
import { sendJobsToTelegram, sendStatusUpdate, sendErrorAlert } from './telegram.js'
import { CONFIG } from './config.js'

const seenJobIds = new Set<string>()
const SEEN_JOBS_FILE = './seen_jobs.json'

function loadSeenJobs(): void {
  try {
    if (existsSync(SEEN_JOBS_FILE)) {
      const data = JSON.parse(readFileSync(SEEN_JOBS_FILE, 'utf-8'))
      data.forEach((id: string) => seenJobIds.add(id))
      console.log(`Loaded ${seenJobIds.size} seen jobs from file`)
    }
  } catch (err) {
    console.error('Failed to load seen jobs:', err)
  }
}

function saveSeenJobs(): void {
  try {
    writeFileSync(SEEN_JOBS_FILE, JSON.stringify([...seenJobIds]))
  } catch (err) {
    console.error('Failed to save seen jobs:', err)
  }
}

async function runScrape(): Promise<void> {
  const startTime = Date.now()
  console.log(`\n${'='.repeat(50)}`)
  console.log(`[${new Date().toISOString()}] Starting scrape...`)
  console.log(`Query: "${CONFIG.search.query}" | Location: "${CONFIG.search.location}"`)
  console.log(`${'='.repeat(50)}\n`)

  try {
    const jobs = await scrapeIndeed(CONFIG.search.query, CONFIG.search.location, 3)
    console.log(`\nTotal jobs scraped: ${jobs.length}`)

    const filtered = filterJobs(jobs, CONFIG.filters)
    console.log(`Jobs after filtering: ${filtered.length}`)

    const newJobs = filtered.filter(job => !seenJobIds.has(job.id))
    console.log(`New jobs: ${newJobs.length}`)

    if (newJobs.length > 0) {
      newJobs.forEach(job => seenJobIds.add(job.id))
      saveSeenJobs()

      await sendJobsToTelegram(newJobs)

      console.log(`\n✅ Sent ${newJobs.length} new jobs to Telegram`)
    } else {
      console.log('\n📭 No new jobs found this round')
    }

    const duration = ((Date.now() - startTime) / 1000).toFixed(1)
    console.log(`\nScrape completed in ${duration}s`)
    console.log(`Total unique jobs seen: ${seenJobIds.size}`)

  } catch (err) {
    const error = err instanceof Error ? err.message : String(err)
    console.error('\n❌ Scrape failed:', error)

    await sendErrorAlert(`Scrape failed: ${error}`)
  }
}

async function main(): Promise<void> {
  console.log(`
╔═══════════════════════════════════════════════════╗
║           Indeed Job Scraper Bot                  ║
╠═══════════════════════════════════════════════════╣
║  Query: ${CONFIG.search.query.padEnd(40)}║
║  Location: ${CONFIG.search.location.padEnd(38)}║
║  Interval: Every ${CONFIG.scrapeIntervalMinutes} minutes${' '.repeat(24)}║
╚═══════════════════════════════════════════════════╝
`)

  loadSeenJobs()

  await sendStatusUpdate(
    `Bot started!\n\n` +
    `🔍 Query: ${CONFIG.search.query}\n` +
    `📍 Location: ${CONFIG.search.location}\n` +
    `⏰ Interval: ${CONFIG.scrapeIntervalMinutes} minutes\n` +
    `📋 Filters: ${CONFIG.filters.keywords.slice(0, 5).join(', ')}...`
  )

  await runScrape()

  const cronExpression = `*/${CONFIG.scrapeIntervalMinutes} * * * *`
  console.log(`\nScheduled cron: ${cronExpression}`)

  cron.schedule(cronExpression, () => {
    runScrape()
  })

  console.log('\n🚀 Bot is running. Press Ctrl+C to stop.\n')
}

process.on('SIGINT', () => {
  console.log('\n\nShutting down...')
  saveSeenJobs()
  process.exit(0)
})

process.on('SIGTERM', () => {
  console.log('\n\nShutting down...')
  saveSeenJobs()
  process.exit(0)
})

main().catch(err => {
  console.error('Fatal error:', err)
  process.exit(1)
})