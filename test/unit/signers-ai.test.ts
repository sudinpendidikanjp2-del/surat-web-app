import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildDocx, docxToHtml, extractFields, renderDocx, signerCapacity } from '@/server/infrastructure/documents/docx';
import { aiToHtml } from '@/server/application/generator';
import { cleanFields, formUses, isAutoField, signerField } from '@/domain/letter-out';

const tpl = (name: string) => fs.readFileSync(path.join(process.cwd(), 'assets', 'templates', name));
const text = async (docx: Buffer) => (await docxToHtml(docx)).replace(/<img[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('placeholder penanda tangan: nama lazim kantor dan akhiran nomor dikenali', () => {
  assert.deepEqual(signerField('nama_penandatangan'), { kind: 'nama', index: 0 });
  assert.deepEqual(signerField('nip_kepala_sudin'), { kind: 'nip', index: 0 });
  assert.deepEqual(signerField('jabatan_penandatangan_2'), { kind: 'jabatan', index: 1 });
  assert.deepEqual(signerField('penandatangan_pangkat'), { kind: 'pangkat', index: 0 });
  assert.deepEqual(signerField('penandatangan'), { kind: 'nama', index: 0 });
  // Bukan penanda tangan: kepala sekolah penerima surat, atau isian biasa.
  assert.equal(signerField('nama_kepala_sekolah'), null);
  assert.equal(signerField('nama_siswa'), null);
});

test('formulir hanya memuat isian yang dipakai template', () => {
  const dinas = extractFields(tpl('surat-dinas-sudin.docx'));
  const u = formUses(dinas);
  assert.deepEqual({ perihal: u.perihal, kepada: u.kepada, tempat: u.tempat, tanggal: u.tanggal, kode: u.kode, urut: u.urut, ttd: u.penandatangan }, { perihal: true, kepada: true, tempat: true, tanggal: true, kode: true, urut: true, ttd: 1 });
  assert.equal(u.instansi, false);
  assert.equal(u.sifat, false); // sifat di template ditulis tetap ("Penting"), bukan placeholder
  const pkl = extractFields(tpl('balasan-pkl.docx'));
  const p = formUses(pkl);
  // Template PKL: perihal dan tujuan tertulis tetap; nama dan NIP kepala adalah penanda tangan, bukan isian.
  assert.equal(p.perihal, false);
  assert.equal(p.kepada, false);
  assert.equal(p.penandatangan, 1);
  assert.deepEqual(pkl.filter((f) => !isAutoField(f)).map((f) => f.name), ['nama_sekolah', 'nomor_surat_permohonan', 'tanggal_surat_permohonan', 'durasi', 'tanggal_mulai', 'tanggal_selesai', 'tabel_1']);
  assert.ok(!Object.keys(cleanFields(pkl, { nama_kepala_sudin: 'Palsu', nama_sekolah: 'SMK' })).includes('nama_kepala_sudin'));
});

test('kapasitas penanda tangan: blok diulang untuk beberapa orang', () => {
  assert.equal(signerCapacity(tpl('surat-dinas-sudin.docx')), 6);
  assert.equal(signerCapacity(tpl('balasan-pkl.docx')) >= 1, true);
  assert.equal(signerCapacity(buildDocx([{ text: 'Kepada {{nama_penerima}}' }])), 0);
  assert.equal(signerCapacity(buildDocx([{ text: '{{nama_penandatangan}}' }, { text: '{{nama_penandatangan_2}}' }])), 2);
});

test('dua penanda tangan: blok tanda tangan tercetak dua kali dengan data masing-masing', async () => {
  const buf = tpl('surat-dinas-sudin.docx');
  const signers = [
    { nama: 'Bakwan Ferizan Ginting', jabatan: 'Kepala Suku Dinas', nip: '197401091994121001', pangkat: '' },
    { nama: 'Santoso', jabatan: 'Plt. Kepala Bidang', nip: '', pangkat: '' },
  ];
  const first = signers[0];
  const values = { isi_surat: 'Isi', nama_penandatangan: first.nama, jabatan_penandatangan: first.jabatan, nip_penandatangan: first.nip };
  const one = await text(renderDocx(buf, values, [], null, [first]));
  assert.equal((one.match(/Bakwan Ferizan Ginting/g) || []).length, 1);
  const two = await text(renderDocx(buf, values, [], null, signers));
  assert.equal((two.match(/Bakwan Ferizan Ginting/g) || []).length, 1);
  assert.match(two, /Plt\. Kepala Bidang/);
  assert.match(two, /Santoso/);
  assert.match(two, /NIP 197401091994121001/);
  assert.ok(two.indexOf('Bakwan') < two.indexOf('Santoso'), 'urutan mengikuti daftar');
});

test('hasil AI dirapikan menjadi HTML yang aman untuk editor', () => {
  assert.equal(aiToHtml('Paragraf satu.\n\nParagraf <dua> & tiga.'), '<p>Paragraf satu.</p><p>Paragraf &lt;dua&gt; &amp; tiga.</p>');
  assert.equal(aiToHtml('```html\n<p>Isi <strong>tebal</strong></p>\n```'), '<p>Isi <strong>tebal</strong></p>');
  const dirty = aiToHtml('<p onclick="x()">Halo</p><script>alert(1)</script><style>p{}</style>');
  assert.ok(!/script|style|onclick/i.test(dirty), dirty);
  assert.match(dirty, /Halo/);
});
