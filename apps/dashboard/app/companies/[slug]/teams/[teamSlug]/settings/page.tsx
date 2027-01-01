import TeamSettingsClient from './client';

export default async function TeamSettingsPage({
  params,
}: {
  params: Promise<{ slug: string; teamSlug: string }>;
}) {
  const { slug, teamSlug } = await params;
  return <TeamSettingsClient slug={slug} teamSlug={teamSlug} />;
}
