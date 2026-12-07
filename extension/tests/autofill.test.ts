import { describe, expect, it, vi } from 'vitest';
import { countryVariants, fillPage, formatDate } from '../lib/autofill';

const profile = {
  givenName: 'Minji',
  familyName: 'Kim',
  dateOfBirth: '2003-04-09',
  email: 'minji@example.com',
  citizenship: 'South Korea',
  city: 'Victoria',
};

describe('fillPage', () => {
  it('fills empty matching fields, keeps typed values, fires events', () => {
    document.body.innerHTML = `
      <label for="g">Given name(s)</label><input id="g">
      <label for="f">Family name(s)</label><input id="f" value="Lee">
      <label for="d">Date of birth</label><input id="d" type="date">
      <label for="e">Email address</label><input id="e" type="email">
      <label for="s">Spouse's given name</label><input id="s">
      <label for="c">Country of citizenship</label>
      <select id="c"><option value="">Select</option><option value="IND">India</option><option value="KOR">Korea, South</option></select>`;
    const onInput = vi.fn();
    document.getElementById('g')!.addEventListener('input', onInput);

    const report = fillPage(profile, document);
    const val = (id: string) => (document.getElementById(id) as HTMLInputElement).value;

    expect(val('g')).toBe('Minji');
    expect(val('f')).toBe('Lee'); // not overwritten
    expect(val('d')).toBe('2003-04-09');
    expect(val('e')).toBe('minji@example.com');
    expect(val('s')).toBe(''); // spouse field untouched
    expect(val('c')).toBe('KOR');
    expect(onInput).toHaveBeenCalled();
    expect(report.filled.map((f) => f.key).sort()).toEqual(['citizenship', 'dateOfBirth', 'email', 'givenName']);
    expect(report.skippedFilled.map((f) => f.key)).toEqual(['familyName']);
  });

  it('reports selects it cannot match', () => {
    document.body.innerHTML = `<label for="c">Country of citizenship</label>
      <select id="c"><option value="">Select</option><option>India</option></select>`;
    const report = fillPage(profile, document);
    expect(report.failed).toHaveLength(1);
  });
});

describe('helpers', () => {
  it('formats dates by placeholder', () => {
    document.body.innerHTML = `<input id="a" placeholder="DD/MM/YYYY"><input id="b">`;
    expect(formatDate('2003-04-09', document.getElementById('a') as HTMLInputElement)).toBe('09/04/2003');
    expect(formatDate('2003-04-09', document.getElementById('b') as HTMLInputElement)).toBe('2003-04-09');
  });

  it('knows common country spellings', () => {
    expect(countryVariants('South Korea')).toContain('korea, south');
    expect(countryVariants('Vietnam')).toContain('viet nam');
    expect(countryVariants('Narnia')).toEqual(['narnia']);
  });
});
