# Decisions

Product and architecture decisions taken during the work, so nobody reopens the discussion or undoes a choice
without knowing why. The agent picks the simplest path aligned with the repo, records it here and moves on;
it only stops for a new product decision (see `CLAUDE.md`).

One file per card: `docs/decisions/<CARD>-<slug>.md` (no card: `YYYY-MM-DD-<slug>.md`). No global numbering:
two stories in parallel write different files and the merge never conflicts or renumbers.

## Format

```markdown
# Decisions — <CARD>

## YYYY-MM-DD — <story title>

- **<the decision in one sentence>.** Options considered, the choice and why; precedent, if any.
- **<another decision>.** ...
```

- Bulleted, not numbered. To cite another decision: file + bold title (`<CARD>, **<title>**`).
- The card got more work: a new dated section in the same file.
- A decision that revises another says which one it replaces; the old file is not edited.
- Summarize the same decisions in the PR description ("Decisions taken").
