import { hasOwn } from './lib/has-own';

// Vinext uses this method while hydrating and navigating between pages.
if (typeof Object.hasOwn !== 'function') {
  Object.defineProperty(Object, 'hasOwn', {
    configurable: true,
    writable: true,
    value: hasOwn,
  });
}
