# Judge Demonstration Guide: 1,000 kg Madurai Tomato Scenario

This guide walks through the complete end-to-end workflow required to demonstrate **AgriFlow Intelligence** in front of hackathon judges.

## Scenario Overview
- **Farmer:** Ravi Sundaram (`FRM-1001`, Alanganallur, Madurai, Tamil Nadu)
- **Produce:** 1,000 kg Grade A Tomatoes harvested today
- **Conditions:** 28°C, 75% humidity, Ambient Shed, 3 hours transport delay

---

## Step-by-Step Walkthrough

1. **Start at the Executive Dashboard (`/`):**
   - Point out that every KPI card and all 5 Recharts visualizations are computed dynamically from backend database records.
   - Highlight the **High Spoilage Risk** alert for Ravi's 1,000 kg tomatoes stored at 28°C.

2. **Click "Start Judge Demo" (Top Bar or Dashboard) to open `/judge-demo`:**
   - Walk through Stages 1–5 using **Next Stage** (or jump via the 7-stage stepper):
     - **Stage 1:** Farmer Ravi & `LOT-DEMO-TOMATO-1000` (1,000 kg Grade A Tomatoes, 28°C, 75% RH, Ambient Shed).
     - **Stage 2:** Quality & Spoilage Engine flags **High Risk** with contributing factor breakdown.
     - **Stage 3:** Compares competing open tomato buyer requests (`Madurai FreshMart Retail`, `Trichy Agro Wholesale Mandi`, `Coimbatore Farm2Plate`, `Chennai Metro Hub`) with Recharts net-return visualization (`Estimated Net Return = (Offered Price × Qty) − Est. Transport Cost − Handling Costs`).
     - **Stage 4:** Displays recommended vehicle (`TN-58-AF-4412`) and backup cold storage (`Madurai AgriCold Hub`).
     - **Stage 5:** Displays the unified explainable `AIRecommendation` with **Approve Plan** / **Reject** controls.

3. **Stages 6–7 — Live Disruption Simulations & Adaptive Summary:**
   - **Stage 6:** Click **Simulate Buyer Cancellation** to cancel the top buyer, re-rank remaining open buyers (`Trichy Agro Wholesale Mandi`), and compare updated net returns.
   - **Stage 7:** Click **Simulate Vehicle Unavailability** to simulate carrier breakdown, trigger NetworkX fleet reassignment (`TN-57-BK-7821`), and review the **Original Plan vs. Adaptive Plan Summary** and **Why Each Recommendation Was Generated**.

5. **Bonus — Simulate Vehicle Breakdown (`/logistics`):**
   - Navigate to **Adaptive Logistics**, plan a delivery, and click **Simulate Breakdown** on any active assignment to show automatic fleet reassignment and cost-delta explanation.
