
const API_BASE_URL = (
  import.meta.env["VITE_API_URL"] || "http://localhost:8000"
).replace(/\/+$/, "");

export const TOKEN_STORAGE_KEY = "jfet-auth-token";

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  role: "student" | "faculty" | "admin";
  name: string;
  user_id: string;
}

export interface CurrentUserResponse {
  id: string;
  name: string;
  email: string;
  role: "student" | "faculty" | "admin";
}

// ----------------- COURSE & LEARNING TYPES -----------------

export interface BackendLesson {
  id: string;
  module_id: string;
  title: string;
  content?: string | null;
  duration_minutes: number;
  order_index: number;
  media_asset_id?: string | null;
}

export interface BackendModule {
  id: string;
  course_id: string;
  title: string;
  description?: string | null;
  order_index: number;
  lessons: BackendLesson[];
}

export interface AdminStudent {
  id: string;
  name: string;
  email: string;
}

export interface BackendCourse {
  id: string;
  creator_id: string;
  permission_id: string;
  title: string;
  slug: string;
  description?: string | null;
  category: string;
  level: string;
  thumbnail_url?: string | null;
  status: string;
  faculty_reviewer_id?: string | null;
  review_remarks?: string | null;
  created_at: string;
  updated_at: string;
  modules: BackendModule[];
  has_versioned_lessons?: boolean;
}

export interface BackendEnrollment {
  id: string;
  student_id: string;
  course_id: string;
  enrolled_at: string;
  completed_at?: string | null;
}

export interface BackendCourseProgress {
  course_id: string;
  total_lessons: number;
  completed_lessons: number;
  progress_percentage: number;
  is_course_completed: boolean;
  completed_lesson_ids: string[];
  is_quiz_passed: boolean;
}

export interface BackendLessonProgress {
  id: string;
  student_id: string;
  lesson_id: string;
  is_completed: boolean;
  completed_at?: string | null;
}

export interface BackendQuizQuestion {
  id: string;
  question_text: string;
  options: string[];
  order_index: number;
}

export interface BackendQuiz {
  id: string;
  course_id: string;
  title: string;
  passing_score_percentage: number;
  questions: BackendQuizQuestion[];
}

export interface BackendQuizAttempt {
  id: string;
  quiz_id: string;
  student_id: string;
  total_questions: number;
  correct_answers: number;
  score_percentage: number;
  passed: boolean;
  passing_score_percentage: number;
  attempted_at: string;
}

// ----------------- CREATOR COURSE UPDATE TYPES -----------------

export interface BackendLessonUpdate {
  title: string;
  content?: string | null;
  duration_minutes: number;
  order_index: number;
  media_asset_id?: string | null;
}

export interface BackendModuleUpdate {
  title: string;
  description?: string | null;
  order_index: number;
  lessons: BackendLessonUpdate[];
}

export interface BackendCourseUpdateRequest {
  title?: string;
  description?: string;
  category?: string;
  level?: string;
  thumbnail_url?: string;
  modules?: BackendModuleUpdate[];
}

// ----------------- COURSE RESUBMISSION TYPES -----------------

export interface CourseResubmissionPayload {
  faculty_email?: string;
  student_message?: string;
}

export interface CourseResubmissionResponse {
  course_id: string;
  status: string;
  ai_job_id: string;
  message: string;
}

// ----------------- QUIZ MANAGEMENT TYPES -----------------

export interface BackendQuizManageQuestion {
  question_text: string;
  options: string[];
  correct_option_index: number;
  order_index: number;
}

export interface BackendQuizManageRequest {
  title: string;
  passing_score_percentage: number;
  questions: BackendQuizManageQuestion[];
}

export interface BackendQuizManageResponse {
  id: string;
  course_id: string;
  title: string;
  passing_score_percentage: number;
  questions: {
    id: string;
    question_text: string;
    options: string[];
    correct_option_index: number;
    order_index: number;
  }[];
}

// ----------------- API ERROR -----------------

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const unauthorizedListeners = new Set<() => void>();

export function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized(): void {
  for (const listener of unauthorizedListeners) {
    try {
      listener();
    } catch {
      // Ignore listener errors so auth state cleanup still completes.
    }
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers = new Headers(options.headers);

  if (options.body && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const effectiveToken = token !== undefined ? token : getStoredToken();

  if (effectiveToken) {
    headers.set("Authorization", `Bearer ${effectiveToken}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;

    try {
      const data: unknown = await response.json();

      if (data && typeof data === "object" && "detail" in data) {
        const detail = data.detail;

        if (typeof detail === "string") {
          message = detail;
        }
      }
    } catch {
      // Use the default error message.
    }

    if (response.status === 401 && effectiveToken) {
      setStoredToken(null);
      notifyUnauthorized();
    }

    throw new ApiError(response.status, message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

// ----------------- AUTH API METHODS -----------------

export function loginWithPassword(email: string, password: string) {
  return apiRequest<LoginResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function fetchCurrentUser(token?: string) {
  return apiRequest<CurrentUserResponse>(
    "/api/auth/me",
    { method: "GET" },
    token,
  );
}

export function logoutUser() {
  setStoredToken(null);
}

export function fetchAdminStudents() {
  return apiRequest<AdminStudent[]>("/api/auth/admin/students", {
    method: "GET",
  });
}
// ----------------- PHASE 2 API METHODS -----------------

export function fetchCourses(category?: string) {
  const query = category ? `?category=${encodeURIComponent(category)}` : "";

  return apiRequest<BackendCourse[]>(`/api/courses${query}`, {
    method: "GET",
  });
}

export function fetchCourseById(id: string) {
  return apiRequest<BackendCourse>(
    `/api/courses/${encodeURIComponent(id)}`,
    { method: "GET" },
  );
}

export function fetchMyEnrollments() {
  return apiRequest<BackendEnrollment[]>("/api/enrollments/me", {
    method: "GET",
  });
}

export function checkCourseEnrollment(courseId: string) {
  return apiRequest<BackendEnrollment>(
    `/api/courses/${encodeURIComponent(courseId)}/enrollment`,
    { method: "GET" },
  );
}

export function enrollInCourse(courseId: string) {
  return apiRequest<BackendEnrollment>(
    `/api/courses/${encodeURIComponent(courseId)}/enroll`,
    { method: "POST" },
  );
}

export function fetchCourseProgress(courseId: string) {
  return apiRequest<BackendCourseProgress>(
    `/api/courses/${encodeURIComponent(courseId)}/progress`,
    { method: "GET" },
  );
}

export function recordLessonProgress(lessonId: string, isCompleted: boolean) {
  return apiRequest<BackendLessonProgress>(
    `/api/lessons/${encodeURIComponent(lessonId)}/progress`,
    {
      method: "POST",
      body: JSON.stringify({ is_completed: isCompleted }),
    },
  );
}

export function fetchCourseQuiz(courseId: string) {
  return apiRequest<BackendQuiz>(
    `/api/courses/${encodeURIComponent(courseId)}/quiz`,
    { method: "GET" },
  );
}

export function fetchQuizAttempts(quizId: string) {
  return apiRequest<BackendQuizAttempt[]>(
    `/api/quizzes/${encodeURIComponent(quizId)}/attempts`,
    { method: "GET" },
  );
}

export interface BackendQuizAnswerSubmission {
  question_id: string;
  selected_option_index: number;
}

export function submitQuizAttempt(
  quizId: string,

  answers: BackendQuizAnswerSubmission[],
) {
  return apiRequest<BackendQuizAttempt>(
    `/api/quizzes/${encodeURIComponent(quizId)}/attempts`,
    {
      method: "POST",
      body: JSON.stringify({ answers }),
    },
  );
}

// ----------------- CREATOR COURSE API METHODS -----------------

// Fetch all courses belonging to the authenticated student.
export function fetchMyCreatedCourses() {
  return apiRequest<BackendCourse[]>("/api/courses/me", {
    method: "GET",
  });
}

// Update an existing course owned by the authenticated student.
export function updateBackendCourse(
  courseId: string,
  payload: BackendCourseUpdateRequest,
) {
  return apiRequest<BackendCourse>(
    `/api/courses/${encodeURIComponent(courseId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

// Resubmit a revised or rejected course for faculty review.
export function resubmitBackendCourse(
  courseId: string,
  payload?: CourseResubmissionPayload,
) {
  return apiRequest<CourseResubmissionResponse>(
    `/api/courses/${encodeURIComponent(courseId)}/resubmit`,
    {
      method: "POST",
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    },
  );
}

// Create or replace the persisted quiz for a course.
export function saveBackendCourseQuiz(
  courseId: string,
  payload: BackendQuizManageRequest,
) {
  return apiRequest<BackendQuizManageResponse>(
    `/api/courses/${encodeURIComponent(courseId)}/quiz`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
  );
}

// ----------------- PHASE 3: FACULTY CONSENT & REVIEW TYPES -----------------

export interface FacultyDirectoryItem {
  id: string;
  name: string;
  email: string;
  department: string;
  is_active: boolean;
}

export interface FacultyVerificationRequestPayload {
  faculty_name: string;
  faculty_email: string;
  department?: string;
}

export interface FacultyVerificationRequestResponse {
  id: string;
  faculty_name: string;
  faculty_email: string;
  department: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  admin_remarks?: string | null;
  created_at: string;
  reviewed_at?: string | null;
}

export interface AdminFacultyVerificationRequest
  extends FacultyVerificationRequestResponse {
  requested_by: string;
}

export interface AdminFacultyVerificationDecisionPayload {
  decision: "APPROVED" | "REJECTED";
  remarks?: string | null;
}

export interface AdminFacultyVerificationDecisionResponse {
  message: string;
  request_id: string;
  status: "APPROVED" | "REJECTED";
  faculty_email: string;
}
export interface UploadPermissionRequest {
  faculty_id: string;
  title: string;
  content_type: string;
  format: string;
  description?: string;
  consent_declared: boolean;
}

export interface UploadPermissionResponse {
  id: string;
  student_id: string;
  student_name?: string | null;
  student_email?: string | null;
  student_department?: string | null;
  faculty_id: string;
  title: string;
  content_type: string;
  format: string;
  description?: string | null;
  consent_declared: boolean;
  consent_declared_at: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  remarks?: string | null;
  decision_timestamp?: string | null;
  created_at: string;
  updated_at: string;
}

export interface FacultyDecisionPayload {
  decision: "APPROVED" | "REJECTED";
  remarks: string;
}

export interface CourseSubmissionResponse {
  course_id: string;
  status: string;
  ai_job_id: string;
  message: string;
}

export interface FacultyReviewDetail {
  course_id: string;
  title: string;
  creator_id: string;
  status: string;
  created_at: string;
  latest_ai_job?: {
    id: string;
    course_id: string;
    status: string;
    summary?: string | null;
    error_message?: string | null;
    transcripts_json?: string | null;
    total_segments?: number | null;
    total_claims?: number | null;
    findings?: {
      id: string;
      severity: string;
      finding_type: string;
      claim: string;
      explanation: string;
      source_location?: string | null;
      suggested_correction?: string | null;
    }[];
  } | null;
}

export interface FacultyPublicationDecisionPayload {
  decision: "APPROVE" | "REJECT" | "REQUEST_REVISION";
  remarks?: string;
}

// ----------------- PHASE 3 API METHODS -----------------

export function fetchFacultyDirectory() {
  return apiRequest<FacultyDirectoryItem[]>("/api/faculty/directory", {
    method: "GET",
  });
}

export function createFacultyVerificationRequest(
  payload: FacultyVerificationRequestPayload,
) {
  return apiRequest<FacultyVerificationRequestResponse>(
    "/api/faculty-verification-requests",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export function fetchMyFacultyVerificationRequests() {
  return apiRequest<FacultyVerificationRequestResponse[]>(
    "/api/faculty-verification-requests/me",
    { method: "GET" },
  );
}
export function fetchAdminFacultyVerificationRequests(
  status?: "PENDING" | "APPROVED" | "REJECTED",
) {
  const query = status
    ? `?status_filter=${encodeURIComponent(status)}`
    : "";

  return apiRequest<AdminFacultyVerificationRequest[]>(
    `/api/admin/faculty-verification-requests${query}`,
    { method: "GET" },
  );
}

export function decideFacultyVerificationRequest(
  requestId: string,
  payload: AdminFacultyVerificationDecisionPayload,
) {
  return apiRequest<AdminFacultyVerificationDecisionResponse>(
    `/api/admin/faculty-verification-requests/${encodeURIComponent(requestId)}/decision`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export function sendFacultyInvitation(permissionId: string) {
  return apiRequest<{ message: string }>(
    `/api/upload-permissions/${encodeURIComponent(permissionId)}/send-invitation`,
    { method: "POST" },
  );
}

export function createUploadPermission(payload: UploadPermissionRequest) {
  return apiRequest<UploadPermissionResponse>("/api/upload-permissions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export interface ProposalDocumentResponse {
  id: string;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
  created_at?: string;
}

export function uploadProposalDocuments(permissionId: string, files: File[]) {
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));

  return apiRequest<{ message: string; documents: ProposalDocumentResponse[] }>(
    `/api/upload-permissions/${encodeURIComponent(permissionId)}/documents`,
    {
      method: "POST",
      body: formData,
    },
  );
}
export function fetchProposalDocuments(permissionId: string) {
  return apiRequest<ProposalDocumentResponse[]>(
    `/api/upload-permissions/${encodeURIComponent(permissionId)}/documents`,
    { method: "GET" },
  );
}

export async function downloadProposalDocument(
  permissionId: string,
  documentId: string,
): Promise<Blob> {
  const token = getStoredToken();
  const headers = new Headers();

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(
    `${API_BASE_URL}/api/upload-permissions/${encodeURIComponent(permissionId)}/documents/${encodeURIComponent(documentId)}`,
    { method: "GET", headers },
  );

  if (!response.ok) {
    let message = `Request failed (${response.status})`;

    try {
      const data: unknown = await response.json();
      if (data && typeof data === "object" && "detail" in data &&
          typeof data.detail === "string") {
        message = data.detail;
      }
    } catch {
      // Use the default error message.
    }

    if (response.status === 401 && token) {
      setStoredToken(null);
    }

    throw new ApiError(response.status, message);
  }

  return response.blob();
}
export function fetchMyUploadPermissions() {
  return apiRequest<UploadPermissionResponse[]>("/api/upload-permissions/me", {
    method: "GET",
  });
}

export function fetchFacultyAssignedPermissions() {
  return apiRequest<UploadPermissionResponse[]>(
    "/api/faculty/upload-permissions",
    { method: "GET" },
  );
}

export function fetchFacultyPermissionDetail(id: string) {
  return apiRequest<UploadPermissionResponse>(
    `/api/faculty/upload-permissions/${encodeURIComponent(id)}`,
    { method: "GET" },
  );
}

export function submitFacultyPermissionDecision(
  id: string,
  payload: FacultyDecisionPayload,
) {
  return apiRequest<UploadPermissionResponse>(
    `/api/faculty/upload-permissions/${encodeURIComponent(id)}/decision`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export interface CourseSubmissionPayload {
  faculty_name?: string;
  faculty_email: string;
  student_message?: string;
}

export function submitCourseForReview(
  courseId: string,
  payload?: CourseSubmissionPayload,
) {
  return apiRequest<CourseSubmissionResponse>(
    `/api/courses/${encodeURIComponent(courseId)}/submit`,
    {
      method: "POST",
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    },
  );
}

export function publishBackendCourse(courseId: string) {
  return apiRequest<BackendCourse>(
    `/api/courses/${encodeURIComponent(courseId)}/publish`,
    {
      method: "POST",
    },
  );
}

export function fetchFacultyCourseReviews() {
  return apiRequest<BackendCourse[]>("/api/courses/faculty/reviews", {
    method: "GET",
  });
}

export function fetchFacultyCourseReviewDetail(courseId: string) {
  return apiRequest<FacultyReviewDetail>(
    `/api/courses/faculty/reviews/${encodeURIComponent(courseId)}`,
    { method: "GET" },
  );
}

export function submitFacultyPublicationDecision(
  courseId: string,
  payload: FacultyPublicationDecisionPayload,
) {
  return apiRequest<BackendCourse>(
    `/api/courses/faculty/reviews/${encodeURIComponent(courseId)}/decision`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

// ----------------- PHASE 4: CERTIFICATE TYPES -----------------

export interface BackendCertificate {
  id: string;
  certificate_code: string;
  recipient_id: string;
  recipient_name: string;
  certificate_type: "COURSE_COMPLETION" | "PEER_EDUCATOR";
  course_id: string;
  title: string;
  issuer_id: string;
  is_sample: boolean;
  verification_url: string;
  qr_code_data: string;
  issued_at: string;
}

export interface CertificateEligibility {
  course_id: string;
  is_enrolled: boolean;
  total_lessons: number;
  completed_lessons: number;
  lessons_completed: boolean;
  has_quiz: boolean;
  quiz_passed: boolean;
  is_eligible_for_completion_cert: boolean;
  is_eligible_for_peer_educator_cert: boolean;
  existing_completion_certificate_code?: string | null;
  existing_peer_educator_certificate_code?: string | null;
}

export interface CertificateIssuePayload {
  recipient_id: string;
  course_id: string;
  certificate_type: "COURSE_COMPLETION" | "PEER_EDUCATOR";
  is_sample?: boolean;
}

export interface CertificatePublicVerification {
  is_valid: boolean;
  certificate_code: string;
  recipient_name: string;
  course_title: string;
  certificate_type: string;
  is_sample?: boolean;
  issued_at: string;
}

// ----------------- PHASE 4 API METHODS -----------------

export function fetchMyCertificates() {
  return apiRequest<BackendCertificate[]>("/api/certificates/me", {
    method: "GET",
  });
}

export function fetchCertificateEligibility(courseId: string) {
  return apiRequest<CertificateEligibility>(
    `/api/courses/${encodeURIComponent(courseId)}/certificate-eligibility`,
    { method: "GET" },
  );
}

export function issueCertificate(payload: CertificateIssuePayload) {
  return apiRequest<BackendCertificate>("/api/admin/certificates/issue", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function verifyCertificateByCode(certificateCode: string) {
  return apiRequest<CertificatePublicVerification>(
    `/api/certificates/verify/${encodeURIComponent(certificateCode)}`,
    { method: "GET" },
  );
}

// ----------------- COURSE CREATION TYPES -----------------

export interface BackendLessonCreate {
  title: string;
  content?: string;
  duration_minutes: number;
  order_index: number;
  media_asset_id?: string;
}

export interface BackendModuleCreate {
  title: string;
  description?: string;
  order_index: number;
  lessons: BackendLessonCreate[];
}

export interface BackendCourseCreate {
  permission_id: string;
  title: string;
  description?: string;
  category: string;
  level: string;
  thumbnail_url?: string;
  modules: BackendModuleCreate[];
}

export function createBackendCourse(payload: BackendCourseCreate) {
  return apiRequest<BackendCourse>("/api/courses", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// ----------------- VIDEO UPLOAD TYPES & METHODS -----------------

export interface VideoUploadSession {
  asset_id: string;
  upload_url: string;
  storage_key: string;
  upload_status: string;
  expires_in_seconds: number;
}

export interface BackendMediaAsset {
  id: string;
  course_id: string | null;
  uploader_id: string;
  permission_id: string;
  file_name: string;
  file_type: string;
  mime_type: string;
  file_size_bytes: number;
  storage_key: string;
  signed_url: string | null;
  upload_status: string;
}

export async function uploadCourseVideo(
  file: File,
  permissionId: string,
  courseId?: string,
  signal?: AbortSignal,
): Promise<BackendMediaAsset> {
  const allowedTypes = [
    "video/mp4",
    "video/webm",
    "video/quicktime",
  ];

  if (!allowedTypes.includes(file.type)) {
    throw new Error("Select an MP4, WebM or MOV video.");
  }

  if (file.size === 0) {
    throw new Error("The selected video is empty.");
  }

  if (file.size > 250 * 1024 * 1024) {
    throw new Error("Video size must not exceed 250 MB.");
  }

  const session = await apiRequest<VideoUploadSession>(
    "/api/uploads/request",
    {
      method: "POST",
      signal: signal ?? null,
      body: JSON.stringify({
        permission_id: permissionId,
        course_id: courseId,
        file_name: file.name,
        file_type: "video",
        mime_type: file.type,
        file_size_bytes: file.size,
      }),
    },
  );

  const uploadUrl = new URL(
    session.upload_url,
    API_BASE_URL + "/",
  ).toString();

  const uploadResponse = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": file.type,
    },
    body: file,
    signal: signal ?? null,
  });

  if (!uploadResponse.ok) {
    // Storage answers 403 when the signed URL has expired or is rejected.
    throw new Error(
      uploadResponse.status === 403
        ? "The upload link expired or was rejected. Try again to get a new one."
        : `Video upload failed (${uploadResponse.status}).`,
    );
  }

  return apiRequest<BackendMediaAsset>(
    "/api/uploads/finalize",
    {
      method: "POST",
      signal: signal ?? null,
      body: JSON.stringify({
        permission_id: permissionId,
        asset_id: session.asset_id,
      }),
    },
  );
}

export function fetchMediaAsset(assetId: string) {
  return apiRequest<BackendMediaAsset>(
    `/api/uploads/${encodeURIComponent(assetId)}`,
    { method: "GET" },
  );
}

export function resolveMediaUrl(url: string) {
  return new URL(url, API_BASE_URL + "/").toString();
}

// ----------------- ADMIN COURSE REVIEW -----------------

export type AdminReviewStatus = "SUBMITTED" | "AI_PROCESSING" | "FACULTY_REVIEW";

export interface AdminReviewQueueItem {
  id: string;
  title: string;
  slug: string;
  category: string | null;
  status: string;
  creator_id: string;
  creator_name: string | null;
  creator_email: string | null;
  created_at: string | null;
  updated_at: string | null;
  faculty_reviewer_id: string | null;
  faculty_reviewer_name: string | null;
  faculty_reviewer_email: string | null;
  review_remarks: string | null;
}

export interface ReviewerAssignmentResponse {
  course_id: string;
  status: string;
  reviewer_id: string;
  reviewer_name: string;
  reviewer_email: string;
  changed: boolean;
}

export function fetchAdminReviewQueue(status?: AdminReviewStatus) {
  const query = status ? `?status=${status}` : "";
  return apiRequest<AdminReviewQueueItem[]>(`/api/courses/admin/review-queue${query}`);
}

export function assignCourseReviewer(courseId: string, reviewerId: string) {
  return apiRequest<ReviewerAssignmentResponse>(
    `/api/courses/admin/${encodeURIComponent(courseId)}/reviewer`,
    { method: "PATCH", body: JSON.stringify({ reviewer_id: reviewerId }) },
  );
}

// ----------------- ERROR HELPERS -----------------

export function isSessionExpiredError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 401;
}

export function isPermissionError(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 403 || err.status === 409);
}

export function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 401) {
      return "Your session has expired. Please sign in again to continue.";
    }
    if (err.status === 403) {
      return err.message || "You do not have permission to perform this action.";
    }
    return err.message || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

// ----------------- COURSE PROPOSALS -----------------

export type ProposalStatus =
  | "DRAFT"
  | "PENDING"
  | "UNDER_REVIEW"
  | "CHANGES_REQUESTED"
  | "APPROVED"
  | "REJECTED";

export interface CourseProposalDocumentItem {
  id: string;
  proposal_id: string;
  version_number: number;
  uploader_id: string;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
  created_at: string;
}

export interface CourseProposalVersionItem {
  id: string;
  proposal_id: string;
  version_number: number;
  title: string;
  description: string;
  subject: string;
  objectives: string;
  planned_content: string;
  content_format: string;
  sample_asset_id?: string | null;
  created_at: string;
}

export interface CourseProposalReviewItem {
  id: string;
  proposal_id: string;
  version_number: number;
  reviewer_id: string;
  action: "approve" | "reject" | "request_changes";
  comment?: string | null;
  rejection_reason?: string | null;
  created_at: string;
}

export interface CourseProposalResponse {
  id: string;
  student_id: string;
  faculty_id?: string | null;
  title: string;
  description: string;
  subject: string;
  objectives: string;
  planned_content: string;
  content_format: string;
  sample_asset_id?: string | null;
  status: ProposalStatus;
  current_version: number;
  latest_feedback?: string | null;
  linked_permission_id?: string | null;
  unlocked_course_id?: string | null;
  submitted_at?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  updated_at: string;
  documents: CourseProposalDocumentItem[];
  versions: CourseProposalVersionItem[];
  reviews: CourseProposalReviewItem[];
}

export interface CourseProposalCreatePayload {
  title: string;
  description: string;
  subject: string;
  objectives: string;
  planned_content: string;
  content_format?: string;
  sample_asset_id?: string;
  faculty_id?: string;
}

export interface CreatorStudioAccessResponse {
  proposal_id: string;
  proposal_status: ProposalStatus;
  can_access_creator_studio: boolean;
  linked_permission_id?: string | null;
  unlocked_course_id?: string | null;
  message: string;
}

export function fetchMyCourseProposals() {
  return apiRequest<CourseProposalResponse[]>("/api/course-proposals/me", {
    method: "GET",
  });
}

export function fetchAdminCourseProposalQueue() {
  return apiRequest<CourseProposalResponse[]>("/api/course-proposals/admin/assignment-queue", {
    method: "GET",
  });
}

export function assignCourseProposalReviewer(proposalId: string, facultyId: string) {
  return apiRequest<CourseProposalResponse>(
    `/api/course-proposals/${encodeURIComponent(proposalId)}/assign-reviewer`,
    {
      method: "POST",
      body: JSON.stringify({ faculty_id: facultyId }),
    },
  );
}
export function fetchCourseProposalDetail(id: string) {
  return apiRequest<CourseProposalResponse>(
    `/api/course-proposals/${encodeURIComponent(id)}`,
    { method: "GET" },
  );
}

export function createCourseProposal(payload: CourseProposalCreatePayload) {
  return apiRequest<CourseProposalResponse>("/api/course-proposals", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateCourseProposal(
  id: string,
  payload: Partial<CourseProposalCreatePayload>,
) {
  return apiRequest<CourseProposalResponse>(
    `/api/course-proposals/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify(payload) },
  );
}

export function submitCourseProposal(id: string) {
  return apiRequest<CourseProposalResponse>(
    `/api/course-proposals/${encodeURIComponent(id)}/submit`,
    { method: "POST" },
  );
}

export function resubmitCourseProposal(id: string) {
  return apiRequest<CourseProposalResponse>(
    `/api/course-proposals/${encodeURIComponent(id)}/resubmit`,
    { method: "POST" },
  );
}

export function uploadCourseProposalDocuments(id: string, files: File[]) {
  const formData = new FormData();
  files.forEach((f) => formData.append("files", f));
  return apiRequest<CourseProposalDocumentItem[]>(
    `/api/course-proposals/${encodeURIComponent(id)}/documents`,
    { method: "POST", body: formData },
  );
}

export function fetchPendingProposalReviews() {
  return apiRequest<CourseProposalResponse[]>("/api/course-proposals/reviews/pending", {
    method: "GET",
  });
}

export function fetchProposalForReview(id: string) {
  return apiRequest<CourseProposalResponse>(
    `/api/course-proposals/${encodeURIComponent(id)}/review`,
    { method: "GET" },
  );
}

export function submitProposalReviewDecision(
  id: string,
  payload: { decision: "approve" | "reject" | "request_changes"; feedback?: string },
) {
  return apiRequest<CourseProposalResponse>(
    `/api/course-proposals/${encodeURIComponent(id)}/review`,
    { method: "POST", body: JSON.stringify(payload) },
  );
}

export function checkCreatorStudioProposalAccess(proposalId: string) {
  return apiRequest<CreatorStudioAccessResponse>(
    `/api/course-proposals/${encodeURIComponent(proposalId)}/creator-access`,
    { method: "GET" },
  );
}
export function getProposalDocumentDownloadUrl(proposalId: string, docId: string) {
  return `${API_BASE_URL}/api/course-proposals/${encodeURIComponent(proposalId)}/documents/${encodeURIComponent(docId)}/download`;
}

export async function downloadCourseProposalDocument(
  proposalId: string,
  docId: string,
  fileName: string,
): Promise<void> {
  const token = getStoredToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const response = await fetch(getProposalDocumentDownloadUrl(proposalId, docId), {
    method: "GET",
    headers,
  });
  if (response.status === 401) {
    setStoredToken(null);
    notifyUnauthorized();
    throw new ApiError(401, "Your session has expired. Please sign in again.");
  }
  if (!response.ok) {
    throw new ApiError(
      response.status,
      `Failed to download document (${response.status}).`,
    );
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}

// ----------------- INCREMENTAL MODULES, LESSONS & PUBLISHING -----------------

export type LessonVersionStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "IN_REVIEW"
  | "UNDER_REVIEW"
  | "CHANGES_REQUESTED"
  | "APPROVED"
  | "REJECTED"
  | "PUBLISHED";

export interface LessonVersionResponse {
  id: string;
  lesson_id: string;
  version_number: number;
  title: string;
  content?: string | null;
  duration_minutes: number;
  media_asset_id?: string | null;
  status: LessonVersionStatus;
  feedback?: string | null;
  is_live: boolean;
  publish_at?: string | null;
  published_at?: string | null;
  published_by?: string | null;
}

export interface ModuleAuthoringResponse {
  id: string;
  course_id: string;
  title: string;
  description?: string | null;
  order_index: number;
}

export function createCourseModule(
  courseId: string,
  payload: { title: string; description?: string | null; order_index?: number },
) {
  return apiRequest<ModuleAuthoringResponse>(
    `/api/courses/${encodeURIComponent(courseId)}/modules`,
    { method: "POST", body: JSON.stringify(payload) },
  );
}

export function updateCourseModule(
  moduleId: string,
  payload: { title?: string; description?: string | null; order_index?: number },
) {
  return apiRequest<ModuleAuthoringResponse>(
    `/api/modules/${encodeURIComponent(moduleId)}`,
    { method: "PATCH", body: JSON.stringify(payload) },
  );
}

export function deleteCourseModule(moduleId: string) {
  return apiRequest<void>(`/api/modules/${encodeURIComponent(moduleId)}`, {
    method: "DELETE",
  });
}

export function createModuleLesson(
  moduleId: string,
  payload: {
    title: string;
    content?: string | null;
    duration_minutes?: number;
    media_asset_id?: string | null;
    order_index?: number;
  },
) {
  return apiRequest<LessonVersionResponse>(
    `/api/modules/${encodeURIComponent(moduleId)}/lessons`,
    { method: "POST", body: JSON.stringify(payload) },
  );
}

export function updateLessonDraft(
  lessonId: string,
  payload: {
    title?: string;
    content?: string | null;
    duration_minutes?: number;
    media_asset_id?: string | null;
    order_index?: number;
  },
) {
  return apiRequest<LessonVersionResponse>(
    `/api/lessons/${encodeURIComponent(lessonId)}`,
    { method: "PATCH", body: JSON.stringify(payload) },
  );
}

export function deleteCourseLesson(lessonId: string) {
  return apiRequest<void>(`/api/lessons/${encodeURIComponent(lessonId)}`, {
    method: "DELETE",
  });
}

export function fetchLessonVersions(lessonId: string) {
  return apiRequest<LessonVersionResponse[]>(
    `/api/lessons/${encodeURIComponent(lessonId)}/versions`,
    { method: "GET" },
  );
}

export function submitLessonForReview(lessonId: string) {
  return apiRequest<LessonVersionResponse>(
    `/api/lessons/${encodeURIComponent(lessonId)}/submit`,
    { method: "POST" },
  );
}

export function publishLessonVersion(
  versionId: string,
  publishAtIso?: string | null,
) {
  return apiRequest<LessonVersionResponse>(
    `/api/lesson-versions/${encodeURIComponent(versionId)}/publish`,
    {
      method: "POST",
      body: JSON.stringify(
        publishAtIso ? { publish_at: publishAtIso } : {},
      ),
    },
  );
}

export function cancelLessonSchedule(versionId: string) {
  return apiRequest<LessonVersionResponse>(
    `/api/lesson-versions/${encodeURIComponent(versionId)}/schedule`,
    { method: "DELETE" },
  );
}

// ----------------- PUBLIC FACULTY INVITATION WORKFLOW -----------------

export interface PublicFacultyProposal {
  id: string;
  title: string;
  content_type: string;
  format: string;
  description?: string | null;
  status: string;
  student_name: string;
  faculty_name: string;
  faculty_email?: string | null;
  created_at: string;
}

export interface PublicProposalDocument {
  id: string;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
}

export function fetchPublicFacultyProposal(invitationToken: string) {
  return apiRequest<PublicFacultyProposal>(
    `/api/upload-permissions/public/faculty-proposals/${encodeURIComponent(invitationToken)}`,
    { method: "GET" },
    "",
  );
}

export function fetchPublicProposalDocuments(invitationToken: string) {
  return apiRequest<PublicProposalDocument[]>(
    `/api/upload-permissions/public/faculty-proposals/${encodeURIComponent(invitationToken)}/documents`,
    { method: "GET" },
    "",
  );
}

export async function downloadPublicProposalDocument(
  invitationToken: string,
  documentId: string,
  fileName: string,
): Promise<void> {
  const url = `${API_BASE_URL}/api/upload-permissions/public/faculty-proposals/${encodeURIComponent(invitationToken)}/documents/${encodeURIComponent(documentId)}`;
  const response = await fetch(url, { method: "GET" });
  if (!response.ok) {
    let message = `Unable to download document (${response.status}).`;
    try {
      const data: unknown = await response.json();
      if (data && typeof data === "object" && "detail" in data && typeof data.detail === "string") {
        message = data.detail;
      }
    } catch {
      // keep default message
    }
    throw new ApiError(response.status, message);
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}

export function submitPublicFacultyDecision(
  invitationToken: string,
  payload: { decision: "approved" | "rejected"; remarks?: string },
) {
  return apiRequest<{
    id: string;
    status: string;
    remarks?: string | null;
    decision_timestamp?: string | null;
  }>(
    `/api/upload-permissions/public/faculty-proposals/${encodeURIComponent(invitationToken)}/decision`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    "",
  );
}

export interface PendingLessonReview extends LessonVersionResponse {
  course_id: string;
  course_title: string;
  module_title: string;
}

export type LessonReviewDecision = "approve" | "reject" | "request_changes";

export function fetchPendingLessonReviews() {
  return apiRequest<PendingLessonReview[]>("/api/lesson-reviews/pending", {
    method: "GET",
  });
}

export function reviewLessonVersion(
  versionId: string,
  payload: { decision: LessonReviewDecision; feedback?: string },
) {
  return apiRequest<LessonVersionResponse>(
    `/api/lesson-versions/${encodeURIComponent(versionId)}/review`,
    { method: "POST", body: JSON.stringify(payload) },
  );
}
