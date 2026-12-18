# Lessons

Errors that were not obvious, already solved, so the next agent (or person) finds them before debugging.

- **Before debugging an error**, search here: `grep -ril "<part of the message>" docs/lessons`.
- **After solving an error that was not obvious**, add a lesson in the same PR as the fix.

One file per lesson, `YYYY-MM-DD-<slug>.md` (short slug, lowercase and hyphens). Its own file, never a single
list: parallel PRs do not fight over the same file.

## Format

```markdown
# <short title: what happens>

- **Symptom:** the literal signature of the error (message, code, command, screen), so a search matches it.
- **Cause:** what was actually wrong, verified.
- **Fix:** what solved it, with file or command.
- **How to avoid:** the rule or check that catches it next time (test, CI script, line in CLAUDE.md).
- **Evidence:** observed | fixed | confirmed · card · PR/run.
```

"Confirmed" only when the fix was verified by running it (test, build, green CI). A lesson that becomes a
general rule also gets a line in `CLAUDE.md`.

Never include secrets, tokens, customer data, or machine paths and names.
