/** Object.hasOwn is unavailable on some classroom Chromium browsers. */
export function hasOwn(object: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(object, key);
}
