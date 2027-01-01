import httpClient from '@/http-client';
import type { Overview } from '@/types';

/** Days are counted in the browser's time zone. */
export async function getOverview(): Promise<Overview> {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const { data } = await httpClient.get<Overview>('/api/overview', { params: { tz } });
  return data;
}
