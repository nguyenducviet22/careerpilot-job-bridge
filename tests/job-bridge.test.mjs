import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { apply, inject, name } from '../index.js'

function assertSubsetSchema(schema, loc = 'root') {
  assert.equal(typeof schema, 'object', `${loc} must be an object`)
  if (schema.type !== undefined) {
    assert.equal(typeof schema.type, 'string', `${loc}.type must be a single string`)
  }
  if (schema.additionalProperties !== undefined) {
    assert.equal(typeof schema.additionalProperties, 'boolean', `${loc}.additionalProperties must be boolean`)
  }
  if (schema.properties) {
    for (const [k, v] of Object.entries(schema.properties)) {
      assertSubsetSchema(v, `${loc}.properties.${k}`)
    }
  }
  if (schema.items) {
    assertSubsetSchema(schema.items, `${loc}.items`)
  }
  if (schema.oneOf) {
    assert.ok(Array.isArray(schema.oneOf) && schema.oneOf.length >= 2, `${loc}.oneOf must have >=2 branches`)
    schema.oneOf.forEach((branch, i) => assertSubsetSchema(branch, `${loc}.oneOf[${i}]`))
  }
}

function createHarness(workspaceRoot) {
  const tools = new Map()
  const skills = new Map()
  const ctx = {
    tools: { register: (def) => tools.set(def.name, def) },
    skills: { register: (skill) => skills.set(skill.name, skill) },
  }
  apply(ctx, { workspaceRoot })
  return { tools, skills }
}

test('plugin metadata and schema conformance', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'cp-bridge-'))
  try {
    assert.equal(name, 'careerpilot-job-bridge')
    assert.deepEqual(inject, ['tools', 'skills'])
    const { tools, skills } = createHarness(tmp)

    assert.deepEqual([...tools.keys()].sort(), ['job_get', 'job_list', 'job_save'])
    assert.deepEqual([...skills.keys()], ['cp-job-pipeline'])

    for (const [toolName, def] of tools) {
      assertSubsetSchema(def.parameters, `${toolName}.parameters`)
      assertSubsetSchema(def.output.schema, `${toolName}.output`)
    }
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('job_save writes valid job.json, detects vi/en, and preserves status/savedAt on update', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'cp-bridge-'))
  try {
    const { tools } = createHarness(tmp)
    const save = tools.get('job_save')
    const get = tools.get('job_get')

    const res1 = await save.execute({
      title: 'Kỹ sư Backend Node.js',
      company: 'Công ty Công nghệ Việt',
      location: 'Hồ Chí Minh',
      url: 'https://itviec.com/it-jobs/backend-nodejs-123',
      description: 'Phát triển hệ thống API với Node.js, PostgreSQL và Docker tại Hồ Chí Minh.',
      matchScore: 82,
      matchReason: 'Khớp Node.js và PostgreSQL.',
      missingMustHaves: ['Kubernetes'],
    })

    assert.equal(res1.created, true)
    assert.ok(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(res1.jobId))
    assert.equal(res1.job.language, 'vi')
    assert.equal(res1.job.status, 'saved')
    assert.equal(res1.job.matchScore, 82)
    assert.deepEqual(res1.job.missingMustHaves, ['Kubernetes'])

    const rendered = save.output.render({}, res1)
    assert.ok(Array.isArray(rendered) && rendered[0].type === 'text')

    // Simulate careerpilot-cv updating status to 'tailoring'
    const savedFile = path.join(tmp, 'careerpilot', 'jobs', res1.jobId, 'job.json')
    const stored = JSON.parse(await fs.readFile(savedFile, 'utf8'))
    stored.status = 'tailoring'
    await fs.writeFile(savedFile, JSON.stringify(stored, null, 2))

    const res2 = await save.execute({
      id: res1.jobId,
      title: 'Kỹ sư Backend Node.js',
      company: 'Công ty Công nghệ Việt',
      url: 'https://itviec.com/it-jobs/backend-nodejs-123',
      description: 'Updated full JD text in English: Build scalable backend APIs with Node.js.',
      language: 'en',
    })
    assert.equal(res2.created, false)
    assert.equal(res2.job.status, 'tailoring')
    assert.equal(res2.job.savedAt, res1.job.savedAt)
    assert.equal(res2.job.language, 'en')

    const got = await get.execute({ jobId: res1.jobId })
    assert.equal(got.found, true)
    assert.equal(got.job.id, res1.jobId)
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('job_save manual url fallback, job_list filtering, and path traversal guard', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'cp-bridge-'))
  try {
    const { tools } = createHarness(tmp)
    const save = tools.get('job_save')
    const list = tools.get('job_list')
    const get = tools.get('job_get')

    const manual = await save.execute({
      title: 'Platform Engineer',
      description: 'Manage Kubernetes clusters, Terraform, and CI/CD pipelines.',
    })
    assert.ok(manual.job.url.startsWith('manual:'))
    assert.equal(manual.job.language, 'en')

    const listedAll = await list.execute({})
    assert.equal(listedAll.jobs.length, 1)
    assert.equal(listedAll.jobs[0].id, manual.jobId)

    const listedApplied = await list.execute({ status: 'applied' })
    assert.equal(listedApplied.jobs.length, 0)

    const missing = await get.execute({ jobId: 'non-existent-job' })
    assert.equal(missing.found, false)
    assert.equal(missing.job, null)

    await assert.rejects(() => save.execute({ id: '../escape', title: 'X', description: 'Y' }), /không hợp lệ/)
    await assert.rejects(() => save.execute({ title: 'X', description: 'Y', matchScore: 150 }), /0 đến 100/)
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})
