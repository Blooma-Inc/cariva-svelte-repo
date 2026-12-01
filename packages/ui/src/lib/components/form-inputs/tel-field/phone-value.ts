import { AsYouType, parsePhoneNumberFromString } from 'libphonenumber-js';
import type { CountryCode } from 'svelte-tel-input/types';

export type PhoneDisplayFormat = 'national' | 'international';
export function receivePhone(
  value: string,
  country: CountryCode | null,
  format: PhoneDisplayFormat
) {
  const incoming = value.trim();
  const parsed = parsePhoneNumberFromString(incoming, country ?? undefined);
  return {
    value: parsed?.number ?? incoming,
    display: parsed
      ? format === 'national'
        ? parsed.formatNational()
        : parsed.formatInternational()
      : incoming,
    country: parsed?.country ?? country,
    valid: parsed?.isValid() ?? false
  };
}
export function editPhone(input: string, country: CountryCode | null) {
  const formatter = new AsYouType(country ?? undefined);
  const display = formatter.input(input);
  const parsed = formatter.getNumber();
  return {
    value: parsed?.number ?? display,
    display,
    country: parsed?.country ?? country,
    valid: parsed?.isValid() ?? false
  };
}
export function changePhoneCountry(
  value: string,
  previousCountry: CountryCode | null,
  country: CountryCode | null,
  format: PhoneDisplayFormat
) {
  const previous = parsePhoneNumberFromString(value, previousCountry ?? undefined);
  const nationalNumber = previous?.nationalNumber ?? value;
  return receivePhone(nationalNumber, country, format);
}
