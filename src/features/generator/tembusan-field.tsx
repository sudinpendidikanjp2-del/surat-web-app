'use client';
import { Textarea } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/input';
import { useInstansiOptions } from '@/features/reference/api';

/**
 * Tembusan: satu penerima per baris. Tambahkan dari daftar instansi (dan unit kerjanya) atau ketik sendiri.
 * Nomor urut ditulis otomatis saat memilih dari daftar.
 */
export function TembusanField({ id, value, onChange, invalid, describedBy }: { id: string; value: string; onChange: (v: string) => void; invalid?: boolean; describedBy?: string }) {
  const instansi = useInstansiOptions().data || [];
  const lines = value.split('\n').filter((l) => l.trim());
  const add = (nama: string) => {
    if (!nama) return;
    onChange([...lines, `${lines.length + 1}. ${nama}`].join('\n'));
  };
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Textarea id={id} rows={3} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid || undefined} aria-describedby={describedBy} />
      {instansi.length > 0 && (
        <NativeSelect value="" aria-label="Tambah tembusan dari daftar instansi" onChange={(e) => { add(e.target.value); e.target.value = ''; }}>
          <option value="">Tambah dari daftar instansi…</option>
          {instansi.map((x) => (
            <optgroup key={x.id} label={x.nama}>
              <option value={x.nama}>{x.nama}</option>
              {x.units.map((u) => <option key={u} value={`${u} ${x.nama}`}>{u}</option>)}
            </optgroup>
          ))}
        </NativeSelect>
      )}
    </div>
  );
}
