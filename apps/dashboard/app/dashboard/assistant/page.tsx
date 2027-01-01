import type { Metadata } from 'next';
import AssistantClient from './client';

export const metadata: Metadata = { title: 'AI assistant - MockFlow' };

export default function AssistantPage() {
  return <AssistantClient />;
}
