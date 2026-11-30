import { Button, ResponsiveModal } from '@kit/ui';
import { useT } from '#app/lib/messages';

type ConflictSubject = 'video' | 'page';

export interface VersionConflictDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReload: () => void;
  onOverwrite: () => void;
  /** What was edited; a video unless it says otherwise. */
  subject?: ConflictSubject;
}

/** Shown when the API refuses an edit made against a stale version: the creator picks, nothing fails silently. */
export function VersionConflictDialog({
  open,
  onOpenChange,
  onReload,
  onOverwrite,
  subject = 'video',
}: VersionConflictDialogProps) {
  const { tOr } = useT();

  return (
    <ResponsiveModal.Root open={open} onOpenChange={onOpenChange}>
      <ResponsiveModal.Content size="sm">
        <ResponsiveModal.Header>
          <ResponsiveModal.Title>
            {tOr(
              subject === 'page' ? 'studio.pageConflictTitle' : 'studio.editConflictTitle',
              {},
              ''
            )}
          </ResponsiveModal.Title>
          <ResponsiveModal.Description>
            {tOr(
              subject === 'page' ? 'studio.pageConflictBody' : 'studio.editConflictBody',
              {},
              ''
            )}
          </ResponsiveModal.Description>
        </ResponsiveModal.Header>
        <ResponsiveModal.Footer>
          <Button variant="outline" onClick={onReload}>
            {tOr('studio.editConflictReload', {}, '')}
          </Button>
          <Button variant="solid" tone="danger" onClick={onOverwrite}>
            {tOr('studio.editConflictOverwrite', {}, '')}
          </Button>
        </ResponsiveModal.Footer>
      </ResponsiveModal.Content>
    </ResponsiveModal.Root>
  );
}
