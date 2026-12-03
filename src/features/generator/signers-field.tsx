'use client';
import { PlusIcon, Trash2Icon } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input, NativeSelect } from '@/components/ui/input';
import { MAX_SIGNERS, type SignerInput } from '@/domain/letter-out';
import type { UserOption } from '@/features/letters-in/api';

/** Satu penanda tangan: salah satu pengguna (id) atau data tambahan yang diisi sendiri (manual). */
export interface SignerEntry extends SignerInput { manual?: boolean }

const MANUAL = 'manual';
const label = (u: UserOption) => `${u.nama}${u.jabatan ? `, ${u.jabatan}` : ''}`;

/**
 * Penanda tangan satu orang atau lebih. Pilih dari pengguna (pejabat penanda tangan lebih dahulu, lalu pengguna lain),
 * atau isi data tambahan sendiri (pejabat lain yang tidak punya akun). Jabatan yang tertulis di surat dapat diubah,
 * mis. menjadi Plt. atau a.n.
 */
export function SignersField({ value, onChange, users, capacity, invalid, id }: {
  value: SignerEntry[]; onChange: (v: SignerEntry[]) => void; users: UserOption[]; capacity: number | null; invalid?: boolean; id: string;
}) {
  const pejabat = users.filter((u) => ['pimpinan', 'pejabat', 'superadmin'].includes(u.role));
  const lain = users.filter((u) => !pejabat.includes(u));
  const list = value.length ? value : [{}];
  const set = (i: number, patch: Partial<SignerEntry>) => onChange(list.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const pick = (i: number, v: string) => {
    if (v === MANUAL) return set(i, { manual: true, id: null, nama: '', jabatan: '', nip: '', pangkat: '' });
    const u = users.find((x) => String(x.id) === v);
    set(i, { manual: false, id: u ? u.id : null, nama: '', jabatan: u?.jabatan || '', nip: '', pangkat: '' });
  };
  const over = capacity !== null && capacity > 0 && list.length > capacity;
  return (
    <div id={id} className={`flex min-w-0 flex-col gap-3 rounded-xl border p-3 ${invalid ? 'border-late' : 'border-border'}`}>
      <ol className="flex flex-col gap-3">
        {list.map((s, i) => (
          <li key={i} className="flex flex-col gap-3 rounded-lg bg-muted/60 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">{list.length > 1 ? `Penanda tangan ${i + 1}` : 'Penanda tangan'}</span>
              {list.length > 1 && <Button type="button" size="sm" variant="ghost" onClick={() => onChange(list.filter((_, j) => j !== i))} aria-label={`Hapus penanda tangan ${i + 1}`}><Trash2Icon aria-hidden /> Hapus</Button>}
            </div>
            <label className="flex min-w-0 flex-col gap-1 text-sm">
              <span className="text-muted-foreground">Pilih dari</span>
              <NativeSelect value={s.manual ? MANUAL : (s.id ?? '')} onChange={(e) => pick(i, e.target.value)}>
                <option value="">Pilih penanda tangan</option>
                {pejabat.length > 0 && <optgroup label="Pejabat penanda tangan">{pejabat.map((u) => <option key={u.id} value={u.id}>{label(u)}</option>)}</optgroup>}
                {lain.length > 0 && <optgroup label="Pengguna lain">{lain.map((u) => <option key={u.id} value={u.id}>{label(u)}</option>)}</optgroup>}
                <option value={MANUAL}>Isi sendiri (bukan pengguna aplikasi)…</option>
              </NativeSelect>
            </label>
            {s.manual && (
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="flex min-w-0 flex-col gap-1 text-sm sm:col-span-2"><span className="text-muted-foreground">Nama lengkap (wajib)</span><Input value={s.nama || ''} onChange={(e) => set(i, { nama: e.target.value })} /></label>
                <label className="flex min-w-0 flex-col gap-1 text-sm"><span className="text-muted-foreground">NIP</span><Input value={s.nip || ''} onChange={(e) => set(i, { nip: e.target.value })} inputMode="numeric" /></label>
                <label className="flex min-w-0 flex-col gap-1 text-sm"><span className="text-muted-foreground">Pangkat/golongan</span><Input value={s.pangkat || ''} onChange={(e) => set(i, { pangkat: e.target.value })} /></label>
              </div>
            )}
            {(s.manual || s.id) && (
              <label className="flex min-w-0 flex-col gap-1 text-sm">
                <span className="text-muted-foreground">Jabatan yang tertulis di surat</span>
                <Input value={s.jabatan || ''} onChange={(e) => set(i, { jabatan: e.target.value })} placeholder="Mis. Plt. Kepala Suku Dinas Pendidikan Wilayah II" />
              </label>
            )}
          </li>
        ))}
      </ol>
      {list.length < MAX_SIGNERS && (
        <Button type="button" variant="outline" size="sm" className="w-full sm:w-fit" onClick={() => onChange([...list, {}])}><PlusIcon aria-hidden /> Tambah penanda tangan</Button>
      )}
      {over && <Alert variant="warn">Template ini hanya memuat {capacity} tempat tanda tangan, jadi hanya {capacity} penanda tangan pertama yang tercetak. Pakai template lain bila perlu lebih banyak.</Alert>}
    </div>
  );
}
