// Conventional Commits 1.0 for this repo. The convention is described in CONTRIBUTING.md.

// First words that look past tense, gerund or third person but are valid imperatives.
const IMPERATIVE_EXCEPTIONS = new Set(['bring', 'embed', 'feed', 'need', 'proceed', 'seed', 'shed', 'speed', 'string']);

/**
 * Heuristic check that the subject starts with an imperative verb ("add", not "added", "adding" or "adds").
 * Words ending in "ss", "us" or "is" ("pass", "focus", "analysis") are not treated as third person.
 */
const subjectImperative = ({ subject }) => {
  if (!subject) return [true];
  const word = subject.trim().split(/\s+/)[0].toLowerCase();
  if (IMPERATIVE_EXCEPTIONS.has(word)) return [true];
  const nonImperative = /^[a-z]+(ed|ing)$/.test(word) || /^[a-z]+[^isu]s$/.test(word);
  return [
    !nonImperative,
    `subject must start with a verb in the imperative ("add", not "added", "adding" or "adds"); got "${word}"`,
  ];
};

export default {
  extends: ['@commitlint/config-conventional'],
  plugins: [{ rules: { 'subject-imperative': subjectImperative } }],
  rules: {
    'type-enum': [2, 'always', ['feat', 'fix', 'refactor', 'docs', 'test', 'build', 'ci', 'chore', 'perf', 'revert']],
    'scope-enum': [2, 'always', ['api', 'admin', 'mobile', 'contract', 'deploy', 'repo']],
    'scope-empty': [0],
    'header-max-length': [2, 'always', 72],
    'subject-full-stop': [2, 'never', '.'],
    'subject-imperative': [2, 'always'],
  },
};
