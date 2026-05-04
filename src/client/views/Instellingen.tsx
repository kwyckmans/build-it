import { useState, useEffect } from 'preact/hooks';
import type { Settings } from '../../shared/types';
import { ui } from '../utils/i18n';
import ConfirmModal from '../components/ConfirmModal';

export default function Instellingen() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<Settings>({ inflatiePercentage: 3, tijdlijnHorizon: 5 });
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [showImportConfirm, setShowImportConfirm] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/settings')
      .then(r => r.ok ? r.json() as Promise<Settings> : Promise.reject())
      .then(s => { setForm(s); setLoading(false); })
      .catch(() => { setError(ui.load_error); setLoading(false); });
  }, []);

  async function saveSettings(e: Event) {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(false);
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    if (!res.ok) { setSaveError(ui.save_error); return; }
    setForm(await res.json() as Settings);
    setSaveSuccess(true);
  }

  function handleFileChange(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0] ?? null;
    setImportFile(file);
    setImportError(null);
  }

  async function doImport() {
    if (!importFile) return;
    setShowImportConfirm(false);
    let parsed: unknown;
    try {
      parsed = JSON.parse(await importFile.text());
    } catch {
      setImportError('Ongeldig JSON-bestand.');
      return;
    }
    const res = await fetch('/api/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(parsed),
    });
    if (!res.ok) { setImportError(ui.save_error); return; }
    alert(ui.import_success);
    window.location.reload();
  }

  if (loading) return <p aria-busy="true">Laden…</p>;
  if (error) return <p class="error">{error}</p>;

  return (
    <div>
      <h2>Instellingen</h2>

      <form onSubmit={saveSettings} style="max-width:32rem">
        <label>
          {ui.inflation_label}
          <input
            type="number"
            min={0}
            max={20}
            step={0.1}
            required
            value={form.inflatiePercentage}
            onInput={e => setForm(f => ({
              ...f,
              inflatiePercentage: parseFloat((e.target as HTMLInputElement).value) || 0,
            }))}
          />
        </label>
        <label>
          {ui.horizon_label}
          <input
            type="number"
            min={1}
            max={20}
            required
            value={form.tijdlijnHorizon}
            onInput={e => setForm(f => ({
              ...f,
              tijdlijnHorizon: parseInt((e.target as HTMLInputElement).value, 10) || 1,
            }))}
          />
        </label>
        {saveError && <p class="error">{saveError}</p>}
        {saveSuccess && <p style="color:var(--pico-ins-color)">{ui.settings_saved}</p>}
        <button type="submit">{ui.save}</button>
      </form>

      <hr />

      <section>
        <h3>Export</h3>
        <p>Download alle data als JSON-bestand.</p>
        <button type="button" onClick={() => { window.location.href = '/api/export'; }}>
          {ui.export_data}
        </button>
      </section>

      <section style="margin-top:1.5rem">
        <h3>Import</h3>
        <p>Laad een eerder geëxporteerd JSON-bestand. Dit overschrijft alle huidige data.</p>
        <input type="file" accept=".json" onChange={handleFileChange} />
        {importFile && (
          <div style="margin-top:.5rem">
            <button type="button" onClick={() => setShowImportConfirm(true)}>
              {ui.import_data}
            </button>
          </div>
        )}
        {importError && <p class="error">{importError}</p>}
      </section>

      {showImportConfirm && (
        <ConfirmModal
          message={ui.import_confirm}
          onConfirm={doImport}
          onCancel={() => setShowImportConfirm(false)}
        />
      )}
    </div>
  );
}
