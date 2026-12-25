/**
 * Centralized typed route map for EqualDoc's 10 MVP routes.
 */
export const ROUTES = {
  home: "/",
  login: "/login",
  courses: "/courses",
  courseDetail: (courseId: string) => `/courses/${courseId}`,
  courseUpload: (courseId: string) => `/courses/${courseId}/upload`,
  courseFlags: (courseId: string) => `/courses/${courseId}/flags`,
  courseMembers: (courseId: string) => `/courses/${courseId}/members`,
  documentOverview: (courseId: string, docId: string) =>
    `/courses/${courseId}/documents/${docId}`,
  documentReview: (courseId: string, docId: string) =>
    `/courses/${courseId}/documents/${docId}/review`,
  documentRead: (courseId: string, docId: string) =>
    `/courses/${courseId}/read/${docId}`,
} as const;
