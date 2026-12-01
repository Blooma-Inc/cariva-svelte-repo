import { expect, it } from 'vitest';
import {
  receivePhone,
  editPhone,
  changePhoneCountry
} from '../src/lib/components/form-inputs/tel-field/phone-value';

it('normalizes a national number with the configured country and initializes validity', () => {
  expect(receivePhone('08031234567', 'NG', 'national')).toEqual({
    value: '+2348031234567',
    display: '0803 123 4567',
    country: 'NG',
    valid: true
  });
});
it('detects international countries and formats without changing the canonical number', () => {
  expect(receivePhone('+2348031234567', null, 'international')).toEqual({
    value: '+2348031234567',
    display: '+234 803 123 4567',
    country: 'NG',
    valid: true
  });
  expect(receivePhone('+447911123456', 'NG', 'international')).toMatchObject({
    value: '+447911123456',
    display: '+44 7911 123456',
    valid: true
  });
});
it('clears previous content and marks malformed incoming values invalid', () => {
  expect(receivePhone('', 'NG', 'international')).toEqual({
    value: '',
    display: '',
    country: 'NG',
    valid: false
  });
  expect(receivePhone('bad data', 'NG', 'international')).toMatchObject({
    display: 'bad data',
    valid: false
  });
  expect(receivePhone('08031234567', null, 'national').valid).toBe(false);
});
it('retains partial input and normalizes complete typed numbers', () => {
  expect(editPhone('0', 'NG')).toMatchObject({ value: '0', display: '0', valid: false });
  expect(editPhone('+', 'NG')).toMatchObject({ value: '+', display: '+', valid: false });
  expect(editPhone('08031234567', 'NG')).toMatchObject({ value: '+2348031234567', valid: true });
  expect(editPhone('abc', 'NG')).toMatchObject({ value: '', display: '', valid: false });
});
it('reinterprets the national number when a different calling country is selected', () => {
  expect(changePhoneCountry('+2348031234567', 'NG', 'US', 'international')).toMatchObject({
    value: '+18031234567',
    country: 'US',
    valid: false
  });
  expect(changePhoneCountry('', 'NG', 'GB', 'international')).toMatchObject({
    value: '',
    country: 'GB',
    valid: false
  });
});
