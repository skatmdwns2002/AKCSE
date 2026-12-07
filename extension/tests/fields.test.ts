import { beforeEach, describe, expect, it } from 'vitest';
import { cleanText, contextFor, findQuestions, matchProfileKey, type FormControl } from '../lib/fields';

function html(markup: string) {
  document.body.innerHTML = markup;
}

describe('findQuestions', () => {
  beforeEach(() => html(''));

  it('finds labels with their controls and fieldset legends', () => {
    html(`
      <form>
        <label for="fam">Family name(s) <span>(required)</span></label><input id="fam" name="familyName">
        <label>Given name(s) <input name="given"></label>
        <fieldset><legend>Have you ever been refused a visa or permit to any country?</legend>
          <label><input type="radio" name="r" value="y"> Yes</label>
          <label><input type="radio" name="r" value="n"> No</label>
        </fieldset>
      </form>`);
    const qs = findQuestions(document);
    expect(qs.map((q) => q.text)).toEqual([
      'Family name(s)',
      'Given name(s)',
      'Have you ever been refused a visa or permit to any country?',
    ]);
    expect(qs[0]!.control?.id).toBe('fam');
    expect(qs[1]!.control?.getAttribute('name')).toBe('given');
  });

  it('skips hidden questions and our own injected nodes', () => {
    html(`
      <div hidden><label for="a">Hidden question</label><input id="a"></div>
      <label for="b">Visible question <span data-visable="help">💡</span></label><input id="b">`);
    const qs = findQuestions(document);
    expect(qs).toHaveLength(1);
    expect(qs[0]!.text).toBe('Visible question');
  });

  it('uses aria-labelledby', () => {
    html(`<div id="lbl">Date of birth</div><input aria-labelledby="lbl" id="dob">`);
    const qs = findQuestions(document);
    expect(qs[0]!.text).toBe('Date of birth');
    expect(qs[0]!.control?.id).toBe('dob');
  });

  it('collects hint text and options as context', () => {
    html(`
      <section><h2>Personal details</h2>
      <label for="c">Country of citizenship</label>
      <select id="c" aria-describedby="h"><option value="">Select…</option><option>India</option><option>Korea, South</option></select>
      <p id="h">As shown in your passport.</p></section>`);
    const ctx = contextFor(findQuestions(document)[0]!);
    expect(ctx).toContain('As shown in your passport.');
    expect(ctx).toContain('Options: India; Korea, South');
    expect(ctx).toContain('Section: Personal details');
  });
});

describe('cleanText', () => {
  it('strips required markers and asterisks', () => {
    html(`<label id="x">* Email address (required)</label>`);
    expect(cleanText(document.getElementById('x')!)).toBe('Email address');
  });
});

describe('matchProfileKey', () => {
  const input = (attrs: string) => {
    html(`<input ${attrs}>`);
    return document.querySelector('input') as FormControl;
  };

  it.each([
    ['Family name(s)', 'familyName'],
    ['Surname', 'familyName'],
    ['Given name(s)', 'givenName'],
    ['Prénom(s)', 'givenName'],
    ['Middle name', 'middleName'],
    ['Date of birth', 'dateOfBirth'],
    ['Country of citizenship', 'citizenship'],
    ['Postal code', 'postalCode'],
    ['City/Town', 'city'],
    ['Province/State', 'province'],
    ['Country or territory', 'country'],
  ])('label "%s" -> %s', (label, key) => {
    expect(matchProfileKey(input('type="text"'), label)).toBe(key);
  });

  it.each([
    "Spouse's family name",
    "Mother's given name",
    'Name of school',
    'City of birth',
    'Country of birth',
    'Previous country of residence',
  ])('does not fill "%s"', (label) => {
    expect(matchProfileKey(input('type="text"'), label)).toBeNull();
  });

  it('prefers autocomplete, then input type, then name/id', () => {
    expect(matchProfileKey(input('autocomplete="family-name"'), 'Name')).toBe('familyName');
    expect(matchProfileKey(input('type="email"'), 'Contact')).toBe('email');
    expect(matchProfileKey(input('name="applicant_last_name"'), 'Field 3')).toBe('familyName');
    expect(matchProfileKey(input('name="spouse_last_name"'), 'Field 3')).toBeNull();
  });

  it('never fills radios or checkboxes', () => {
    expect(matchProfileKey(input('type="checkbox"'), 'Email')).toBeNull();
  });
});
