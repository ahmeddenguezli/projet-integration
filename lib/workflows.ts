import { ApplicationStatus, RequestStatus } from "@prisma/client";

const requestTransitions: Record<RequestStatus, RequestStatus[]> = {
  PENDING: [RequestStatus.IN_REVIEW, RequestStatus.APPROVED, RequestStatus.REJECTED, RequestStatus.NEEDS_INFO],
  IN_REVIEW: [RequestStatus.APPROVED, RequestStatus.REJECTED, RequestStatus.NEEDS_INFO],
  NEEDS_INFO: [RequestStatus.IN_REVIEW, RequestStatus.APPROVED, RequestStatus.REJECTED],
  APPROVED: [],
  REJECTED: [],
};

const applicationTransitions: Record<ApplicationStatus, ApplicationStatus[]> = {
  SUBMITTED: [ApplicationStatus.IN_REVIEW, ApplicationStatus.ACCEPTED, ApplicationStatus.REJECTED],
  IN_REVIEW: [ApplicationStatus.ACCEPTED, ApplicationStatus.REJECTED],
  ACCEPTED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

export function canTransitionRequest(current: RequestStatus, next: RequestStatus) {
  return requestTransitions[current].includes(next);
}

export function canTransitionApplication(
  current: ApplicationStatus,
  next: ApplicationStatus,
) {
  return applicationTransitions[current].includes(next);
}
