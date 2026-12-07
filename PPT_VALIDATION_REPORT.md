# AgriFlow Intelligence — PowerPoint Presentation Validation Report

**Validation Date:** 2026-12-07  
**Source Template:** `media_1796634867463_d862dc99.pptx` (Official ADAPTIX Round 1 Black Submission Template)  
**Final Presentation:** [AGRIFLOW_INTELLIGENCE_ADAPTIX_ROUND1_FINAL.pptx](file:///c:/Users/ASUS/OneDrive/ドキュメント/agriflow-intelligence/AGRIFLOW_INTELLIGENCE_ADAPTIX_ROUND1_FINAL.pptx)  
**PDF Preview:** [AGRIFLOW_PRESENTATION_PREVIEW.pdf](file:///c:/Users/ASUS/OneDrive/ドキュメント/agriflow-intelligence/AGRIFLOW_PRESENTATION_PREVIEW.pdf)

---

## 1. Structural & Template Compliance Checks

| Check | Expected Requirement | Observed Result | Status |
| :--- | :--- | :--- | :--- |
| **Template Foundation** | Edited directly from the uploaded official `.pptx` file | Opened `media_1796634867463_d862dc99.pptx` with `python-pptx` and saved directly to `AGRIFLOW_INTELLIGENCE_ADAPTIX_ROUND1_FINAL.pptx` | **PASS** |
| **Official Black Theme Preserved** | Keep exact black Adaptics template background, gold curved waves, and organizer logos | Left `slide.background` (`image1.png`) completely untouched on all 9 slides; styled cards, tables, and diagrams in matching dark charcoal (`#1B1F1D` / `#212824`) with high-contrast white, emerald (`#4EC983`), and warm orange (`#F29A38`) accents | **PASS** |
| **Slide Count & Dimensions** | Exactly 9 slides, `13.333 × 7.500 in` | Reopened PPTX verified: `9` slides, `13.333 × 7.500 in` | **PASS** |
| **Slide Sequence** | Official 9-slide order preserved (Cover, 01–07, Checklist) | Verified all 9 headings match exact official sequence | **PASS** |
| **Organizer Branding & Event Info** | MnM, adaption, Adaptics logos, `Individual / Solo`, `9–11 December 2026`, checklist | Preserved top organizer logos, bottom gold wave curves, event dates, participation format, and 7-item checklist | **PASS** |
| **Editability** | Native editable text boxes, shapes, arrows, and tables | All slides use native PowerPoint shapes, 2 native tables, and 6 embedded image assets (1 hero photo + 5 cropped app screenshots) | **PASS** |
| **Font Consistency** | `Poppins` headings & `Inter` body text | Programmatic check confirmed `Fonts used: ['Inter', 'Poppins']` | **PASS** |
| **Bounds & Visual Inspection** | Zero shapes outside slide bounds, zero text clipping or overlap | `Out-of-bounds shapes: []`; all 9 exported PNGs (`Slide1.PNG`–`Slide9.PNG`) visually inspected with zero clipping or overlap | **PASS** |
| **Placeholders Check** | Only unsupplied personal details remain as placeholders | Remaining bracketed fields verified: `[Enter Your Full Name]` (Slides 1–2), `[Enter Your Active Email Address]` (Slide 2), `[Enter LinkedIn Profile URL (Optional)]` (Slide 2) | **PASS** |
| **Genuine Screenshots & Verified Facts** | Real live app captures + verified 1,000 kg tomato demo outputs | Captured live screenshots from `http://127.0.0.1:5173`; all demo values (`73.3 High`, `₹29,118`, `₹28,472`, `TN-58-AF-4412` → `TN-57-BK-7821`) match backend records and are labeled as estimated prototype outputs | **PASS** |

---

## 2. Remaining User Action Before Upload

On **Slide 1** and **Slide 2**, replace the amber-highlighted placeholders with your personal details before uploading to ADAPTIX Round 1:
- `[Enter Your Full Name]`
- `[Enter Your Active Email Address]`
- `[Enter LinkedIn Profile URL (Optional)]`
