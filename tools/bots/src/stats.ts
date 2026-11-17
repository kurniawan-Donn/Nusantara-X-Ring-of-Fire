/** Counters for the minute-by-minute log and the final summary. */
export class Stats {
  private minute = new Map<string, number>();
  private total = new Map<string, number>();
  requestsMinute = 0;
  requestsTotal = 0;

  /** kind: "action:upgrade", "error:march_blocked:no_path", "event:battle_won", "state:two_build_slots"… */
  add(kind: string, n = 1): void {
    this.minute.set(kind, (this.minute.get(kind) ?? 0) + n);
    this.total.set(kind, (this.total.get(kind) ?? 0) + n);
  }

  request(): void {
    this.requestsMinute++;
    this.requestsTotal++;
  }

  private static group(map: Map<string, number>, prefix: string): string {
    const parts = [...map]
      .filter(([k]) => k.startsWith(prefix))
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `${k.slice(prefix.length)}=${n}`);
    return parts.length > 0 ? parts.join(' ') : '-';
  }

  /** Lines for the last minute; resets the minute counters. */
  minuteReport(extra: string): string[] {
    const lines = [
      `aksi    ${Stats.group(this.minute, 'action:')}`,
      `error   ${Stats.group(this.minute, 'error:')}`,
      `kejadian ${Stats.group(this.minute, 'event:')}`,
      `lewati  ${Stats.group(this.minute, 'skip:')}`,
      `keadaan ${Stats.group(this.minute, 'state:')}`,
      `request ${this.requestsMinute}/mnt · ${extra}`,
    ];
    this.minute = new Map();
    this.requestsMinute = 0;
    return lines;
  }

  totalReport(): string[] {
    return [
      `aksi    ${Stats.group(this.total, 'action:')}`,
      `error   ${Stats.group(this.total, 'error:')}`,
      `kejadian ${Stats.group(this.total, 'event:')}`,
      `lewati  ${Stats.group(this.total, 'skip:')}`,
      `keadaan ${Stats.group(this.total, 'state:')}`,
      `request total ${this.requestsTotal}`,
    ];
  }

  count(kind: string): number {
    return this.total.get(kind) ?? 0;
  }
}
