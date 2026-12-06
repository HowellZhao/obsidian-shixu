export function normalizePath(p: string) {
  return p.replace(/\\/g, "/").replace(/\/+/g, "/").replace(/^\/|\/$/g, "");
}
export class TFile {
  path = "";
  basename = "";
}
export class Events {
  on() {
    return { unsubscribe() {} };
  }
  off() {}
  trigger() {}
  registerEvent() {}
}
