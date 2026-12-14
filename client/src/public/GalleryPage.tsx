import { useEffect, useMemo, useState } from 'react';
import { api, errorMessage } from '../lib/api';
import { Footer, Header } from '../components/SiteChrome';
import type { PublicPageContent } from '../types';

type GalleryImage = NonNullable<PublicPageContent['media']>[number];

export function GalleryPage() {
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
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

  useEffect(() => {
    api<GalleryImage[]>('/api/content/gallery')
      .then(setImages)
      .catch(error => {
        console.error(error);
        setError(errorMessage(error));
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <Header />
      <main>
        <section className="emerald py-16 text-white md:py-24">
          <div className="mx-auto max-w-7xl px-5">
            <p className="text-xs font-black uppercase tracking-[.25em] text-[#f2c94c]">Moments that move us</p>
            <h1 className="section-title mt-3 !text-white">LEC Group Gallery</h1>
            <p className="mt-4 max-w-2xl leading-7 text-white/75">Explore memories from our summits, masterclasses and community events, organized by album.</p>
          </div>
        </section>
        <div className="mx-auto grid max-w-7xl gap-12 px-5 py-12">
          {loading && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" role="status" aria-label="Loading gallery">
              {Array.from({ length: 8 }, (_, index) => <div key={index} className="aspect-[4/3] animate-pulse rounded-2xl bg-slate-200" />)}
            </div>
          )}
          {error && <div className="card p-6 text-sm text-red-700" role="alert">The gallery could not be loaded. {error}</div>}
          {!loading && !error && albums.length === 0 && (
            <div className="card p-8 text-center">
              <h2 className="text-xl font-black text-emerald-950">The gallery is coming soon</h2>
              <p className="mt-2 text-slate-600">Photos from our events will appear here.</p>
            </div>
          )}
          {!loading && !error && albums.length > 0 && (
            <>
              <nav className="flex flex-wrap gap-2" aria-label="Gallery albums">
                {albums.map(album => (
                  <a key={album.id} className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-emerald-950 hover:border-emerald-800" href={`#${album.id}`}>
                    {album.name} <span className="ml-1 text-slate-500">({album.images.length})</span>
                  </a>
                ))}
              </nav>
              {albums.map(album => (
                <section key={album.id} id={album.id} className="scroll-mt-24">
                  <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <p className="text-xs font-black uppercase tracking-[.2em] text-[#a47a10]">Album</p>
                      <h2 className="section-title mt-2">{album.name}</h2>
                    </div>
                    <p className="text-sm text-slate-500">{album.images.length} {album.images.length === 1 ? 'photo' : 'photos'}</p>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {album.images.map(image => (
                      <figure key={image.id} className="group overflow-hidden rounded-2xl bg-white shadow-sm">
                        <img
                          src={image.image_url}
                          alt={image.title || image.caption || `${album.name} photo`}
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
              ))}
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
