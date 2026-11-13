import 'reflect-metadata';
import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  it('applies defaults when optional values are missing', () => {
    const env = validateEnv({ DATABASE_URL: 'postgresql://u:p@localhost:5432/db' });

    expect(env.PORT).toBe(3000);
    expect(env.CLIENT_ORIGIN).toBe('http://localhost:4200');
  });

  it('converts PORT from string to number', () => {
    const env = validateEnv({ DATABASE_URL: 'postgresql://u:p@localhost:5432/db', PORT: '4000' });

    expect(env.PORT).toBe(4000);
  });

  it('throws when DATABASE_URL is missing', () => {
    expect(() => validateEnv({})).toThrow();
  });
});
