import { fromPromise, ignoreRejection } from '@kit/result';
import { useMutation } from '@tanstack/react-query';
import type { ChannelPageDraftView } from '@vp/api-contracts';
import type { ChannelLayout } from '@vp/domain';
import { ErrorCodes } from '@vp/errors';
import { failureCode, useApi } from '@vp/queries';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { type LayoutProblem, layoutProblem } from '../utils/layout-problem';
import { useSaveDraft } from './use-page-mutations';

const AUTOSAVE_DELAY_MS = 1500;

type DraftStatus = 'saved' | 'unsaved' | 'saving' | 'invalid' | 'failed' | 'conflict';

export interface DraftEditor {
  document: ChannelLayout;
  version: number;
  status: DraftStatus;
  problem: LayoutProblem | null;
  failure: unknown;
  edit: (next: ChannelLayout) => void;
  saveThen: (next?: (version: number) => void) => void;
  reload: () => void;
  overwrite: () => void;
}

/** The draft held in the browser: edits are autosaved under the version it was read at, and a conflict waits for the creator's choice. */
export function useDraftEditor(initial: ChannelPageDraftView): DraftEditor {
  const api = useApi();
  const [document, setDocument] = useState(initial.document);
  const [saved, setSaved] = useState(initial.document);
  const [version, setVersion] = useState(initial.version);
  const [conflict, setConflict] = useState(false);
  const save = useSaveDraft();
  const latest = useMutation({ mutationFn: () => api.channelPageStudio.getChannelPageDraft() });

  const problem = layoutProblem(document);
  const dirty = document !== saved;
  const blocked = conflict || problem !== null || save.isError;

  const inflight = useRef<{ saved: Promise<number | null>; document: ChannelLayout } | null>(null);

  const saveAt = (at: number) => {
    const edited = document;
    const request = fromPromise(
      save.mutateAsync({ document: edited, version: at }),
      (cause) => cause
    ).then((sent) => {
      if (sent.ok) {
        setVersion(sent.value.version);
        setSaved(edited);
        return sent.value.version;
      }
      setConflict(failureCode(sent.error) === ErrorCodes.VERSION_CONFLICT);
      return null;
    });
    const attempt = { saved: request, document: edited };
    inflight.current = attempt;
    void request.then(() => {
      if (inflight.current === attempt) {
        inflight.current = null;
      }
    });
    return request;
  };

  const autosave = useEffectEvent((edited: ChannelLayout) => {
    if (edited === document) {
      ignoreRejection(
        saveAt(version),
        'a failed save settles to null and raises the conflict state'
      );
    }
  });

  useEffect(() => {
    if (!dirty || blocked || save.isPending) {
      return;
    }
    const timer = setTimeout(() => autosave(document), AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [dirty, blocked, save.isPending, document]);

  const edit = (next: ChannelLayout) => {
    if (save.isError) {
      save.reset();
    }
    setDocument(next);
  };

  const saveThen = async (next?: (version: number) => void) => {
    const pending = inflight.current;
    const at = pending ? await pending.saved : version;
    if (at === null) {
      return;
    }
    const stale = pending ? pending.document !== document : dirty || version === 0;
    const result = stale ? await saveAt(at) : at;
    if (result !== null) {
      next?.(result);
    }
  };

  const reload = () =>
    latest.mutate(undefined, {
      onSuccess: (draft) => {
        setDocument(draft.document);
        setSaved(draft.document);
        setVersion(draft.version);
        setConflict(false);
      },
    });

  const overwrite = () =>
    latest.mutate(undefined, {
      onSuccess: (draft) => {
        setConflict(false);
        ignoreRejection(
          saveAt(draft.version),
          'a failed save settles to null and raises the conflict state'
        );
      },
    });

  const status = ((): DraftStatus => {
    if (conflict) {
      return 'conflict';
    }
    if (save.isPending) {
      return 'saving';
    }
    if (save.isError) {
      return 'failed';
    }
    if (problem !== null) {
      return 'invalid';
    }
    return dirty ? 'unsaved' : 'saved';
  })();

  return {
    document,
    version,
    status,
    problem,
    failure: save.error,
    edit,
    saveThen,
    reload,
    overwrite,
  };
}
