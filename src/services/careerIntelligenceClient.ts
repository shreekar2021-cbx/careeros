import { getDemoSamplePlan } from '../data/demoSamplePlans';
import { getPersonalStorageScope } from '../storage/accountScope';
import {
  computeClientProfileFingerprint,
  loadCachedCareerPlan,
  saveCachedCareerPlan,
  setSelectedCareerId,
} from '../storage/careerIntelligenceStorage';
import type {
  CareerIntelligencePlan,
  CareerRecommendation,
} from '../types/careerIntelligence';
import type { ProfileMode, StudentProfile } from '../types/studentProfile';

export interface IntelligenceLoadResult {
  plan: CareerIntelligencePlan | null;
  error: string | null;
  fallbackNotice: string | null;
  fromCache: boolean;
}

const DEMO_OFFLINE_NOTICE =
  'Demo Mode — Displaying curated sample career data independent of external AI and databases.';

function isCareerPlan(data: unknown, fingerprint: string): data is CareerIntelligencePlan {
  if (!data || typeof data !== 'object') return false;
  const plan = data as Partial<CareerIntelligencePlan>;
  return (
    plan.schemaVersion === 1 &&
    plan.profileFingerprint === fingerprint &&
    typeof plan.selectedCareerId === 'string' &&
    Array.isArray(plan.recommendations) &&
    plan.recommendations.some((entry) => entry?.id === plan.selectedCareerId) &&
    plan.recommendations.every((entry) => Array.isArray(entry?.requiredSkills)) &&
    Array.isArray(plan.roadmap) &&
    plan.roadmap.every((entry) => Array.isArray(entry?.skillsToAcquire) && Array.isArray(entry?.practicalActivities)) &&
    Array.isArray(plan.firstLearningResource?.skillsCovered) &&
    Array.isArray(plan.supportingResources) &&
    plan.supportingResources.every((entry) => Array.isArray(entry?.skillsCovered))
  );
}

export async function resolveCareerIntelligence(
  mode: ProfileMode,
  profile: StudentProfile,
  options?: {
    targetCareerId?: string;
    targetCareerTitle?: string;
    existingRecommendations?: CareerRecommendation[];
    forceRefresh?: boolean;
    signal?: AbortSignal;
  },
): Promise<IntelligenceLoadResult> {
  const fingerprint = computeClientProfileFingerprint(profile);
  const forceRefresh = options?.forceRefresh === true;
  const initialScope = getPersonalStorageScope();
  options?.signal?.throwIfAborted();

  // Demo mode runs 100% independently of external AI providers and databases
  if (mode === 'demo') {
    if (!forceRefresh) {
      const cached = loadCachedCareerPlan(
        mode,
        profile.id,
        fingerprint,
        options?.targetCareerId,
      );
      if (cached && cached.source === 'sample-fallback') {
        setSelectedCareerId(mode, profile.id, fingerprint, cached.selectedCareerId);
        return {
          plan: cached,
          error: null,
          fallbackNotice: DEMO_OFFLINE_NOTICE,
          fromCache: true,
        };
      }
    }

    const sampleResult = getDemoSamplePlan(
      profile.id,
      fingerprint,
      options?.targetCareerId,
      options?.targetCareerTitle,
    );
    if (sampleResult) {
      saveCachedCareerPlan(mode, profile.id, sampleResult.plan);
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

  if (!forceRefresh) {
    const cached = loadCachedCareerPlan(
      mode,
      profile.id,
      fingerprint,
      options?.targetCareerId,
    );
    if (cached) {
      setSelectedCareerId(mode, profile.id, fingerprint, cached.selectedCareerId);
      return {
        plan: cached,
        error: null,
        fallbackNotice: null,
        fromCache: true,
      };
    }
  }

  try {
    const response = await fetch('/api/career/intelligence', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      signal: options?.signal,
      body: JSON.stringify({
        profile,
        preferredCareerId: options?.targetCareerId,
        preferredCareerTitle: options?.targetCareerTitle,
        existingRecommendations: options?.existingRecommendations,
      }),
    });

    const data = await response.json().catch(() => null) as unknown;

    options?.signal?.throwIfAborted();
    if (initialScope !== getPersonalStorageScope()) {
      throw new DOMException('Career session changed.', 'AbortError');
    }

    if (!response.ok) {
      const message = data && typeof data === 'object' && 'error' in data ? data.error : null;
      throw new Error(typeof message === 'string' ? message : `Career intelligence request failed (${response.status}).`);
    }

    if (!isCareerPlan(data, fingerprint)) {
      throw new Error('The career guidance service returned an invalid plan. Try again shortly.');
    }

    saveCachedCareerPlan(mode, profile.id, data);

    return {
      plan: data,
      error: null,
      fallbackNotice: null,
      fromCache: false,
    };
  } catch (error) {
    options?.signal?.throwIfAborted();
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }

    const message =
      error instanceof Error
        ? error.message
        : 'Unable to reach the CareerOS AI service.';

    return {
      plan: null,
      error: message,
      fallbackNotice: null,
      fromCache: false,
    };
  }
}
