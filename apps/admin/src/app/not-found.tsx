import Link from 'next/link';
import { Button } from '@repo/ui/components/button';
import { AuthFrame } from '@/components/auth-frame';

/** Outside the shell: an unknown route or a support point that does not exist (any more). */
export default function NotFound() {
  return (
    <AuthFrame title={<h1 className="font-heading text-xl font-semibold">Page not found</h1>}>
      <p className="mb-4 text-sm text-muted-foreground">The link may be old, or the item was removed.</p>
      <Button asChild className="w-full">
        <Link href="/">Back to overview</Link>
      </Button>
    </AuthFrame>
  );
}
