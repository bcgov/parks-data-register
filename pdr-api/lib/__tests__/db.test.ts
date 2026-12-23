const mockSend = jest.fn();
const mockConnect = jest.fn();
const mockEnd = jest.fn();
const mockOn = jest.fn();

jest.mock('@aws-sdk/client-secrets-manager', () => ({
  SecretsManagerClient: jest.fn(() => ({ send: mockSend })),
  GetSecretValueCommand: jest.fn()
}));
jest.mock('pg', () => ({ Client: jest.fn(() => ({ connect: mockConnect, end: mockEnd, on: mockOn })) }));
jest.mock('drizzle-orm/node-postgres', () => ({ drizzle: jest.fn(() => ({})) }));

// Fresh module state (no cached credentials) for each test.
const load = () => require('../db') as typeof import('../db');

beforeEach(() => {
  jest.resetModules();
  mockSend.mockReset().mockResolvedValue({ SecretString: JSON.stringify({ username: 'u', password: 'p' }) });
  mockConnect.mockReset().mockResolvedValue(undefined);
  mockEnd.mockReset().mockResolvedValue(undefined);
  mockOn.mockReset();
});

test('opens and closes a connection per call, reading the secret once', async () => {
  const { withDb } = load();
  await Promise.all([withDb(async () => 'a'), withDb(async () => 'b')]);
  expect(mockSend).toHaveBeenCalledTimes(1);
  expect(mockConnect).toHaveBeenCalledTimes(2);
  expect(mockEnd).toHaveBeenCalledTimes(2);
});

test('re-reads the secret and retries once when the password was rotated', async () => {
  const { withDb } = load();
  mockConnect.mockRejectedValueOnce({ code: '28P01' });
  const fn = jest.fn().mockResolvedValue('ok');
  await expect(withDb(fn)).resolves.toBe('ok');
  expect(fn).toHaveBeenCalledTimes(1);
  expect(mockSend).toHaveBeenCalledTimes(2);
});

test('rethrows other errors without retrying and still closes the connection', async () => {
  const { withDb } = load();
  const fn = jest.fn().mockRejectedValue({ code: '23505' });
  await expect(withDb(fn)).rejects.toEqual({ code: '23505' });
  expect(fn).toHaveBeenCalledTimes(1);
  expect(mockEnd).toHaveBeenCalledTimes(1);
});

test('fails the call when the connection drops between queries', async () => {
  const { withDb } = load();
  const dropped = new Error('Connection terminated unexpectedly');
  const emitError = (err: Error) => mockOn.mock.calls.find(([event]) => event === 'error')![1](err);
  await expect(withDb(async () => emitError(dropped))).rejects.toBe(dropped);
  expect(mockEnd).toHaveBeenCalledTimes(1);
});

test('closes the connection when connecting fails', async () => {
  const { withDb } = load();
  mockConnect.mockRejectedValueOnce(new Error('ECONNREFUSED'));
  await expect(withDb(async () => 'ok')).rejects.toThrow('ECONNREFUSED');
  expect(mockEnd).toHaveBeenCalledTimes(1);
});

test('hands the callback the Drizzle database for the connected client', async () => {
  const { withDb } = load();
  const { drizzle } = require('drizzle-orm/node-postgres');
  const { Client } = require('pg');
  const db = {};
  drizzle.mockReturnValueOnce(db);
  const fn = jest.fn().mockResolvedValue('ok');
  await withDb(fn);
  expect(mockConnect).toHaveBeenCalled();
  expect(drizzle.mock.calls[0][0]).toBe(Client.mock.results[0].value);
  expect(fn.mock.calls[0][0]).toBe(db);
});
