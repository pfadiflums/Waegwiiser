import { Confirm } from './confirm';

describe('Confirm', () => {
  it('ask() resolves true on confirm and false on cancel', async () => {
    const confirm = new Confirm();
    const yes = confirm.ask('Löschen?', 'Sicher?');
    confirm.answer('');
    expect(await yes).toBeTrue();
    const no = confirm.ask('Löschen?', 'Sicher?');
    confirm.answer(null);
    expect(await no).toBeFalse();
  });

  it('prompt() resolves the entered text, or null', async () => {
    const confirm = new Confirm();
    const reason = confirm.prompt('Absagen?', '…', 'Absagen', { label: 'Grund', maxLength: 200 });
    expect(confirm.question()?.input?.label).toBe('Grund');
    confirm.answer('Schnee');
    expect(await reason).toBe('Schnee');
    const first = confirm.prompt('A', '', 'OK', { label: 'x', maxLength: 1 });
    void confirm.ask('B', '');
    expect(await first)
      .withContext('a new question cancels the open one')
      .toBeNull();
  });
});
