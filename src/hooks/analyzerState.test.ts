import { describe, expect, it } from 'vitest';

import { platforms } from '@/config/platforms';
import type { AnalyzedVideo } from '@/services/analyzer';

import { analyzerReducer, initialState, type SubmittedLink } from './analyzerState';

const submitted: SubmittedLink = {
  url: 'https://youtu.be/abc123',
  platform: platforms.find((platform) => platform.id === 'youtube')!,
};

const result: AnalyzedVideo = {
  jobId: 'a'.repeat(43),
  platform: 'youtube',
  sourceUrl: submitted.url,
  title: 'Reducer fixture',
  durationSeconds: 10,
  formats: [],
  expiresInSeconds: 600,
};

const checking = () => analyzerReducer(initialState, { type: 'submit_started', requestId: 1 });

const completed = () =>
  analyzerReducer(checking(), {
    type: 'submit_settled',
    requestId: 1,
    result,
    submitted,
  });

describe('analyzer state', () => {
  it('binds permission to the current link and clears it on edit', () => {
    const allowed = analyzerReducer(initialState, { type: 'authorization_changed', value: true });
    expect(allowed.authorized).toBe(true);
    expect(
      analyzerReducer(allowed, { type: 'input_changed', value: 'another link' }).authorized,
    ).toBe(false);
  });

  it('stores backend errors without creating a result', () => {
    const failed = analyzerReducer(checking(), {
      type: 'submit_settled',
      requestId: 1,
      result: null,
      submitted: null,
      error: 'restricted_content',
    });
    expect(failed.result).toBeNull();
    expect(failed.error).toBe('restricted_content');
    expect(failed.phase).toBe('failed');
  });

  it('starts empty without validation errors', () => {
    expect(initialState.value).toBe('');
    expect(initialState.phase).toBe('idle');
    expect(initialState.touched).toBe(false);
    expect(initialState.submitAttempted).toBe(false);
  });

  it('tracks blur and invalid submit attempts', () => {
    const touched = analyzerReducer(initialState, { type: 'touched' });
    expect(touched.touched).toBe(true);
    expect(analyzerReducer(touched, { type: 'touched' })).toBe(touched);
    const rejected = analyzerReducer(touched, { type: 'submit_rejected' });
    expect(rejected.submitAttempted).toBe(true);
    expect(rejected.attempts).toBe(1);
    expect(rejected.phase).toBe('idle');
  });

  it('starts checking and settles with the actual analysis result', () => {
    expect(checking().phase).toBe('checking');
    expect(checking().submitAttempted).toBe(true);
    expect(completed().phase).toBe('ready');
    expect(completed().result).toBe(result);
    expect(completed().submitted).toBe(submitted);
  });

  it('discards a result when the input changes', () => {
    const edited = analyzerReducer(completed(), {
      type: 'input_changed',
      value: 'https://youtu.be/another',
    });
    expect(edited.submitted).toBeNull();
    expect(edited.phase).toBe('idle');
  });

  it('cancels pending checks on edit and ignores stale outcomes', () => {
    const edited = analyzerReducer(checking(), { type: 'input_changed', value: 'new link' });
    expect(edited.phase).toBe('idle');
    expect(
      analyzerReducer(edited, {
        type: 'submit_settled',
        requestId: 1,
        result,
        submitted,
      }),
    ).toBe(edited);
  });

  it('resets input and invalidates a pending outcome', () => {
    const reset = analyzerReducer(checking(), { type: 'reset' });
    expect(reset.value).toBe('');
    expect(reset.submitAttempted).toBe(false);
    expect(reset.authorized).toBe(false);
    expect(reset.requestId).toBe(2);
    expect(
      analyzerReducer(reset, {
        type: 'submit_settled',
        requestId: 1,
        result,
        submitted,
      }),
    ).toBe(reset);
  });

  it('ignores an older result when a newer check has started', () => {
    const newer = analyzerReducer(checking(), { type: 'submit_started', requestId: 2 });
    expect(
      analyzerReducer(newer, {
        type: 'submit_settled',
        requestId: 1,
        result: null,
        error: 'processing_failed',
        submitted: null,
      }),
    ).toBe(newer);
  });

  it('recovers from an unexpected service failure when editing', () => {
    const failed = analyzerReducer(checking(), {
      type: 'submit_settled',
      requestId: 1,
      result: null,
      error: 'processing_failed',
      submitted: null,
    });
    expect(failed.phase).toBe('failed');
    expect(analyzerReducer(failed, { type: 'input_changed', value: 'retry' }).phase).toBe('idle');
  });
});
