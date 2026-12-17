import { Lock, Plus, RefreshCw, Shield, Trash2 } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Announcement } from '../types/weather';

interface AdminOverviewData {
  stats: {
    total_visits: number;
    unique_visitors: number;
    active_announcements: number;
    banned_ips: number;
    cache_size: number;
    feedback_count: number;
    top_cities: Array<[string, number]>;
    recent_connections: Array<{ timestamp: string; ip: string; city_searched: string | null; endpoint: string }>;
  };
  announcements: Announcement[];
  banned_ips: Array<{ ip: string; reason: string; ban_type: string; banned_at: string }>;
  login_attempts: Array<{ timestamp: string; ip: string; username: string; success: boolean }>;
  logs: Array<{ timestamp: string; admin_user: string; action_type: string; action_details: string; ip: string }>;
  maintenance: { is_active: boolean; message: string };
}

type AdminTab = 'dashboard' | 'announcements' | 'logs' | 'bans' | 'maintenance' | 'cache';

interface AdminPageProps {
  onAnnouncementsChanged: () => void;
}

export function AdminPage({ onAnnouncementsChanged }: AdminPageProps) {
  const [token, setToken] = useState<string>(() => sessionStorage.getItem('kgc_admin_token') || '');
  const [username, setUsername] = useState('kgc-admin');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(false);

  // Announcement form
  const [annType, setAnnType] = useState<'info' | 'warning' | 'maintenance' | 'success'>('info');
  const [annMessage, setAnnMessage] = useState('');
  const [annScope, setAnnScope] = useState<'all' | 'city'>('all');
  const [annCity, setAnnCity] = useState('');
  const [maintMessage, setMaintMessage] = useState('');

  const fetchOverview = useCallback(async (authToken: string) => {
    setLoading(true);
    try {
      const resp = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (resp.status === 401) {
        sessionStorage.removeItem('kgc_admin_token');
        setToken('');
        return;
      }
      const json = await resp.json();
      if (json.success) {
        setData(json);
        setMaintMessage(json.maintenance?.message || '');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) {
      fetchOverview(token);
    }
  }, [token, fetchOverview]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const resp = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json.token) {
      setAuthError(json.error || 'Identifiants invalides');
      return;
    }
    sessionStorage.setItem('kgc_admin_token', json.token);
    setToken(json.token);
  };

  const handleCreateAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    if (!annMessage.trim()) return;
    await fetch('/api/admin/announcements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        type: annType,
        message: annMessage,
        scope: annScope,
        city_filter: annScope === 'city' ? annCity : null,
      }),
    });
    setAnnMessage('');
    setAnnCity('');
    await fetchOverview(token);
    onAnnouncementsChanged();
  };

  const toggleAnnouncement = async (ann: Announcement) => {
    await fetch(`/api/admin/announcements/${ann.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ is_active: !ann.is_active }),
    });
    await fetchOverview(token);
    onAnnouncementsChanged();
  };

  const deleteAnnouncement = async (id: number) => {
    await fetch(`/api/admin/announcements/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    await fetchOverview(token);
    onAnnouncementsChanged();
  };

  const unbanIp = async (ip: string) => {
    await fetch(`/api/admin/banned-ips?ip=${encodeURIComponent(ip)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    await fetchOverview(token);
  };

  const toggleMaintenance = async (active: boolean) => {
    await fetch('/api/admin/maintenance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ active, message: maintMessage }),
    });
    await fetchOverview(token);
    onAnnouncementsChanged();
  };

  const clearCache = async () => {
    await fetch('/api/admin/cache', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    await fetchOverview(token);
  };

  if (!token) {
    return (
      <div className="mx-auto max-w-md px-6 py-20">
        <div className="surface-card p-8 space-y-6">
          <div className="flex items-center gap-2.5 text-[#c96442]">
            <Lock size={16} aria-hidden="true" />
            <span className="text-xs uppercase tracking-widest">Accès restreint</span>
          </div>
          <h1 className="font-editorial text-4xl text-[#f4f1e8]">
            Console <em>Admin</em>
          </h1>
          <p className="text-xs text-[#7a7670]">
            Identifiants par défaut (environnement local) : <span className="mono text-[#c8c4b8]">kgc-admin</span> /{' '}
            <span className="mono text-[#c8c4b8]">kgc-secure-local</span>.
          </p>

          {authError && (
            <div className="rounded-lg border border-[#c95642]/50 bg-[#c95642]/15 px-4 py-3 text-xs text-[#f4f1e8]">
              {authError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="adm-user" className="block text-xs uppercase tracking-wider text-[#7a7670] mb-1.5">
                Identifiant
              </label>
              <input
                id="adm-user"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="w-full rounded-lg border border-[rgba(244,241,232,0.14)] bg-[#181715] px-4 py-3 text-sm text-[#f4f1e8]"
              />
            </div>
            <div>
              <label htmlFor="adm-pass" className="block text-xs uppercase tracking-wider text-[#7a7670] mb-1.5">
                Mot de passe
              </label>
              <input
                id="adm-pass"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full rounded-lg border border-[rgba(244,241,232,0.14)] bg-[#181715] px-4 py-3 text-sm text-[#f4f1e8]"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-full bg-[#f4f1e8] py-3 text-xs font-medium text-[#0a0908] hover:bg-[#c96442] hover:text-[#f4f1e8] transition-colors"
            >
              Ouvrir la console
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1280px] px-6 py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[rgba(244,241,232,0.08)] pb-6">
        <div>
          <span className="editorial-label">Administration KGC</span>
          <h1 className="font-editorial text-4xl text-[#f4f1e8] mt-2">
            Centre de <em>contrôle</em>
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => fetchOverview(token)}
            className="inline-flex items-center gap-2 rounded-full border border-[rgba(244,241,232,0.2)] px-4 py-2 text-xs text-[#f4f1e8]"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Actualiser</span>
          </button>
          <button
            type="button"
            onClick={() => {
              sessionStorage.removeItem('kgc_admin_token');
              setToken('');
            }}
            className="rounded-full border border-[rgba(244,241,232,0.14)] px-4 py-2 text-xs text-[#7a7670] hover:text-[#f4f1e8]"
          >
            Déconnexion
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[rgba(244,241,232,0.08)] pb-3">
        {(
          [
            ['dashboard', 'Dashboard'],
            ['announcements', 'Annonces'],
            ['logs', 'Logs'],
            ['bans', 'Bannissements'],
            ['maintenance', 'Maintenance'],
            ['cache', 'Cache API'],
          ] as Array<[AdminTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-lg px-4 py-2 text-xs font-medium transition-colors ${
              tab === key ? 'bg-[#c96442] text-[#f4f1e8]' : 'bg-[#111010] text-[#7a7670] hover:text-[#f4f1e8]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {data && tab === 'dashboard' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              ['Requêtes météo', data.stats.total_visits],
              ['Visiteurs uniques', data.stats.unique_visitors],
              ['Annonces actives', data.stats.active_announcements],
              ['IP bannies', data.stats.banned_ips],
              ['Entrées cache', data.stats.cache_size],
              ['Rapports ciel', data.stats.feedback_count],
            ].map(([label, val]) => (
              <div key={String(label)} className="surface-card p-5">
                <div className="text-xs text-[#7a7670] uppercase tracking-wider">{label}</div>
                <div className="font-editorial text-3xl text-[#f4f1e8] mono mt-2">{val}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="surface-card p-6 space-y-4">
              <h2 className="font-editorial text-2xl text-[#f4f1e8]">Villes les plus consultées</h2>
              <div className="divide-y divide-[rgba(244,241,232,0.06)] text-sm">
                {data.stats.top_cities.length === 0 ? (
                  <p className="text-[#7a7670] py-3">Aucune recherche enregistrée.</p>
                ) : (
                  data.stats.top_cities.map(([city, count]) => (
                    <div key={city} className="py-2.5 flex justify-between">
                      <span className="text-[#f4f1e8]">{city}</span>
                      <span className="mono text-[#d4a574]">{count}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="surface-card p-6 space-y-4">
              <h2 className="font-editorial text-2xl text-[#f4f1e8]">Activité récente</h2>
              <div className="divide-y divide-[rgba(244,241,232,0.06)] text-xs">
                {data.stats.recent_connections.slice(0, 8).map((c, i) => (
                  <div key={i} className="py-2.5 flex justify-between gap-4">
                    <span className="mono text-[#7a7670]">{c.timestamp.slice(11, 19)}</span>
                    <span className="text-[#f4f1e8]">{c.city_searched || '-'}</span>
                    <span className="mono text-[#7a7670]">{c.ip}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {data && tab === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form onSubmit={handleCreateAnnouncement} className="lg:col-span-5 surface-card p-6 space-y-4 h-fit">
            <h2 className="font-editorial text-2xl text-[#f4f1e8]">Nouvelle annonce</h2>
            <div>
              <label className="block text-xs uppercase text-[#7a7670] mb-1">Type</label>
              <select
                value={annType}
                onChange={(e) => setAnnType(e.target.value as any)}
                className="w-full rounded-lg border border-[rgba(244,241,232,0.14)] bg-[#181715] px-3 py-2.5 text-sm text-[#f4f1e8]"
              >
                <option value="info">Information</option>
                <option value="warning">Vigilance</option>
                <option value="maintenance">Maintenance</option>
                <option value="success">Succès</option>
              </select>
            </div>
            <div>
              <label className="block text-xs uppercase text-[#7a7670] mb-1">Portée</label>
              <select
                value={annScope}
                onChange={(e) => setAnnScope(e.target.value as any)}
                className="w-full rounded-lg border border-[rgba(244,241,232,0.14)] bg-[#181715] px-3 py-2.5 text-sm text-[#f4f1e8]"
              >
                <option value="all">Toutes les villes</option>
                <option value="city">Ville spécifique</option>
              </select>
            </div>
            {annScope === 'city' && (
              <div>
                <label className="block text-xs uppercase text-[#7a7670] mb-1">Nom de la ville</label>
                <input
                  type="text"
                  value={annCity}
                  onChange={(e) => setAnnCity(e.target.value)}
                  placeholder="Goma"
                  className="w-full rounded-lg border border-[rgba(244,241,232,0.14)] bg-[#181715] px-3 py-2.5 text-sm text-[#f4f1e8]"
                />
              </div>
            )}
            <div>
              <label className="block text-xs uppercase text-[#7a7670] mb-1">Message</label>
              <textarea
                rows={3}
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
                required
                placeholder="Ex: Forte pluie attendue sur le bassin du lac Kivu..."
                className="w-full rounded-lg border border-[rgba(244,241,232,0.14)] bg-[#181715] px-3 py-2.5 text-sm text-[#f4f1e8]"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-full bg-[#f4f1e8] px-5 py-2.5 text-xs font-medium text-[#0a0908] hover:bg-[#c96442] hover:text-[#f4f1e8]"
            >
              <Plus size={14} />
              <span>Publier l’annonce</span>
            </button>
          </form>

          <div className="lg:col-span-7 surface-card p-6 space-y-4">
            <h2 className="font-editorial text-2xl text-[#f4f1e8]">Annonces configurées</h2>
            <div className="divide-y divide-[rgba(244,241,232,0.08)]">
              {data.announcements.map((ann) => (
                <div key={ann.id} className="py-4 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs uppercase tracking-wider text-[#d4a574]">
                      {ann.type} · {ann.scope === 'city' ? ann.city_filter : 'Global'} ·{' '}
                      {ann.is_active ? 'Active' : 'Inactive'}
                    </div>
                    <p className="text-sm text-[#f4f1e8]">{ann.message}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleAnnouncement(ann)}
                      className="rounded border border-[rgba(244,241,232,0.16)] px-2.5 py-1 text-xs text-[#c8c4b8]"
                    >
                      {ann.is_active ? 'Désactiver' : 'Activer'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteAnnouncement(ann.id)}
                      className="p-1.5 text-[#7a7670] hover:text-[#c95642]"
                      aria-label="Supprimer l’annonce"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {data && tab === 'logs' && (
        <div className="surface-card p-6 space-y-6">
          <h2 className="font-editorial text-2xl text-[#f4f1e8]">Journal administrateur</h2>
          <div className="divide-y divide-[rgba(244,241,232,0.06)] text-xs">
            {data.logs.map((l, i) => (
              <div key={i} className="py-3 flex flex-wrap justify-between gap-4">
                <span className="mono text-[#7a7670]">{l.timestamp.slice(0, 19)}</span>
                <span className="text-[#d4a574]">{l.action_type}</span>
                <span className="text-[#c8c4b8] flex-1">{l.action_details}</span>
                <span className="mono text-[#7a7670]">{l.ip}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {data && tab === 'bans' && (
        <div className="surface-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Shield size={18} className="text-[#c96442]" />
            <h2 className="font-editorial text-2xl text-[#f4f1e8]">Adresses IP bloquées</h2>
          </div>
          {data.banned_ips.length === 0 ? (
            <p className="text-sm text-[#7a7670]">Aucune adresse IP bannie actuellement.</p>
          ) : (
            <div className="divide-y divide-[rgba(244,241,232,0.08)] text-sm">
              {data.banned_ips.map((b) => (
                <div key={b.ip} className="py-3 flex items-center justify-between">
                  <div>
                    <div className="mono text-[#f4f1e8]">{b.ip}</div>
                    <div className="text-xs text-[#7a7670]">{b.reason}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => unbanIp(b.ip)}
                    className="rounded border border-[rgba(244,241,232,0.2)] px-3 py-1.5 text-xs text-[#f4f1e8]"
                  >
                    Débannir
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {data && tab === 'maintenance' && (
        <div className="surface-card p-6 space-y-5 max-w-xl">
          <h2 className="font-editorial text-2xl text-[#f4f1e8]">Mode maintenance</h2>
          <p className="text-xs text-[#c8c4b8]">
            Statut actuel :{' '}
            <strong className={data.maintenance.is_active ? 'text-[#c96442]' : 'text-[#d4a574]'}>
              {data.maintenance.is_active ? 'ACTIF' : 'INACTIF'}
            </strong>
          </p>
          <input
            type="text"
            value={maintMessage}
            onChange={(e) => setMaintMessage(e.target.value)}
            placeholder="Message affiché aux visiteurs durant la maintenance..."
            className="w-full rounded-lg border border-[rgba(244,241,232,0.14)] bg-[#181715] px-4 py-3 text-sm text-[#f4f1e8]"
          />
          <button
            type="button"
            onClick={() => toggleMaintenance(!data.maintenance.is_active)}
            className="rounded-full bg-[#f4f1e8] px-6 py-2.5 text-xs font-medium text-[#0a0908] hover:bg-[#c96442] hover:text-[#f4f1e8]"
          >
            {data.maintenance.is_active ? 'Désactiver la maintenance' : 'Activer la maintenance'}
          </button>
        </div>
      )}

      {data && tab === 'cache' && (
        <div className="surface-card p-6 space-y-4 max-w-md">
          <h2 className="font-editorial text-2xl text-[#f4f1e8]">Cache météorologique</h2>
          <p className="text-sm text-[#c8c4b8]">
            Entrées actives en mémoire : <span className="mono text-[#d4a574]">{data.stats.cache_size}</span>
          </p>
          <button
            type="button"
            onClick={clearCache}
            className="rounded-full bg-[#f4f1e8] px-5 py-2.5 text-xs font-medium text-[#0a0908] hover:bg-[#c96442] hover:text-[#f4f1e8]"
          >
            Vider le cache API
          </button>
        </div>
      )}
    </div>
  );
}
