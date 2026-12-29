import { describe, expect, it } from 'vitest';
import {
  addCause, causesByDomain, createCheckIn, focusAreas, getExploration, overview, setCauseIntensity, setNeed, toggleEmotion, updateExploration,
} from '../src/core/checkin';
import { parseSaved, splitSaved, upsertEntry } from '../src/core/saved';
import { demoProvider } from '../src/providers/demo';
import { buildCauseMessages, buildChatMessages, parseCauseResult } from '../src/providers/mistral/prompts';

function rated(values: [string, number][]) {
  let c = createCheckIn(new Date('2026-12-29T10:00:00Z'));
  for (const [id, v] of values) c = setNeed(c, id as never, v);
  return c;
}

describe('focusAreas', () => {
  it('schlägt die Bereiche unter der Schwelle vor, den niedrigsten zuerst, höchstens drei', () => {
    const c = rated([['body', 6], ['safety', 2], ['social', 4], ['esteem', 5], ['growth', 9]]);
    expect(focusAreas(c)).toEqual(['safety', 'social', 'esteem']);
  });
  it('bei Gleichstand geht das grundlegendere Bedürfnis vor', () => {
    expect(focusAreas(rated([['growth', 3], ['body', 3], ['safety', 8], ['social', 8], ['esteem', 8]]))[0]).toBe('body');
  });
  it('ist alles ausreichend, wird der niedrigste Bereich angeboten', () => {
    expect(focusAreas(rated([['body', 9], ['safety', 8], ['social', 7], ['esteem', 10], ['growth', 9]]))).toEqual(['social']);
  });
});

describe('Gründe', () => {
  it('fügt ohne Doppelte hinzu und begrenzt die Stärke auf 1–10', () => {
    let e = getExploration(createCheckIn(), 'body');
    e = addCause(e, { label: 'Zu wenig Schlaf', domain: 'health', origin: 'suggested' });
    e = addCause(e, { label: ' zu  wenig schlaf ', domain: 'health', origin: 'own' });
    expect(e.causes).toHaveLength(1);
    e = setCauseIntensity(e, e.causes[0]!.id, 14);
    expect(e.causes[0]!.intensity).toBe(10);
  });
  it('fasst Gründe nach Lebensbereich zusammen', () => {
    let c = createCheckIn();
    let body = getExploration(c, 'body');
    body = addCause(body, { label: 'A', domain: 'work', origin: 'own' }, 3);
    body = addCause(body, { label: 'B', domain: 'health', origin: 'own' }, 8);
    c = updateExploration(c, body);
    let safety = addCause(getExploration(c, 'safety'), { label: 'C', domain: 'work', origin: 'own' }, 6);
    c = updateExploration(c, safety);
    expect(causesByDomain(c).map((d) => [d.domain, d.weight, d.count])).toEqual([['work', 9, 2], ['health', 8, 1]]);
  });
});

describe('overview', () => {
  it('zählt ausreichend erfüllte Bereiche und die Gefühlsbilanz', () => {
    let c = rated([['body', 7], ['safety', 3], ['social', 8], ['esteem', 5], ['growth', 6]]);
    c = toggleEmotion(c, 'happy', 6);
    c = toggleEmotion(c, 'sad', 2);
    c = toggleEmotion(c, 'own:wehmütig', 10);
    const o = overview(c);
    expect(o).toMatchObject({ sufficient: 2, rated: 5, average: 5.8, emotionBalance: 0.5 });
  });
});

describe('Speichern', () => {
  it('überspringt Kaputtes und sortiert den neuesten Check-in nach oben', () => {
    const old = { id: 'a', savedAt: 'x', checkIn: { ...createCheckIn(new Date('2026-01-01')), id: 'a' } };
    const fresh = { id: 'b', savedAt: 'y', checkIn: { ...createCheckIn(new Date('2026-06-01')), id: 'b' } };
    expect(parseSaved(JSON.stringify([old, { kaputt: true }]))).toHaveLength(1);
    expect(upsertEntry([fresh], old).map((e) => e.id)).toEqual(['b', 'a']);
  });
  it('legt Einträge aus neueren Versionen beiseite, statt sie zu verwerfen', () => {
    const current = { id: 'a', savedAt: 'x', checkIn: { ...createCheckIn(), id: 'a' } };
    const future = { id: 'z', savedAt: 'y', checkIn: { version: 2, id: 'z', intentions: ['Freunde anrufen'] } };
    const { entries, foreign } = splitSaved([current, future, 'kaputt']);
    expect(entries.map((e) => e.id)).toEqual(['a']);
    expect(foreign).toEqual([future, 'kaputt']);
  });
});

describe('Demo', () => {
  it('schlägt vorbereitete Gründe vor, ohne Bekanntes', async () => {
    const r = await demoProvider.suggestCauses({ checkIn: createCheckIn(), areaId: 'body', chat: [], known: ['Zu wenig Schlaf'] }, 6);
    expect(r.causes.length).toBeGreaterThan(3);
    expect(r.causes.some((c) => c.label === 'Zu wenig Schlaf')).toBe(false);
  });
});

describe('Mistral-Prompts', () => {
  const c = toggleEmotion(rated([['body', 3], ['safety', 8], ['social', 8], ['esteem', 8], ['growth', 8]]), 'exhausted', 8);
  it('nennt Gefühle, Einschätzungen und den Fokus', () => {
    const [system, user] = buildCauseMessages({ checkIn: c, areaId: 'body', chat: [], known: ['Kaum Bewegung'] }, 6);
    expect(system!.content).toContain('„Kaum Bewegung“');
    expect(user!.content).toContain('erschöpft (8/10)');
    expect(user!.content).toContain('Jetzt im Fokus: Körper');
  });
  it('beginnt das Gespräch für die API mit der Person', () => {
    const m = buildChatMessages({ checkIn: c, areaId: 'body', chat: [{ role: 'assistant', text: 'Was fehlt?' }, { role: 'user', text: 'Schlaf' }], known: [] });
    expect(m.map((x) => x.role)).toEqual(['system', 'user', 'assistant', 'user']);
  });
  it('filtert Doppeltes, Bekanntes und ungültige Bereiche', () => {
    const text = JSON.stringify({ analysis: '', crisis: true, causes: [
      { label: '**Schichtarbeit**', domain: 'work' }, { label: 'schichtarbeit', domain: 'work' },
      { label: 'Kaum Bewegung', domain: 'health' }, { label: 'Baustelle vorm Fenster', domain: 'erfunden' },
    ] });
    expect(parseCauseResult(text, ['Kaum Bewegung'], 5)).toEqual({
      crisis: true,
      causes: [{ label: 'Schichtarbeit', domain: 'work' }, { label: 'Baustelle vorm Fenster', domain: 'other' }],
    });
  });
});

describe('Teilgleiche Vorschläge', () => {
  it('lässt einen Vorschlag weg, der in einem bekannten Grund steckt', () => {
    const text = JSON.stringify({ analysis: '', crisis: false, causes: [{ label: 'Schichtarbeit', domain: 'work' }] });
    expect(parseCauseResult(text, ['Schichtarbeit oder Überstunden'], 3).causes).toEqual([]);
  });
});

import { domainTotals, emotionStats, historyPoints, pastCauses, recurringCauses } from '../src/core/history';
import { describeReminders, nextReminder, normalizeReminders, reminderSlots } from '../src/core/reminders';

describe('Verlauf', () => {
  const make = (iso: string, needs: [string, number][], emotions: [string, number][], causes: [string, string, number][]) => {
    let c = rated(needs);
    c = { ...c, id: iso, createdAt: iso };
    for (const [id, v] of emotions) c = toggleEmotion(c, id, v);
    let e = getExploration(c, 'body');
    for (const [label, domain, v] of causes) e = addCause(e, { label, domain: domain as never, origin: 'own' }, v);
    return updateExploration(c, e);
  };
  const a = make('2026-12-01T20:00:00Z', [['body', 3]], [['sad', 8]], [['Zu wenig Schlaf', 'health', 8]]);
  const b = make('2026-12-10T20:00:00Z', [['body', 7]], [['happy', 6], ['sad', 2]], [['zu wenig schlaf', 'health', 4], ['Lärm', 'money', 6]]);

  it('ordnet Punkte nach Zeit und filtert nach Zeitraum', () => {
    const points = historyPoints([b, a]);
    expect(points.map((p) => [p.needs.body, p.balance])).toEqual([[3, -1], [7, 0.5]]);
    expect(historyPoints([a, b], Date.parse('2026-12-05'))).toHaveLength(1);
  });
  it('schlägt frühere Gründe des Bereichs vor: häufigste zuerst, ohne den laufenden Check-in', () => {
    const past = pastCauses([a, b], 'body');
    expect(past.map((p) => [p.label, p.count, p.averageIntensity])).toEqual([['zu wenig schlaf', 2, 6], ['Lärm', 1, 6]]);
    expect(pastCauses([a, b], 'body', b.id).map((p) => p.label)).toEqual(['Zu wenig Schlaf']);
    expect(pastCauses([a, b], 'social')).toEqual([]);
  });
  it('zählt Gefühle, Lebensbereiche und wiederkehrende Gründe', () => {
    expect(emotionStats([a, b])[0]).toMatchObject({ id: 'sad', count: 2, averageIntensity: 5 });
    expect(domainTotals([a, b]).map((d) => [d.domain, d.weight])).toEqual([['health', 12], ['money', 6]]);
    expect(recurringCauses([a, b])).toEqual([{ label: 'Zu wenig Schlaf', count: 2, averageIntensity: 6 }]);
  });
});

describe('Erinnerungen', () => {
  const s = { enabled: true, times: ['20:00', '8:00', '20:00', 'quatsch'], days: [1, 2, 3, 4, 5] };
  it('bereinigt Uhrzeiten und Tage', () => {
    expect(normalizeReminders(s)).toEqual({ enabled: true, times: ['08:00', '20:00'], days: [1, 2, 3, 4, 5] });
    expect(describeReminders(s)).toBe('werktags um 08:00 und 20:00 Uhr');
  });
  it('findet die nächste Erinnerung und überspringt das Wochenende', () => {
    // Freitag, 1.1.2027, 21 Uhr Ortszeit → Montag 8 Uhr
    const next = nextReminder(s, new Date(2027, 0, 1, 21, 0));
    expect([next!.getDay(), next!.getHours()]).toEqual([1, 8]);
    expect(nextReminder(s, new Date(2027, 0, 1, 7, 0))!.getHours()).toBe(8);
    expect(nextReminder({ ...s, enabled: false })).toBeNull();
  });
  it('plant täglich einmal je Uhrzeit, sonst je Wochentag (Sonntag = 1)', () => {
    expect(reminderSlots({ enabled: true, times: ['20:00'], days: [1, 2, 3, 4, 5, 6, 7] })).toEqual([{ hour: 20, minute: 0 }]);
    expect(reminderSlots({ enabled: true, times: ['18:30'], days: [1, 7] })).toEqual([
      { hour: 18, minute: 30, weekday: 2 },
      { hour: 18, minute: 30, weekday: 1 },
    ]);
  });
});
