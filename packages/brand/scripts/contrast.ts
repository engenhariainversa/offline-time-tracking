// Prints the AA contrast table (Markdown) and exits with an error if any pair fails.
// `pnpm --filter @repo/brand contrast` and paste it into docs/brand.md.
import { contrastMarkdown, contrastTable } from '../src/contrast';

console.log(contrastMarkdown());
const failed = contrastTable().filter((r) => !r.ok);
if (failed.length > 0) {
  console.error(`\n${failed.length} pair(s) below the AA minimum.`);
  process.exit(1);
}
