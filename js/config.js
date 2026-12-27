// ลิงก์ Cloudflare Worker (ไม่มี / ท้ายลิงก์) ว่างไว้ = โหมดทดลอง ใช้ตัวละครสมมติ
const WORKER = 'https://halcyon-desk.momlalalove.workers.dev';
const demo = typeof location !== 'undefined' && (location.protocol === 'file:' || new URLSearchParams(location.search).has('demo'));
export const API_URL = demo ? '' : WORKER;
export const LINKS = {
  bugs: 'https://discord.com/channels/1544425759861375116/1576893796879437926',
  builder: 'https://paxbuked.github.io/Halcyon-Chronicle-Character-Builder/',
  dm: 'https://paxbuked.github.io/halcyon-dmtools/',
  copy21: 'https://docs.google.com/spreadsheets/d/1BovEnx3LzxSikurexhgv2w6vnf82ww7dCgHxR1YVC6s/copy',
};
