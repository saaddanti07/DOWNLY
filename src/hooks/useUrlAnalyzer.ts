import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';

import { analyzerReducer, initialState, type SubmittedLink } from './analyzerState';

import { validateVideoUrl, type ValidationIssue, type ValidationResult } from '@/lib/url';
import {
  AnalyzerApiError,
  analyzerService,
  type AnalyzedVideo,
  type ApiErrorCode,
} from '@/services/analyzer';

export type AnalyzerPanel = 'empty' | 'checking' | 'error' | 'result';
export type AnalyzerIssue = ValidationIssue | 'generic';
export interface UrlAnalyzer {
  value: string;
  authorized: boolean;
  validation: ValidationResult;
  panel: AnalyzerPanel;
  issue: AnalyzerIssue | null;
  apiError: ApiErrorCode | null;
  showError: boolean;
  isChecking: boolean;
  submitted: SubmittedLink | null;
  result: AnalyzedVideo | null;
  attempts: number;
  setValue: (value: string) => void;
  setAuthorized: (value: boolean) => void;
  touch: () => void;
  submit: () => Promise<boolean>;
  reset: () => void;
}

/** Real API flow. Edits, permission changes, reset and unmount cancel client polling. */
export function useUrlAnalyzer(): UrlAnalyzer {
  const [state, dispatch] = useReducer(analyzerReducer, initialState);
  const requestIdRef = useRef(0);
  const pending = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      pending.current?.abort();
    },
    [],
  );
  const validation = useMemo(() => validateVideoUrl(state.value), [state.value]);

  const cancel = useCallback(() => {
    pending.current?.abort();
    pending.current = null;
    return ++requestIdRef.current;
  }, []);
  const setValue = useCallback(
    (value: string) => {
      cancel();
      dispatch({ type: 'input_changed', value });
    },
    [cancel],
  );
  const setAuthorized = useCallback(
    (value: boolean) => {
      cancel();
      dispatch({ type: 'authorization_changed', value });
    },
    [cancel],
  );
  const touch = useCallback(() => {
    dispatch({ type: 'touched' });
  }, []);
  const reset = useCallback(() => {
    cancel();
    dispatch({ type: 'reset' });
  }, [cancel]);

  const submit = useCallback(async () => {
    // Ref guard also covers two events arriving before React commits disabled state.
    if (pending.current) return true;
    const validated = validateVideoUrl(state.value);
    if (!validated.ok) {
      dispatch({ type: 'submit_rejected' });
      return false;
    }
    if (!state.authorized) {
      dispatch({ type: 'submit_rejected', error: 'unauthorized_download' });
      return false;
    }
    const requestId = cancel();
    const controller = new AbortController();
    pending.current = controller;
    dispatch({ type: 'submit_started', requestId });
    try {
      const result = await analyzerService.analyze(validated.normalized, true, controller.signal);
      if (!controller.signal.aborted)
        dispatch({
          type: 'submit_settled',
          requestId,
          result,
          submitted: { url: validated.normalized, platform: validated.platform },
        });
    } catch (error) {
      if (!controller.signal.aborted)
        dispatch({
          type: 'submit_settled',
          requestId,
          error: error instanceof AnalyzerApiError ? error.code : 'temporary_error',
          result: null,
          submitted: null,
        });
    } finally {
      if (pending.current === controller) pending.current = null;
    }
    return true;
  }, [state.value, state.authorized, cancel]);

  const showError = !validation.ok && (state.touched || state.submitAttempted);
  const panel: AnalyzerPanel =
    state.phase === 'checking'
      ? 'checking'
      : state.phase === 'ready' && state.result
        ? 'result'
        : state.phase === 'failed' || showError
          ? 'error'
          : 'empty';
  return {
    value: state.value,
    authorized: state.authorized,
    validation,
    panel,
    issue: showError ? validation.issue : null,
    apiError: state.error,
    showError,
    isChecking: state.phase === 'checking',
    submitted: state.submitted,
    result: state.result,
    attempts: state.attempts,
    setValue,
    setAuthorized,
    touch,
    submit,
    reset,
  };
}
