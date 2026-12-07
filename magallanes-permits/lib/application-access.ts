type Application = { applicant_id?: string | null };
export function canViewApplication(role: string, userId: string | undefined, application: Application): boolean {
  return role !== 'client' || (!!userId && application.applicant_id === userId);
}