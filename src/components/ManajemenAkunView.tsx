import { Eye, EyeOff, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { UserAccount, UserRole, WaliKelas } from '../types.ts';
import { showCenterNotice } from '../utils/centerNotice.ts';

interface ManajemenAkunViewProps {
  users: UserAccount[];
  waliKelas: WaliKelas[];
  currentUserId: string;
  onCreateUser: (payload: {
    username: string;
    fullName: string;
    password: string;
    role: UserRole;
    assignedClass: string;
    nuptk: string;
  }) => Promise<void>;
  onUpdateUser: (
    id: string,
    payload: {
      fullName?: string;
      password?: string;
      role?: UserRole;
      assignedClass?: string;
      nuptk?: string;
      active?: boolean;
    },
  ) => Promise<void>;
  onDeleteUser: (id: string) => Promise<void>;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  wali_kelas: 'Wali Kelas',
  bpbk: 'Guru BP/BK',
};

export function ManajemenAkunView({
  users,
  waliKelas,
  currentUserId,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
}: ManajemenAkunViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);

  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [role, setRole] = useState<UserRole>('wali_kelas');
  const [assignedClass, setAssignedClass] = useState('');
  const [nuptk, setNuptk] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function openCreate() {
    setEditingUser(null);
    setUsername('');
    setFullName('');
    setPassword('');
    setRole('wali_kelas');
    setAssignedClass('');
    setNuptk('');
    setError('');
    setShowForm(true);
  }

  function openEdit(u: UserAccount) {
    setEditingUser(u);
    setUsername(u.username);
    setFullName(u.fullName);
    setPassword('');
    setRole(u.role);
    setAssignedClass(u.assignedClass);
    setNuptk(u.nuptk);
    setError('');
    setShowForm(true);
  }

  function handleSelectWaliKelasPreset(wkId: string) {
    const wk = waliKelas.find((w) => w.id === wkId);
    if (!wk) return;
    setFullName(wk.namaGuru);
    setAssignedClass(wk.kelas);
    setNuptk(wk.nuptk);
    if (!editingUser && !username) {
      setUsername(`wali${wk.kelas.toLowerCase().replace(/[^a-z0-9]/g, '')}`);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editingUser) {
        await onUpdateUser(editingUser.id, {
          fullName,
          role,
          assignedClass,
          nuptk,
          ...(password ? { password } : {}),
        });
      } else {
        await onCreateUser({
          username,
          fullName,
          password,
          role,
          assignedClass,
          nuptk,
        });
      }
      setShowForm(false);
      showCenterNotice(
        editingUser
          ? 'Data akun pengguna berhasil diperbarui.'
          : 'Akun pengguna baru berhasil disimpan.',
      );
      setEditingUser(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan akun.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Manajemen Akun Pengguna
          </h2>
        </div>

        <button
          type="button"
          onClick={() => (showForm ? setShowForm(false) : openCreate())}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showForm ? 'Tutup Form' : 'Tambah Akun'}</span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="p-5 sm:p-6 rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {editingUser ? `Edit Akun: ${editingUser.username}` : 'Tambah Akun Baru'}
            </h3>

            {!editingUser && waliKelas.length > 0 && (
              <select
                defaultValue=""
                onChange={(e) => handleSelectWaliKelasPreset(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <option value="">Isi cepat dari Data Wali Kelas...</option>
                {waliKelas.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.kelas} — {w.namaGuru}
                  </option>
                ))}
              </select>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Username
              </label>
              <input
                type="text"
                required
                disabled={Boolean(editingUser)}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Contoh: wali7a"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nama Lengkap
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {editingUser ? 'Password Baru (kosongkan jika tetap)' : 'Password'}
              </label>
              <div className="relative">
                <input
                  type={showPwd ? 'text' : 'password'}
                  required={!editingUser}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full pl-3 pr-10 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label={showPwd ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Role / Hak Akses
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="admin">Admin</option>
                <option value="wali_kelas">Wali Kelas</option>
                <option value="bpbk">Guru BP/BK</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Kelas Ampuan (Opsional)
              </label>
              <input
                type="text"
                value={assignedClass}
                onChange={(e) => setAssignedClass(e.target.value)}
                placeholder="Contoh: 7A"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                NUPTK / PegID
              </label>
              <input
                type="text"
                value={nuptk}
                onChange={(e) => setNuptk(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : editingUser ? 'Simpan Perubahan' : 'Buat Akun'}
            </button>
          </div>
        </form>
      )}

      {/* Users Table */}
      <div className="rounded-xl border border-teal-200/80 dark:border-teal-900/50 bg-white dark:bg-slate-900 motif-religi overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left table-religi">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <th className="w-16">No</th>
                <th className="min-w-[140px]">Username</th>
                <th className="min-w-[200px]">Nama Lengkap</th>
                <th className="min-w-[130px]">Role</th>
                <th className="min-w-[110px]">Kelas</th>
                <th className="min-w-[150px]">NUPTK</th>
                <th className="min-w-[110px]">Status</th>
                <th className="text-right min-w-[100px]">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {users.map((u, idx) => (
                <tr key={u.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                  <td className="font-mono text-xs tabular-nums text-slate-500">
                    {idx + 1}
                  </td>
                  <td className="font-mono text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                    {u.username}
                  </td>
                  <td className="font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    {u.fullName}
                  </td>
                  <td className="text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {ROLE_LABELS[u.role]}
                  </td>
                  <td className="text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {u.assignedClass || '-'}
                  </td>
                  <td className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {u.nuptk || '-'}
                  </td>
                  <td>
                    <button
                      type="button"
                      disabled={u.id === currentUserId}
                      onClick={() => void onUpdateUser(u.id, { active: !u.active })}
                      className={`text-xs font-semibold cursor-pointer disabled:cursor-default ${
                        u.active
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {u.active ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </td>
                  <td className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        title="Edit / Ubah Password"
                        className="p-1.5 rounded-md text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      {u.id !== currentUserId && (
                        <button
                          type="button"
                          onClick={() => void onDeleteUser(u.id)}
                          title="Hapus akun"
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
