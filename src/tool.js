import { createStore } from './store.js'
import { assertJobId, buildJobRecord, jobPath, JOB_STATUSES, LANGUAGES } from './job-schema.js'

const nullableStringSchema = {
  oneOf: [{ type: 'string' }, { type: 'null' }],
}

const nullableIntSchema = {
  oneOf: [{ type: 'integer' }, { type: 'null' }],
}

export const jobObjectSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'id',
    'url',
    'title',
    'company',
    'location',
    'description',
    'language',
    'matchScore',
    'matchReason',
    'matchedFactIds',
    'missingMustHaves',
    'status',
    'savedAt',
  ],
  properties: {
    id: { type: 'string' },
    url: { type: 'string' },
    title: { type: 'string' },
    company: { type: 'string' },
    location: nullableStringSchema,
    description: { type: 'string' },
    language: { type: 'string', enum: LANGUAGES },
    matchScore: nullableIntSchema,
    matchReason: nullableStringSchema,
    matchedFactIds: { type: 'array', items: { type: 'string' } },
    missingMustHaves: { type: 'array', items: { type: 'string' } },
    status: { type: 'string', enum: JOB_STATUSES },
    savedAt: { type: 'string' },
  },
}

export const saveJobParameterSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'description'],
  properties: {
    id: {
      type: 'string',
      description: 'Optional custom jobId (alphanumeric, `.`, `_`, `-`). Auto-generated from company/title/url if omitted.',
    },
    title: {
      type: 'string',
      description: 'Job title, e.g. "Senior Backend Engineer".',
    },
    company: {
      type: 'string',
      description: 'Company name (optional, defaults to empty string).',
    },
    url: {
      type: 'string',
      description: 'Canonical job posting URL (optional; defaults to a manual:<hash> URI).',
    },
    location: {
      type: 'string',
      description: 'Job location, e.g. "Ho Chi Minh" or "Remote".',
    },
    description: {
      type: 'string',
      description: 'Full job description text (or excerpt from match_jobs).',
    },
    language: {
      type: 'string',
      enum: LANGUAGES,
      description: 'Target CV language ("en" or "vi"). Auto-detected from description if omitted.',
    },
    matchScore: {
      type: 'integer',
      description: 'Optional match score (0-100) from match_jobs.',
    },
    matchReason: {
      type: 'string',
      description: 'Optional explanation of why the job matched.',
    },
    matchedFactIds: {
      type: 'array',
      items: { type: 'string' },
      description: 'Optional confirmed fact IDs that match this job.',
    },
    missingMustHaves: {
      type: 'array',
      items: { type: 'string' },
      description: 'Optional missing skills/requirements (e.g. missingSkills from match_jobs).',
    },
    status: {
      type: 'string',
      enum: JOB_STATUSES,
      description: 'Optional job status override. Defaults to "saved".',
    },
  },
}

export const saveJobOutputSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['jobId', 'path', 'created', 'job'],
  properties: {
    jobId: { type: 'string' },
    path: { type: 'string' },
    created: { type: 'boolean' },
    job: jobObjectSchema,
  },
}

export const listJobsParameterSchema = {
  type: 'object',
  additionalProperties: false,
  required: [],
  properties: {
    status: {
      type: 'string',
      enum: JOB_STATUSES,
      description: 'Optional filter by job status.',
    },
  },
}

export const listJobsOutputSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['jobs'],
  properties: {
    jobs: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'title', 'company', 'location', 'language', 'matchScore', 'status', 'savedAt', 'url'],
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          company: { type: 'string' },
          location: nullableStringSchema,
          language: { type: 'string', enum: LANGUAGES },
          matchScore: nullableIntSchema,
          status: { type: 'string', enum: JOB_STATUSES },
          savedAt: { type: 'string' },
          url: { type: 'string' },
        },
      },
    },
  },
}

export const getJobParameterSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['jobId'],
  properties: {
    jobId: {
      type: 'string',
      description: 'Saved job identifier under careerpilot/jobs/<jobId>/job.json.',
    },
  },
}

export const getJobOutputSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['found', 'job'],
  properties: {
    found: { type: 'boolean' },
    job: {
      oneOf: [jobObjectSchema, { type: 'null' }],
    },
  },
}

function renderSave(_args, value) {
  const j = value.job
  const scorePart = j.matchScore === null ? '' : ` (${j.matchScore}/100)`
  const verb = value.created ? 'Đã lưu job mới' : 'Đã cập nhật job'
  return [
    {
      type: 'text',
      text: `${verb}: \`${value.jobId}\` — ${j.title}${j.company ? ` @ ${j.company}` : ''}${scorePart} [${j.language}, ${j.status}]\nFile: ${value.path}`,
    },
  ]
}

function renderList(_args, value) {
  if (value.jobs.length === 0) {
    return [{ type: 'text', text: 'Chưa có job nào được lưu trong careerpilot/jobs/.' }]
  }
  const lines = value.jobs.map((j) => {
    const score = j.matchScore === null ? '' : ` · ${j.matchScore}/100`
    const comp = j.company ? ` @ ${j.company}` : ''
    return `- \`${j.id}\`: ${j.title}${comp}${score} [${j.status}, ${j.language}]`
  })
  return [{ type: 'text', text: lines.join('\n') }]
}

function renderGet(_args, value) {
  if (!value.found || !value.job) {
    return [{ type: 'text', text: 'Không tìm thấy job tương ứng trong careerpilot/jobs/.' }]
  }
  const j = value.job
  return [
    {
      type: 'text',
      text: `\`${j.id}\` — ${j.title}${j.company ? ` @ ${j.company}` : ''} [${j.status}, ${j.language}]\nURL: ${j.url}`,
    },
  ]
}

/**
 * Build tool definitions bound to plugin config.
 * @param {{ config?: { workspaceRoot?: string | null } }} [options]
 */
export function createToolDefinitions({ config = {} } = {}) {
  return [
    {
      name: 'job_save',
      description:
        'Save a job posting (from match_jobs or pasted JD text) into careerpilot/jobs/<id>/job.json '
        + 'using the exact schema required by careerpilot-cv.',
      parameters: saveJobParameterSchema,
      output: { schema: saveJobOutputSchema, render: renderSave },
      async execute(args, exec) {
        exec?.signal?.throwIfAborted?.()
        const store = createStore(config, exec)

        const candidate = buildJobRecord(args)
        const rel = jobPath(candidate.id)
        const existing = await store.readJson(rel, null)
        const job = existing ? buildJobRecord(args, existing) : candidate

        await store.writeJson(rel, job)
        return {
          jobId: job.id,
          path: store.abs(rel),
          created: existing === null,
          job,
        }
      },
    },
    {
      name: 'job_list',
      description: 'List saved jobs in careerpilot/jobs/ with their id, title, company, score and status.',
      parameters: listJobsParameterSchema,
      output: { schema: listJobsOutputSchema, render: renderList },
      async execute(args, exec) {
        exec?.signal?.throwIfAborted?.()
        const store = createStore(config, exec)
        const filterStatus = args?.status
        if (filterStatus !== undefined && !JOB_STATUSES.includes(filterStatus)) {
          throw new Error(`\`status\` phải là một trong: ${JOB_STATUSES.join(', ')}.`)
        }

        const dirs = await store.listDirs('jobs')
        const jobs = []
        for (const dir of dirs) {
          const j = await store.readJson(jobPath(dir), null)
          if (!j) continue
          if (filterStatus && j.status !== filterStatus) continue
          jobs.push({
            id: j.id,
            title: j.title,
            company: j.company ?? '',
            location: j.location ?? null,
            language: j.language,
            matchScore: j.matchScore ?? null,
            status: j.status,
            savedAt: j.savedAt,
            url: j.url,
          })
        }
        jobs.sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)))
        return { jobs }
      },
    },
    {
      name: 'job_get',
      description: 'Read one saved job from careerpilot/jobs/<jobId>/job.json.',
      parameters: getJobParameterSchema,
      output: { schema: getJobOutputSchema, render: renderGet },
      async execute(args, exec) {
        exec?.signal?.throwIfAborted?.()
        const jobId = assertJobId(args?.jobId)
        const store = createStore(config, exec)
        const job = await store.readJson(jobPath(jobId), null)
        return {
          found: job !== null,
          job,
        }
      },
    },
  ]
}
