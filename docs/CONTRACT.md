# Contract: `@local/careerpilot-job-bridge`

- **Plugin ID:** `careerpilot-job-bridge`
- **Services:** `tools`, `skills`
- **Tools:** `job_save`, `job_list`, `job_get`
- **Skill:** `cp-job-pipeline`
- **Data ownership:** Reads/writes only `<workspaceRoot>/careerpilot/jobs/<jobId>/job.json`. Never touches `profile.json`, `facts.json`, `cv/`, or `job-hunter/`.
- **Schema compatibility:** Output `job.json` matches the `Job` Zod schema in `careerpilot-cv` (`id`, `url`, `title`, `company`, `location`, `description`, `language`, `matchScore`, `matchReason`, `matchedFactIds`, `missingMustHaves`, `status`, `savedAt`).
