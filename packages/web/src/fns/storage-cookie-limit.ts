// Not in the serializer: its browser code is in the chunk every page loads.

// All storage cookies of a visitor together, names and separators included. The shortest Cookie line a supported host
// accepts is 8,192 bytes (nginx, Heroku); this leaves room for one app cookie of the 4,096 bytes a browser allows.
export const STORAGE_COOKIES_LIMIT = 4000;
