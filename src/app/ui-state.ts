/* Estado de la interfaz (qué página, filtros, selección, etc.). No contiene datos de negocio. */
import { create } from 'zustand';
import type { Zone } from '../lib/data/constants';

export type Modal =
  | { type: 'reprogramar'; id: string; date: string | null; slot: string | null }
  | { type: 'cancelar'; id: string }
  | { type: 'cliCancel'; id: string }
  | { type: 'cliErase'; id: string }
  | null;

export interface Filters { estado: string; zona: string; contratista: string; dia: string; q: string }
export const EMPTY_FILTERS: Filters = { estado: '', zona: '', contratista: '', dia: '', q: '' };

export interface LabState {
  day: string | null;
  crew: string;
  scenario: 'hub' | 'ampliado';
  leg: number | null;
  alt: number;
  view: 'una' | 'todas';
  traffic: boolean;
  evalId: string | null;
  evalSlot: string | null;
}

export interface QuickState {
  form: { name: string; phone: string; dni: string; zone: Zone; address: string; contractor: string };
  results: import('../lib/rules/store').QuickOption[] | null;
  sel: number;
  created: string | null;
  errors: Partial<Record<'name' | 'phone' | 'dni', string>>;
}
export const EMPTY_QUICK: QuickState = { form: { name: '', phone: '', dni: '', zone: 'Los Olivos', address: '0', contractor: '' }, results: null, sel: 0, created: null, errors: {} };

export interface UiState {
  pluzPage: string;
  contraPage: string;
  selected: string | null;
  filters: Filters;
  simId: string;
  simRep: boolean;
  agendaDay: string | null;
  agendaZone: string;
  feed: string;
  lab: LabState;
  modal: Modal;
  quick: QuickState;
  nav: boolean;
  mapFull: string | null;
  pluzMapDay: string | null;
  tech: { open: string | null; tab: 'lista' | 'mapa'; howto: boolean; alt: number; result: Record<string, string>; comment: Record<string, string> };
  clientFrom: boolean;
  clientUi: { date: string | null; slot: string | null; rep: boolean };
}

export const initialUi = (): UiState => ({
  pluzPage: 'resumen',
  contraPage: 'agenda',
  selected: null,
  filters: { ...EMPTY_FILTERS },
  simId: 'FT-2026-1041',
  simRep: false,
  agendaDay: null,
  agendaZone: '',
  feed: 'todos',
  lab: { day: null, crew: '1', scenario: 'hub', leg: null, alt: 0, view: 'una', traffic: true, evalId: null, evalSlot: null },
  modal: null,
  quick: structuredClone(EMPTY_QUICK),
  nav: false,
  mapFull: null,
  pluzMapDay: null,
  tech: { open: null, tab: 'lista', howto: false, alt: 0, result: {}, comment: {} },
  clientFrom: false,
  clientUi: { date: null, slot: null, rep: false }
});

export const useUi = create<UiState>(() => initialUi());
export const setUi = (patch: Partial<UiState> | ((s: UiState) => Partial<UiState>)) => useUi.setState(patch);
export const setLab = (patch: Partial<LabState>) => useUi.setState((s) => ({ lab: { ...s.lab, ...patch } }));
export const setTech = (patch: Partial<UiState['tech']>) => useUi.setState((s) => ({ tech: { ...s.tech, ...patch } }));
export const resetUi = () => useUi.setState(initialUi());
