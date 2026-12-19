export type CareerGuidanceAccess = {
  authenticated: boolean;
  accountActive: boolean | null;
  isAdmin: boolean | null;
  isModerator: boolean | null;
  isRecruiter: boolean | null;
  hasRecruiterAccount: boolean | null;
};

export function canReadStudentCareerGuidance(access: CareerGuidanceAccess): boolean {
  return access.authenticated
    && access.accountActive === true
    && access.isAdmin === false
    && access.isModerator === false
    && access.isRecruiter === false
    && access.hasRecruiterAccount === false;
}