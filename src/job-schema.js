import crypto from 'node:crypto'

export const JOB_STATUSES = ['saved', 'tailoring', 'ready', 'applied', 'dismissed']
export const LANGUAGES = ['en', 'vi']

/**
 * Lowercase, strip Vietnamese/Latin diacritics, and collapse non-alphanumerics to `-`.
 * @param {string} value
 * @returns {string}
 */
export function slugify(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Validate a jobId against careerpilot-cv's path safety contract.
 * @param {string} jobId
 * @returns {string}
 */
export function assertJobId(jobId) {
  if (
    typeof jobId !== 'string' ||
    !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(jobId) ||
    jobId === '.' ||
    jobId === '..'
  ) {
    throw new Error('`id` không hợp lệ: chỉ dùng chữ, số, `.`, `_`, `-` (1–128 ký tự).')
  }
  return jobId
}

/**
 * Build a deterministic, path-safe jobId from company, title, and url/description.
 * @param {{ title: string, company: string, url?: string }} input
 * @returns {string}
 */
export function makeJobId({ title, company, url }) {
  const base = slugify(`${company ? `${company}-` : ''}${title}`).slice(0, 48) || 'job'
  const hashSeed = url && !url.startsWith('manual:') ? url : `${company}|${title}`
  const suffix = crypto.createHash('sha1').update(hashSeed).digest('hex').slice(0, 6)
  return assertJobId(`${base}-${suffix}`)
}

/**
 * Detect whether a job description is predominantly Vietnamese or English.
 * @param {string} text
 * @returns {'en' | 'vi'}
 */
export function detectLanguage(text) {
  const sample = String(text ?? '')
  const viChars = sample.match(/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/gi)
  return (viChars?.length ?? 0) >= 6 ? 'vi' : 'en'
}

function requireNonEmptyString(value, field, max = 500) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`Thiếu hoặc rỗng trường bắt buộc \`${field}\`.`)
  }
  const trimmed = value.trim()
  if (trimmed.length > max) {
    throw new Error(`Trường \`${field}\` vượt quá ${max} ký tự.`)
  }
  return trimmed
}

function optionalString(value, field, max = 500) {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') throw new Error(`Trường \`${field}\` phải là chuỗi.`)
  const trimmed = value.trim()
  if (trimmed.length === 0) return null
  if (trimmed.length > max) throw new Error(`Trường \`${field}\` vượt quá ${max} ký tự.`)
  return trimmed
}

function optionalStringArray(value, field, maxItems = 50) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw new Error(`Trường \`${field}\` phải là mảng chuỗi.`)
  if (value.length > maxItems) throw new Error(`Trường \`${field}\` tối đa ${maxItems} phần tử.`)
  return value.map((item) => {
    if (typeof item !== 'string' || item.trim().length === 0) {
      throw new Error(`Mỗi phần tử trong \`${field}\` phải là chuỗi khác rỗng.`)
    }
    return item.trim()
  })
}

/**
 * Normalize and validate input into a `careerpilot/jobs/<id>/job.json` record.
 * @param {Record<string, unknown>} raw
 * @param {Record<string, unknown> | null} [existing]
 */
export function buildJobRecord(raw, existing = null) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Tham số không hợp lệ: cần một object.')
  }

  const title = requireNonEmptyString(raw.title, 'title', 200)
  const description = requireNonEmptyString(raw.description, 'description', 100_000)
  const company = optionalString(raw.company, 'company', 200) ?? ''
  const location = optionalString(raw.location, 'location', 200)

  let url = optionalString(raw.url, 'url', 2000)
  if (!url) {
    const manualHash = crypto.createHash('sha1').update(`${company}|${title}|${description.slice(0, 200)}`).digest('hex').slice(0, 10)
    url = `manual:${manualHash}`
  }

  const id = raw.id !== undefined && raw.id !== null && String(raw.id).trim() !== ''
    ? assertJobId(String(raw.id).trim())
    : makeJobId({ title, company, url })

  let language = raw.language
  if (language === undefined || language === null || language === '') {
    language = detectLanguage(`${title}\n${description}`)
  } else if (!LANGUAGES.includes(String(language))) {
    throw new Error('`language` chỉ nhận `"en"` hoặc `"vi"`.')
  }

  let matchScore = null
  if (raw.matchScore !== undefined && raw.matchScore !== null) {
    if (typeof raw.matchScore !== 'number' || !Number.isInteger(raw.matchScore) || raw.matchScore < 0 || raw.matchScore > 100) {
      throw new Error('`matchScore` phải là số nguyên từ 0 đến 100.')
    }
    matchScore = raw.matchScore
  }

  const matchReason = optionalString(raw.matchReason, 'matchReason', 4000)
  const matchedFactIds = optionalStringArray(raw.matchedFactIds, 'matchedFactIds', 100)
  const missingMustHaves = optionalStringArray(raw.missingMustHaves, 'missingMustHaves', 50)

  let status = 'saved'
  if (raw.status !== undefined && raw.status !== null) {
    if (!JOB_STATUSES.includes(String(raw.status))) {
      throw new Error(`\`status\` phải là một trong: ${JOB_STATUSES.join(', ')}.`)
    }
    status = String(raw.status)
  } else if (existing && typeof existing.status === 'string' && JOB_STATUSES.includes(existing.status)) {
    status = existing.status
  }

  const savedAt = existing && typeof existing.savedAt === 'string'
    ? existing.savedAt
    : new Date().toISOString()

  return {
    id,
    url,
    title,
    company,
    location,
    description,
    language: /** @type {'en' | 'vi'} */ (language),
    matchScore,
    matchReason,
    matchedFactIds,
    missingMustHaves,
    status,
    savedAt,
  }
}

/** @param {string} jobId */
export const jobPath = (jobId) => `jobs/${jobId}/job.json`
