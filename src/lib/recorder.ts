// Gravação da corrida por GPS, inclusive com a tela bloqueada.
// A tarefa em segundo plano precisa ser definida no escopo do módulo, e este arquivo
// é importado em src/app/_layout.tsx para que isso aconteça na inicialização do app.
//
// Quando a localização em segundo plano não está disponível (por exemplo no Expo Go, ou se a
// pessoa não permitir "o tempo todo"), a gravação cai para o modo em primeiro plano: o GPS é
// lido enquanto o app está aberto e a tela é mantida acesa.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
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
  /** Trecho atual (aumenta a cada "Retomar"); veja TrackPoint.segment. */
  segment: number;
  /** Quando o trecho atual começou (ms). Pontos mais antigos (cache do GPS, entregas atrasadas) são ignorados. */
  segmentStartedAt: number | null;
};

const IDLE: State = {
  status: 'idle',
  points: [],
  startedAt: null,
  pausedMs: 0,
  pausedAt: null,
  segment: 0,
  segmentStartedAt: null,
};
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
    const saved = { ...IDLE, ...(JSON.parse(raw) as Partial<State>) };
    const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
    state = { ...saved, status: saved.status === 'idle' ? 'idle' : running ? 'recording' : 'paused' };
    emit();
  } catch {
    await AsyncStorage.removeItem(STORAGE_KEY);
  }
}

function toPoint(loc: Location.LocationObject, pausedMs: number, segment: number): TrackPoint {
  return {
    latitude: loc.coords.latitude,
    longitude: loc.coords.longitude,
    altitude: loc.coords.altitude,
    accuracy: loc.coords.accuracy,
    timestamp: loc.timestamp - pausedMs,
    segment,
  };
}

function onLocations(locations: Location.LocationObject[]) {
  if (state.status !== 'recording') return;
  const since = state.segmentStartedAt ?? 0;
  const fresh = locations.filter((l) => l.timestamp >= since);
  if (!fresh.length) return;
  state = { ...state, points: [...state.points, ...fresh.map((l) => toPoint(l, state.pausedMs, state.segment))] };
  emit();
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data) return;
  onLocations(data.locations);
});

/** 'background' grava com a tela bloqueada; 'foreground' só com o app aberto (tela fica acesa). */
export type Mode = 'background' | 'foreground';
let backgroundAllowed = false;
let mode: Mode = 'background';
let watcher: Location.LocationSubscription | null = null;
const KEEP_AWAKE_TAG = 'gravacao-corrida';

export function getMode(): Mode {
  return mode;
}

export async function requestPermissions(): Promise<string | null> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return 'Permita o acesso à localização para gravar a corrida.';
  try {
    const bg = await Location.requestBackgroundPermissionsAsync();
    backgroundAllowed = bg.status === 'granted';
  } catch {
    // Expo Go e alguns aparelhos não oferecem localização em segundo plano.
    backgroundAllowed = false;
  }
  return null;
}

const UPDATE_OPTIONS = {
  accuracy: Location.Accuracy.BestForNavigation,
  distanceInterval: 5,
  timeInterval: 2000,
};

async function startUpdates() {
  if (backgroundAllowed) {
    try {
      await Location.startLocationUpdatesAsync(LOCATION_TASK, {
        ...UPDATE_OPTIONS,
        activityType: Location.LocationActivityType.Fitness,
        showsBackgroundLocationIndicator: true,
        pausesUpdatesAutomatically: false,
        foregroundService: {
          notificationTitle: 'Gravando corrida',
          notificationBody: 'Seu trajeto está sendo registrado.',
        },
      });
      mode = 'background';
      return;
    } catch {
      // Cai para o modo em primeiro plano abaixo.
    }
  }
  mode = 'foreground';
  watcher = await Location.watchPositionAsync(UPDATE_OPTIONS, (loc) => onLocations([loc]));
  await activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
}

async function stopUpdates() {
  if (watcher) {
    watcher.remove();
    watcher = null;
    deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
  }
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  }
}

export async function start() {
  const now = Date.now();
  state = { ...IDLE, status: 'recording', startedAt: now, segmentStartedAt: now };
  emit();
  await startUpdates();
}

export async function pause() {
  state = { ...state, status: 'paused', pausedAt: Date.now() };
  emit();
  await stopUpdates();
}

export async function resume() {
  const now = Date.now();
  const extra = state.pausedAt ? now - state.pausedAt : 0;
  state = {
    ...state,
    status: 'recording',
    pausedMs: state.pausedMs + extra,
    pausedAt: null,
    segment: state.segment + 1,
    segmentStartedAt: now,
  };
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
