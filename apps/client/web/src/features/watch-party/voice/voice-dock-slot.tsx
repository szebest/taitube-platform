import type { PartyRosterEntry } from '@vp/queries';
import { useVoice } from './voice-context';
import { LazyVoiceDock } from './voice-dock.lazy';
import { isInVoice } from './voice-port';

/** Mounts the voice dock, and with it the LiveKit client, only once the viewer has asked to join. */
export function VoiceDockSlot({
  roomId,
  roster,
}: {
  roomId: string;
  roster: readonly PartyRosterEntry[];
}) {
  const voice = useVoice();

  if (!voice || (!isInVoice(voice.snapshot) && !voice.joining && !voice.failure)) {
    return null;
  }

  return <LazyVoiceDock roomId={roomId} roster={roster} />;
}
