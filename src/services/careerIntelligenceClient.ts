import { getDemoSamplePlan } from '../data/demoSamplePlans';
import { getPersonalStorageScope } from '../storage/accountScope';
import {
  computeClientProfileFingerprint,
  loadCachedCareerPlan,
  saveCachedCareerPlan,
  setSelectedCareerId,
} from '../storage/careerIntelligenceStorage';
import { isPlainRecord } from '../storage/safeStorage';
import type {
  CareerIntelligencePlan,
  CareerRecommendation,
  LearningResource,
  RoadmapMilestone,
} from '../types/careerIntelligence';
import type { ProfileMode, StudentProfile } from '../types/studentProfile';

export interface IntelligenceLoadResult {
  plan: CareerIntelligencePlan | null;
  error: string | null;
  fallbackNotice: string | null;
  fromCache: boolean;
}

export interface CareerIntelligenceOptions {
  targetCareerId?: string;
  targetCareerTitle?: string;
  existingRecommendations?: CareerRecommendation[];
  forceRefresh?: boolean;
  signal?: AbortSignal;
}

const DEMO_OFFLINE_NOTICE =
  'Demo Mode — Displaying curated sample career data independent of external AI and databases.';

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isValidRecommendation(value: unknown): value is CareerRecommendation {
  return (
    isPlainRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.disciplineFit === 'string' &&
    typeof value.whyItSuitsYou === 'string' &&
    isStringArray(value.requiredSkills) &&
    typeof value.qualifications === 'string' &&
    typeof value.outlookSummary === 'string'
  );
}

function isValidMilestone(value: unknown): value is RoadmapMilestone {
  return (
    isPlainRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.order === 'number' &&
    Number.isInteger(value.order) &&
    typeof value.title === 'string' &&
    typeof value.phaseLabel === 'string' &&
    typeof value.summary === 'string' &&
    isStringArray(value.skillsToAcquire) &&
    isStringArray(value.practicalActivities) &&
    typeof value.estimatedDuration === 'string'
  );
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidResource(value: unknown): value is LearningResource {
  return (
    isPlainRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.platform === 'string' &&
    typeof value.url === 'string' &&
    isHttpsUrl(value.url) &&
    typeof value.isPrimaryFirstStep === 'boolean' &&
    isStringArray(value.skillsCovered) &&
    typeof value.estimatedDuration === 'string' &&
    typeof value.reasonRecommended === 'string' &&
    value.costLabel === 'Free'
  );
}

function hasPlanMetadata(data: Record<string, unknown>, fingerprint: string): boolean {
  return (
    data.schemaVersion === 1 &&
    data.profileFingerprint === fingerprint &&
    (data.source === 'groq' || data.source === 'gemini' || data.source === 'sample-fallback') &&
    (data.modelUsed === undefined || typeof data.modelUsed === 'string') &&
    typeof data.generatedAt === 'string' &&
    typeof data.recommendedCareerPathSummary === 'string' &&
    typeof data.immediateNextStep === 'string'
  );
}

function isCareerPlan(data: unknown, fingerprint: string): data is CareerIntelligencePlan {
  if (!isPlainRecord(data) || !hasPlanMetadata(data, fingerprint)) return false;
  if (typeof data.selectedCareerId !== 'string') return false;
  if (!Array.isArray(data.recommendations) || !data.recommendations.every(isValidRecommendation)) {
    return false;
  }
  const hasSelected = data.recommendations.some((entry) => entry.id === data.selectedCareerId);
  if (!hasSelected) return false;

  return (
    Array.isArray(data.roadmap) &&
    data.roadmap.every(isValidMilestone) &&
    isValidResource(data.firstLearningResource) &&
    Array.isArray(data.supportingResources) &&
    data.supportingResources.every(isValidResource)
  );
}

function resolveCachedPlan(
  mode: ProfileMode,
  profileId: string,
  fingerprint: string,
  options?: CareerIntelligenceOptions,
  requireSampleFallback = false,
): IntelligenceLoadResult | null {
  if (options?.forceRefresh) return null;
  const cached = loadCachedCareerPlan(mode, profileId, fingerprint, options?.targetCareerId);
  if (!cached) return null;
  if (requireSampleFallback && cached.source !== 'sample-fallback') return null;

  setSelectedCareerId(mode, profileId, fingerprint, cached.selectedCareerId);
  return {
    plan: cached,
    error: null,
    fallbackNotice: requireSampleFallback ? DEMO_OFFLINE_NOTICE : null,
    fromCache: true,
  };
}

function resolveDemoPlan(
  profile: StudentProfile,
  fingerprint: string,
  options?: CareerIntelligenceOptions,
): IntelligenceLoadResult {
  const cachedResult = resolveCachedPlan('demo', profile.id, fingerprint, options, true);
  if (cachedResult) return cachedResult;

  const sampleResult = getDemoSamplePlan(
    profile.id,
    fingerprint,
    options?.targetCareerId,
    options?.targetCareerTitle,
  );
  if (sampleResult) {
    saveCachedCareerPlan('demo', profile.id, sampleResult.plan);
    return {
      plan: sampleResult.plan,
      error: null,
      fallbackNotice: DEMO_OFFLINE_NOTICE,
      fromCache: false,
    };
  }

  return {
    plan: null,
    error: 'Unable to load guidance for this demo profile. Choose another sample profile.',
    fallbackNotice: null,
    fromCache: false,
  };
}

function extractApiErrorMessage(data: unknown, status: number): string {
  if (isPlainRecord(data) && typeof data.error === 'string' && data.error.length > 0) {
    return data.error;
  }
  return `Career intelligence request failed (${status}).`;
}

async function fetchRemoteCareerPlan(
  mode: ProfileMode,
  profile: StudentProfile,
  fingerprint: string,
  initialScope: string,
  options: CareerIntelligenceOptions = {},
): Promise<IntelligenceLoadResult> {
  const { signal, targetCareerId, targetCareerTitle, existingRecommendations } = options;
  try {
    const response = await fetch('/api/career/intelligence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        profile,
        preferredCareerId: targetCareerId,
        preferredCareerTitle: targetCareerTitle,
        existingRecommendations,
      }),
    });

    const data: unknown = await response.json().catch(() => null);
    signal?.throwIfAborted();
    if (initialScope !== getPersonalStorageScope()) {
      throw new DOMException('Career session changed.', 'AbortError');
    }

    if (!response.ok) {
      throw new Error(extractApiErrorMessage(data, response.status));
    }
    if (!isCareerPlan(data, fingerprint)) {
      throw new Error('The career guidance service returned an invalid plan. Try again shortly.');
    }

    saveCachedCareerPlan(mode, profile.id, data);
    return { plan: data, error: null, fallbackNotice: null, fromCache: false };
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof DOMException && error.name === 'AbortError') throw error;

    const message =
      error instanceof Error ? error.message : 'Unable to reach the CareerOS AI service.';
    return { plan: null, error: message, fallbackNotice: null, fromCache: false };
  }
}

export async function resolveCareerIntelligence(
  mode: ProfileMode,
  profile: StudentProfile,
  options?: CareerIntelligenceOptions,
): Promise<IntelligenceLoadResult> {
  const fingerprint = computeClientProfileFingerprint(profile);
  const initialScope = getPersonalStorageScope();
  options?.signal?.throwIfAborted();

  // Demo mode runs 100% independently of external AI providers and databases.
  if (mode === 'demo') {
    return resolveDemoPlan(profile, fingerprint, options);
  }

  const cachedResult = resolveCachedPlan(mode, profile.id, fingerprint, options);
  if (cachedResult) return cachedResult;

  return fetchRemoteCareerPlan(mode, profile, fingerprint, initialScope, options);
}
