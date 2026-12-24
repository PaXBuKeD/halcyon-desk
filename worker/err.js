export class Err extends Error { constructor(status, code, more) { super(code); this.status = status; this.code = code; this.more = more; } }
export const bad = (code, status = 400) => { throw new Err(status, code); };
