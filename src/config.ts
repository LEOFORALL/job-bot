import { config } from 'dotenv'
config()

export interface FilterCriteria {
  keywords: string[]
  excludeKeywords: string[]
  minSalary?: number
  maxSalary?: number
  remote?: boolean
}

export const CONFIG = {
  telegram: {
    botToken: process.env.TELEGRAM_BOT_TOKEN!,
    channelId: process.env.TELEGRAM_CHANNEL_ID!
  },
  search: {
    query: process.env.SEARCH_QUERY || 'part time evening',
    location: process.env.SEARCH_LOCATION || 'Ottawa, ON'
  },
  scrapeIntervalMinutes: parseInt(process.env.SCRAPE_INTERVAL_MINUTES || '60'),

  filters: {
    keywords: [
      'evening',
      'night',
      'afternoon',
      'part time',
      'part-time',
      'flexible',
      'after school',
      'weekend',
      '5pm',
      '6pm',
      '4pm',
      'closing',
      'night shift',
      'pm shift'
    ],
    excludeKeywords: [
      'morning only',
      '9am-5pm',
      '9-5',
      'daytime only',
      'morning shift only',
      'full time',
      'manager',
      'supervisor',
      '5+ years'
    ],
    minSalary: undefined,
    remote: false
  } as FilterCriteria
}

if (!CONFIG.telegram.botToken) {
  throw new Error('TELEGRAM_BOT_TOKEN is required')
}
if (!CONFIG.telegram.channelId) {
  throw new Error('TELEGRAM_CHANNEL_ID is required')
}