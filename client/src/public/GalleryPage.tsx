import { useEffect, useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { Footer, Header } from '../components/SiteChrome';
import type { PublicPageContent } from '../types';

type GalleryImage = NonNullable<PublicPageContent['media']>[number];

export function GalleryPage() {
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedAlbumName, setSelectedAlbumName] = useState(() => new URLSearchParams(window.location.search).get('album'));
  const albums = useMemo(() => {
    const grouped = new Map<string, GalleryImage[]>();
    for (const image of images) {
      const name = image.category?.trim() || 'Event Photos';
      const album = grouped.get(name) || [];
      album.push(image);
      grouped.set(name, album);
    }
    return Array.from(grouped, ([name, albumImages], index) => ({
      id: `gallery-album-${index}`,
      name,
      images: albumImages
    }));
  }, [images]);
  const selectedAlbum = albums.find(album => album.name === selectedAlbumName);

  const openAlbum = (name: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('album', name);
    window.history.pushState({}, '', url);
    setSelectedAlbumName(name);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeAlbum = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('album');
    window.history.pushState({}, '', url);
    setSelectedAlbumName(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    api<GalleryImage[]>('/api/content/gallery')
      .then(setImages)
      .catch(error => {
        console.error(error);
        setError(errorMessage(error));
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const handlePopState = () => setSelectedAlbumName(new URLSearchParams(window.location.search).get('album'));
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  return (
    <div>
      <Header />
      <main>
        <section className="emerald py-16 text-white md:py-24">
          <div className="mx-auto max-w-7xl px-5">
            <p className="text-xs font-black uppercase tracking-[.25em] text-[#f2c94c]">Moments that move us</p>
            <h1 className="section-title mt-3 !text-white">{selectedAlbum?.name || 'LEC Group Gallery'}</h1>
            <p className="mt-4 max-w-2xl leading-7 text-white/75">{selectedAlbum ? 'Explore every photo in this album.' : 'Explore memories from our summits, masterclasses and community events, organized by album.'}</p>
          </div>
        </section>
        <div className="mx-auto grid max-w-7xl gap-12 px-5 py-12">
          {loading && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" role="status" aria-label="Loading gallery">
              {Array.from({ length: 8 }, (_, index) => <div key={index} className="aspect-[4/3] animate-pulse rounded-2xl bg-slate-200" />)}
            </div>
          )}
          {error && <div className="card p-6 text-sm text-red-700" role="alert">The gallery could not be loaded. {error}</div>}
          {!loading && !error && albums.length === 0 && !selectedAlbumName && (
            <div className="card p-8 text-center">
              <h2 className="text-xl font-black text-emerald-950">The gallery is coming soon</h2>
              <p className="mt-2 text-slate-600">Photos from our events will appear here.</p>
            </div>
          )}
          {!loading && !error && selectedAlbumName && !selectedAlbum && (
            <div className="card p-8 text-center" role="alert">
              <h2 className="text-xl font-black text-emerald-950">Album not found</h2>
              <p className="mt-2 text-slate-600">This album may have been removed or is no longer available.</p>
              <button type="button" className="btn btn-outline mt-5" onClick={closeAlbum}>Back to albums</button>
            </div>
          )}
          {!loading && !error && albums.length > 0 && !selectedAlbum && !selectedAlbumName && (
            <>
              <div>
                <p className="text-xs font-black uppercase tracking-[.2em] text-[#a47a10]">Browse by album</p>
                <h2 className="section-title mt-2">Moments worth revisiting</h2>
              </div>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {albums.map(album => (
                  <button
                    key={album.id}
                    type="button"
                    className="card group p-4 text-left transition hover:-translate-y-1 hover:shadow-xl"
                    onClick={() => openAlbum(album.name)}
                    aria-label={`Open ${album.name} album with ${album.images.length} photos`}
                  >
                    <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-slate-100">
                      {album.images.slice(0, 3).map((image, index, coverImages) => {
                        const depth = index - (coverImages.length - 1);
                        return (
                          <img
                            key={image.id}
                            src={image.image_url}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="absolute left-1/2 top-1/2 h-[84%] w-[84%] rounded-xl border-4 border-white object-cover shadow-xl"
                            style={{
                              zIndex: index + 1,
                              transform: `translate(-50%, -50%) rotate(${depth * 6}deg) translate(${depth * 10}px, ${depth * -4}px)`
                            }}
                          />
                        );
                      })}
                      <span className="absolute bottom-3 right-3 z-10 rounded-full bg-[#0b2a20]/90 px-3 py-1 text-xs font-bold text-white">
                        {album.images.length} {album.images.length === 1 ? 'photo' : 'photos'}
                      </span>
                    </div>
                    <div className="mt-4 flex items-center justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-lg font-black text-emerald-950">{album.name}</span>
                        <span className="mt-1 block text-sm text-slate-500">Open album</span>
                      </span>
                      <ArrowRight size={20} className="shrink-0 text-emerald-800 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
          {!loading && !error && selectedAlbum && (
            <section>
              <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
                <button type="button" className="btn btn-outline" onClick={closeAlbum}>
                  <ArrowRight size={17} className="rotate-180" aria-hidden="true" /> All albums
                </button>
                <p className="text-sm text-slate-500">{selectedAlbum.images.length} {selectedAlbum.images.length === 1 ? 'photo' : 'photos'}</p>
              </div>
              <div className="mb-6">
                <p className="text-xs font-black uppercase tracking-[.2em] text-[#a47a10]">Album</p>
                <h2 className="section-title mt-2">{selectedAlbum.name}</h2>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {selectedAlbum.images.map(image => (
                  <figure key={image.id} className="group overflow-hidden rounded-2xl bg-white shadow-sm">
                    <img
                      src={image.image_url}
                      alt={image.title || image.caption || `${selectedAlbum.name} photo`}
                      loading="lazy"
                      decoding="async"
                      className="aspect-[4/3] w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                    {(image.title || image.caption) && (
                      <figcaption className="p-4">
                        {image.title && <h3 className="font-bold text-emerald-950">{image.title}</h3>}
                        {image.caption && <p className="mt-1 text-sm leading-6 text-slate-600">{image.caption}</p>}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
