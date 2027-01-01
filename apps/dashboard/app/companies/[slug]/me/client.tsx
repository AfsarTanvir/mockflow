'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut, Plus, Trash2 } from 'lucide-react';

import { useMyCompanies } from '@/query/companies';
import {
  useLeaveProfile,
  useMyProfile,
  useUpdateProfile,
  useUploadProfileAvatar,
} from '@/query/profiles';
import { notify } from '@/lib/notify';
import { useConfirm } from '@/providers/ConfirmProvider';
import { AvatarUploader } from '@/components/dashboard/avatar-uploader';
import { CompanyPage } from '@/components/dashboard/company-page';
import { SettingsSection } from '@/components/layout/page';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { MyCompanyMembership, ProfileLink, ProfileVisibility } from '@/types';

export default function CompanyProfileClient({ slug }: { slug: string }) {
  const { data: memberships = [], isLoading: membershipsLoading } = useMyCompanies();
  const membership = memberships.find((m) => m.company.slug === slug);
  const companyId = membership?.company.id ?? '';
  const profileId = membership?.profile.id ?? '';

  const { data: profile, isLoading: profileLoading } = useMyProfile(companyId);
  const { mutate: save, isPending: saving } = useUpdateProfile(profileId, companyId);
  const { mutate: uploadAvatar, isPending: uploadingAvatar } = useUploadProfileAvatar(
    profileId,
    companyId
  );

  const [displayName, setDisplayName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState('');
  const [visibility, setVisibility] = useState<ProfileVisibility>('company_member_only');
  const [links, setLinks] = useState<ProfileLink[]>([]);
  const [saved, setSaved] = useState(false);

  // Hydrate the form once per profile load — re-running on every refetch (e.g.
  // after an avatar upload invalidates the cache) would clobber in-progress edits.
  const hydratedId = useRef<string | null>(null);
  useEffect(() => {
    if (!profile || hydratedId.current === profile.id) return;
    hydratedId.current = profile.id;
    setDisplayName(profile.displayName ?? '');
    setJobTitle(profile.jobTitle ?? '');
    setDepartment(profile.department ?? '');
    setPhone(profile.phone ?? '');
    setBio(profile.bio ?? '');
    setVisibility(profile.visibility ?? 'company_member_only');
    setLinks(profile.links ?? []);
  }, [profile]);

  function touch() {
    setSaved(false);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (displayName.trim().length < 1) return;
    save(
      {
        displayName: displayName.trim(),
        jobTitle: jobTitle.trim() || null,
        department: department.trim() || null,
        phone: phone.trim() || null,
        bio: bio.trim() || null,
        visibility,
        links: links.filter((l) => l.label.trim() && l.url.trim()),
      },
      { onSuccess: () => setSaved(true) }
    );
  }

  const loading = membershipsLoading || (!!companyId && profileLoading);

  return (
    <CompanyPage slug={slug}>
      <div className="space-y-6">
        <SettingsSection
          title="Picture"
          description="Your picture in this company. Without one, your initials are shown."
        >
          <AvatarUploader
            currentUrl={profile?.avatarUrl ?? membership?.profile.avatarUrl ?? null}
            name={displayName || membership?.profile.displayName || ''}
            isPending={uploadingAvatar || saving}
            onUploadFile={(file) => uploadAvatar(file)}
            onSetUrl={(url) => save({ avatarUrl: url })}
            onRemove={() => save({ avatarUrl: null })}
          />
        </SettingsSection>

        <SettingsSection
          title="Details"
          description="What the people in this company see about you."
        >
          {loading ? (
            <div className="space-y-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-full" />
              ))}
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="displayName">Display name</Label>
                <Input
                  id="displayName"
                  value={displayName}
                  maxLength={120}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    touch();
                  }}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="jobTitle">Job title</Label>
                  <Input
                    id="jobTitle"
                    value={jobTitle}
                    maxLength={120}
                    onChange={(e) => {
                      setJobTitle(e.target.value);
                      touch();
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="department">Department</Label>
                  <Input
                    id="department"
                    value={department}
                    maxLength={80}
                    onChange={(e) => {
                      setDepartment(e.target.value);
                      touch();
                    }}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone</Label>
                  <Input
                    id="phone"
                    value={phone}
                    maxLength={40}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      touch();
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="visibility">Visibility</Label>
                  <Select
                    id="visibility"
                    className="w-full"
                    value={visibility}
                    onChange={(e) => {
                      setVisibility(e.target.value as ProfileVisibility);
                      touch();
                    }}
                  >
                    <option value="company_member_only">Company members only</option>
                    <option value="public">Public</option>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="bio">Bio</Label>
                <Textarea
                  id="bio"
                  className="min-h-24"
                  value={bio}
                  maxLength={2000}
                  onChange={(e) => {
                    setBio(e.target.value);
                    touch();
                  }}
                />
              </div>

              <div className="space-y-2">
                <Label>Links</Label>
                {links.map((link, i) => (
                  <div key={i} className="flex gap-2">
                    <Input
                      placeholder="Label"
                      value={link.label}
                      onChange={(e) => {
                        const next = [...links];
                        next[i] = { ...next[i], label: e.target.value };
                        setLinks(next);
                        touch();
                      }}
                    />
                    <Input
                      placeholder="https://…"
                      value={link.url}
                      onChange={(e) => {
                        const next = [...links];
                        next[i] = { ...next[i], url: e.target.value };
                        setLinks(next);
                        touch();
                      }}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Remove link"
                      onClick={() => {
                        setLinks(links.filter((_, j) => j !== i));
                        touch();
                      }}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                ))}
                {links.length < 20 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setLinks([...links, { label: '', url: '' }]);
                      touch();
                    }}
                  >
                    <Plus className="size-3.5" />
                    Add link
                  </Button>
                )}
              </div>

              <div className="flex items-center justify-end gap-3">
                {saved && (
                  <span role="status" className="text-success text-sm">
                    Saved
                  </span>
                )}
                <Button type="submit" disabled={saving || displayName.trim().length < 1}>
                  {saving ? 'Saving…' : 'Save profile'}
                </Button>
              </div>
            </form>
          )}
        </SettingsSection>

        {membership && <LeaveCompany membership={membership} />}
      </div>
    </CompanyPage>
  );
}

function LeaveCompany({ membership: { company, profile } }: { membership: MyCompanyMembership }) {
  const router = useRouter();
  const confirm = useConfirm();
  const { mutate: leave, isPending, isSuccess } = useLeaveProfile();

  async function handleLeave() {
    const ok = await confirm({
      title: `Leave ${company.name}?`,
      description:
        'You lose access to the company and are taken out of all its teams. To come back you need a new invite.',
      confirmText: 'Leave',
      destructive: true,
    });
    if (!ok) return;
    leave(profile.id, {
      onSuccess: () => {
        notify(`You left ${company.name}`);
        router.push('/dashboard');
      },
    });
  }

  return (
    <SettingsSection
      tone="danger"
      title="Leave this company"
      description="Projects of your own stay yours. Team projects stay with their team."
    >
      {profile.role === 'owner' ? (
        <p className="text-muted-foreground text-sm">
          A company always has an owner. To leave, first choose “Make owner” next to someone else on
          the{' '}
          <Link
            href={`/companies/${company.slug}/members`}
            className="text-primary font-medium hover:underline"
          >
            Members page
          </Link>
          .
        </p>
      ) : (
        <Button variant="destructive" onClick={handleLeave} disabled={isPending || isSuccess}>
          <LogOut /> {isPending || isSuccess ? 'Leaving…' : 'Leave company'}
        </Button>
      )}
    </SettingsSection>
  );
}
