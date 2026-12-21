/** The API's limits (apps/api/src/uebungen.ts), for maxlength and counters. */
export const UEBUNG_LIMITS = {
  treffpunkt: 100,
  schluss: 100,
  thema: 80,
  mitnehmen: 500,
  beschreibung: 2000,
} as const;

/** Reads the text fields of an Übung form; empty optional fields become ''. */
export function readForm(form: HTMLFormElement) {
  const data = new FormData(form);
  const value = (name: string) => String(data.get(name) ?? '').trim();
  return {
    date: value('date'),
    startTime: value('startTime'),
    endTime: value('endTime'),
    treffpunkt: value('treffpunkt'),
    schluss: value('schluss'),
    thema: value('thema'),
    mitnehmen: value('mitnehmen'),
    beschreibung: value('beschreibung'),
  };
}

export const timesProblem = (start: string, end: string) =>
  end <= start ? 'Das Ende muss nach dem Beginn liegen.' : null;
