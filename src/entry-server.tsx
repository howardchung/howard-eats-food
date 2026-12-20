import { renderToString } from 'react-dom/server';
import App from './App';
import { INITIAL_RESTAURANTS, formatCuisine, formatVisitDate } from './lib/storage';

export interface PrerenderRoute {
  url: string;
  outputPath: string;
  title: string;
  description: string;
  ogType: 'website' | 'article';
  ogImage?: string;
}

const SAFE_ROUTE_ID = /^[a-zA-Z0-9._-]+$/;

export function getPrerenderRoutes(): PrerenderRoute[] {
  const routes: PrerenderRoute[] = [
    {
      url: '/',
      outputPath: 'index.html',
      title: 'Howard Eats Food — Culinary Journal & Archive',
      description:
        'Personal restaurant journal, food photography archive, and Instagram creator publishing studio for @howard.eats.food.',
      ogType: 'website',
    },
    {
      url: '/tools',
      outputPath: 'tools/index.html',
      title: 'Tools — Howard Eats Food',
      description:
        'GitHub sync, Google Photos Takeout importer, and @howard.eats.food Instagram publishing studio.',
      ogType: 'website',
    },
  ];

  for (const restaurant of INITIAL_RESTAURANTS) {
    if (!SAFE_ROUTE_ID.test(restaurant.id)) {
      continue;
    }
    const stars =
      restaurant.michelinStars > 0 ? ` (${'*'.repeat(restaurant.michelinStars)})` : '';
    const ratingPart =
      restaurant.rating !== null ? ` · Rated ${restaurant.rating.toFixed(1)}/10` : '';
    const datePart = formatVisitDate(restaurant.visitDate);
    const snippet = (restaurant.summary || restaurant.review || '').trim();
    const cuisineLabel = formatCuisine(restaurant);
    const description = snippet
      ? `${snippet} — ${cuisineLabel} in ${restaurant.city} (${datePart}${ratingPart}).`
      : `${restaurant.name}${stars} in ${restaurant.city} — ${cuisineLabel} (${datePart}${ratingPart}).`;

    const httpsPhoto =
      (restaurant.coverPhotoUrl?.startsWith('https://')
        ? { url: restaurant.coverPhotoUrl }
        : undefined) ?? restaurant.photos.find((p) => p.url.startsWith('https://'));

    routes.push({
      url: `/restaurants/${encodeURIComponent(restaurant.id)}`,
      outputPath: `restaurants/${restaurant.id}/index.html`,
      title: `${restaurant.name}${stars} — Howard Eats Food`,
      description: description.slice(0, 260),
      ogType: 'article',
      ogImage: httpsPhoto?.url,
    });
  }

  return routes;
}

export function renderRoute(url: string): string {
  return renderToString(<App initialUrl={url} />);
}
