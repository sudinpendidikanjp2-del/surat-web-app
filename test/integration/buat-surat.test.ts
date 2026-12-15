/* eslint-disable @typescript-eslint/no-explicit-any */
import http from 'node:http';
import { afterAll, beforeAll, test } from 'vitest';
import assert from 'node:assert/strict';
import * as demoModule from '../../scripts/demo.mjs';
import { startServer, type TestServer } from './support/server';

/** Buat Surat: penanda tangan lebih dari satu, isian penanda tangan otomatis, dan bantuan AI (Gemini tiruan). */
const demo: any = demoModule;
const S: any = demo.Session;
let srv: TestServer; let url: string; let gem: http.Server;
let kasi: any; let viewer: any; let tu: any;
const seen: { url?: string; headers?: any; body?: any } = {};
let answer = '<p>Dengan hormat, kami mengundang Bapak/Ibu pada [isi tanggal kegiatan].</p>';

const expectStatus = async (p: Promise<unknown>, status: number) => assert.rejects(p, (e: any) => { assert.equal(e.status, status, e.message); return true; });

beforeAll(async () => {
  gem = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => { b += c; });
    req.on('end', () => {
      Object.assign(seen, { url: req.url, headers: req.headers, body: JSON.parse(b) });
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: answer }] }, finishReason: 'STOP' }] }));
    });
  });
  await new Promise<void>((r) => gem.listen(0, '127.0.0.1', r));
  const gemUrl = `http://127.0.0.1:${(gem.address() as any).port}`;
  srv = await startServer('surat_test6', { GEMINI_API_KEY: 'kunci-uji-rahasia', GEMINI_BASE_URL: gemUrl, OCR_ENGINE: 'auto' });
  url = srv.url;
  [kasi, viewer, tu] = await Promise.all(['kasi.data', 'viewer', 'tu'].map((n) => new S(url, n).login()));
});

afterAll(async () => { await srv?.stop(); await new Promise((r) => gem?.close(r)); });

const template = async (kode: string) => {
  const list = await kasi.get('/api/templates');
  const t = await kasi.get(`/api/templates/${list.find((x: any) => x.kode === kode).id}`);
  return t.versions.find((v: any) => v.aktif);
};

test('penanda tangan: nama, jabatan, dan NIP terisi dari pengguna atau data tambahan; blok diulang per orang', async () => {
  const v = await template('sudin-surat-dinas');
  const users = await kasi.get('/api/users/options');
  const pimpinan = users.find((u: any) => u.roles.some((r: any) => r.kode === 'pimpinan'));
  const base = { template_version_id: v.id, perihal: 'Susunan panitia', tujuan: 'Kepala Sekolah', tgl_surat: '2026-10-16', nomor_urut: '0779', kode_klasifikasi: 'PK.00.00', fields: { isi_surat: '<p>Isi surat.</p>' } };
  const one = await kasi.post('/api/buat-surat/pratinjau', { ...base, penandatangan: [{ id: pimpinan.id, jabatan: 'Plt. Kepala Dinas' }] });
  assert.match(one.html, new RegExp(pimpinan.nama));
  assert.match(one.html, /Plt\. Kepala Dinas/);
  assert.equal(one.penandatangan, 6);
  const two = await kasi.post('/api/buat-surat/pratinjau', { ...base, penandatangan: [{ id: pimpinan.id }, { nama: 'Santoso Uji', jabatan: 'Kepala Suku Dinas Uji', nip: '198001012005011001' }] });
  assert.match(two.html, new RegExp(pimpinan.nama));
  assert.match(two.html, /Santoso Uji/);
  assert.match(two.html, /198001012005011001/);
  assert.ok(two.html.indexOf(pimpinan.nama) < two.html.indexOf('Santoso Uji'));
  // Bentuk lama (satu penandatangan_id) tetap diterima; pengguna tidak aktif atau tak dikenal ditolak.
  assert.match((await kasi.post('/api/buat-surat/pratinjau', { ...base, penandatangan_id: pimpinan.id })).html, new RegExp(pimpinan.nama));
  await expectStatus(kasi.post('/api/buat-surat/pratinjau', { ...base, penandatangan: [{ id: 999999 }] }), 400);
});

test('template PKL: nama dan NIP kepala adalah penanda tangan, bukan isian yang harus diketik', async () => {
  const v = await template('sudin-balasan-pkl');
  const byName = Object.fromEntries(v.fields.map((f: any) => [f.name, f]));
  assert.equal(byName.nama_kepala_sudin.sistem, true);
  assert.equal(byName.nip_kepala_sudin.sistem, true);
  assert.equal(byName.nama_sekolah.sistem, false);
  const users = await kasi.get('/api/users/options');
  const pimpinan = users.find((u: any) => u.roles.some((r: any) => r.kode === 'pimpinan'));
  const r = await kasi.post('/api/buat-surat/pratinjau', { template_version_id: v.id, tgl_surat: '2026-10-14', nomor_urut: '45', penandatangan: [{ id: pimpinan.id }], fields: { nama_sekolah: 'SMK Uji' } });
  assert.match(r.html, new RegExp(pimpinan.nama));
});

test('bantuan AI: draf dan perbaikan bahasa; usulan saja, kunci tidak bocor, peran dibatasi', async () => {
  assert.equal((await kasi.get('/api/buat-surat/bantuan')).aktif, true);
  const r = await kasi.post('/api/buat-surat/bantuan', { mode: 'tulis', instruksi: 'undang rapat koordinasi Senin pukul 09.00', label: 'Isi Surat', jenis: 'Surat Undangan', perihal: 'Undangan rapat', tujuan: 'Kepala Sekolah' });
  assert.match(r.html, /<p>Dengan hormat/);
  assert.equal(seen.url, '/v1beta/models/gemini-2.5-flash:generateContent');
  assert.equal(seen.headers['x-goog-api-key'], 'kunci-uji-rahasia');
  assert.ok(!seen.url!.includes('kunci'));
  const prompt = seen.body.contents[0].parts[0].text;
  assert.match(prompt, /undang rapat koordinasi Senin/);
  assert.match(prompt, /Perihal: Undangan rapat/);
  assert.match(seen.body.systemInstruction.parts[0].text, /bahasa Indonesia baku/);
  // Perbaikan: isi yang ada dikirim; hasil teks biasa bila format "teks".
  answer = '<p>Mohon hadir tepat waktu.</p><p>Terima kasih.</p>';
  const p = await kasi.post('/api/buat-surat/bantuan', { mode: 'perbaiki', teks: '<p>mohon hadir tepat wktu</p>', format: 'teks' });
  assert.match(seen.body.contents[0].parts[0].text, /mohon hadir tepat wktu/);
  assert.equal(p.html, 'Mohon hadir tepat waktu.\nTerima kasih.');
  answer = 'Hasil <script>alert(1)</script> aman';
  assert.ok(!/script/i.test((await kasi.post('/api/buat-surat/bantuan', { instruksi: 'x' })).html));
  await expectStatus(kasi.post('/api/buat-surat/bantuan', { mode: 'tulis', instruksi: '' }), 400);
  await expectStatus(kasi.post('/api/buat-surat/bantuan', { mode: 'perbaiki', teks: '' }), 400);
  await expectStatus(viewer.post('/api/buat-surat/bantuan', { instruksi: 'x' }), 403);
  // Catatan kegiatan memuat ukuran, bukan isi surat.
  const admin = await new S(url, 'admin').login();
  const audit = JSON.stringify(await admin.get('/api/audit?aksi=AI_BANTUAN_SURAT'));
  assert.match(audit, /AI_BANTUAN_SURAT/);
  assert.ok(!audit.includes('rapat koordinasi Senin'));
});

test('saran klasifikasi: kode yang terakhir dipakai surat tampil di opsi', async () => {
  await tu.post('/api/klasifikasi', { kode: 'PK.00.00', nama: 'Perencanaan' });
  await tu.post('/api/klasifikasi', { kode: 'HM.03.04', nama: 'Hubungan masyarakat' });
  const f = new FormData();
  for (const [k, v] of Object.entries({ nomor_mode: 'manual', nomor_surat: 'e-1/PK.00.00', perihal: 'Uji saran', tujuan: 'Kepala', tgl_surat: '2026-10-16' })) f.append(k, v);
  await kasi.call('POST', '/api/letters-out', f);
  const opts = await kasi.get('/api/klasifikasi/options');
  assert.ok(opts.find((o: any) => o.kode === 'PK.00.00').terakhir);
  assert.equal(opts.find((o: any) => o.kode === 'HM.03.04').terakhir, null);
});
