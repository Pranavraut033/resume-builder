# UI Component Guidelines — Tailwind-first

This short README explains patterns used in `src/components/ui` and how to keep components consistent with the `STYLE_GUIDE.md`.

## Principles

- Components are small, composable, accept `className` and relevant props.
- Prefer Tailwind utilities for styles. If a utility combination repeats, create a component wrapper.
- Use spacing-first layout (`gap`, `space-y-*`, `p-*`, `m-*`).
- Use `rounded-lg` / `rounded-xl` and `shadow-subtle` for panels/cards.

## Example patterns

Button (primary):

```tsx
// className can be extended by the caller
const PrimaryButton = ({ children, className = "", ...props }) => (
  <button
    className={`bg-primary-500 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-white shadow ${className}`}
    {...props}
  >
    {children}
  </button>
);
```

## Accessibility notes

- Add `aria-label` when an icon is used without text.
- Keep focus states visible (`focus:ring-2 focus:ring-offset-2`).

## How to add new patterns

1. Implement the smallest composable component.
2. Document use cases and recommended classes in this README.
3. Add any semantic token suggestion to `STYLE_GUIDE.md` if reused across multiple places.
