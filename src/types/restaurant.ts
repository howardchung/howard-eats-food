export interface RestaurantPhoto {
  id: string;
  url: string;
  caption: string;
  dishName: string;
  uploadedAt: string;
}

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
  coordinates?: {
    lat: number;
    lng: number;
  };
  rating: number | null; // 0-10 scale
  summary: string;
  review: string;
  standoutDishes: string[];
  photos: RestaurantPhoto[];
  publishToInstagram?: boolean;
  instagramCaption?: string;
  instagramPosts: InstagramPostRecord[];
  updatedAt: string;
}

export interface AutoPublishSettings {
  autoPublishOnSave: boolean;
  defaultHashtags: string;
  includeRatingInCaption: boolean;
  includeDateInCaption: boolean;
}
