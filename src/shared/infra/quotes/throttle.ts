// Spec 132 NFR: sequential calls, at most one request per `intervalMs` per provider.
export class Throttle {
  private last = 0;

  constructor(private readonly intervalMs: number) {}

  async wait(): Promise<void> {
    const delay = this.last + this.intervalMs - Date.now();

    if (delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }

    this.last = Date.now();
  }
}
