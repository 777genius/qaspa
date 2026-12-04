/**
 * Time mocking utilities for testing time-dependent code
 */

let mockedTime: number | null = null;
const originalDateNow = Date.now;
const originalPerfNow = performance.now.bind(performance);

export function mockTime(timestamp: number): void {
  mockedTime = timestamp;
  Date.now = () => mockedTime!;
  performance.now = () => mockedTime!;
}

export function advanceTime(ms: number): void {
  if (mockedTime === null) {
    throw new Error('Time not mocked. Call mockTime() first.');
  }
  mockedTime += ms;
}

export function restoreTime(): void {
  mockedTime = null;
  Date.now = originalDateNow;
  performance.now = originalPerfNow;
}

export function withMockedTime<T>(startTime: number, fn: () => T): T {
  mockTime(startTime);
  try {
    return fn();
  } finally {
    restoreTime();
  }
}
