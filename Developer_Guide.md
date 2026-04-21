# Developer Guide & Code Architecture

This document explains the technical architecture of the **Sales & Revenue Analytics Dashboard**. It breaks down how the project functions, the specific purpose of each file, and an explanation of the core code mechanics driving the interactive visualizations.

---

## 1. How the Dashboard Works (The Data Flow)

The dashboard is a **Client-Side Application**, meaning it runs completely in the user's web browser without needing a backend server database (like SQL) to operate. 

1. **Data Ingestion:** When the page loads, JavaScript uses the PapaParse library to fetch the `data/sales_revenue_performance.csv` file, converting raw text into an array of JavaScript Objects.
2. **State Management:** The application maintains two arrays:
   - `rawData`: The immutable, original dataset.
   - `fData`: The dynamically filtered dataset.
3. **User Interaction:** When a user selects an option from the Dropdown Filters or navigates to a new Tab, an Event Listener triggers.
4. **Reactivity:** The JavaScript recalculates `fData` based on the dropdown rules, mathematically updates the top KPI numbers, and instructs D3.js, CanvasJS, and Google Charts to re-draw their graphs based on this newly constrained data.

---

## 2. File Structure & Purpose

Here is exactly what each file contains and its dedicated purpose in the project:

### `index.html` (Structure & Layout)
*   **Purpose:** Acts as the skeleton of the application. It loads all external scripts (Google Charts, D3.js, CanvasJS, Google Fonts, PapaParse).
*   **Contents:** 
    *   **Nav & Filters:** Contains the HTML tags for the Topbar navigation and `<select>` dropdown filters.
    *   **KPI Grid:** The placeholders for the main metrics (Revenue, Transactions, etc.).
    *   **Chart Mounts:** Empty `<div>` containers (e.g., `<div id="d-scatter"></div>`) equipped with specific IDs. These act as blank blank canvases where the JavaScript library will eventually inject the actual SVG or Canvas chart.

### `style.css` (Aesthetics & Theming)
*   **Purpose:** Converts the plain HTML skeleton into a premium, enterprise-grade dark-themed dashboard.
*   **Contents:**
    *   **CSS Variables:** Defines color palettes (`--bg`, `--accent`, `--card`) at the top of the file allowing for easy theme switching.
    *   **Glassmorphism:** Uses `backdrop-filter: blur()` alongside semi-transparent backgrounds to create "glass" effect UI panels.
    *   **CSS Grids & Flexbox:** Powers the responsiveness, organizing the charts into structured 1-column, 2-column, or 3-column rows (`.chart-grid.g2`).

### `script.js` (Logic & Interactivity)
*   **Purpose:** The "brain" of the dashboard. Controls data processing, filtering, and chart drawing.
*   **Contents:**
    *   **Global Variables:** Stores the state (`rawData`, `fData`, `d3Tip`).
    *   **Initialization (`initApp`):** Adds click listeners to the tabs and drop-downs. Initiates the PapaParse CSV download.
    *   **Data Parsing (`processRawData`):** Convers strings into proper variable types (e.g., parsing a `"Date"` string into a JavaScript `Date()` object, or `"Sales"` into a `Float` number).
    *   **Filtering (`applyFilters`):** The core loop checking if the data matches the user's dropdown constraints.
    *   **Chart Functions (e.g., `drawG_CityPie()`, `drawD_Heatmap()`):** 14 specific rendering functions. They aggregate data and utilize specific library syntaxes to draw visualizations.

### `data/sales_revenue_performance.csv` (The Database)
*   **Purpose:** The flat-file acting as the dataset holding all historical retail transactions spanning 3 months.

### `*CO1.md`, `*CO3.md`, `*CO4.md` (Academic/Project Documentation)
*   **Purpose:** Artifacts meant for presentation, detailing business insights, dataset breakdowns, and instructions on how to port this project to Tableau/PowerBI.

---

## 3. Code Explanation (Key Mechanics in `script.js`)

Below is a breakdown of the specific, critical code blocks powering `script.js`.

### A. Dynamic Cross-Filtering
Whenever a dropdown changes, `applyFilters()` is called. It uses JavaScript's `.filter()` chain to rebuild the data.
```javascript
fData = rawData.filter(d => {
    let match = true;
    if (f_city) match = match && (d.city === f_city); // If city is selected, ensure it matches
    if (f_prod) match = match && (d.product === f_prod); 
    // This happens for all 6 filters.
    return match; // If it passes all rules, keep the data row.
});
```

### B. Data Aggregation Helper
Instead of writing complex math formulas repeatedly for 14 different charts, we wrote a helper function `aggregateBy()`. It groups thousands of rows into clean summation categories.
```javascript
function aggregateBy(groupKey, valKey, operation = "sum") {
    let map = {};
    fData.forEach(d => {
        let k = d[groupKey]; // e.g., 'Product Line'
        if (!map[k]) map[k] = { sum: 0, count: 0 };
        map[k].sum += d[valKey];  // e.g., Add up the 'Sales'
    });
    // Converts the map object to a sorted Array to feed into charts
    // ...
}
```

### C. D3.js SVG Rendering Example (`drawD_ProdHbar`)
D3 is highly manual. Instead of calling `.render()` like CanvasJS, you have to literally draw rectangles on the screen based on math.
```javascript
// Scale the data mathematically against your monitor's pixel width
const x = d3.scaleLinear().domain([0, maxSales]).range([marginLeft, monitorWidth]);
const y = d3.scaleBand().domain(products).range([marginTop, monitorHeight]);

// Bind the data and append SVG Rectangles (Bars)
svg.selectAll("rect").data(data).enter().append("rect")
    .attr("y", d => y(d.product)) // Position vertically
    .attr("fill", "#22d3ee") // Give it a color
    .attr("width", 0) // Start the animation at width 0...
    .transition().duration(1000) // Take 1 second...
    .attr("width", d => x(d.sales)); // Grow to match the actual Sales value width.
```

### D. D3 Global Interactive Tooltips
To solve the issue where native HTML tooltips are ugly, a single global DOM `div` named `d3Tip` is created. When hovering over SVG rectangles, JavaScript grabs the user's mouse coordinates (`e.pageX`) and forces the glowing tooltip to stick to the cursor.
```javascript
.on("mousemove", (e, d) => {
    d3Tip.style("opacity", 1) // Make tooltip appear
         .html(`Sales: $${d.val}`) // Inject HTML value specific to the bar hovered
         .style("left", (e.pageX + 10) + "px") // Pin to mouse X
         .style("top", (e.pageY - 20) + "px"); // Pin to mouse Y
})
```

---

By compartmentalizing CSS styling into `style.css`, DOM structural mounting in `index.html`, and reactive data state mechanisms in `script.js`, the dashboard mimics the architecture of modern enterprise tools (like React or Vue) without requiring bulky frameworks.
