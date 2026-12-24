// จุดเริ่มของ Worker: เว็บ (default) และช่องที่ Worker อื่นในบัญชี Cloudflare เดียวกันเรียกได้ (service binding เรียกจากอินเทอร์เน็ตไม่ได้)
import { WorkerEntrypoint } from 'cloudflare:workers';
import worker from './worker.js';
import { registry, charsOf } from './registry.js';

export default worker;
/** Halcyon Bastion ใช้ให้ผู้เล่นเลือกตัวละครของตัวเอง */
export class Roster extends WorkerEntrypoint {
  async charsOf(uid) { return charsOf(await registry(this.env), uid); }
}
