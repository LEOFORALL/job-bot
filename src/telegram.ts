import { Job } from './scraper.js'

const DISCORD_WEBHOOK = 'https://discord.com/api/webhooks/1456099206656950355/MLd9sOWhg1Wg0yAD3oZCawOSk83FKfQJuyH7kiWI-O1AsJRViqmQhKyLVzQpszkj0A5c'

export async function sendJobToDiscord(job: Job): Promise<boolean> {
  try {
    const embed = {
      title: `🔔 ${job.title}`,
      url: job.link,
      color: 0x00ff00,
      fields: [
        { name: '🏢 Company', value: job.company || 'Not specified', inline: true },
        { name: '📍 Location', value: job.location || 'Not specified', inline: true },
        { name: '💰 Salary', value: job.salary || 'Not specified', inline: true },
        { name: '🕐 Posted', value: job.posted || 'Recently', inline: true },
        { name: '🔗 Apply', value: `[Click here to apply](${job.link})`, inline: false }
      ]
    }

    const res = await fetch(DISCORD_WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        embeds: [embed]
      })
    })

    return res.ok
  } catch (err) {
    console.error('Failed to send Discord message:', err)
    return false
  }
}

export async function sendJobsToTelegram(jobs: Job[]): Promise<void> {
  if (!jobs.length) return

  console.log(`Sending ${jobs.length} jobs to Discord...`)

  for (const job of jobs) {
    await sendJobToDiscord(job)
    await new Promise(r => setTimeout(r, 500))
  }

  console.log('Done sending to Discord')
}

export async function sendStatusUpdate(message: string): Promise<void> {
  await fetch(DISCORD_WEBHOOK, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: `ℹ️ **Bot Status**\n${message}`
    })
  })
}

export async function sendErrorAlert(error: string): Promise<void> {
  await fetch(DISCORD_WEBHOOK, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: `⚠️ **Bot Error**\n${error}`
    })
  })
}