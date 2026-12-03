# CareerPilot Job Bridge (`careerpilot-job-bridge`)

DSH Host plugin (`@local/careerpilot-job-bridge`). Bridges `job-cv-match` (`match_jobs`) or manually pasted JDs to `careerpilot-cv` by saving validated `job.json` files into `<workspaceRoot>/careerpilot/jobs/<id>/job.json`.

## What it adds

| Component | Function |
|---|---|
| `job_save` | Validates and saves a job posting into `careerpilot/jobs/<id>/job.json` (preserving `savedAt` and `status` on updates). |
| `job_list` | Lists saved jobs in `careerpilot/jobs/` sorted by `savedAt` descending. |
| `job_get` | Reads one saved job by `jobId`. |
| `cp-job-pipeline` skill | End-to-end workflow: `profile_ingest` → `match_jobs` → `job_save` → `cp-tailor` (`cv_prepare` → `cv_save` → `cv_export`). |

## Layout

```
index.js                      plugin entry (name, inject, apply)
src/store.js                  atomic careerpilot/ store + path-escape guard
src/job-schema.js             Job validation, language detection, jobId slugifier
src/skills.js                 SKILL.md loader
src/tool.js                   job_save, job_list, job_get tool contracts
skills/cp-job-pipeline/       pipeline orchestration skill
tests/job-bridge.test.mjs     unit tests (no network)
```

## Test

```sh
cd plugins/careerpilot-job-bridge
npm test
```
