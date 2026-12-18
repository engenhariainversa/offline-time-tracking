import next from '@repo/eslint-config/next';

// A component package has no pages/ directory: the Next rule that looks for it does not apply here.
const config = [...next, { rules: { '@next/next/no-html-link-for-pages': 'off' } }];

export default config;
