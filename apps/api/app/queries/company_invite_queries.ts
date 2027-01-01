import CompanyInvite from '#models/company_invite';

/** Data-access for `company_invites`. Open = not accepted and not expired. */
const open = () =>
  CompanyInvite.query().whereNull('accepted_at').where('expires_at', '>', new Date());

/** Open invites of a company, newest first. */
export function listOpenForCompany(companyId: string) {
  return open().where('company_id', companyId).orderBy('created_at', 'desc');
}

/** Open invites sent to an email address (with company preloaded), newest first. */
export function listOpenForEmail(email: string) {
  return open()
    .whereRaw('lower(email) = ?', [email.toLowerCase()])
    .preload('company')
    .orderBy('created_at', 'desc');
}

/** An open invite by its token (with company preloaded). */
export function findOpenByToken(token: string) {
  return open().where('token', token).preload('company').first();
}

export function findOpenByIdInCompany(companyId: string, inviteId: string) {
  return open().where('company_id', companyId).where('id', inviteId).first();
}

/** Makes room for a new invite to this address. */
export function deleteExpired(companyId: string, email: string) {
  return CompanyInvite.query()
    .where('company_id', companyId)
    .whereRaw('lower(email) = ?', [email.toLowerCase()])
    .whereNull('accepted_at')
    .where('expires_at', '<=', new Date())
    .delete();
}
