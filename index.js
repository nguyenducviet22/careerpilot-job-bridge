/**
 * DSH Host plugin: bridge job-cv-match (or manual JD) to careerpilot-cv.
 *
 * Registers `job_save`, `job_list`, and `job_get` tools plus the
 * `cp-job-pipeline` skill, writing validated job.json files into
 * `<workspaceRoot>/careerpilot/jobs/<id>/job.json`.
 */

import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { loadSkills } from './src/skills.js'
import { createToolDefinitions } from './src/tool.js'

export const name = 'careerpilot-job-bridge'

/** `tools` registers job_save/list/get; `skills` registers cp-job-pipeline. */
export const inject = ['tools', 'skills']

const here = path.dirname(fileURLToPath(import.meta.url))

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{ workspaceRoot?: string | null }} [config]
 */
export function apply(ctx, config = {}) {
  const safeConfig = config ?? {}

  for (const skill of loadSkills(path.join(here, 'skills'), name)) {
    ctx.skills.register(skill)
  }

  for (const definition of createToolDefinitions({ config: safeConfig })) {
    ctx.tools.register(definition)
  }
}
