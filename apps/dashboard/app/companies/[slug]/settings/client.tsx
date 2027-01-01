'use client';

import { useEffect, useRef, useState } from 'react';
import { Settings } from 'lucide-react';

import { useMyCompanies, useUpdateCompany, useUploadCompanyAvatar } from '@/query/companies';
import { AvatarUploader } from '@/components/dashboard/avatar-uploader';
import { CompanyPage } from '@/components/dashboard/company-page';
import { SettingsSection } from '@/components/layout/page';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

/**
 * Company settings — the COMPANY's name + logo/avatar (distinct from your
 * personal profile avatar at /companies/[slug]/me). Owner/admin only.
 */
export default function CompanySettingsClient({ slug }: { slug: string }) {
  const { data: memberships = [] } = useMyCompanies();
  const membership = memberships.find((m) => m.company.slug === slug);
  const companyId = membership?.company.id ?? '';
  const role = membership?.profile.role;
  const isAdmin = role === 'owner' || role === 'admin';

  const { mutate: updateCompany, isPending: saving } = useUpdateCompany(companyId, slug);
  const { mutate: uploadAvatar, isPending: uploadingAvatar } = useUploadCompanyAvatar(
    companyId,
    slug
  );

  const [name, setName] = useState('');
  const [saved, setSaved] = useState(false);
  const hydrated = useRef(false);
  useEffect(() => {
    if (!membership || hydrated.current) return;
    hydrated.current = true;
    setName(membership.company.name);
  }, [membership]);

  if (membership && !isAdmin) {
    return (
      <CompanyPage slug={slug}>
        <EmptyState
          icon={Settings}
          title="Owners and admins only"
          description="You can still edit your own profile in this company."
        />
      </CompanyPage>
    );
  }

  function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) return;
    updateCompany({ name: name.trim() }, { onSuccess: () => setSaved(true) });
  }

  const logoUrl = membership?.company.logoUrl ?? membership?.company.avatarUrl ?? null;

  return (
    <CompanyPage slug={slug}>
      <div className="space-y-6">
        <SettingsSection
          title="Logo"
          description="Everyone in the company sees it, in the company switcher too."
        >
          <AvatarUploader
            currentUrl={logoUrl}
            name={membership?.company.name || ''}
            isPending={uploadingAvatar || saving}
            onUploadFile={(file) => uploadAvatar(file)}
            onSetUrl={(url) => updateCompany({ avatarUrl: url })}
            onRemove={() => updateCompany({ avatarUrl: null })}
          />
        </SettingsSection>

        <SettingsSection
          title="Name"
          description="How the company is called everywhere in MockFlow."
        >
          <form onSubmit={handleSaveName} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="companyName">Name</Label>
              <Input
                id="companyName"
                value={name}
                maxLength={120}
                onChange={(e) => {
                  setName(e.target.value);
                  setSaved(false);
                }}
              />
            </div>
            <div className="flex items-center justify-end gap-3">
              {saved && (
                <span role="status" className="text-success text-sm">
                  Saved
                </span>
              )}
              <Button type="submit" disabled={saving || name.trim().length < 2}>
                {saving ? 'Saving…' : 'Save name'}
              </Button>
            </div>
          </form>
        </SettingsSection>
      </div>
    </CompanyPage>
  );
}
