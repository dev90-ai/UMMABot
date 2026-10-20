import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { File } from 'expo-file-system';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import type { VoiceInput } from '@/services/api/types';

export const MAX_RECORDING_MS = 60_000;

/** Small mono AAC recordings keep uploads light (~0.5 MB per minute). */
const VOICE_PRESET = {
  ...RecordingPresets.LOW_QUALITY,
  extension: '.m4a',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 48000,
};

/**
 * Records a short voice message. The audio is read into memory, the file is
 * deleted immediately, and the server transcribes it without storing it.
 */
export function useVoiceRecorder() {
  const recorder = useAudioRecorder(VOICE_PRESET);
  const state = useAudioRecorderState(recorder, 250);
  const [busy, setBusy] = useState(false);
  const autoStop = useRef<ReturnType<typeof setTimeout> | null>(null);

  const start = useCallback(async () => {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) throw new AppError('forbidden', 'Allow microphone access for UMMABot in your phone settings to send voice messages.');
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
  }, [recorder]);

  const discardFile = (uri: string | null) => {
    if (!uri) return;
    try {
      new File(uri).delete();
    } catch {
      // Temporary file — the OS cleans it up anyway.
    }
  };

  /** Stops and returns the recording as base64 (or null when too short / cancelled). */
  const stop = useCallback(async (): Promise<VoiceInput | null> => {
    if (autoStop.current) clearTimeout(autoStop.current);
    setBusy(true);
    try {
      const duration = recorder.currentTime ?? 0;
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const uri = recorder.uri;
      if (!uri || duration < 0.8) {
        discardFile(uri);
        return null;
      }
      const file = new File(uri);
      const base64 = await file.base64();
      discardFile(uri);
      return { base64, mimeType: 'audio/mp4' };
    } catch (err) {
      logger.warn('voice.stop_failed', { err: err as Error });
      throw new AppError('unknown', 'The recording could not be saved. Please try again.');
    } finally {
      setBusy(false);
    }
  }, [recorder]);

  const cancel = useCallback(async () => {
    if (autoStop.current) clearTimeout(autoStop.current);
    try {
      await recorder.stop();
      discardFile(recorder.uri);
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    } catch {
      // ignore
    }
  }, [recorder]);

  return { start, stop, cancel, isRecording: state.isRecording, durationMs: state.durationMillis ?? 0, busy };
}

/* ---------------------------------------------------------------------------
 * Text-to-speech (on-device voice). Somali uses a Somali voice when the phone
 * has one installed; otherwise the student is told it isn't available.
 * ------------------------------------------------------------------------- */

let somaliVoice: string | null | undefined;

async function findSomaliVoice(): Promise<string | null> {
  if (somaliVoice !== undefined) return somaliVoice;
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    somaliVoice = voices.find((v) => v.language?.toLowerCase().startsWith('so'))?.identifier ?? null;
  } catch {
    somaliVoice = null;
  }
  return somaliVoice;
}

/** Strips bullets/markdown so speech sounds natural. */
const speakable = (text: string) => text.replace(/^\s*[•*-]\s+/gm, '').replace(/\n{2,}/g, '. ').replace(/\n/g, ' ');

export async function speak(text: string, language: string | null, onDone?: () => void): Promise<{ ok: boolean; reason?: string }> {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && !('speechSynthesis' in window)) return { ok: false, reason: 'Read-aloud is not supported in this browser.' };
  await Speech.stop();
  if (language === 'so') {
    const voice = await findSomaliVoice();
    if (!voice) return { ok: false, reason: 'No Somali voice is installed on this phone. Add one in your phone’s text-to-speech settings.' };
    Speech.speak(speakable(text), { voice, language: 'so', rate: 0.95, onDone, onStopped: onDone, onError: () => onDone?.() });
    return { ok: true };
  }
  Speech.speak(speakable(text), { language: 'en', rate: 0.98, onDone, onStopped: onDone, onError: () => onDone?.() });
  return { ok: true };
}

export function stopSpeaking() {
  void Speech.stop();
}

/** Tracks which message is being read aloud. */
export function useSpeaker() {
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  useEffect(() => () => stopSpeaking(), []);
  const toggle = useCallback(
    async (id: string, text: string, language: string | null): Promise<string | null> => {
      if (speakingId === id) {
        stopSpeaking();
        setSpeakingId(null);
        return null;
      }
      const r = await speak(text, language, () => setSpeakingId((cur) => (cur === id ? null : cur)));
      if (!r.ok) return r.reason ?? 'Read-aloud is not available.';
      setSpeakingId(id);
      return null;
    },
    [speakingId],
  );
  return { speakingId, toggle };
}
