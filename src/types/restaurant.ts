export interface RestaurantPhoto {
  id: string;
  url: string;
  caption: string;
  dishName: string;
  standout?: boolean;
  uploadedAt: string;
}

/**
 * Optional photo metadata entry stored in src/data/restaurants.json.
 * Photos placed in public/photos/<restaurant-id>/ are auto-discovered at build/dev time;
 * entries only need to be listed in JSON when specifying a custom dishName/caption,
 * marking a standout dish, or linking an external photo URL.
 */
export interface RestaurantPhotoOverride {
  file?: string;
  url?: string;
  id?: string;
  dishName?: string;
  caption?: string;
  standout?: boolean;
  uploadedAt?: string;
}

export type RawRestaurantEntry = Omit<RestaurantEntry, 'photos'> & {
  photos?: RestaurantPhotoOverride[];
};

export interface InstagramPostRecord {
  mediaId: string;
  permalink: string;
  publishedAt: string;
  caption: string;
  mediaType: 'IMAGE' | 'CAROUSEL';
  username: string;
  photoCount: number;
}

export interface RestaurantEntry {
  id: string;
  name: string;
  michelinStars: number;
  visitDate: string; // YYYY-MM-DD
  city: string;
  neighborhood: string;
  cuisine: string;
  cuisineSubtype?: string;
  coordinates?: {
    lat: number;
    lng: number;
  };
  rating: number | null; // 0-10 scale
  summary: string;
  review: string;
  photos: RestaurantPhoto[];
  coverPhotoUrl?: string;
  publishToInstagram?: boolean;
  instagramCaption?: string;
  instagramPhotoUrls?: string[];
  instagramExcludedPhotoUrls?: string[];
  instagramPosts: InstagramPostRecord[];
  updatedAt: string;
}

export interface AutoPublishSettings {
  autoPublishOnSave: boolean;
  defaultHashtags: string;
  includeRatingInCaption: boolean;
  includeDateInCaption: boolean;
}
