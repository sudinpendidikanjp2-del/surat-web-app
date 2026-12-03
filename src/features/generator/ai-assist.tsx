'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { SparklesIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { richIsEmpty } from '@/domain/rich-text';
import { api } from '@/lib/api-client';

export interface AiContext { label: string; jenis?: string; perihal?: string; tujuan?: string; instansi?: string }

/**
 * Bantuan AI untuk satu bagian surat: "Tulis draf" dari maksud singkat, atau "Perbaiki bahasa" isi yang sudah ada.
 * Hasilnya hanya usulan yang dimasukkan ke isian untuk diperiksa dan disunting; tidak ada yang disimpan otomatis.
 */
export function AiAssist({ value, onApply, rich, context }: { value: string; onApply: (v: string) => void; rich: boolean; context: AiContext }) {
  const status = useQuery({ queryKey: ['ai-aktif'], queryFn: () => api.get<{ aktif: boolean }>('/buat-surat/bantuan'), staleTime: 300_000 });
  const [open, setOpen] = useState(false);
  const [instruksi, setInstruksi] = useState('');
  const [busy, setBusy] = useState<'' | 'tulis' | 'perbaiki'>('');
  const has = !richIsEmpty(value);
  if (!status.data) return null;
  if (!status.data.aktif) return <p className="text-xs text-muted-foreground">Bantuan AI belum diaktifkan oleh admin sistem (isi GEMINI_API_KEY).</p>;
  const run = async (mode: 'tulis' | 'perbaiki') => {
    setBusy(mode);
    try {
      const r = await api.post<{ html: string }>('/buat-surat/bantuan', { mode, instruksi, teks: has ? value : '', format: rich ? 'html' : 'teks', ...context });
      // Draf baru ditambahkan di bawah isi yang sudah ada; perbaikan menggantinya.
      onApply(mode === 'tulis' && has ? (rich ? `${value}${r.html}` : `${value}\n\n${r.html}`) : r.html);
      toast.success(mode === 'tulis' ? 'Draf dari AI sudah dimasukkan. Periksa dan sunting sebelum dipakai.' : 'Bahasa sudah diperbaiki. Periksa kembali isinya.');
      if (mode === 'tulis') setInstruksi('');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy('');
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <Button type="button" variant="outline" size="sm" className="w-full sm:w-fit" aria-expanded={open} onClick={() => setOpen(!open)}>
        <SparklesIcon aria-hidden /> Bantu tulis dengan AI
      </Button>
      {open && (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-muted/60 p-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Apa yang ingin disampaikan?</span>
            <Textarea rows={3} value={instruksi} onChange={(e) => setInstruksi(e.target.value)}
              placeholder="Contoh: mengundang kepala sekolah rapat koordinasi Senin 8 Desember 2026 pukul 09.00 di ruang rapat Sudin, membawa data peserta didik" />
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="button" size="sm" disabled={busy !== '' || !instruksi.trim()} onClick={() => run('tulis')}>{busy === 'tulis' ? 'Menulis…' : has ? 'Tambah draf di bawah' : 'Tulis draf'}</Button>
            {has && <Button type="button" size="sm" variant="outline" disabled={busy !== ''} onClick={() => run('perbaiki')}>{busy === 'perbaiki' ? 'Memperbaiki…' : 'Perbaiki bahasa isi saat ini'}</Button>}
          </div>
          <p className="text-xs text-muted-foreground">Teks yang Anda tulis dikirim ke Google Gemini. Jangan memasukkan data rahasia. AI dapat keliru: periksa nama, angka, dan tanggal sebelum dipakai.</p>
        </div>
      )}
    </div>
  );
}
