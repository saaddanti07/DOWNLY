import type { Platform } from '@/config/platforms';
import type { AnalyzedVideo, ApiErrorCode } from '@/services/analyzer';

export interface SubmittedLink {
  url: string;
  platform: Platform;
}
interface State {
  value: string;
  authorized: boolean;
  touched: boolean;
  submitAttempted: boolean;
  phase: 'idle' | 'checking' | 'ready' | 'failed';
  requestId: number;
  attempts: number;
  submitted: SubmittedLink | null;
  result: AnalyzedVideo | null;
  error: ApiErrorCode | null;
}
type Action =
  | { type: 'input_changed'; value: string }
  | { type: 'authorization_changed'; value: boolean }
  | { type: 'touched' }
  | { type: 'submit_rejected'; error?: ApiErrorCode }
  | { type: 'submit_started'; requestId: number }
  | {
      type: 'submit_settled';
      requestId: number;
      result: AnalyzedVideo | null;
      submitted: SubmittedLink | null;
      error?: ApiErrorCode;
    }
  | { type: 'reset' };

export const initialState: State = {
  value: '',
  authorized: false,
  touched: false,
  submitAttempted: false,
  phase: 'idle',
  requestId: 0,
  attempts: 0,
  submitted: null,
  result: null,
  error: null,
};

export function analyzerReducer(state: State, action: Action): State {
  switch (action.type) {
    case 'input_changed':
      return {
        ...state,
        value: action.value,
        authorized: false,
        phase: 'idle',
        requestId: state.requestId + 1,
        submitted: null,
        result: null,
        error: null,
      };
    case 'authorization_changed':
      return {
        ...state,
        authorized: action.value,
        phase: 'idle',
        requestId: state.requestId + 1,
        submitted: null,
        result: null,
        error: null,
      };
    case 'touched':
      return state.touched ? state : { ...state, touched: true };
    case 'submit_rejected':
      return {
        ...state,
        submitAttempted: true,
        attempts: state.attempts + 1,
        phase: action.error ? 'failed' : 'idle',
        error: action.error ?? null,
        result: null,
        submitted: null,
      };
    case 'submit_started':
      return {
        ...state,
        submitAttempted: true,
        attempts: state.attempts + 1,
        phase: 'checking',
        requestId: action.requestId,
        error: null,
        submitted: null,
        result: null,
      };
    case 'submit_settled':
      if (state.phase !== 'checking' || action.requestId !== state.requestId) return state;
      return {
        ...state,
        phase: action.result ? 'ready' : 'failed',
        submitted: action.submitted,
        result: action.result,
        error: action.error ?? null,
      };
    case 'reset':
      return { ...initialState, requestId: state.requestId + 1 };
  }
}
