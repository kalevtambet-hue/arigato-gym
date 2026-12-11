import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../db/appDb';
import { SettingsPage } from './SettingsPage';
import { getExerciseRestSeconds, getShowExerciseRestTimer } from './exerciseRestTimer';
import { getDefaultRestSeconds } from './restDuration';
import { getRestEndSoundEnabled } from './restEndSound';

const restChime = vi.hoisted(() => ({ playRestChime: vi.fn(), unlockAudio: vi.fn() }));
vi.mock('../../lib/restChime', () => restChime);

async function clearDatabase() {
  await db.transaction(
    'rw',
    [db.exerciseEvents, db.setResults, db.sessionExercises, db.sessions, db.dayExercises, db.workoutDays, db.exercises],
    async () => {
      await db.exerciseEvents.clear();
      await db.setResults.clear();
      await db.sessionExercises.clear();
      await db.sessions.clear();
      await db.dayExercises.clear();
      await db.workoutDays.clear();
      await db.exercises.clear();
    },
  );
}

beforeEach(clearDatabase);

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

afterEach(clearDatabase);

describe('SettingsPage', () => {
  it('restores an archived workout day', async () => {
    await db.workoutDays.add({ id: 'archived-day', name: 'Vana päev', notes: '', sortOrder: 0, isArchived: true, createdAt: '2026-09-16T00:00:00.000Z', updatedAt: '2026-09-16T00:00:00.000Z' });
    const user = userEvent.setup();
    render(<SettingsPage />);

    expect(await screen.findByText('Vana päev')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Taasta Vana päev' }));

    await waitFor(async () => expect((await db.workoutDays.get('archived-day'))?.isArchived).toBe(false));
  });

  it('shows app version and build information', () => {
    render(<SettingsPage />);

    expect(screen.getByText(`Versioon ${__APP_VERSION__} (${__APP_BUILD__})`)).toBeInTheDocument();
  });

  it('describes where exercises, days and rest time are managed in the usage help', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);

    await user.click(screen.getByText('Kasutamine'));

    expect(screen.getByText('Lisa harjutused lehel Harjutused ja treeningpäevad lehel Kavad.')).toBeVisible();
    expect(screen.getByText('Puhkeaega saad muuta treeningu ajal nupuga Muuda sihti. Uued harjutused saavad Seadete vaikimisi puhkeaja.')).toBeVisible();
    expect(screen.queryByText(/Kavad lehel baasharjutused/)).not.toBeInTheDocument();
    expect(screen.queryByText(/saad määrata puhkeaja/)).not.toBeInTheDocument();
  });

  it('shows collapsible help sections', () => {
    render(<SettingsPage />);

    expect(screen.getByRole('heading', { name: 'Abi' })).toBeInTheDocument();
    expect(screen.getByText('Vali teema, et juhist avada.')).toBeInTheDocument();
    expect(screen.getByText('Privaatsus')).toBeInTheDocument();
    expect(screen.getByText('Paigaldamine')).toBeInTheDocument();
    expect(screen.getByText('Kasutamine')).toBeInTheDocument();
    expect(screen.getByText('Varundus')).toBeInTheDocument();
    expect(screen.getByText('Tõrkeotsing')).toBeInTheDocument();
  });

  it('explains progression charts, personal records and volume analysis in Help', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);

    await user.click(screen.getByText('Statistika ja rekordid'));

    expect(screen.getByText(/Lehel Veel -> Mahuanalüüs näed tonnaaži/)).toBeVisible();
    expect(screen.getByText(/Hinnanguline 1RM arvutatakse Epley valemiga/)).toBeVisible();
  });

  it('explains local storage and successful data transfer in Help', () => {
    render(<SettingsPage />);

    expect(screen.getByText(/ainult selles seadmes ja brauseris/i)).toBeInTheDocument();
    expect(screen.getByText(/Õnnestunud impordi või ekspordi järel/i)).toBeInTheDocument();
    expect(screen.getByText(/Versioon tähistab väljalaset/i)).toBeInTheDocument();
  });

  it('does not clear data when deletion is cancelled', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    await db.exercises.add({
      id: 'exercise-1', name: 'Test', machineNumber: '', notes: '', createdAt: '2026-08-03T00:00:00.000Z', updatedAt: '2026-08-03T00:00:00.000Z',
    });
    const user = userEvent.setup();
    render(<SettingsPage />);

    await user.click(screen.getByRole('button', { name: 'Kustuta kõik lokaalsed andmed' }));

    expect(await db.exercises.count()).toBe(1);
  });

  it('clears data after confirmed deletion', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await db.exercises.add({
      id: 'exercise-1', name: 'Test', machineNumber: '', notes: '', createdAt: '2026-08-03T00:00:00.000Z', updatedAt: '2026-08-03T00:00:00.000Z',
    });
    const user = userEvent.setup();
    render(<SettingsPage />);

    await user.click(screen.getByRole('button', { name: 'Kustuta kõik lokaalsed andmed' }));

    await waitFor(async () => expect(await db.exercises.count()).toBe(0));
    expect(screen.getByRole('status')).toHaveTextContent('Kõik lokaalsed andmed on kustutatud');
  });

  it('lets the user save a dark theme preference', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.selectOptions(screen.getByLabelText('Välimus'), 'dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('treeninguabiline-theme')).toBe('dark');
  });

  it('lets the user pick a colour palette', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.selectOptions(screen.getByLabelText('Värvilahendus'), 'ootrenn');
    expect(document.documentElement.dataset.palette).toBe('ootrenn');
    expect(localStorage.getItem('treeninguabiline-palette')).toBe('ootrenn');
  });

  it('offers the experimental palettes for testing', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    for (const palette of ['titan', 'heritage', 'nordicsteel']) {
      await user.selectOptions(screen.getByLabelText('Värvilahendus'), palette);
      expect(document.documentElement.dataset.palette).toBe(palette);
      expect(localStorage.getItem('treeninguabiline-palette')).toBe(palette);
    }
  });

  it('saves a valid default rest duration after the user clears and types a new value', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);

    const restDuration = screen.getByLabelText('Vaikimisi puhkeaeg (sek)');
    expect(restDuration).toHaveValue(60);

    await user.clear(restDuration);
    expect(restDuration).toHaveValue(null);
    expect(getDefaultRestSeconds()).toBe(60);
    await user.type(restDuration, '90');
    expect(restDuration).toHaveValue(90);
    expect(getDefaultRestSeconds()).toBe(90);
  });

  it('saves exercise-rest duration and visibility independently from default set rest', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);

    const exerciseRest = screen.getByLabelText('Harjutustevaheline puhkeaeg (sek)');
    await user.clear(exerciseRest);
    await user.type(exerciseRest, '120');
    await user.click(screen.getByLabelText('Näita harjutustevahelist taimerit'));

    expect(getExerciseRestSeconds()).toBe(120);
    expect(getShowExerciseRestTimer()).toBe(false);
    expect(getDefaultRestSeconds()).toBe(60);
  });

  it('turns the rest end chime off and plays a preview when it is turned back on', async () => {
    const user = userEvent.setup();
    restChime.playRestChime.mockClear();
    render(<SettingsPage />);

    const toggle = screen.getByLabelText('Helisignaal puhkeaja lõpus');
    expect(toggle).toBeChecked();

    await user.click(toggle);
    expect(getRestEndSoundEnabled()).toBe(false);
    expect(restChime.playRestChime).not.toHaveBeenCalled();

    await user.click(toggle);
    expect(getRestEndSoundEnabled()).toBe(true);
    expect(restChime.playRestChime).toHaveBeenCalledTimes(1);
  });

  it('marks the timer settings section for compact controls', () => {
    render(<SettingsPage />);

    expect(screen.getByRole('heading', { name: 'Treening' }).closest('article')).toHaveClass(
      'timer-settings-section',
    );
  });

  it('keeps the latest valid rest duration when the same edit becomes fractional', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);

    const restDuration = screen.getByLabelText('Vaikimisi puhkeaeg (sek)');
    await user.clear(restDuration);
    await user.type(restDuration, '90');
    expect(getDefaultRestSeconds()).toBe(90);

    await user.type(restDuration, '.5');
    expect(restDuration).toHaveValue(90.5);
    expect(getDefaultRestSeconds()).toBe(90);
    await user.tab();
    expect(restDuration).toHaveValue(90);
  });

  it('keeps invalid rest-duration drafts out of storage and resets them on blur', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);

    const restDuration = screen.getByLabelText('Vaikimisi puhkeaeg (sek)');
    await user.clear(restDuration);
    await user.type(restDuration, '90');
    expect(getDefaultRestSeconds()).toBe(90);

    await user.clear(restDuration);
    expect(restDuration).toHaveValue(null);
    expect(getDefaultRestSeconds()).toBe(90);
    await user.tab();
    expect(restDuration).toHaveValue(90);

    await user.clear(restDuration);
    await user.type(restDuration, '-1');
    expect(restDuration).toHaveValue(-1);
    expect(getDefaultRestSeconds()).toBe(90);
    await user.tab();
    expect(restDuration).toHaveValue(90);

  });

  it('retains partial session status when importing sessions CSV', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    const csv = [
      'id,workoutDayId,performedAt,status,createdAt,updatedAt',
      'session-1,day-1,2026-08-02T10:00:00.000Z,partial,2026-08-02T10:00:00.000Z,2026-08-02T10:00:00.000Z',
    ].join('\n');
    const file = new File([csv], 'sessioonid.csv', { type: 'text/csv' });

    await user.upload(screen.getByLabelText('Impordi CSV'), file);

    await waitFor(async () => {
      expect((await db.sessions.get('session-1'))?.status).toBe('partial');
    });
    expect(screen.getByRole('status')).toHaveTextContent('CSV import õnnestus');
  });

  it('confirms a successful JSON backup import', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    const backup = JSON.stringify({
      exercises: [], workoutDays: [], dayExercises: [], sessions: [], sessionExercises: [], setResults: [], exerciseEvents: [],
    });

    await user.upload(
      screen.getByLabelText('Impordi varundus'),
      new File([backup], 'treeninguabiline-varundus.json', { type: 'application/json' }),
    );

    expect(await screen.findByRole('status')).toHaveTextContent('Varunduse import õnnestus');
  });

  it('confirms a successful backup export', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);

    await user.click(screen.getByRole('button', { name: 'Ekspordi varundus' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Varunduse eksport õnnestus');
  });
});
