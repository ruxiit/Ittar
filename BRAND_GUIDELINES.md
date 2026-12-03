# إطار · Ittar — Brand & Logo Design Guidelines
**الدليل المرجعي للهوية البصرية ونظام التصميم | Guide Officiel d'Identité Visuelle & Design System**

> **Institution / المؤسسة:** Université Badji Mokhtar - Annaba (UBMA) · جامعة باجي مختار - عنابة  
> **Program / المشروع:** PUI R2 Pédagogie — Academic Orchestration Platform  
> **Mode / النمط:** **Light Mode Only** (`color-scheme: light`) · Apple HIG Precision

---

## 1. Design Philosophy | فلسفة التصميم · Philosophie de Design

**إطار (Ittar)** means *"Framing / Academic Guidance"* (**التأطير** — guiding, mentoring, and structuring a student's academic journey). In an academic environment marked by scheduling collisions, attendance friction, and fragmented systems, **Ittar** provides an Apple-minimalist institutional frame that brings order, cryptographic certainty, and calm clarity.

- **العربية:** يجسّد شعار **إطار** (الخيار 03 — الإطار الهندسي المفتوح) معنى **التأطير البيداغوجي** بأسلوب Apple HIG الصافي: زاويتان هندسيتان دائريتا الحواف بلون الجامعة الأخضر (`#00752E`) تشكّلان إطار تركيز وتأطير مفتوحاً (يرمز أيضاً لدقة مسح الـ QR)، وتحتضنان في المركز دائرة قرمزية (`#DC220B`) تمثل **الطالب** في قلب العملية التعليمية.
- **Français :** Le logotype **Ittar (إطار)** exprime l'encadrement académique (**التأطير**) avec une pureté géométrique inspirée d'Apple HIG : deux équerres arrondies en vert émeraude UBMA (`#00752E`) forment un viseur de focalisation (évoquant également la précision du scan QR) autour d'un point central cramoisi (`#DC220B`) symbolisant l'étudiant au cœur du dispositif.
- **English:** The **Ittar** mark embodies **Academic Framing (التأطير)** in pure Apple-grade geometry: two opposite rounded emerald brackets (`#00752E`) act as an open focus & QR-precision frame cradling a centered crimson focal circle (`#DC220B`) representing the student.

### Core Brand Pillars & Mark Anatomy | الركائز وتشريح الشعار
1. **Apple HIG Precision:** Only **3 pure geometric primitives** (`2` rounded L-brackets + `1` centered circle) on a `64×64` grid (`stroke-width: 6.5`, `r: 7.5`), zero text inside the icon, crisp `1px` hairlines (`#E5E5EA`), calm off-white canvas (`#FBFBFD`), zero dark mode.
2. **UBMA Institutional Heritage:** Anchored in UBMA Emerald Green (`#00752E`) and Crimson (`#DC220B`), pairing directly with the official university crest (`/ubma-logo.png`).
3. **Framing & QR Focus Symbolism:** The open corner brackets simultaneously evoke academic mentorship (**التأطير**) and the real-time rotating QR attendance viewfinder (M2).

---

## 2. SVG Logo Suite & React Component | مجموعة الشعارات والمكوّن القابل لإعادة الاستخدام

### 2.1 Static Vector Assets (`frontend/public/brand/`)

| Asset | ViewBox | Usage / الاستخدام |
| :--- | :--- | :--- |
| [`ittar-mark.svg`](./frontend/public/brand/ittar-mark.svg) | `0 0 64 64` | **Primary Iconic Mark (Zero Text):** Two `#00752E` opposite rounded L-brackets (`stroke-width: 6.5`) framing a `#DC220B` centered student dot (`r: 7.5`). Ideal for favicons, app icons, headers, PDF stamps, and compact badges (`16px`, `20px`, `32px`, `64px`, hero). |
| [`ittar-logo-ar.svg`](./frontend/public/brand/ittar-logo-ar.svg) | `0 0 220 64` | Minimal horizontal Arabic lockup pairing the Option 03 iconic mark on the right (RTL) with crisp `IBM Plex Sans Arabic` **إطار** and `UBMA · PUI R2` monospace tag. Use on Arabic certificates, headers, and PDF reports. |
| [`ittar-logo-en.svg`](./frontend/public/brand/ittar-logo-en.svg) | `0 0 240 64` | Clean horizontal bilingual lockup pairing the Option 03 mark on the left with geometric **Ittar · إطار** and `UBMA · PUI R2 PÉDAGOGIE` monospace tag. Use on French/English collateral, documentation, and external embeds. |

### 2.2 `<IttarLogo />` React Component (`frontend/src/components/brand/IttarLogo.tsx`)

`<IttarLogo />` renders an **inline SVG** for the frame mark (zero network fetch, zero CLS layout shift) and adapts automatically to the active language (`ar` / `fr` / `en`) via `useLanguage()`.

```tsx
import { IttarLogo } from '@/components/brand/IttarLogo';

// 1. Standalone mark
<IttarLogo variant="mark" size="md" />

// 2. Localized wordmark lockup (default)
<IttarLogo variant="lockup" size="md" showUniversity />

// 3. Institutional co-branding with UBMA crest + #E5E5EA hairline divider
<IttarLogo variant="cobrand" size="sm" showUniversity />
```

#### Component Props API
| Prop | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `variant` | `'mark' \| 'lockup' \| 'cobrand'` | `'lockup'` | `'mark'` renders only the SVG mark; `'lockup'` adds the localized wordmark (`إطار` in AR, `Ittar` in FR/EN, with bilingual secondary pair from `sm:` upward); `'cobrand'` prepends `/ubma-logo.png` separated by a `1px` `#E5E5EA` hairline divider. |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | `'sm'` (`28px` mark, compact headers down to `360px`); `'md'` (`36px` mark, footers/cards); `'lg'` (`44px` mark, hero/banners). |
| `showUniversity` | `boolean` | `false` | Displays `t.brand.university` beneath the primary lockup (automatically hidden below `md:` on `size="sm"` to protect `360px` mobile headers). |
| `className` | `string` | `''` | Optional Tailwind utility classes for layout alignment. |

---

## 3. Official Color Palette Tokens | لوحة الألوان الرسمية (Light Mode Only)

All interfaces, charts, SVGs, and PDF exports **must strictly adhere** to these Light Mode tokens defined in `frontend/src/app/globals.css`:

| Role / الدور | Token | Hex | Usage Rules |
| :--- | :--- | :--- | :--- |
| **UBMA Emerald Primary** | `--ittar-green` | `#00752E` | Open framing brackets, primary CTAs, valid status (`200 OK`), active indicators. |
| **UBMA Emerald Hover** | `--ittar-green-hover` | `#005C24` | Hover/pressed state for primary buttons and links. |
| **Emerald Surface Tint** | `--ittar-green-tint` | `#EAF6EE` | Verified cards, `G1`/`G2` cohort pills, text selection highlight. |
| **UBMA Crimson Accent** | `--ittar-red` | `#DC220B` | Centered student focal dot, `409 Conflict`, `403 Forbidden`, exclusion alerts. |
| **Crimson Deep Text** | `--ittar-red-deep` | `#AC1300` | High-contrast text inside red alert banners. |
| **Crimson Surface Tint** | `--ittar-red-tint` | `#FDECEB` | Background for `409`/`403` error banners and threshold alerts. |
| **Amber Degraded Warning** | `--ittar-orange` | `#D97706` | `Mode Dégradé` (R13 / PROGRES offline cache active) icons and borders. |
| **Amber Surface Tint** | `--ittar-orange-tint` | `#FEF3C7` | Background for degraded-mode status banners. |
| **Canvas Background** | `--ittar-canvas` | `#FBFBFD` | Primary page background (Apple calm off-white). |
| **Card Surface** | `--ittar-surface` | `#FFFFFF` | Elevated cards, tables, sticky translucent headers (`bg-white/80`). |
| **Bento / Secondary Well** | `--ittar-bento` | `#F5F5F7` | Recessed bento panels, table headers, segmented controls. |
| **Hairline Border** | `--ittar-border` | `#E5E5EA` | All `1px` borders, table dividers, and co-brand vertical separators. |
| **Graphite Ink Primary** | `--ittar-text-primary` | `#1D1D1F` | Headings, wordmarks, calligraphic Arabic ink, primary data values. |
| **Secondary Slate** | `--ittar-text-secondary` | `#6E6E73` | Subtitles, metadata, secondary bilingual tags, muted labels. |

---

## 4. Clear Space, Minimum Sizes & Co-Branding | المساحة الحرة، المقاسات الدنيا والشراكة المؤسساتية

### 4.1 Clear Space (`1x` Stroke Width Unit)
- Define **`1x`** as the stroke thickness of the framing bracket (`6.5` units on the `64×64` grid, approx. `10%` of mark width, or the inner `12`-unit margin around the `40×40` active geometry).
- Maintain a minimum clear space of **`1x` on all four sides** around `ittar-mark.svg` and **`2x`** around full lockups (`ittar-logo-ar.svg`, `ittar-logo-en.svg`). No text, borders, or badges may intrude into this exclusion zone.

```text
+-----------------------------------+
|               1x                  |
|    +-----------------------+      |
| 1x |  [ ┐  ●  └  Mark ]    |  1x  |
|    +-----------------------+      |
|               1x                  |
+-----------------------------------+
```

### 4.2 Minimum Sizes | المقاسات الدنيا
| Variant | Minimum Width / Height | Context |
| :--- | :--- | :--- |
| **Standalone Mark** (`ittar-mark.svg`) | **`20px × 20px`** (UI icon floor: `16px` crisp grid) | Favicons, inline status badges, compact mobile elements. |
| **Horizontal Lockup** (`ittar-logo-ar.svg` / `ittar-logo-en.svg`) | **`96px` width** (`~28px` height) | Minimum readable lockup width for web headers and PDF footers. |
| **Co-Brand Lockup** (`variant="cobrand"`) | **`28px` height** (`size="sm"`) | Preserves legibility alongside `/ubma-logo.png` down to **`360px`** mobile viewports. |

### 4.3 UBMA Co-Branding Rules | قواعد الشراكة مع شعار الجامعة
1. **Order / الترتيب:** In RTL (`ar`), the UBMA crest sits on the right followed by the `1px` `#E5E5EA` vertical hairline divider, then the Ittar mark and wordmark. In LTR (`fr`/`en`), the UBMA crest sits on the left followed by the hairline divider and Ittar lockup.
2. **Optical Parity:** Both the UBMA crest container and the Ittar mark **must share identical height** (`28px` for `sm`, `36px` for `md`, `44px` for `lg`).
3. **Container:** The UBMA crest rests inside a `#FFFFFF` surface with a `1px` `#E5E5EA` hairline border (`rounded-lg` or `rounded-xl`), while the Ittar open framing mark floats directly on the surface without an extra outer box so the open corner brackets breathe cleanly.

---

## 5. Typography System | النظام الطباعي (Self-Hosted IBM Plex Only)

All typography is **100% self-hosted** via `@fontsource` imports in `frontend/src/app/layout.tsx` (never `next/font/google` or external CDN font requests, ensuring offline resilience in campus/degraded environments).

| Language / Role | Font Family | Weights | CSS Variable / Usage |
| :--- | :--- | :--- | :--- |
| **Arabic Primary** (`ar`) | `IBM Plex Sans Arabic` | `400`, `500`, `600`, `700` | `--font-sans` when `html[data-lang="ar"]`. Used for all Arabic headings, body text, and UI wordmarks (`إطار`). |
| **French / English** (`fr`, `en`) | `IBM Plex Sans` | `400`, `500`, `600`, `700` | `--font-sans` when `html[data-lang="fr"]` or `html[data-lang="en"]`. Tight tracking (`tracking-tight`) on headings and `Ittar` wordmark. |
| **Technical / Telemetry** | `IBM Plex Mono` | `400`, `500`, `600` | `--font-mono` with `font-variant-numeric: tabular-nums`. Used for timestamps, `00:20` QR countdowns, `409`/`403` codes, matricules, and `UBMA · PUI R2` tags. |

---

## 6. Strict Do's & Don'ts Checklist | قائمة المسموح والممنوع (للواجهات وملفات PDF)

### ✅ Do's | المسموح به
- **DO** use Light Mode exclusively (`#FBFBFD` canvas, `#FFFFFF` cards, `#F5F5F7` wells).
- **DO** use `<IttarLogo />` with inline SVG for all React/Next.js screens (`Navbar`, `Footer`, `Portal`, future modules).
- **DO** use `ittar-mark.svg` or `ittar-logo-ar.svg` / `ittar-logo-en.svg` in official PDF exports (timetables, attendance sheets, exclusion reports) on pure `#FFFFFF` backgrounds.
- **DO** preserve the `#00752E` Emerald framing brackets + `#DC220B` Crimson centered dot pairing as an unbroken institutional signature.
- **DO** test every header and lockup down to `360px` viewport width in `ar` (RTL), `fr`, and `en` (LTR).

### ❌ Don'ts | الممنوع تماماً
- **DON'T** introduce Dark Mode, dark backgrounds (`#000000`, `#111827`), or inverted neon colors anywhere in the product or PDFs.
- **DON'T** use `next/font/google` or external Google Fonts links; self-hosted `@fontsource/ibm-plex-*` is mandatory.
- **DON'T** stretch, rotate, skew, drop-shadow, or apply gradients to the Ittar brackets or centered focal dot.
- **DON'T** place the Ittar mark inside an extra bordered square box that crowds the open framing brackets.
- **DON'T** alter the Crimson focal dot (`#DC220B`) to another hue, or remove the `#E5E5EA` hairline divider in co-brand mode.
- **DON'T** scale the mark below `20px` (or `16px` favicon grid) or the full lockup below `96px` width.
