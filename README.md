# Nuptera

A wedding-invitation landing page: digital invites, personal RSVP links, seating plans,
door check-in and guest photo albums — one link for your guests.

## Stack

- Vite + React (JavaScript) — `npm run dev` / `npm run build`
- Tailwind CSS v4 (`@tailwindcss/vite`) — theme tokens in `src/index.css`
- GSAP — SplitText hero + ScrollTrigger reveals (via `@/components/SplitText`)
- Three.js — WebGL petal field behind the hero (`src/components/landing/PetalsCanvas.jsx`)
- React Bits — components via the shadcn CLI: `npx shadcn@latest add "@react-bits/<Component>-JS-TW"`

## Structure

- `src/App.jsx` — assembles the landing sections
- `src/components/landing/` — Navbar, Hero, PetalsCanvas, Marquee, Features, HowItWorks,
  Templates, Testimonials, Pricing, FAQ, CTA, Footer
- `src/components/SplitText.jsx` — React Bits component (added with the shadcn CLI)
- `src/components/Reveal.jsx` — small GSAP scroll-reveal wrapper

## Animations that are shippable

- Hero headline: `SplitText` (GSAP), toggle options via its props
- Section entrances: `Reveal` / `Reveal stagger`
- Hero petals: `PetalsCanvas` (three.js, respects `prefers-reduced-motion`)
