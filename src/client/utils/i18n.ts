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
  add_subtask: 'Subtaak toevoegen',
  add: 'Toevoegen',
  save: 'Opslaan',
  cancel: 'Annuleren',
  edit: 'Bewerken',
  delete: 'Verwijderen',
  confirm_delete: 'Weet je het zeker? Dit wordt permanent verwijderd.',
  mark_done: 'Markeer als gedaan',
  wont_do: 'Wil niet doen',
  wont_do_confirm: "Weet je het zeker? De status wordt op 'overgeslagen' gezet.",
  wont_do_recurring_tooltip: 'Gebruik eindjaar om een terugkerende taak te stoppen.',
  log_unplanned: 'Log ongepland werk',
  log_completion: 'Log voltooiing',
  back_to_timeline: '← Terug naar tijdlijn',
  this_year: 'dit jaar',
  no_tasks_this_year: 'Geen projecten gepland voor dit jaar.',
  load_error: 'Laden mislukt. Controleer de verbinding met de server.',
  save_error: 'Er is iets misgegaan bij het opslaan. Probeer het opnieuw.',
  schema_version_error: 'Dataversie komt niet overeen. Maak een back-up en werk de app bij.',
  cycle_error: 'Kan afhankelijkheid niet toevoegen: dit zou een kringverwijzing veroorzaken.',
  unplanned: 'Ongepland',
  no_description: 'Geen omschrijving toegevoegd.',
  no_history: 'Nog geen geschiedenis.',
  subtasks: 'Subtaken',
  dependencies: 'Afhankelijkheden',
  required_after: 'Vereist na:',
  blocked_by_this: 'Geblokkeerd door dit project:',
  related_history: 'Gerelateerde geschiedenis',
  actual_cost: 'Werkelijke kosten',
  notes: 'Notities',
  completed_on: 'Voltooid op',
  month_optional: 'Maand (optioneel)',
  mark_done_date_warning: 'Aanpassen van datum kan overeenkomst met herhaling verstoren.',
  dep_search_placeholder: 'Zoek taak…',
  dep_recurring_note: 'Afhankelijkheid van een terugkerende taak gebruikt het startjaar.',
  confirm_remove_subtask: 'Subtaak verwijderen?',
  // Geschiedenis
  delete_entry: 'Invoer verwijderen',
  confirm_delete_entry: 'Weet je het zeker? Deze geschiedenisregel wordt permanent verwijderd.',
  year_label: 'Jaar',
  month_label: 'Maand (optioneel)',
  actual_cost_label: 'Werkelijke kosten (€)',
  log_unplanned_title: 'Ongepland werk loggen',
  // Onderhoud
  overdue: 'Achterstallig',
  this_year_maintenance: 'Dit jaar',
  upcoming: 'Aankomend',
  no_recurring_tasks: 'Geen terugkerende taken gevonden.',
  last_completed: 'Laatst voltooid',
  no_record: 'Geen record',
  // Phase 6 — Settings
  inflation_label: 'Inflatie per jaar (%)',
  horizon_label: 'Tijdlijn horizon (jaren)',
  export_data: 'Exporteer data',
  import_data: 'Importeer data',
  import_confirm: 'Dit overschrijft alle huidige data. Weet je het zeker?',
  settings_saved: 'Instellingen opgeslagen.',
  import_success: 'Data geïmporteerd. De pagina wordt herladen.',
  // Phase 6 — Timeline
  no_tasks: 'Nog geen projecten. Voeg een project toe om te beginnen.',
  // Phase 6 — UX
  offline_banner: 'Geen verbinding met de server.',
  unsaved_changes: 'Je hebt onopgeslagen wijzigingen. Wil je toch doorgaan?',
  invalid_json: 'Ongeldig JSON-bestand.',
} as const;
