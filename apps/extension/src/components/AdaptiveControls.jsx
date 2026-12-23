import { useState } from 'react';
import {
  COLOR_THEMES,
  DEFAULT_PROFILE_ID,
  FONT_FAMILIES,
  FONT_WEIGHT_OPTIONS,
  getRulerColor,
  RULER_COLORS,
} from '@readease/adaptive-reader';

function RangeRow({ id, label, value, min, max, step, unit, onChange }) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-sm font-medium text-slate-800">
          {label}
        </label>
        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
          {value}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-teal-600"
      />
    </div>
  );
}

function ToggleRow({ id, label, description, checked, onChange }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <label htmlFor={id} className="text-sm font-medium text-slate-800">
          {label}
        </label>
        {description && <p className="text-xs text-slate-500">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
          checked ? 'bg-teal-600' : 'bg-slate-300'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0.5'
          }`}
        />
      </button>
    </div>
  );
}

export default function AdaptiveControls({
  preferences,
  onChange,
  profiles,
  activeProfileId,
  onSelectProfile,
  onCreateProfile,
  onUpdateProfile,
  onDeleteProfile,
  onResetDefault,
}) {
  const [newProfileName, setNewProfileName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');

  const handlePatch = (patch) => {
    onChange({ ...preferences, ...patch });
  };

  const handleCreateSubmit = (event) => {
    event.preventDefault();
    const trimmed = newProfileName.trim();
    if (!trimmed) return;
    onCreateProfile(trimmed, preferences);
    setNewProfileName('');
  };

  const startEditing = (profile) => {
    setEditingId(profile.id);
    setEditingName(profile.name);
  };

  const commitEdit = (profile) => {
    const trimmed = editingName.trim() || profile.name;
    onUpdateProfile(profile.id, { name: trimmed, settings: preferences });
    setEditingId(null);
    setEditingName('');
  };

  const selectedProfile = profiles.find((p) => p.id === activeProfileId);

  return (
    <div className="space-y-6">
      {/* Reading Profiles */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Reading profiles</h2>
            <p className="text-xs text-slate-500">
              Save and switch between your own combinations of adaptive reading settings.
            </p>
          </div>
          <button
            type="button"
            onClick={onResetDefault}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
          >
            Reset to default
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onSelectProfile(DEFAULT_PROFILE_ID)}
            className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
              activeProfileId === DEFAULT_PROFILE_ID
                ? 'border-teal-600 bg-teal-50 text-teal-800'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Default
          </button>

          {profiles.map((profile) => {
            const isSelected = activeProfileId === profile.id;
            if (editingId === profile.id) {
              return (
                <div
                  key={profile.id}
                  className="flex items-center gap-1.5 rounded-lg border border-teal-500 bg-white px-2 py-1"
                >
                  <input
                    type="text"
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    aria-label="Edit profile name"
                    className="w-32 bg-transparent text-sm text-slate-900 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => commitEdit(profile)}
                    className="rounded bg-teal-600 px-2 py-0.5 text-xs font-medium text-white hover:bg-teal-700"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="rounded px-1.5 py-0.5 text-xs text-slate-500 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                </div>
              );
            }

            return (
              <div
                key={profile.id}
                className={`inline-flex items-center rounded-lg border text-sm transition ${
                  isSelected
                    ? 'border-teal-600 bg-teal-50 text-teal-800'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectProfile(profile.id)}
                  className="px-3 py-1.5 font-medium"
                >
                  {profile.name}
                </button>
                <button
                  type="button"
                  title="Edit profile name and save current settings"
                  onClick={() => startEditing(profile)}
                  className="border-l border-slate-200 px-2 py-1.5 text-xs text-slate-500 hover:text-slate-900"
                >
                  Edit
                </button>
                <button
                  type="button"
                  title="Delete profile"
                  onClick={() => onDeleteProfile(profile.id)}
                  className="border-l border-slate-200 px-2 py-1.5 text-xs text-rose-500 hover:text-rose-700"
                >
                  Delete
                </button>
              </div>
            );
          })}
        </div>

        {selectedProfile && (
          <div className="mt-3">
            <button
              type="button"
              onClick={() =>
                onUpdateProfile(selectedProfile.id, {
                  name: selectedProfile.name,
                  settings: preferences,
                })
              }
              className="text-xs font-medium text-teal-700 underline hover:text-teal-900"
            >
              Update &ldquo;{selectedProfile.name}&rdquo; with current settings
            </button>
          </div>
        )}

        <form onSubmit={handleCreateSubmit} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={newProfileName}
            onChange={(e) => setNewProfileName(e.target.value)}
            placeholder="New profile name (e.g., Late Night)"
            aria-label="New profile name"
            className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:bg-white"
          />
          <button
            type="submit"
            disabled={!newProfileName.trim()}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-50"
          >
            Create profile
          </button>
        </form>
      </section>

      {/* Live Page Application & Reading Aids */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">Reading aids</h2>
        <div className="mt-4 space-y-4">
          <ToggleRow
            id="toggle-apply-page"
            label="Apply styles directly to webpages"
            description="Apply typography, spacing, and color themes outside ReadEase reading mode."
            checked={preferences.applyToPage}
            onChange={(value) => handlePatch({ applyToPage: value })}
          />
          <ToggleRow
            id="toggle-focus-mode"
            label="Focus mode"
            description="Dim surrounding text to emphasize the current reading block."
            checked={preferences.focusMode}
            onChange={(value) => handlePatch({ focusMode: value })}
          />
        </div>
      </section>

      {/* Typography */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">Typography</h2>
        <div className="mt-4 space-y-5">
          <RangeRow
            id="font-size"
            label="Font size"
            value={preferences.fontSize}
            min={14}
            max={32}
            step={1}
            unit="px"
            onChange={(value) => handlePatch({ fontSize: value })}
          />

          <div>
            <label htmlFor="font-weight" className="block text-sm font-medium text-slate-800">
              Font weight
            </label>
            <select
              id="font-weight"
              value={preferences.fontWeight}
              onChange={(e) => handlePatch({ fontWeight: Number(e.target.value) })}
              className="mt-2 block w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:bg-white"
            >
              {FONT_WEIGHT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="font-family" className="block text-sm font-medium text-slate-800">
              Font family
            </label>
            <select
              id="font-family"
              value={preferences.fontFamily}
              disabled={preferences.dyslexiaFriendly}
              onChange={(e) =>
                handlePatch({
                  fontFamily: e.target.value,
                  dyslexiaFriendly: e.target.value === 'dyslexic',
                })
              }
              className="mt-2 block w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:bg-white disabled:opacity-60"
            >
              {FONT_FAMILIES.map((font) => (
                <option key={font.id} value={font.id}>
                  {font.label}
                </option>
              ))}
            </select>
          </div>

          <ToggleRow
            id="toggle-dyslexia"
            label="Dyslexia-friendly typography"
            description="Applies dyslexia-friendly font fallback and gently increases letter and word spacing."
            checked={preferences.dyslexiaFriendly}
            onChange={(value) => handlePatch({ dyslexiaFriendly: value })}
          />
        </div>
      </section>

      {/* Spacing */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">Spacing</h2>
        <div className="mt-4 space-y-5">
          <RangeRow
            id="letter-spacing"
            label="Letter spacing"
            value={preferences.letterSpacing}
            min={0}
            max={0.2}
            step={0.01}
            unit="em"
            onChange={(value) => handlePatch({ letterSpacing: value })}
          />
          <RangeRow
            id="word-spacing"
            label="Word spacing"
            value={preferences.wordSpacing}
            min={0}
            max={0.5}
            step={0.02}
            unit="em"
            onChange={(value) => handlePatch({ wordSpacing: value })}
          />
          <RangeRow
            id="line-height"
            label="Line height"
            value={preferences.lineHeight}
            min={1.2}
            max={2.4}
            step={0.05}
            unit=""
            onChange={(value) => handlePatch({ lineHeight: value })}
          />
          <RangeRow
            id="paragraph-spacing"
            label="Paragraph spacing"
            value={preferences.paragraphSpacing}
            min={0.5}
            max={2.5}
            step={0.1}
            unit="em"
            onChange={(value) => handlePatch({ paragraphSpacing: value })}
          />
        </div>
      </section>

      {/* Reading Appearance */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">Reading Appearance</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {COLOR_THEMES.map((theme) => {
            const active = preferences.theme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                aria-pressed={active}
                onClick={() => handlePatch({ theme: theme.id })}
                style={{
                  backgroundColor: theme.background,
                  color: theme.text,
                  borderColor: active ? theme.accent : theme.border,
                }}
                className={`rounded-xl border-2 px-3 py-3 text-left transition ${
                  active ? 'ring-2 ring-teal-500/40' : 'hover:opacity-90'
                }`}
              >
                <span className="block text-sm font-semibold">{theme.label}</span>
                <span className="mt-0.5 block text-xs" style={{ color: theme.muted }}>
                  Aa Bb Cc
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Reading Ruler */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">Reading Ruler</h2>
        <div className="mt-4 space-y-4">
          <ToggleRow
            id="toggle-reading-ruler-card"
            label="Enable Reading Ruler"
            description="Horizontal reading guide that follows your pointer, touch, or Alt+↑/↓."
            checked={preferences.readingRuler}
            onChange={(value) => handlePatch({ readingRuler: value })}
          />
          <RangeRow
            id="dashboard-ruler-height"
            label="Strip height"
            value={preferences.rulerHeight}
            min={20}
            max={120}
            step={2}
            unit="px"
            onChange={(value) => handlePatch({ rulerHeight: value })}
          />
          <RangeRow
            id="dashboard-ruler-opacity"
            label="Opacity"
            value={preferences.rulerOpacity}
            min={10}
            max={100}
            step={5}
            unit="%"
            onChange={(value) => handlePatch({ rulerOpacity: value })}
          />
          <div className="flex items-center justify-between pt-1">
            <span className="text-sm font-medium text-slate-800">Color</span>
            <div className="flex items-center gap-2">
              {RULER_COLORS.map((color) => {
                const active = preferences.rulerColor === color.id;
                return (
                  <button
                    key={color.id}
                    type="button"
                    title={color.label}
                    aria-label={`Ruler color ${color.label}`}
                    aria-pressed={active}
                    onClick={() => handlePatch({ rulerColor: color.id })}
                    style={{ backgroundColor: color.hex }}
                    className={`h-6 w-6 rounded-full border transition ${
                      active
                        ? 'border-slate-800 ring-2 ring-teal-500/40'
                        : 'border-slate-300 hover:scale-105'
                    }`}
                  />
                );
              })}
              <span
                aria-hidden="true"
                style={{
                  backgroundColor: getRulerColor(preferences.rulerColor).hex,
                  borderColor: getRulerColor(preferences.rulerColor).border,
                }}
                className="ml-1 inline-block h-5 w-8 rounded border"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
