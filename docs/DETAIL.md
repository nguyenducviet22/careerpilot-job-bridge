# CareerPilot Job Bridge

Bridges `cv-parser-plugin` + `job-cv-match` with `careerpilot-cv`:

1. `job_save` takes a job result from `match_jobs` (or a pasted JD), generates a safe `jobId` (compatible with `careerpilot-cv`'s `assertJobId`), detects `"en"` / `"vi"` if omitted, and writes `<workspaceRoot>/careerpilot/jobs/<jobId>/job.json` atomically.
2. `job_list` and `job_get` let the agent inspect previously saved jobs.
3. The `cp-job-pipeline` skill guides the agent through `profile_ingest` → `match_jobs` → `job_save` → `cp-tailor` without calling `job-hunter-cv`.
