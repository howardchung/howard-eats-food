/// <reference types="vite/client" />

declare module 'virtual:restaurant-photos' {
  const photosByRestaurant: Record<string, string[]>;
  export default photosByRestaurant;
}
