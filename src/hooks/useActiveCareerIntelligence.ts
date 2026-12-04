import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getRegisteredProgressKey,
  syncRegisteredAccountPatch,
} from '../services/accountSync';
import { resolveCareerIntelligence } from '../services/careerIntelligenceClient';
import {
  getActiveRegisteredUser,
  getPersonalStorageScope,
  subscribeActiveRegisteredUser,
} from '../storage/accountScope';
import {
  clearScopedCareerCache,
  clearScopedCareerProgress,
  computeClientProfileFingerprint,
  getSelectedCareerId,
  loadCareerProgress,
  setResourceStatus,
  subscribeCareerProgress,
  toggleMilestoneCompletion,
} from '../storage/careerIntelligenceStorage';
import {
  activatePersonalSession,
  loadActiveDashboardSession,
  subscribeProfileSession,
  type ActiveDashboardSession,
} from '../storage/profileStorage';
import type {
  CareerIntelligencePlan,
  CareerProgressState,
  ResourceProgressStatus,
} from '../types/careerIntelligence';

const EMPTY_PROGRESS: CareerProgressState = {
  completedMilestoneIds: [],
  resourceStatuses: {},
};

interface LoadSessionOptions {
  targetCareerId?: string;
  targetCareerTitle?: string;
  forceRefresh?: boolean;
  existingPlan?: CareerIntelligencePlan | null;
  clearStaleView?: boolean;
}

function getSessionOwnerKey(session: ActiveDashboardSession): string {
  return JSON.stringify([
    session.accessMode,
    session.accountUserId,
    session.profile?.id,
    session.profile && computeClientProfileFingerprint(session.profile),
  ]);
}

function isSameDashboardSession(
  current: ActiveDashboardSession,
  next: ActiveDashboardSession,
): boolean {
  return (
    getSessionOwnerKey(current) === getSessionOwnerKey(next) &&
    current.accountUserName === next.accountUserName &&
    current.demoPersonaTitle === next.demoPersonaTitle &&
    current.hasPersonalProfile === next.hasPersonalProfile &&
    current.storageAvailable === next.storageAvailable &&
    current.profile?.updatedAt === next.profile?.updatedAt
  );
}

function buildPlanRequestParams(
  mode: ActiveDashboardSession['mode'],
  profileId: string,
  fingerprint: string,
  options?: LoadSessionOptions,
) {
  const preferredId =
    options?.targetCareerId ??
    getSelectedCareerId(mode, profileId, fingerprint) ??
    undefined;
  const existingRecs = options?.existingPlan?.recommendations;
  const matchedTitle =
    options?.targetCareerTitle ?? existingRecs?.find((rec) => rec.id === preferredId)?.title;

  return {
    targetCareerId: preferredId,
    targetCareerTitle: matchedTitle,
    existingRecommendations: existingRecs,
  };
}

function isSessionOwnerStillActive(currentSession: ActiveDashboardSession): boolean {
  if (currentSession.mode !== 'personal') return true;
  const activeUserId = getActiveRegisteredUser()?.id ?? null;
  return currentSession.accountUserId === activeUserId;
}

function isAbortLikeError(error: unknown, signal: AbortSignal): boolean {
  return signal.aborted || (error instanceof DOMException && error.name === 'AbortError');
}

function canMutatePlanProgress(
  session: ActiveDashboardSession,
  plan: CareerIntelligencePlan | null,
  planOwnerKey: string | null,
): plan is CareerIntelligencePlan {
  const currentKey = getSessionOwnerKey(session);
  if (!session.profile || !plan || planOwnerKey !== currentKey) return false;

  const fingerprint = computeClientProfileFingerprint(session.profile);
  if (plan.profileFingerprint !== fingerprint) return false;
  if (session.mode === 'personal') {
    const ownerScope =
      session.accountUserId === null ? 'personal' : `account.${session.accountUserId}`;
    if (getPersonalStorageScope() !== ownerScope) return false;
  }
  return true;
}

export function useActiveCareerIntelligence() {
  const [session, setSession] = useState<ActiveDashboardSession>(() =>
    loadActiveDashboardSession(),
  );
  const [plan, setPlan] = useState<CareerIntelligencePlan | null>(null);
  const [planOwnerKey, setPlanOwnerKey] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(session.profile));
  const [error, setError] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [progress, setProgress] = useState<CareerProgressState>(EMPTY_PROGRESS);

  const abortRef = useRef<AbortController | null>(null);
  const prevSessionKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const updateSession = () => {
      const next = loadActiveDashboardSession();
      setSession((current) => (isSameDashboardSession(current, next) ? current : next));
    };
    const unsubProfile = subscribeProfileSession(updateSession);
    const unsubAccount = subscribeActiveRegisteredUser(updateSession);
    return () => {
      unsubProfile();
      unsubAccount();
    };
  }, []);

  const applyResolvedPlan = useCallback(
    (
      currentSession: ActiveDashboardSession,
      ownerKey: string,
      resolvedPlan: CareerIntelligencePlan | null,
      resolvedError: string | null,
      resolvedNotice: string | null,
      shouldSync: boolean,
    ) => {
      setPlan(resolvedPlan);
      setPlanOwnerKey(resolvedPlan ? ownerKey : null);
      setError(resolvedError);
      setFallbackNotice(resolvedNotice);

      if (!resolvedPlan || !currentSession.profile) {
        setProgress(EMPTY_PROGRESS);
        return;
      }

      setProgress(
        loadCareerProgress(
          currentSession.mode,
          currentSession.profile.id,
          resolvedPlan.profileFingerprint,
          resolvedPlan.selectedCareerId,
        ),
      );
      if (
        shouldSync &&
        currentSession.accountUserId &&
        currentSession.accountUserId === getActiveRegisteredUser()?.id
      ) {
        void syncRegisteredAccountPatch({
          profile: currentSession.profile,
          activeCareerId: resolvedPlan.selectedCareerId,
          plans: [resolvedPlan],
        });
      }
    },
    [],
  );

  const loadForSession = useCallback(
    async (currentSession: ActiveDashboardSession, options?: LoadSessionOptions) => {
      abortRef.current?.abort();
      const ownerKey = getSessionOwnerKey(currentSession);

      if (!currentSession.profile) {
        setLoading(false);
        applyResolvedPlan(currentSession, ownerKey, null, null, null, false);
        return;
      }

      if (options?.clearStaleView) {
        setPlan(null);
        setPlanOwnerKey(null);
        setProgress(EMPTY_PROGRESS);
        setFallbackNotice(null);
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError(null);

      try {
        const fingerprint = computeClientProfileFingerprint(currentSession.profile);
        const requestParams = buildPlanRequestParams(
          currentSession.mode, currentSession.profile.id, fingerprint, options,
        );
        const result = await resolveCareerIntelligence(currentSession.mode, currentSession.profile, {
          ...requestParams,
          forceRefresh: options?.forceRefresh,
          signal: controller.signal,
        });

        if (controller.signal.aborted || !isSessionOwnerStillActive(currentSession)) return;

        const shouldSync = !result.fromCache || Boolean(options?.targetCareerId);
        applyResolvedPlan(
          currentSession,
          ownerKey,
          result.plan,
          result.error,
          result.fallbackNotice,
          shouldSync,
        );
      } catch (err) {
        if (isAbortLikeError(err, controller.signal)) return;
        setError('Unable to load career guidance right now.');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [applyResolvedPlan],
  );

  useEffect(() => {
    // Subscriber notifications and Strict Mode can replace a session before its request starts.
    let replaced = false;
    queueMicrotask(() => {
      if (replaced) return;
      const currentKey = getSessionOwnerKey(session);
      const switchingOwners =
        prevSessionKeyRef.current !== null && prevSessionKeyRef.current !== currentKey;
      prevSessionKeyRef.current = currentKey;
      void loadForSession(session, { clearStaleView: switchingOwners });
    });
    return () => {
      replaced = true;
      abortRef.current?.abort();
    };
  }, [session, loadForSession]);

  useEffect(() => {
    return subscribeCareerProgress(() => {
      const currentKey = getSessionOwnerKey(session);
      if (session.profile && plan && planOwnerKey === currentKey) {
        setProgress(
          loadCareerProgress(
            session.mode,
            session.profile.id,
            plan.profileFingerprint,
            plan.selectedCareerId,
          ),
        );
      }
    });
  }, [session, plan, planOwnerKey]);

  const selectCareer = useCallback(
    (careerId: string) => {
      const currentKey = getSessionOwnerKey(session);
      if (!session.profile || !plan || planOwnerKey !== currentKey) return;
      if (careerId === plan.selectedCareerId) return;
      const target = plan.recommendations.find((rec) => rec.id === careerId);
      if (!target) return;

      void loadForSession(session, {
        targetCareerId: target.id,
        targetCareerTitle: target.title,
        existingPlan: plan,
      });
    },
    [loadForSession, plan, planOwnerKey, session],
  );

  const regenerate = useCallback(() => {
    if (!session.profile) return;
    const fingerprint = computeClientProfileFingerprint(session.profile);
    clearScopedCareerCache(session.mode, session.profile.id);
    if (plan) {
      clearScopedCareerProgress(
        session.mode,
        session.profile.id,
        fingerprint,
        plan.selectedCareerId,
      );
    }
    const activeCareer = plan?.recommendations.find(
      (rec) => rec.id === plan.selectedCareerId,
    );
    void loadForSession(session, {
      targetCareerId: activeCareer?.id,
      targetCareerTitle: activeCareer?.title,
      existingPlan: plan,
      forceRefresh: true,
    });
  }, [loadForSession, plan, session]);

  const updateProgress = useCallback(
    (mutate: (
      mode: ActiveDashboardSession['mode'],
      profileId: string,
      fingerprint: string,
      careerId: string,
    ) => CareerProgressState) => {
      if (!canMutatePlanProgress(session, plan, planOwnerKey) || !session.profile) return;

      const updated = mutate(
        session.mode,
        session.profile.id,
        plan.profileFingerprint,
        plan.selectedCareerId,
      );
      setProgress(updated);
      if (session.accessMode === 'registered') {
        const key = getRegisteredProgressKey(plan.profileFingerprint, plan.selectedCareerId);
        void syncRegisteredAccountPatch({ progressByCareerId: { [key]: updated } });
      }
    },
    [plan, planOwnerKey, session],
  );

  const handleToggleMilestone = useCallback(
    (milestoneId: string) =>
      updateProgress((...args) => toggleMilestoneCompletion(...args, milestoneId)),
    [updateProgress],
  );

  const handleUpdateResourceStatus = useCallback(
    (resourceId: string, status: ResourceProgressStatus) =>
      updateProgress((...args) => setResourceStatus(...args, resourceId, status)),
    [updateProgress],
  );

  const switchToPersonal = useCallback(() => {
    activatePersonalSession();
    setSession(loadActiveDashboardSession());
  }, []);

  const currentKey = getSessionOwnerKey(session);
  const safePlan = planOwnerKey === currentKey ? plan : null;

  return {
    session,
    plan: safePlan,
    activeCareer:
      safePlan?.recommendations.find((rec) => rec.id === safePlan.selectedCareerId) ??
      safePlan?.recommendations[0] ??
      null,
    loading,
    error,
    fallbackNotice,
    progress: safePlan ? progress : EMPTY_PROGRESS,
    selectCareer,
    regenerate,
    toggleMilestone: handleToggleMilestone,
    updateResourceStatus: handleUpdateResourceStatus,
    switchToPersonal,
  };
}
