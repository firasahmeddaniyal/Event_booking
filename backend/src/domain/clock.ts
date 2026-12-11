/**
 * Abstraction over wall-clock time so time-sensitive business rules can be tested deterministically.
 */
export interface Clock {
  now(): Date;
}

/**
 * Production clock backed by the host system clock.
 */
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

/**
 * Controllable clock for unit and integration tests.
 */
export class FakeClock implements Clock {
  private current: Date;

  constructor(initial: Date = new Date('2026-06-01T12:00:00.000Z')) {
    this.current = new Date(initial.getTime());
  }

  now(): Date {
    return new Date(this.current.getTime());
  }

  setNow(next: Date): void {
    this.current = new Date(next.getTime());
  }

  advanceByMs(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}
