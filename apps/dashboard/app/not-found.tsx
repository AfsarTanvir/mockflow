import Link from 'next/link';
import { Compass } from 'lucide-react';
import { AuthFrame } from '@/components/auth/auth-frame';
import { AuthHeading, authLinkClass } from '@/components/auth/auth-heading';

export default function NotFound() {
  return (
    <AuthFrame>
      <AuthHeading icon={Compass} title="This page doesn't exist">
        The address may be wrong, or the page was moved or deleted.
      </AuthHeading>
      <Link href="/" className={`text-sm ${authLinkClass}`}>
        Go to the start page
      </Link>
    </AuthFrame>
  );
}
