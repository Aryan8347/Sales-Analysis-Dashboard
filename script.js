// Globals
let rawData = [];
let fData = [];
let d3Tip = null;

// Initialize Google Charts
google.charts.load('current', { 'packages': ['corechart'] });
google.charts.setOnLoadCallback(initApp);

function initApp() {
    // 1. Initialise D3 tooltip globally
    d3Tip = d3.select("body").append("div").attr("class", "d3-tip");

    // 2. Setup Navigation Tabs
    const tabs = document.querySelectorAll('.nav-tab');
    const sections = document.querySelectorAll('.section');
    
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            sections.forEach(s => s.classList.remove('active'));
            
            tab.classList.add('active');
            document.getElementById('sec-' + tab.dataset.section).classList.add('active');
            
            // Re-render charts for the active tab (some libraries need exact dimensional context to render properly)
            renderDashboard();
        });
    });

    // 3. Setup Filter Reset
    document.getElementById('resetFilters').addEventListener('click', () => {
        document.querySelectorAll('.filter-item select').forEach(s => s.value = "");
        applyFilters();
    });

    // 4. Attach filter listeners
    document.querySelectorAll('.filter-item select').forEach(sel => {
        sel.addEventListener('change', applyFilters);
    });

    // 5. Load Data
    Papa.parse("data/sales_revenue_performance.csv", {
        download: true,
        header: true,
        skipEmptyLines: true,
        complete: function(res) {
            processRawData(res.data);
        }
    });
}

function processRawData(data) {
    rawData = data.filter(d => d.InvoiceID !== "" && d.City && d["Product line"]).map(d => {
        return {
            city: d.City.trim(),
            product: d["Product line"].trim(),
            gender: d.Gender.trim(),
            ctype: d["Customer type"].trim(),
            payment: d.Payment.trim(),
            date: new Date(d.Date),
            month: (new Date(d.Date).getMonth() + 1).toString(),
            hour: parseInt(d.Time.split(":")[0]),
            sales: parseFloat(d.Sales),
            qty: parseInt(d.Quantity),
            profit: parseFloat(d["gross income"]),
            rating: parseFloat(d.Rating),
            price: parseFloat(d["Unit price"]),
            tax: parseFloat(d["Tax 5%"])
        };
    });

    populateFilterDropdowns();
    applyFilters();
    
    // Hide Loading
    document.getElementById('loadingScreen').classList.add('hidden');
}

function populateFilterDropdowns() {
    const s_city = document.getElementById('f_city');
    const s_prod = document.getElementById('f_product');

    const cities = [...new Set(rawData.map(d => d.city))].sort();
    const prods = [...new Set(rawData.map(d => d.product))].sort();

    cities.forEach(c => s_city.add(new Option(c, c)));
    prods.forEach(p => s_prod.add(new Option(p, p)));
}

function applyFilters() {
    const f_city = document.getElementById('f_city').value;
    const f_prod = document.getElementById('f_product').value;
    const f_gender = document.getElementById('f_gender').value;
    const f_ctype = document.getElementById('f_ctype').value;
    const f_payment = document.getElementById('f_payment').value;
    const f_month = document.getElementById('f_month').value;

    fData = rawData.filter(d => {
        let match = true;
        if (f_city) match = match && d.city === f_city;
        if (f_prod) match = match && d.product === f_prod;
        if (f_gender) match = match && d.gender === f_gender;
        if (f_ctype) match = match && d.ctype === f_ctype;
        if (f_payment) match = match && d.payment === f_payment;
        if (f_month) match = match && d.month === f_month;
        return match;
    });

    updateKPIs();
    renderDashboard();
}

const fmtCur = (val) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val || 0);
const fmtNum = (val) => new Intl.NumberFormat('en-US').format(val || 0);

function updateKPIs() {
    if (fData.length === 0) {
        document.querySelectorAll('.kpi-card h2').forEach(el => el.innerText = "0");
        return;
    }

    let tRev = 0, tTx = fData.length, tProf = 0, tQty = 0, tRat = 0;
    fData.forEach(d => {
        tRev += d.sales; tProf += d.profit; tQty += d.qty; tRat += d.rating;
    });

    document.getElementById('v-revenue').innerText = fmtCur(tRev);
    document.getElementById('v-tx').innerText = fmtNum(tTx);
    document.getElementById('v-profit').innerText = fmtCur(tProf);
    document.getElementById('v-qty').innerText = fmtNum(tQty);
    document.getElementById('v-rating').innerText = (tRat / tTx).toFixed(1);
    document.getElementById('v-avg').innerText = fmtCur(tRev / tTx);

    // Mock delta values for UI realism
    const mockDelta = () => (Math.random() * 15 + 1).toFixed(1) + "%";
    document.querySelectorAll('.kpi-delta').forEach(el => {
        const isPos = Math.random() > 0.3;
        el.className = `kpi-delta ${isPos ? 'positive' : 'negative'}`;
        el.innerText = (isPos ? '↑ ' : '↓ ') + mockDelta();
    });
}

function renderDashboard() {
    if(fData.length === 0) return;
    
    const activeTab = document.querySelector('.nav-tab.active').dataset.section;

    if (activeTab === 'overview') {
        drawG_CityPie();
        drawC_ProductBar();
        drawG_PaymentDonut();
        drawC_CtypeBar();
        drawD_Scatter();
    } else if (activeTab === 'products') {
        drawD_ProdHbar();
        drawC_QtySpline();
        drawG_PriceBar();
        drawD_RatingBar();
        drawC_TaxBar();
    } else if (activeTab === 'customers') {
        drawG_MemberPie();
        drawC_GenderBar();
        drawD_GroupedBar();
        drawG_CityRating();
        drawC_PaymentGender();
    } else if (activeTab === 'trends') {
        drawG_DailyLine();
        drawC_MonthlyBar();
        drawG_MonthlyStack();
        drawD_Heatmap();
    }
    
    // Hide CanvasJS credits universally
    setTimeout(() => {
       document.querySelectorAll('.canvasjs-chart-credit').forEach(e => e.style.display="none"); 
    }, 10);
}

// -------------------------------------------------------------
// HELPER: Aggregate Data
// -------------------------------------------------------------
function aggregateBy(groupKey, valKey, operation = "sum") {
    let map = {};
    fData.forEach(d => {
        let k = d[groupKey];
        if (!map[k]) map[k] = { sum: 0, count: 0 };
        map[k].sum += d[valKey];
        map[k].count += 1;
    });

    let res = [];
    for (let k in map) {
        res.push({
            label: k,
            val: operation === "avg" ? map[k].sum / map[k].count : map[k].sum
        });
    }
    return res.sort((a,b)=> b.val - a.val);
}

// =============================================================
// OVERVIEW TAB
// =============================================================
function drawG_CityPie() {
    let agg = aggregateBy("city", "sales");
    let arr = [["City", "Revenue"]];
    agg.forEach(d => arr.push([d.label, d.val]));
    
    let chart = new google.visualization.PieChart(document.getElementById('g-city-pie'));
    chart.draw(google.visualization.arrayToDataTable(arr), {
        backgroundColor: 'transparent', colors: ['#6366f1', '#22d3ee', '#f59e0b'],
        legend: { textStyle: { color: '#f1f5f9' } },
        chartArea: { width: '90%', height: '80%' }
    });
}

function drawC_ProductBar() {
    let agg = aggregateBy("product", "sales");
    let dps = agg.map(d => ({ label: d.label, y: d.val }));
    
    new CanvasJS.Chart("c-product-bar", {
        animationEnabled: true, backgroundColor: "transparent",
        axisX: { labelFontColor: "#64748b", tickColor: "transparent", lineColor: "#1e293b" },
        axisY: { labelFontColor: "#64748b", gridColor: "#1e293b", valueFormatString: "$#,##0" },
        data: [{ type: "column", color: "#6366f1", yValueFormatString: "$#,##0", dataPoints: dps }]
    }).render();
}

function drawG_PaymentDonut() {
    let agg = aggregateBy("payment", "sales");
    let arr = [["Payment", "Revenue"]];
    agg.forEach(d => arr.push([d.label, d.val]));
    
    let chart = new google.visualization.PieChart(document.getElementById('g-payment-donut'));
    chart.draw(google.visualization.arrayToDataTable(arr), {
        backgroundColor: 'transparent', pieHole: 0.5,
        colors: ['#10b981', '#ec4899', '#f59e0b'],
        legend: { textStyle: { color: '#f1f5f9' }, position: 'right' }
    });
}

function drawC_CtypeBar() {
    let agg = aggregateBy("ctype", "sales");
    new CanvasJS.Chart("c-ctype-bar", {
        animationEnabled: true, backgroundColor: "transparent",
        axisY: { labelFontColor: "#64748b", gridColor: "#1e293b", valueFormatString: "$#,##0" },
        axisX: { labelFontColor: "#64748b" },
        data: [{ type: "bar", color: "#22d3ee", yValueFormatString: "$#,##0", dataPoints: agg.map(d => ({label: d.label, y: d.val})) }]
    }).render();
}

function drawD_Scatter() {
    const parent = d3.select("#d-scatter").node();
    const w = parent.clientWidth, h = parent.clientHeight;
    const m = {t:20, r:20, b:40, l:60};
    
    d3.select("#d-scatter").selectAll("*").remove();
    const svg = d3.select("#d-scatter").append("svg").attr("width", w).attr("height", h);
    
    let productMap = {};
    fData.forEach(d => {
        if(!productMap[d.product]) productMap[d.product] = {sales: 0, profit: 0, qty: 0};
        productMap[d.product].sales += d.sales;
        productMap[d.product].profit += d.profit;
        productMap[d.product].qty += d.qty;
    });
    
    let db = Object.keys(productMap).map(k => ({ id: k, ...productMap[k] }));

    const x = d3.scaleLinear().domain([0, d3.max(db, d=>d.sales)*1.1]).range([m.l, w - m.r]);
    const y = d3.scaleLinear().domain([0, d3.max(db, d=>d.profit)*1.1]).range([h - m.b, m.t]);
    const r = d3.scaleSqrt().domain([0, d3.max(db, d=>d.qty)]).range([5, 30]);
    
    svg.append("g").attr("transform", `translate(0,${h-m.b})`)
        .call(d3.axisBottom(x)).attr("color", "#64748b");
    svg.append("g").attr("transform", `translate(${m.l},0)`)
        .call(d3.axisLeft(y)).attr("color", "#64748b");
        
    svg.selectAll("circle").data(db).enter().append("circle")
        .attr("cx", d=>x(d.sales)).attr("cy", d=>y(d.profit)).attr("r", 0)
        .attr("fill", "#6366f1").attr("opacity", 0.7)
        .on("mousemove", (e, d) => {
            d3Tip.style("opacity", 1).html(`<b>${d.id}</b><br>Sales: $${d.sales.toFixed(0)}<br>Profit: $${d.profit.toFixed(0)}<br>Qty: ${d.qty}`)
                 .style("left", (e.pageX+10)+"px").style("top", (e.pageY-20)+"px");
        })
        .on("mouseleave", () => d3Tip.style("opacity", 0))
        .transition().duration(800)
        .attr("r", d=>r(d.qty));
}

// =============================================================
// PRODUCTS TAB
// =============================================================
function drawD_ProdHbar() {
    const parent = d3.select("#d-prod-hbar").node();
    const w = parent.clientWidth, h = parent.clientHeight;
    const m = {t:20, r:30, b:30, l:150};
    
    d3.select("#d-prod-hbar").selectAll("*").remove();
    const svg = d3.select("#d-prod-hbar").append("svg").attr("width", w).attr("height", h);
    
    let agg = aggregateBy("product", "profit");
    const y = d3.scaleBand().domain(agg.map(d=>d.label)).range([m.t, h-m.b]).padding(0.2);
    const x = d3.scaleLinear().domain([0, d3.max(agg, d=>d.val)]).range([m.l, w-m.r]);
    
    svg.append("g").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y)).attr("color", "#f1f5f9").style("font-size", "12px");
    
    svg.selectAll("rect").data(agg).enter().append("rect")
        .attr("y", d=>y(d.label)).attr("x", m.l).attr("height", y.bandwidth())
        .attr("fill", "#22d3ee").attr("width", 0)
        .on("mousemove", (e, d) => {
             d3Tip.style("opacity", 1).html(`Gross Profit: $${d.val.toFixed(2)}`)
                 .style("left", (e.pageX+10)+"px").style("top", (e.pageY-20)+"px");
         })
         .on("mouseleave", () => d3Tip.style("opacity", 0))
        .transition().duration(1000)
        .attr("width", d=>x(d.val) - m.l);
}

function drawC_QtySpline() {
    let agg = aggregateBy("product", "qty");
    new CanvasJS.Chart("c-qty-spline", {
        animationEnabled: true, backgroundColor: "transparent",
        axisX: { labelFontColor: "#64748b" }, axisY: { labelFontColor: "#64748b", gridColor: "#1e293b" },
        data: [{ type: "area", color: "rgba(16, 185, 129, 0.4)", lineColor: "#10b981", dataPoints: agg.map(d => ({label: d.label, y: d.val})) }]
    }).render();
}

function drawG_PriceBar() {
    let agg = aggregateBy("product", "price", "avg");
    let arr = [["Product", "Avg Price"]];
    agg.forEach(d => arr.push([d.label, d.val]));
    
    let chart = new google.visualization.ColumnChart(document.getElementById('g-price-bar'));
    chart.draw(google.visualization.arrayToDataTable(arr), {
        backgroundColor: 'transparent', colors: ['#f59e0b'],
        legend: { position: 'none' }, chartArea: { width: '80%', height: '70%' },
        hAxis: { textStyle: { color: '#64748b'} }, vAxis: { textStyle: { color: '#64748b'} }
    });
}

function drawD_RatingBar() {
    const parent = d3.select("#d-rating-bar").node();
    const w = parent.clientWidth, h = parent.clientHeight;
    d3.select("#d-rating-bar").selectAll("*").remove();
    const svg = d3.select("#d-rating-bar").append("svg").attr("width", w).attr("height", h);
    
    let agg = aggregateBy("product", "rating", "avg");
    const x = d3.scaleLinear().domain([0, 10]).range([120, w-20]);
    const y = d3.scaleBand().domain(agg.map(d=>d.label)).range([20, h-20]).padding(0.4);
    
    svg.append("g").attr("transform", `translate(120,0)`).call(d3.axisLeft(y)).attr("color", "#f1f5f9");
    svg.selectAll("rect").data(agg).enter().append("rect")
        .attr("y", d=>y(d.label)).attr("x", 120).attr("height", y.bandwidth()).attr("fill", "#ec4899")
        .attr("width", d=>x(d.val)-120);
        
    svg.selectAll("text.val").data(agg).enter().append("text")
        .attr("x", d=>x(d.val)+5).attr("y", d=>y(d.label)+15)
        .text(d=>d.val.toFixed(1)).attr("fill", "#f1f5f9").style("font-size", "11px");
}

function drawC_TaxBar() {
    let agg = aggregateBy("product", "tax");
    new CanvasJS.Chart("c-tax-bar", {
        animationEnabled: true, backgroundColor: "transparent",
        axisX: { labelFontColor: "#64748b" }, axisY: { labelFontColor: "#64748b", gridColor: "#1e293b" },
        data: [{ type: "column", color: "#6366f1", dataPoints: agg.map(d => ({label: d.label, y: d.val})) }]
    }).render();
}

// =============================================================
// CUSTOMERS TAB
// =============================================================
function drawG_MemberPie() {
    let agg = aggregateBy("ctype", "sales");
    let arr = [["Type", "Revenue"]];
    agg.forEach(d => arr.push([d.label, d.val]));
    
    let chart = new google.visualization.PieChart(document.getElementById('g-member-pie'));
    chart.draw(google.visualization.arrayToDataTable(arr), {
        backgroundColor: 'transparent', pieHole: 0.6, colors: ['#f59e0b', '#6366f1'],
        legend: { textStyle: { color: '#f1f5f9' }, position: 'bottom' }
    });
}

function drawC_GenderBar() {
    let map = {};
    fData.forEach(d => {
        if(!map[d.product]) map[d.product] = { Male: 0, Female: 0 };
        map[d.product][d.gender] += d.sales;
    });
    
    let dpMale = [], dpFem = [];
    Object.keys(map).forEach(k => {
        dpMale.push({label: k, y: map[k].Male});
        dpFem.push({label: k, y: map[k].Female});
    });

    new CanvasJS.Chart("c-gender-bar", {
        animationEnabled: true, backgroundColor: "transparent", toolTip: {shared: true},
        axisX: { labelFontColor: "#64748b" }, axisY: { labelFontColor: "#64748b", gridColor: "#1e293b" },
        data: [
            { type: "column", name: "Male", color: "#38bdf8", dataPoints: dpMale },
            { type: "column", name: "Female", color: "#ec4899", dataPoints: dpFem }
        ]
    }).render();
}

function drawD_GroupedBar() {
    const parent = d3.select("#d-grouped-bar").node();
    const w = parent.clientWidth, h = parent.clientHeight;
    d3.select("#d-grouped-bar").selectAll("*").remove();
    const svg = d3.select("#d-grouped-bar").append("svg").attr("width", w).attr("height", h);
    
    let map = {};
    fData.forEach(d => {
        if(!map[d.product]) map[d.product] = { Member: 0, Normal: 0 };
        map[d.product][d.ctype] += d.sales;
    });
    
    let keys = ["Member", "Normal"];
    let data = Object.keys(map).map(k => ({ product: k, Member: map[k].Member, Normal: map[k].Normal }));
    
    const x0 = d3.scaleBand().domain(data.map(d=>d.product)).range([60, w-20]).padding(0.2);
    const x1 = d3.scaleBand().domain(keys).range([0, x0.bandwidth()]).padding(0.05);
    const y = d3.scaleLinear().domain([0, d3.max(data, d => Math.max(d.Member, d.Normal))]).range([h-30, 20]);
    const color = d3.scaleOrdinal().domain(keys).range(["#10b981", "#6366f1"]);
    
    svg.append("g").attr("transform", `translate(0,${h-30})`).call(d3.axisBottom(x0)).attr("color", "#f1f5f9");
    svg.append("g").attr("transform", `translate(60,0)`).call(d3.axisLeft(y)).attr("color", "#64748b");
    
    let group = svg.selectAll("g.layer").data(data).enter().append("g").attr("transform", d => `translate(${x0(d.product)},0)`);
    
    group.selectAll("rect").data(d => keys.map(k => ({key: k, val: d[k]}))).enter().append("rect")
        .attr("x", d=>x1(d.key)).attr("y", d=>y(d.val)).attr("width", x1.bandwidth()).attr("height", d=>h-30-y(d.val))
        .attr("fill", d=>color(d.key))
        .on("mousemove", (e,d) => {
             d3Tip.style("opacity",1).html(`<b>${d.key}</b><br>$${d.val.toFixed(2)}`).style("left", (e.pageX+10)+"px").style("top", (e.pageY-20)+"px");
        }).on("mouseleave", ()=>d3Tip.style("opacity",0));
}

function drawG_CityRating() {
    let agg = aggregateBy("city", "rating", "avg");
    let arr = [["City", "Avg Rating", { role: 'style' }]];
    let cols = ['#ec4899', '#8b5cf6', '#38bdf8'];
    agg.forEach((d, i) => arr.push([d.label, d.val, cols[i % 3]]));
    
    let chart = new google.visualization.BarChart(document.getElementById('g-city-rating'));
    chart.draw(google.visualization.arrayToDataTable(arr), {
        backgroundColor: 'transparent', legend: { position: 'none' },
        hAxis: { textStyle: { color: '#64748b'}, minValue: 0, maxValue: 10 }, vAxis: { textStyle: { color: '#f1f5f9'} }
    });
}

function drawC_PaymentGender() {
    let map = {};
    fData.forEach(d => {
        if(!map[d.payment]) map[d.payment] = { Male: 0, Female: 0 };
        map[d.payment][d.gender] += d.sales;
    });
    let dpM = [], dpF = [];
    Object.keys(map).forEach(k => { dpM.push({label:k, y:map[k].Male}); dpF.push({label:k, y:map[k].Female}); });
    
    new CanvasJS.Chart("c-payment-gender", {
        animationEnabled: true, backgroundColor: "transparent", toolTip: {shared: true},
        axisX: { labelFontColor: "#64748b" }, axisY: { labelFontColor: "#64748b", gridColor: "#1e293b" },
        data: [
            { type: "stackedBar", name: "Male", color: "#38bdf8", dataPoints: dpM },
            { type: "stackedBar", name: "Female", color: "#ec4899", dataPoints: dpF }
        ]
    }).render();
}

// =============================================================
// TRENDS TAB
// =============================================================
function drawG_DailyLine() {
    let map = {};
    fData.forEach(d => {
        let dateStr = d.date.toISOString().split('T')[0];
        map[dateStr] = (map[dateStr]||0) + d.sales;
    });
    
    let arr = [["Date", "Revenue"]];
    Object.keys(map).sort().forEach(k => arr.push([new Date(k), map[k]]));
    
    let chart = new google.visualization.LineChart(document.getElementById('g-daily-line'));
    chart.draw(google.visualization.arrayToDataTable(arr), {
        backgroundColor: 'transparent', colors: ['#22d3ee'],
        legend: { position: 'none' }, chartArea: { width: '90%', height: '80%' },
        hAxis: { textStyle: { color: '#64748b'}, format: 'MMM dd' }, vAxis: { textStyle: { color: '#64748b'} }
    });
}

function drawC_MonthlyBar() {
    let agg = aggregateBy("month", "sales");
    let mos = {"1":"Jan", "2":"Feb", "3":"Mar"};
    new CanvasJS.Chart("c-monthly-bar", {
        animationEnabled: true, backgroundColor: "transparent",
        axisX: { labelFontColor: "#64748b" }, axisY: { labelFontColor: "#64748b", gridColor: "#1e293b" },
        data: [{ type: "column", color: "#6366f1", dataPoints: agg.map(d => ({label: mos[d.label], y: d.val})) }]
    }).render();
}

function drawG_MonthlyStack() {
    let map = {};
    const mos = ["1", "2", "3"]; const mosName = ["Jan", "Feb", "Mar"];
    let prods = [...new Set(fData.map(d=>d.product))];
    
    mos.forEach(m => map[m] = {});
    fData.forEach(d => { map[d.month][d.product] = (map[d.month][d.product]||0) + d.sales; });
    
    let arr = [["Month", ...prods]];
    mos.forEach((m, i) => {
        let row = [mosName[i]];
        prods.forEach(p => row.push(map[m][p] || 0));
        arr.push(row);
    });
    
    let chart = new google.visualization.ColumnChart(document.getElementById('g-monthly-stack'));
    chart.draw(google.visualization.arrayToDataTable(arr), {
        isStacked: true, backgroundColor: 'transparent',
        legend: { textStyle: { color: '#f1f5f9' }, position: 'top' },
        hAxis: { textStyle: { color: '#64748b'} }, vAxis: { textStyle: { color: '#64748b'} }
    });
}

function drawD_Heatmap() {
    const parent = d3.select("#d-heatmap").node();
    const w = parent.clientWidth, h = parent.clientHeight;
    d3.select("#d-heatmap").selectAll("*").remove();
    const svg = d3.select("#d-heatmap").append("svg").attr("width", w).attr("height", h);
    
    let days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    let hours = d3.range(10, 21); // 10am to 8pm roughly
    
    let map = {};
    fData.forEach(d => {
        let dayStr = days[d.date.getDay()];
        let hr = d.hour;
        let k = dayStr+"-"+hr;
        map[k] = (map[k]||0) + d.sales;
    });
    
    let mx = 80, my = 30; // margins
    const x = d3.scaleBand().domain(hours).range([mx, w-mx]).padding(0.05);
    const y = d3.scaleBand().domain(days).range([my, h-my]).padding(0.05);
    
    let maxVal = Math.max(...Object.values(map));
    const color = d3.scaleSequential(d3.interpolatePuBu).domain([0, maxVal]);
    
    svg.append("g").attr("transform", `translate(0,${h-my})`).call(d3.axisBottom(x)).attr("color", "#64748b");
    svg.append("g").attr("transform", `translate(${mx},0)`).call(d3.axisLeft(y)).attr("color", "#f1f5f9");
    
    svg.selectAll("rect.cell").data(Object.keys(map)).enter().append("rect")
        .attr("x", d=>x(parseInt(d.split("-")[1]))).attr("y", d=>y(d.split("-")[0]))
        .attr("width", x.bandwidth()).attr("height", y.bandwidth())
        .attr("fill", d=>color(map[d]))
        .on("mousemove", (e,d) => {
             d3Tip.style("opacity",1).html(`Sales: $${map[d].toFixed(2)}`).style("left", (e.pageX+10)+"px").style("top", (e.pageY-20)+"px");
        }).on("mouseleave", ()=>d3Tip.style("opacity",0));
}
