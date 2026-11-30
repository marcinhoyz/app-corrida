// Gravação da corrida por GPS, inclusive com a tela bloqueada.
// A tarefa em segundo plano precisa ser definida no escopo do módulo, e este arquivo
// é importado em src/app/_layout.tsx para que isso aconteça na inicialização do app.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import type { TrackPoint } from './geo';

export const LOCATION_TASK = 'gravacao-corrida';
const STORAGE_KEY = 'corrida-em-andamento';

type State = {
  status: 'idle' | 'recording' | 'paused';
  points: TrackPoint[];
  startedAt: number | null;
  /** Tempo total pausado (ms). É descontado dos timestamps para não inflar o tempo da corrida. */
  pausedMs: number;
  pausedAt: number | null;
};

const IDLE: State = { status: 'idle', points: [], startedAt: null, pausedMs: 0, pausedAt: null };
let state: State = IDLE;
const listeners = new Set<(s: State) => void>();

function emit() {
  for (const l of listeners) l(state);
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
}

export function subscribe(listener: (s: State) => void): () => void {
  listeners.add(listener);
  listener(state);
  return () => listeners.delete(listener);
}

export function getState(): State {
  return state;
}

/** Recupera uma corrida que estava em andamento se o app foi fechado. */
export async function restore(): Promise<void> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return;
  try {
    const saved = JSON.parse(raw) as State;
    const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
    state = { ...saved, status: saved.status === 'idle' ? 'idle' : running ? 'recording' : 'paused' };
    emit();
  } catch {
    await AsyncStorage.removeItem(STORAGE_KEY);
  }
}

function toPoint(loc: Location.LocationObject, pausedMs: number): TrackPoint {
  return {
    latitude: loc.coords.latitude,
    longitude: loc.coords.longitude,
    altitude: loc.coords.altitude,
    accuracy: loc.coords.accuracy,
    timestamp: loc.timestamp - pausedMs,
  };
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data || state.status !== 'recording') return;
  state = { ...state, points: [...state.points, ...data.locations.map((l) => toPoint(l, state.pausedMs))] };
  emit();
});

export async function requestPermissions(): Promise<string | null> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return 'Permita o acesso à localização para gravar a corrida.';
  const bg = await Location.requestBackgroundPermissionsAsync();
  if (bg.status !== 'granted') {
    return 'Para gravar com a tela bloqueada, permita a localização "o tempo todo" nas configurações.';
  }
  return null;
}

async function startUpdates() {
  await Location.startLocationUpdatesAsync(LOCATION_TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    distanceInterval: 5,
    timeInterval: 2000,
    activityType: Location.LocationActivityType.Fitness,
    showsBackgroundLocationIndicator: true,
    pausesUpdatesAutomatically: false,
    foregroundService: {
      notificationTitle: 'Gravando corrida',
      notificationBody: 'Seu trajeto está sendo registrado.',
    },
  });
}

async function stopUpdates() {
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  }
}

export async function start() {
  state = { ...IDLE, status: 'recording', startedAt: Date.now() };
  emit();
  await startUpdates();
}

export async function pause() {
  state = { ...state, status: 'paused', pausedAt: Date.now() };
  emit();
  await stopUpdates();
}

export async function resume() {
  const extra = state.pausedAt ? Date.now() - state.pausedAt : 0;
  state = { ...state, status: 'recording', pausedMs: state.pausedMs + extra, pausedAt: null };
  emit();
  await startUpdates();
}

/** Encerra a gravação e devolve os pontos coletados. */
export async function finish(): Promise<TrackPoint[]> {
  await stopUpdates();
  const points = state.points;
  state = IDLE;
  emit();
  await AsyncStorage.removeItem(STORAGE_KEY);
  return points;
}

export async function discard() {
  await finish();
}
