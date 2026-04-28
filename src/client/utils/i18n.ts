import type { Status, Priority, Execution } from '../../shared/types';

export const statusLabel: Record<Status, string> = {
  gepland: 'Gepland',
  bezig: 'Bezig',
  'grotendeels-klaar': 'Grotendeels klaar',
  gedaan: 'Gedaan',
  overgeslagen: 'Overgeslagen',
  idee: 'Idee',
};

export const priorityLabel: Record<Priority, string> = {
  kritiek: 'Kritiek',
  hoog: 'Hoog',
  middel: 'Middel',
  laag: 'Laag',
};

export const executionLabel: Record<Execution, string> = {
  zelf: 'Zelf',
  aannemer: 'Aannemer',
  gemengd: 'Zelf + aannemer',
};

// Includes OccurrenceStatus values ("gemist") not in the Status type.
const ALL_STATUS_LABELS: Record<string, string> = {
  ...statusLabel,
  gemist: 'Gemist',
};

export function getStatusLabel(status: string): string {
  return ALL_STATUS_LABELS[status] ?? status;
}

export const MONTH_ABBR = ['Jan', 'Feb', 'Mrt', 'Apr', 'Mei', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dec'] as const;

export const CATEGORY_SUGGESTIONS = [
  'constructie', 'interieur', 'exterieur', 'tuin', 'cv/klimaat',
  'veiligheid', 'elektra', 'loodgieterswerk', 'dak', 'riolering',
] as const;

export const ui = {
  add_task: 'Taak toevoegen',
  save: 'Opslaan',
  cancel: 'Annuleren',
  edit: 'Bewerken',
  delete: 'Verwijderen',
  confirm_delete: 'Weet je het zeker? Dit wordt permanent verwijderd.',
  mark_done: 'Markeer als gedaan',
  wont_do: 'Wil niet doen',
  log_unplanned: 'Log ongepland werk',
  back_to_timeline: '← Terug naar tijdlijn',
  this_year: 'dit jaar',
  no_tasks_this_year: 'Geen projecten gepland voor dit jaar.',
  load_error: 'Laden mislukt. Controleer de verbinding met de server.',
  save_error: 'Er is iets misgegaan bij het opslaan. Probeer het opnieuw.',
  schema_version_error: 'Dataversie komt niet overeen. Maak een back-up en werk de app bij.',
  unplanned: 'Ongepland',
  no_description: 'Geen omschrijving toegevoegd.',
} as const;
