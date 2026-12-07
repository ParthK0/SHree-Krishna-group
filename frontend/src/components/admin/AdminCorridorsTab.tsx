import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Database,
  ExternalLink,
  Loader2,
  Map as MapIcon,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_ROUTES, hydrateCorridorsFromApi } from '../../data/routeRegistry';
import { apiDelete, apiGet, apiPost, apiPut } from '../../lib/apiClient';
import { useToast } from '../../lib/useToast';
import { StatusBadge } from '../ui/StatusBadge';
import type { RouteConfig, TruckPriceEstimate } from '../../types/route.types';

interface CorridorFormState {
  isEditing: boolean;
  slug: string;
  fromCity: string;
  toCity: string;
  state: string;
  distanceKm: number;
  transitTime: string;
  status: 'published' | 'draft';
  sitemapStatus: boolean;
  heroHeading: string;
  heroSubheading: string;
  seoTitle: string;
  metaDescription: string;
  h1: string;
  priceEstimates: TruckPriceEstimate[];
}

function buildEmptyForm(): CorridorFormState {
  return {
    isEditing: false,
    slug: '',
    fromCity: 'Jaipur',
    toCity: '',
    state: 'Rajasthan',
    distanceKm: 300,
    transitTime: '1–2 Days',
    status: 'published',
    sitemapStatus: true,
    heroHeading: '',
    heroSubheading: '',
    seoTitle: '',
    metaDescription: '',
    h1: '',
    priceEstimates: [
      {
        truckName: '14ft Eicher / 407',
        capacity: '4–5 Tons',
        bodyType: 'Closed / Open',
        idealFor: 'Boxes & Industrial Parcels',
        priceRange: '₹12,000 – ₹16,000',
      },
      {
        truckName: '20ft / 32ft Container',
        capacity: '7–15 Tons',
        bodyType: 'Closed Container',
        idealFor: 'FTL Factory Dispatch',
        priceRange: '₹22,000 – ₹34,000',
      },
    ],
  };
}

export const AdminCorridorsTab: React.FC = () => {
  const toast = useToast();
  const [routes, setRoutes] = useState<RouteConfig[]>([]);
  const [source, setSource] = useState<'database' | 'file' | 'unknown'>('unknown');
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState<CorridorFormState | null>(null);

  const loadCorridors = useCallback(async () => {
    setLoading(true);
    const res = await apiGet<RouteConfig[]>('/api/routes?includeDrafts=true');
    setLoading(false);
    if (res.ok && Array.isArray(res.data)) {
      setRoutes(res.data);
      const src = res.raw?.source;
      setSource(src === 'database' ? 'database' : src === 'file' ? 'file' : 'unknown');
    } else {
      setRoutes(DEFAULT_ROUTES);
    }
  }, []);

  useEffect(() => {
    void loadCorridors();
  }, [loadCorridors]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return routes;
    return routes.filter((r) =>
      [r.fromCity, r.toCity, r.slug, r.state]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [routes, search]);

  const handleSeedDatabase = async () => {
    setSeeding(true);
    const res = await apiPost<{ count: number }>('/api/routes/seed', { routes: DEFAULT_ROUTES });
    setSeeding(false);
    if (!res.ok) {
      toast.error('Sync failed', res.message || 'Could not seed corridors to PostgreSQL.');
      return;
    }
    toast.success('Corridors synced', res.message || `Synced ${DEFAULT_ROUTES.length} corridors.`);
    await hydrateCorridorsFromApi(true);
    await loadCorridors();
  };

  const openEdit = (route: RouteConfig) => {
    setEditor({
      isEditing: true,
      slug: route.slug,
      fromCity: route.fromCity,
      toCity: route.toCity,
      state: route.state || '',
      distanceKm: route.distanceKm || 300,
      transitTime: route.transitTime || '1–2 Days',
      status: route.status || 'published',
      sitemapStatus: route.sitemapStatus !== false,
      heroHeading: route.heroHeading || `${route.fromCity} to ${route.toCity} Transport Service`,
      heroSubheading: route.heroSubheading || '',
      seoTitle: route.seoTitle || '',
      metaDescription: route.metaDescription || '',
      h1: route.h1 || route.heroHeading || '',
      priceEstimates: Array.isArray(route.priceEstimates) ? route.priceEstimates : [],
    });
  };

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editor) return;

    const computedSlug = (
      editor.slug || `${editor.fromCity}-to-${editor.toCity}-transport`
    )
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/(^-|-$)/g, '');

    if (!computedSlug || !editor.fromCity.trim() || !editor.toCity.trim()) {
      toast.error('Missing required fields', 'From City, To City, and Slug are mandatory.');
      return;
    }

    const existing = routes.find((r) => r.slug.toLowerCase() === computedSlug);
    const payload = {
      ...(existing || {}),
      slug: computedSlug,
      fromCity: editor.fromCity.trim(),
      toCity: editor.toCity.trim(),
      state: editor.state.trim(),
      distanceKm: Number(editor.distanceKm) || 300,
      transitTime: editor.transitTime.trim() || '1–2 Days',
      status: editor.status,
      sitemapStatus: editor.sitemapStatus,
      heroHeading:
        editor.heroHeading.trim() || `${editor.fromCity} to ${editor.toCity} Transport Service`,
      heroSubheading:
        editor.heroSubheading.trim() ||
        `Reliable FTL, PTL & Container Truck Transport from ${editor.fromCity} to ${editor.toCity}`,
      seoTitle:
        editor.seoTitle.trim() ||
        `${editor.fromCity} to ${editor.toCity} Transport Service | Shree Krishna Transport`,
      metaDescription:
        editor.metaDescription.trim() ||
        `Book verified trucks from ${editor.fromCity} to ${editor.toCity}. GST billing, E-Way bill & GPS fleet.`,
      h1: editor.h1.trim() || editor.heroHeading.trim() || `${editor.fromCity} to ${editor.toCity} Transport Service`,
      priceEstimates: editor.priceEstimates,
    };

    setSaving(true);
    const res = editor.isEditing
      ? await apiPut(`/api/routes/${computedSlug}`, payload)
      : await apiPost('/api/routes', payload);
    setSaving(false);

    if (!res.ok) {
      toast.error('Save failed', res.message || 'Could not save corridor.');
      return;
    }

    toast.success('Corridor saved', `Saved /${computedSlug} to database.`);
    setEditor(null);
    await hydrateCorridorsFromApi(true);
    await loadCorridors();
  };

  const handleDelete = async (slug: string) => {
    if (!window.confirm(`Delete corridor /${slug} from database?`)) return;
    const res = await apiDelete(`/api/routes/${slug}`);
    if (!res.ok) {
      toast.error('Delete failed', res.message || 'Could not delete corridor.');
      return;
    }
    toast.success('Corridor deleted', `Removed /${slug}.`);
    await hydrateCorridorsFromApi(true);
    await loadCorridors();
  };

  return (
    <div className="space-y-5">
      {/* Database Sync Banner */}
      <div className="bg-white rounded-3xl border border-[#071F35]/10 p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 shadow-sm">
        <div className="flex items-start gap-3">
          <Database className="w-5 h-5 text-[#071F35] shrink-0 mt-0.5" />
          <div>
            <h3 className="font-['Syne'] font-bold text-[#071F35] text-base">
              Corridors & Freight Rate CMS ({routes.length} routes)
            </h3>
            <p className="text-xs text-[#4A5568] mt-0.5">
              Active data source:{' '}
              <span className="font-bold text-[#071F35] uppercase">{source}</span>.{' '}
              {source !== 'database' &&
                'Sync static routes to PostgreSQL so edits persist globally across visits.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeedDatabase}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#071F35]/20 bg-[#F3F0EA] text-xs font-bold text-[#071F35] hover:bg-[#E7E1D5] disabled:opacity-50"
          >
            {seeding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
            Sync {DEFAULT_ROUTES.length} Static Routes to DB
          </button>
          <button
            type="button"
            onClick={() => setEditor(buildEmptyForm())}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#071F35] text-white text-xs font-bold hover:bg-[#0B3A66]"
          >
            <Plus className="w-3.5 h-3.5" /> New Corridor
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#4A5568] absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search corridors by city, state, or slug..."
          className="w-full pl-11 pr-4 py-3 rounded-2xl bg-white border border-[#071F35]/10 text-sm text-[#071F35]"
        />
      </div>

      {/* Corridor Table */}
      <div className="bg-white rounded-3xl border border-[#071F35]/10 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F3F0EA] border-b border-[#071F35]/10 text-[11px] font-bold uppercase tracking-wider text-[#4A5568]">
                <th className="py-3.5 px-4">Corridor</th>
                <th className="py-3.5 px-4">Slug</th>
                <th className="py-3.5 px-4">Distance & Transit</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#071F35]/10 text-sm">
              {loading && routes.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-[#4A5568]">
                    Loading corridors...
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.slug} className="hover:bg-[#F3F0EA]/40">
                    <td className="py-3 px-4 font-semibold text-[#071F35]">
                      <div className="flex items-center gap-2">
                        <MapIcon className="w-4 h-4 text-[#F5B51B] shrink-0" />
                        <span>
                          {r.fromCity} → {r.toCity}
                        </span>
                      </div>
                      {r.state && <p className="text-[11px] text-[#4A5568] ml-6">{r.state}</p>}
                    </td>
                    <td className="py-3 px-4 font-['JetBrains_Mono'] text-xs text-[#4A5568]">
                      /{r.slug}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#071F35]">
                      {r.distanceKm} km • {r.transitTime}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={r.status === 'published' ? 'verified' : 'pending'} label={r.status} />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          to={`/${r.slug}`}
                          target="_blank"
                          className="p-1.5 rounded-lg hover:bg-[#ECE6DD] text-[#071F35]"
                          title="Open live page"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEdit(r)}
                          className="p-1.5 rounded-lg hover:bg-[#ECE6DD] text-[#071F35]"
                          title="Edit corridor"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {source === 'database' && (
                          <button
                            type="button"
                            onClick={() => void handleDelete(r.slug)}
                            className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-700"
                            title="Delete corridor from DB"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {editor && (
        <div
          className="fixed inset-0 z-50 bg-[#071F35]/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-7 border border-[#071F35]/15 shadow-2xl my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#071F35]/10 pb-3">
              <h3 className="font-['Syne'] text-xl font-extrabold text-[#071F35]">
                {editor.isEditing ? `Edit Corridor /${editor.slug}` : 'Create New Freight Corridor'}
              </h3>
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="p-2 rounded-full hover:bg-[#ECE6DD] text-[#071F35]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditor} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#4A5568] mb-1">
                    From City *
                  </label>
                  <input
                    required
                    value={editor.fromCity}
                    onChange={(e) => setEditor({ ...editor, fromCity: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#4A5568] mb-1">
                    To City *
                  </label>
                  <input
                    required
                    value={editor.toCity}
                    onChange={(e) => setEditor({ ...editor, toCity: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#4A5568] mb-1">
                    Destination State
                  </label>
                  <input
                    value={editor.state}
                    onChange={(e) => setEditor({ ...editor, state: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase text-[#4A5568] mb-1">
                    URL Slug
                  </label>
                  <input
                    disabled={editor.isEditing}
                    value={editor.slug}
                    onChange={(e) => setEditor({ ...editor, slug: e.target.value })}
                    placeholder="jaipur-to-kota-transport"
                    className="w-full px-3 py-2 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm font-mono disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#4A5568] mb-1">
                    Distance (km)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editor.distanceKm}
                    onChange={(e) => setEditor({ ...editor, distanceKm: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#4A5568] mb-1">
                    Status
                  </label>
                  <select
                    value={editor.status}
                    onChange={(e) =>
                      setEditor({ ...editor, status: e.target.value as 'published' | 'draft' })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#4A5568] mb-1">
                    Transit Time
                  </label>
                  <input
                    value={editor.transitTime}
                    onChange={(e) => setEditor({ ...editor, transitTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#4A5568] mb-1">
                    Hero Heading
                  </label>
                  <input
                    value={editor.heroHeading}
                    onChange={(e) => setEditor({ ...editor, heroHeading: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#4A5568] mb-1">
                  SEO Title
                </label>
                <input
                  value={editor.seoTitle}
                  onChange={(e) => setEditor({ ...editor, seoTitle: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-[#4A5568] mb-1">
                  Meta Description
                </label>
                <textarea
                  rows={2}
                  value={editor.metaDescription}
                  onChange={(e) => setEditor({ ...editor, metaDescription: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#F3F0EA] border border-[#071F35]/15 text-sm"
                />
              </div>

              {/* Live SERP Preview */}
              <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-4">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Google Search Snippet Preview
                </p>
                <p className="text-[#1a0dab] text-sm font-medium truncate">
                  {editor.seoTitle || `${editor.fromCity} to ${editor.toCity} Transport Service | Shree Krishna Transport`}
                </p>
                <p className="text-[#006621] text-xs font-mono truncate">
                  https://www.shree-krishna-transport.org/{editor.slug || `${editor.fromCity}-to-${editor.toCity}-transport`.toLowerCase()}
                </p>
                <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">
                  {editor.metaDescription || `Book verified trucks from ${editor.fromCity} to ${editor.toCity}.`}
                </p>
              </div>

              {/* Rate Estimates */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase text-[#4A5568]">
                    Indicative Rate Estimates
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditor({
                        ...editor,
                        priceEstimates: [
                          ...editor.priceEstimates,
                          {
                            truckName: '',
                            capacity: '',
                            bodyType: 'Closed',
                            idealFor: '',
                            priceRange: '',
                          },
                        ],
                      })
                    }
                    className="text-xs font-bold text-[#071F35] underline"
                  >
                    + Add Truck Rate Row
                  </button>
                </div>
                {editor.priceEstimates.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-4 gap-2 bg-[#F3F0EA]/60 p-2 rounded-xl">
                    <input
                      placeholder="Truck Name"
                      value={row.truckName}
                      onChange={(e) => {
                        const copy = [...editor.priceEstimates];
                        copy[idx] = { ...copy[idx], truckName: e.target.value };
                        setEditor({ ...editor, priceEstimates: copy });
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-[#071F35]/10 text-xs"
                    />
                    <input
                      placeholder="Capacity"
                      value={row.capacity}
                      onChange={(e) => {
                        const copy = [...editor.priceEstimates];
                        copy[idx] = { ...copy[idx], capacity: e.target.value };
                        setEditor({ ...editor, priceEstimates: copy });
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-[#071F35]/10 text-xs"
                    />
                    <input
                      placeholder="Price Range (e.g. ₹18,000 – ₹22,000)"
                      value={row.priceRange}
                      onChange={(e) => {
                        const copy = [...editor.priceEstimates];
                        copy[idx] = { ...copy[idx], priceRange: e.target.value };
                        setEditor({ ...editor, priceEstimates: copy });
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-[#071F35]/10 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditor({
                          ...editor,
                          priceEstimates: editor.priceEstimates.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-xs font-bold text-rose-700 hover:underline justify-self-end px-2"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditor(null)}
                  className="px-4 py-2.5 rounded-full border border-[#071F35]/20 text-xs font-bold text-[#071F35]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F5B51B] text-[#071F35] text-xs font-bold hover:bg-[#e5a610] disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save Corridor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

