import { TypeValidations } from "./type-validations";

describe('TypeValidations', () => {
    describe('isEmail', () => {
        it('returns true for valid emails', () => {
            expect(TypeValidations.isEmail('club@example.com')).toBe(true);
            expect(TypeValidations.isEmail('club+test@example.co.uk')).toBe(true);
        });

        it('returns false for malformed emails', () => {
            expect(TypeValidations.isEmail('clubexample.com')).toBe(false);
            expect(TypeValidations.isEmail('club@@example.com')).toBe(false);
            expect(TypeValidations.isEmail('club@invalid-domain')).toBe(false);
            expect(TypeValidations.isEmail(' club@example.com')).toBe(true);
            expect(TypeValidations.isEmail('club name@example.com')).toBe(false);
            expect(TypeValidations.isEmail('.club@example.com')).toBe(false);
            expect(TypeValidations.isEmail('club.@example.com')).toBe(false);
            expect(TypeValidations.isEmail('cl..ub@example.com')).toBe(false);
            expect(TypeValidations.isEmail('clubñ@example.com')).toBe(false);
            expect(TypeValidations.isEmail('club@example.c')).toBe(false);
            expect(TypeValidations.isEmail('club@example.com.')).toBe(false);
            expect(TypeValidations.isEmail('club@-example.com')).toBe(false);
            expect(TypeValidations.isEmail('club@' + 'a'.repeat(70) + '.com')).toBe(true);
        });
    });

    describe('isPhoneNumber', () => {
        it('accepts international, spaced and dashed numbers', () => {
            expect(TypeValidations.isPhoneNumber('+34 600 123 456')).toBe(true);
            expect(TypeValidations.isPhoneNumber('600-123-456')).toBe(true);
            expect(TypeValidations.isPhoneNumber('(600) 123456')).toBe(true);
        });

        it('rejects missing, malformed or repeated plus signs', () => {
            expect(TypeValidations.isPhoneNumber('')).toBe(false);
            expect(TypeValidations.isPhoneNumber('600abc123')).toBe(false);
            expect(TypeValidations.isPhoneNumber('++34600123456')).toBe(false);
            expect(TypeValidations.isPhoneNumber('34+600123456')).toBe(false);
            expect(TypeValidations.isPhoneNumber('12345')).toBe(false);
            expect(TypeValidations.isPhoneNumber('1234567890123456')).toBe(false);
        });
    });

    describe('isWebPage', () => {
        it('returns true for valid http and https urls', () => {
            expect(TypeValidations.isWebPage('https://example.com/path')).toBe(true);
            expect(TypeValidations.isWebPage('example.com')).toBe(true);
        });

        it('returns false for unsupported or malformed urls', () => {
            expect(TypeValidations.isWebPage('ftp://example.com')).toBe(false);
            expect(TypeValidations.isWebPage('invalid domain')).toBe(false);
            expect(TypeValidations.isWebPage('http://-example.com')).toBe(false);
        });
    });
});
